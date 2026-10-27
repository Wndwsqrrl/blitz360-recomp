'use strict';

// Explicit original bodies only. Proposals never become reference neighbors.
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const { inspectMetadata, parseRegistrations } = require('./audit-callbacks.cjs');
const { checkBodies } = require('./check-manual-functions.cjs');
const { selectCallbacks, renderCallbacks } = require('./fast-callbacks.cjs');
const { sha256, validateInventory } = require('./validate-table-evidence.cjs');
const { inspectGeneratedDirectory, scanGeneratedText, formatDiagnostics } = require('./check-generated.cjs');
const hex = n => `0x${n.toString(16).toUpperCase().padStart(8, '0')}`;

function address(value) {
  if (typeof value !== 'string' || !/^0x[0-9A-F]{8}$/.test(value) || Number(value) % 4)
    throw new Error('Expected a canonical aligned address.');
  return Number(value);
}
function exactKeys(object, keys) {
  return object && typeof object === 'object' && !Array.isArray(object) &&
    Object.keys(object).length === keys.length && keys.every(k => Object.hasOwn(object, k));
}

function selectBodies(image, metadata, registered, selection, runtimeLogs = new Map(), source) {
  if (!exactKeys(selection, ['schema_version', 'callbacks']) || selection.schema_version !== 1 ||
      !Array.isArray(selection.callbacks)) throw new Error('Invalid focused selection.');
  const info = inspectMetadata(image, metadata), seen = new Set();
  const word = p => image.readUInt32BE(p - info.base);
  const hints = selection.callbacks.map(callback => {
    const pointerProof = exactKeys(callback, ['address', 'size', 'body_sha256', 'slot']);
    const runtimeProof = exactKeys(callback, ['address', 'size', 'body_sha256', 'runtime']);
    const tableProof = exactKeys(callback, ['address', 'size', 'body_sha256', 'table']);
    if (!pointerProof && !runtimeProof && !tableProof)
      throw new Error('Invalid focused body fields.');
    const start = address(callback.address), size = callback.size;
    if (seen.has(start) || registered.has(start)) throw new Error('Duplicate or already registered focused body.');
    seen.add(start);
    if (!Number.isInteger(size) || size < 4 || size > 4096 || size % 4 ||
        !info.codeSection(start) || start + size > info.codeSection(start).address + info.codeSection(start).size)
      throw new Error('Unbounded focused extent.');
    if (pointerProof) {
      const slot = address(callback.slot);
      const ro = info.sections.find(s => slot >= s.address + 4 && slot + 8 <= s.address + s.size &&
        (s.flags & 0x40000000) && !(s.flags & 0xA2000000));
      if (!ro || word(slot) !== start || ![word(slot - 4), word(slot + 4)].every(p =>
        registered.has(p) && info.codeSection(p) && !info.inPdataInterior(p)))
        throw new Error('Focused entry lacks two immediate actual read-only reference neighbors.');
    } else if (tableProof) {
      const proof = callback.table;
      if (!exactKeys(proof, ['slot', 'definition']) || !exactKeys(proof.definition,
          ['id', 'start', 'end', 'slot_count', 'constructors', 'end_boundary', 'reviewed_leaves', 'unreviewed_leaves']) ||
          !Array.isArray(proof.definition.reviewed_leaves) || proof.definition.reviewed_leaves.length ||
          !exactKeys(source, ['sha256', 'size']))
        throw new Error('Focused table proof requires entry-only evidence and the verified source fingerprint.');
      const slot = address(proof.slot), definition = proof.definition;
      // Reuse the complete constructor/storage/boundary/ledger validator.
      // The ledger proves entries only; none of its bodies are accepted here.
      const report = validateInventory(image, metadata, registered, {
        schema_version: 1, source_xex_sha256: source.sha256, source_xex_size: source.size,
        loaded_image_sha256: sha256(image), pointer_only: false, tables: [definition]
      }, source);
      const entry = report.tables[0].unreviewed.find(entry => Number(entry.address) === start);
      if (slot < Number(definition.start) || slot >= Number(definition.end) || word(slot) !== start ||
          !entry || !entry.slots.includes(hex(slot)))
        throw new Error('Focused target is not the declared original constructed-table entry.');
    } else {
      const proof = callback.runtime;
      if (!exactKeys(proof, ['log', 'log_sha256', 'caller', 'lr']) ||
          typeof proof.log !== 'string' || !/^blitz360_\d{3,6}\.log$/.test(proof.log) ||
          typeof proof.log_sha256 !== 'string' || !/^[0-9A-F]{64}$/.test(proof.log_sha256))
        throw new Error('Invalid focused runtime evidence.');
      const log = runtimeLogs.get(proof.log), caller = address(proof.caller), lr = address(proof.lr);
      const owner = info.pdata.find(p => p.start === caller && p.start <= lr - 4 && p.end > lr - 4);
      const call = info.codeSection(lr - 4) ? word(lr - 4) : 0;
      const directTarget = (lr - 4 + (((call << 6) >> 6) & ~3)) >>> 0;
      // A chain of unlinked original tails preserves the initial BL's LR.
      // The fatal target is runtime evidence, not an inferred direct BL target.
      const directCall = (call >>> 26) === 18 && (call & 3) === 1 &&
        registered.has(directTarget) && info.codeSection(directTarget) && !info.inPdataInterior(directTarget);
      if (typeof log !== 'string' || sha256(Buffer.from(log)) !== proof.log_sha256 ||
          !registered.has(caller) || !owner || (call !== 0x4E800421 && !directCall))
        throw new Error('Focused runtime evidence lacks its fingerprinted actual caller and original call.');
      const failures = [...log.matchAll(/\[FATAL\] Call to invalid or unregistered function at guest address (0x[0-9A-F]{8}) \(LR=([0-9A-F]{8}), CTR=([0-9A-F]{8}),/g)];
      if (failures.length !== 1 || Number(failures[0][1]) !== start ||
          Number(`0x${failures[0][2]}`) !== lr || Number(`0x${failures[0][3]}`) !== start)
        throw new Error('Focused runtime target, link register or CTR differs.');
    }
    if (typeof callback.body_sha256 !== 'string' || !/^[0-9A-F]{64}$/.test(callback.body_sha256) ||
        sha256(image.subarray(start - info.base, start - info.base + size)) !== callback.body_sha256)
      throw new Error('Focused original-body fingerprint differs.');
    return { address: start, size };
  });
  if (!hints.length) return [];
  // Every selected entry has already passed its own independent normal-neighbor
  // or runtime proof. An adjacent proven entry can bound the preceding extent;
  // it is never used as a reference neighbor or external dispatch destination.
  for (const { address: start, size } of hints) {
    let next = start + size;
    if (info.codeSection(next) && word(next) === 0) next += 4;
    const runtimeEntry = selection.callbacks.find(c => Number(c.address) === start)?.runtime;
    const last = word(start + size - 4);
    const closedRuntimeExit = Boolean(runtimeEntry) && ([0x4E800020, 0x4E800420].includes(last) ||
      ((last >>> 26) === 18 && !(last & 3)));
    // A recorded live function entry may close at an original unconditional
    // terminal even if the next independent function is not registered yet.
    // The complete CFG below must still close every path; conditional returns
    // and unresolved external continuations never qualify for this exception.
    if ((!registered.has(next) && !seen.has(next) && !closedRuntimeExit) ||
        !info.codeSection(next) || info.inPdataInterior(next))
      throw new Error('Focused body lacks an independent actual or separately proven following entry.');
  }
  // Only entry identities are supplied here after independent reference proof.
  // External dispatch destinations must remain actual normal registrations.
  const checks = checkBodies(image, metadata, new Set([...registered, ...seen]), hints);
  for (const check of checks) {
    if (check.registered_external_destinations.some(p => !registered.has(Number(p))))
      throw new Error('Focused external destinations must be actual normal registrations.');
  }
  return hints.map((hint, n) => ({ ...hint, ...checks[n], address: hint.address }));
}

function validateEmission(text, body) {
  const name = `sub_${hex(body.address).slice(2)}`;
  const normalized = text.replace(/\r/g, '').trim();
  const scan = scanGeneratedText('generated/focused/focused_callbacks.inc', normalized);
  if (scan.diagnostics.length || !normalized.startsWith(`DEFINE_REX_FUNC(${name}) {`) ||
      (normalized.match(/DEFINE_REX_FUNC\(/g) ?? []).length !== 1 ||
      /\bSTUB\s*:|\bUNIMPLEMENTED\b|^\s*#|^\s*\/\/\s*\.(?:long|word)\b/m.test(normalized) || !normalized.endsWith('}') ||
      (normalized.match(/^\s*\/\/ /gm) ?? []).length !== body.size / 4)
    throw new Error('Focused emission is incomplete or does not cover the exact original extent.');
  return normalized + '\n';
}

function renderBodies(bodies, outputs, small = []) {
  if (bodies.length !== outputs.length) throw new Error('Focused output count differs.');
  const identities = new Set(bodies.map(body => body.address));
  if (identities.size !== bodies.length) throw new Error('Duplicate focused mapping.');
  for (const callback of small) {
    if (identities.has(callback.address)) throw new Error('Small/focused mapping overlap.');
    identities.add(callback.address);
  }
  const text = bodies.map((body, n) => validateEmission(outputs[n], body));
  if (small.length) {
    const emitted = renderCallbacks(small), boundary = emitted.indexOf('static const PPCFuncMapping kFastCallbackMappings[] = {');
    if (boundary < 0) throw new Error('Small callback emission lacks its mapping boundary.');
    text.push(emitted.slice(0, boundary));
  }
  text.push('static const PPCFuncMapping kFastCallbackMappings[] = {');
  for (const body of bodies) text.push(`  { ${hex(body.address)}, sub_${hex(body.address).slice(2)} },`);
  for (const callback of small) text.push(`  { ${hex(callback.address)}, Blitz360Fast_${hex(callback.address).slice(2)} },`);
  text.push('  { 0, nullptr }', '};', '');
  return text.join('\n');
}

function emitBodies(bodies, emitter, imagePath, imageBase, symbols, run = cp.spawnSync) {
  const prefix = ['--batch', imagePath, hex(Number(imageBase))], batches = [];
  let current = [];
  for (const body of bodies) {
    const dependencies = body.registered_external_destinations.map(p => {
      const name = symbols.get(Number(p));
      if (typeof name !== 'string' || !/^[A-Za-z_]\w*$/.test(name))
        throw new Error('Missing or invalid normal destination symbol.');
      return `${p}=${name}`;
    });
    const spec = `${hex(body.address)}:${hex(body.size)}` +
      (dependencies.length ? `:${dependencies.join(',')}` : '');
    if ([...prefix, spec].join(' ').length > 24000) throw new Error('Focused function arguments exceed the safe bound.');
    if (current.length && (current.length === 64 ||
        [...prefix, ...current.map(x => x.spec), spec].join(' ').length > 24000)) {
      batches.push(current); current = [];
    }
    current.push({ body, spec });
  }
  if (current.length) batches.push(current);
  const outputs = [];
  for (const batch of batches) {
    const result = run(emitter, [...prefix, ...batch.map(x => x.spec)], {
      encoding: 'utf8', timeout: 30000, maxBuffer: 16 * 1024 * 1024, windowsHide: true });
    if (result.error || result.status !== 0 || typeof result.stderr !== 'string' || result.stderr.trim() ||
        typeof result.stdout !== 'string')
      throw new Error(`Focused emitter failed (status ${result.status ?? 'unavailable'}).`);
    const emitted = result.stdout.trim().split(/(?=^DEFINE_REX_FUNC\()/m);
    if (emitted.length !== batch.length) throw new Error('Focused batch output count differs.');
    for (let n = 0; n < batch.length; n++) outputs.push(validateEmission(emitted[n], batch[n].body));
  }
  return outputs;
}

function main(args) {
  if (args.length !== 2 || args[0] !== '--emit')
    throw new Error('Usage: node config/focused-callbacks.cjs --emit FOCUSED_EMITTER_EXE');
  const root = path.resolve(__dirname, '..'), generated = path.join(root, 'generated/default');
  const guard = inspectGeneratedDirectory(generated);
  if (!guard.ok) throw new Error(formatDiagnostics(guard).join('\n'));
  const source = fs.readFileSync(path.join(root, 'game/extracted/default.xex'));
  const imagePath = path.join(root, 'out/inspect-default-001/loaded-image.bin');
  const image = fs.readFileSync(imagePath);
  const metadata = JSON.parse(fs.readFileSync(path.join(root, 'out/inspect-default-001/metadata.json')));
  const inventory = JSON.parse(fs.readFileSync(path.join(root, 'config/table-evidence.json')));
  const selection = JSON.parse(fs.readFileSync(path.join(root, 'config/focused-callbacks.json')));
  const smallSelection = JSON.parse(fs.readFileSync(path.join(root, 'config/fast-callbacks.json')));
  const register = fs.readFileSync(path.join(generated, 'blitz360_register.cpp'), 'utf8');
  const registered = parseRegistrations(register);
  const report = validateInventory(image, metadata, registered, inventory,
    { sha256: sha256(source), size: source.length });
  if (report.unreviewed_count) throw new Error('Explicitly unresolved inventory entries cannot be focused-tested.');
  // The independently checked small emitter must cover every missing reviewed
  // inventory entry. SDK-emitted bodies cannot stand in for that evidence.
  const small = selectCallbacks(image, Number(metadata.image_base), registered, report, smallSelection);
  const runtimeLogs = new Map();
  for (const callback of selection.callbacks ?? []) {
    const name = callback.runtime?.log;
    if (typeof name === 'string' && /^blitz360_\d{3,6}\.log$/.test(name))
      runtimeLogs.set(name, fs.readFileSync(path.join(root, 'out/build/win-amd64-release/logs', name), 'utf8'));
  }
  const bodies = selectBodies(image, metadata, registered, selection, runtimeLogs,
    { sha256: sha256(source), size: source.length });
  const symbols = new Map([...register.matchAll(/SetFunction\(0x([0-9A-F]+),\s*(\w+)\)/g)]
    .map(m => [Number(`0x${m[1]}`), m[2]]));
  const outputs = emitBodies(bodies, path.resolve(args[1]), imagePath, metadata.image_base, symbols);
  const text = renderBodies(bodies, outputs, small), parent = fs.realpathSync(path.join(root, 'generated'));
  const directory = path.join(parent, 'focused');
  if (!fs.existsSync(directory)) fs.mkdirSync(directory);
  if (!fs.lstatSync(directory).isDirectory() || fs.realpathSync(directory) !== directory)
    throw new Error('Focused output must be a regular local generated directory.');
  const output = path.join(directory, 'focused_callbacks.inc');
  if (fs.existsSync(output) && (!fs.lstatSync(output).isFile() || fs.lstatSync(output).isSymbolicLink()))
    throw new Error('Invalid focused output file.');
  if (!fs.existsSync(output) || fs.readFileSync(output, 'utf8') !== text) fs.writeFileSync(output, text);
  console.log(`Focused original-body guard passed: ${bodies.length} SDK bodies plus ${small.length} checked small originals; ` +
    `${guard.registrationCount} normal registrations. Normal regeneration remains required.`);
}
module.exports = { selectBodies, validateEmission, renderBodies, emitBodies };
if (require.main === module) {
  try { main(process.argv.slice(2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
