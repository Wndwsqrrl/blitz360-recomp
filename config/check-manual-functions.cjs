'use strict';

// Read-only extent verification. Does not establish entry-point provenance or
// substitute implementations; original constructor/reference review is separate.
const fs = require('node:fs');
const path = require('node:path');
const { inspectMetadata, parseRegistrations } = require('./audit-callbacks.cjs');
const { sha256 } = require('./validate-table-evidence.cjs');
const hex = n => `0x${n.toString(16).toUpperCase().padStart(8, '0')}`;

function parseHints(text) {
  const hints = [], seen = new Set();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.split('#')[0].trim();
    if (!line || line === '[functions]') continue;
    const m = /^"(0x[0-9A-F]{8})"\s*=\s*\{\s*size\s*=\s*(0x[0-9A-F]+)\s*\}$/.exec(line);
    if (!m || seen.has(Number(m[1]))) throw new Error('Invalid or duplicate manual hint.');
    seen.add(Number(m[1])); hints.push({ address: Number(m[1]), size: Number(m[2]) });
  }
  if (!hints.length) throw new Error('No manual hints supplied.');
  return hints;
}

function checkBodies(image, metadata, registered, hints) {
  const info = inspectMetadata(image, metadata);
  if (!info.pdataSize || info.invalidPdata || !info.pdata.length || !(registered instanceof Set)) {
    throw new Error('Valid exception metadata and actual registrations are required.');
  }
  const ranges = [];
  return hints.map(({ address: start, size }) => {
    const end = start + size, section = info.codeSection(start);
    if (!Number.isInteger(start) || start % 4 || !Number.isInteger(size) ||
        size < 4 || size > 4096 || size % 4 || !section ||
        end > section.address + section.size || !registered.has(start)) {
      throw new Error('Manual extent is not a bounded actual executable entry.');
    }
    if (info.pdata.some(p => p.start < end && p.end > start) ||
        [...registered].some(p => p > start && p < end) ||
        ranges.some(r => r.start < end && r.end > start)) {
      throw new Error('Manual extent overlaps independent function evidence.');
    }
    ranges.push({ start, end });
    const word = pc => image.readUInt32BE(pc - info.base);
    const previous = start > section.address ? word(start - 4) : 0;
    if (![0x4E800020, 0x4E800420].includes(previous) &&
        !((previous >>> 26) === 18 && !(previous & 3))) {
      throw new Error('Manual entry has no preceding terminal boundary.');
    }
    const visited = new Set(), pending = [start], external = new Set();
    let indirectExits = 0, conditionalReturns = 0;
    const enqueue = pc => {
      if (pc < start || pc >= end || pc % 4) throw new Error('Manual body falls through its declared boundary.');
      if (!visited.has(pc)) pending.push(pc);
    };
    const branch = target => {
      if (target >= start && target < end) enqueue(target);
      else if (target % 4 || !info.codeSection(target) || info.inPdataInterior(target) || !registered.has(target)) {
        throw new Error('Manual branch leaves the extent without an actual registered destination.');
      } else external.add(target);
    };
    while (pending.length) {
      const pc = pending.pop();
      if (visited.has(pc)) continue;
      visited.add(pc);
      const instruction = word(pc), op = instruction >>> 26;
      if (!instruction) throw new Error('Manual body reaches zero padding.');
      if (op === 18 || op === 16) {
        if (instruction & 2) throw new Error('Absolute manual branches are not supported.');
        const linked = Boolean(instruction & 1);
        if (op === 16 && linked) throw new Error('Linked conditional manual branches are not supported.');
        const displacement = op === 18 ? ((instruction << 6) >> 6) & ~3 : (instruction << 16) >> 16 & ~3;
        branch((pc + displacement) >>> 0);
        if (linked || (op === 16 && ((instruction >>> 21) & 31) !== 20)) enqueue(pc + 4);
        continue;
      }
      if (op === 19 && [16, 528].includes((instruction >>> 1) & 1023)) {
        if (instruction & 1) throw new Error('Linked register manual branches are not supported.');
        indirectExits++;
        if (((instruction >>> 21) & 31) !== 20) { conditionalReturns++; enqueue(pc + 4); }
        continue;
      }
      if (op === 17) throw new Error('System-call manual bodies are not supported.');
      enqueue(pc + 4);
    }
    if (visited.size !== size / 4) throw new Error('Manual extent includes unreachable trailing or embedded words.');
    return { address: hex(start), size, reachable_instructions: visited.size,
      indirect_exits: indirectExits, conditional_returns: conditionalReturns,
      registered_external_destinations: [...external].sort((a, b) => a - b).map(hex) };
  });
}

function main(args) {
  if (args.length) throw new Error('Usage: node config/check-manual-functions.cjs');
  const root = path.resolve(__dirname, '..');
  const image = fs.readFileSync(path.join(root, 'out/inspect-default-001/loaded-image.bin'));
  const source = fs.readFileSync(path.join(root, 'game/extracted/default.xex'));
  const inventory = JSON.parse(fs.readFileSync(path.join(root, 'config/table-evidence.json'), 'utf8'));
  if (sha256(image) !== inventory.loaded_image_sha256 || sha256(source) !== inventory.source_xex_sha256 ||
      source.length !== inventory.source_xex_size) throw new Error('Manual review input fingerprint mismatch.');
  const metadata = JSON.parse(fs.readFileSync(path.join(root, 'out/inspect-default-001/metadata.json'), 'utf8'));
  if (metadata.source_size !== source.length) throw new Error('Manual review metadata source-size mismatch.');
  const registered = parseRegistrations(fs.readFileSync(path.join(root, 'generated/default/blitz360_register.cpp'), 'utf8'));
  const hints = parseHints(fs.readFileSync(path.join(root, 'config/manual-functions.toml'), 'utf8'));
  const result = checkBodies(image, metadata, registered, hints);
  console.log(`Manual extent check passed: ${result.length} original bodies; all declared instructions reachable; no truncated fallthrough or unregistered external branch.`);
}
module.exports = { parseHints, checkBodies };
if (require.main === module) {
  try { main(process.argv.slice(2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
