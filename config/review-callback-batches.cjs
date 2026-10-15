'use strict';

// Read-only proposal generation. Never edits the curated inventory or manifest.
const fs = require('node:fs');
const path = require('node:path');
const { audit, inspectMetadata, parseRegistrations } = require('./audit-callbacks.cjs');
const { validateInventory, sha256 } = require('./validate-table-evidence.cjs');
const hex = value => `0x${value.toString(16).toUpperCase().padStart(8, '0')}`;

function classify(words) {
  const exact = sequence => sequence.every((word, n) => words[n] === word);
  const masked = (n, upper) => ((words[n] & 0xFFFF0000) >>> 0) === upper;
  if (words[0] === 0x81630000 &&
      [4, 8, 12, 16, 64, 84, 88, 156, 208].some(slot => words[1] === (0x814B0000 | slot) >>> 0) &&
      words[2] === 0x7D4903A6 && words[3] === 0x4E800420) {
    return { size: 16, category: 'dynamic_pointer_leaves', pattern: 'object-virtual-tail' };
  }
  if (exact([0x81630008, 0x38630008, 0x814B001C, 0x7D4903A6, 0x4E800420])) {
    return { size: 20, category: 'dynamic_pointer_leaves', pattern: 'embedded-object-virtual-tail' };
  }
  if (exact([0x81630000, 0x7C661B78, 0x814B0004, 0x7D4903A6, 0x4E800420])) {
    return { size: 20, category: 'dynamic_pointer_leaves', pattern: 'object-receiver-argument-virtual-tail' };
  }
  let size, pattern;
  if (words[0] === 0x4E800020) { size = 4; pattern = 'return-only'; }
  else if (masked(0, 0x3C600000) && masked(1, 0x60630000) && words[2] === 0x4E800020) {
    size = 12; pattern = 'constant-word-return';
  } else if (words[1] === 0x4E800020) {
    size = 8;
    if (words[0] === 0x38600000) pattern = 'zero-return';
    else if (masked(0, 0x80630000)) pattern = 'object-field-getter';
    else if (masked(0, 0x88630000)) pattern = 'object-byte-getter';
    else if (masked(0, 0xC0230000)) pattern = 'object-float-getter';
  }
  return pattern ? { size, category: 'pointer_leaves', pattern } : undefined;
}

function reviewBatches(image, metadata, registered, inventory, source) {
  // Fail closed on stale fingerprints or invalid existing evidence first.
  const baseline = validateInventory(image, metadata, registered, inventory, source);
  const info = inspectMetadata(image, metadata), findings = audit(image, metadata, registered, {});
  const proposed = JSON.parse(JSON.stringify(inventory));
  const reviewed = [...baseline.tables.flatMap(t => t.reviewed_callbacks),
    ...baseline.pointer_callbacks, ...baseline.dynamic_callbacks,
    ...baseline.constructed_callbacks, ...baseline.selected_callbacks];
  const ranges = reviewed.map(c => ({ start: Number(c.address), end: Number(c.address) + c.size }));
  const usedSlots = new Set([...(inventory.pointer_leaves ?? []), ...(inventory.dynamic_pointer_leaves ?? [])]
    .map(c => Number(c.slot)));
  const word = a => image.readUInt32BE(a - info.base);
  const actualEntry = a => a % 4 === 0 && registered.has(a) && info.codeSection(a) && !info.inPdataInterior(a);
  const readonly = (start, end) => !(start < info.base + info.pdataRva + info.pdataSize &&
    end > info.base + info.pdataRva) && info.sections.some(s => start >= s.address &&
    end <= s.address + s.size && (s.flags & 0x40000000) && (s.flags & 0x40) &&
    !(s.flags & (0x80000000 | 0x20000000 | 0x02000000)) &&
    !['.pdata', '.xdata', '.idata', '.edata'].includes(s.name.toLowerCase()));
  const skipped = {}, proposals = [];
  const skip = reason => { skipped[reason] = (skipped[reason] ?? 0) + 1; };
  for (const candidate of findings.candidates) {
    const start = Number(candidate.address), section = info.codeSection(start);
    if (registered.has(start)) { skip('already-registered'); continue; }
    const words = [];
    for (let n = 0; n < 5 && start + n * 4 + 4 <= section.address + section.size; n++) words.push(word(start + n * 4));
    const family = classify(words);
    if (!family) { skip('not-an-approved-batch-family'); continue; }
    const end = start + family.size;
    if (start <= section.address || end > section.address + section.size) { skip('section-boundary'); continue; }
    const previous = word(start - 4);
    if (![0x4E800020, 0x4E800420].includes(previous) &&
        !((previous >>> 26) === 18 && !(previous & 3))) { skip('preceding-terminal'); continue; }
    if (info.pdata.some(p => p.start < end && p.end > start) ||
        [...registered].some(a => a > start && a < end)) { skip('pdata-or-registration-overlap'); continue; }
    if (ranges.some(r => r.start < end && r.end > start)) { skip('reviewed-evidence-overlap'); continue; }
    let next = end;
    if (next + 4 > section.address + section.size) { skip('following-boundary'); continue; }
    if (word(next) === 0) next += 4;
    if (!actualEntry(next)) { skip('following-boundary'); continue; }
    const slot = candidate.references.map(Number).find(a => !usedSlots.has(a) &&
      readonly(a - 4, a + 8) && word(a) === start && actualEntry(word(a - 4)) && actualEntry(word(a + 4)));
    if (slot === undefined) { skip('two-actual-pointer-neighbours'); continue; }
    const proof = { address: hex(start), slot: hex(slot) };
    (proposed[family.category] ??= []).push(proof);
    ranges.push({ start, end }); usedSlots.add(slot);
    proposals.push({ ...proof, ...family, preceding_instruction: hex(previous),
      instructions: words.slice(0, family.size / 4).map(hex),
      neighbours: [hex(word(slot - 4)), hex(word(slot + 4))], next_registered_entry: hex(next) });
  }
  // Validate the entire combined proposal, including cross-category overlaps.
  // Neither candidates nor proposed entries become trusted registrations.
  const combined = validateInventory(image, metadata, registered, proposed, source);
  return { schema_version: 1, proposal_only: true, combined_evidence_validated: combined.validated,
    source_xex_sha256: baseline.source_xex_sha256, loaded_image_sha256: baseline.loaded_image_sha256,
    actual_registration_count: registered.size, candidate_count: findings.candidates.length,
    proposal_count: proposals.length, skipped, proposals };
}

function writeNewReport(file, report) {
  const project = fs.realpathSync(path.resolve(__dirname, '..'));
  const out = fs.realpathSync(path.join(project, 'out'));
  const requested = path.resolve(file), parent = fs.realpathSync(path.dirname(requested));
  const relative = path.relative(out, parent), projectRelative = path.relative(project, out);
  if (relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative) ||
      projectRelative === '..' || projectRelative.startsWith('..' + path.sep) || path.isAbsolute(projectRelative)) {
    throw new Error('Report must be inside this project\'s ignored out/');
  }
  fs.writeFileSync(path.join(parent, path.basename(requested)), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
}
function main(argv) {
  const options = {};
  for (let n = 0; n < argv.length; n++) {
    const flag = argv[n];
    if (flag === '--help') {
      console.log('Usage: node review-callback-batches.cjs --source XEX --image BIN --metadata JSON --inventory JSON --register CPP [--report NEW_OUT_FILE]');
      return;
    }
    if (!['--source', '--image', '--metadata', '--inventory', '--register', '--report'].includes(flag) ||
        !argv[n + 1] || argv[n + 1].startsWith('--') || options[flag.slice(2)]) throw new Error('Invalid command-line options.');
    options[flag.slice(2)] = argv[++n];
  }
  if (['source', 'image', 'metadata', 'inventory', 'register'].some(key => !options[key])) throw new Error('Required inputs are missing.');
  const source = fs.readFileSync(options.source);
  const report = reviewBatches(fs.readFileSync(options.image), JSON.parse(fs.readFileSync(options.metadata, 'utf8')),
    parseRegistrations(fs.readFileSync(options.register, 'utf8')), JSON.parse(fs.readFileSync(options.inventory, 'utf8')),
    { sha256: sha256(source), size: source.length });
  if (options.report) writeNewReport(options.report, report);
  const groups = {};
  for (const p of report.proposals) groups[p.pattern] = (groups[p.pattern] ?? 0) + 1;
  console.log(JSON.stringify({ candidate_count: report.candidate_count, proposal_count: report.proposal_count,
    groups, skipped: report.skipped, proposal_only: true, combined_evidence_validated: true }, null, 2));
}
if (require.main === module) {
  try { main(process.argv.slice(2)); }
  catch (error) { console.error(`Batch review failed: ${error.message}`); process.exitCode = 1; }
}
module.exports = { reviewBatches, classify };
