'use strict';

// Offline callback candidates only. Never edits a manifest or source game data.
const fs = require('node:fs');
const path = require('node:path');

const EXECUTE = 0x20000000;
const READ = 0x40000000;
const WRITE = 0x80000000;
const DISCARDABLE = 0x02000000;
const INITIALIZED_DATA = 0x00000040;
const hex = value => `0x${value.toString(16).toUpperCase().padStart(8, '0')}`;

function uint32(value, name) {
  if (typeof value === 'string' && !/^(?:0[xX][0-9a-fA-F]+|\d+)$/.test(value)) {
    throw new Error(`${name} is not an unsigned integer`);
  }
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0 || number > 0xFFFFFFFF) {
    throw new Error(`${name} is outside the unsigned 32-bit range`);
  }
  return number;
}

function parseRegistrations(source) {
  // Declarations are not proof of registration. Read actual calls/mappings.
  const clean = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  const result = new Set();
  for (const match of clean.matchAll(/\bSetFunction\s*\(\s*(0[xX][0-9a-fA-F]+|\d+)\s*,/g)) {
    const address = uint32(match[1], 'registration address');
    if (address) result.add(address);
  }
  for (const mapping of clean.matchAll(/\bPPCFuncMapping\s+PPCFuncMappings\s*\[\s*\]\s*=\s*\{([\s\S]*?)\};/g)) {
    for (const entry of mapping[1].matchAll(/\{\s*(0[xX][0-9a-fA-F]+|\d+)\s*,\s*&?[A-Za-z_]\w*\s*\}/g)) {
      const address = uint32(entry[1], 'mapping address');
      if (address) result.add(address);
    }
  }
  return result;
}

function inspectMetadata(image, metadata) {
  if (metadata.schema_version !== 1) throw new Error('Unsupported inspection metadata schema');
  const base = uint32(metadata.image_base, 'image base');
  const size = uint32(metadata.image_size, 'image size');
  if (!base || !size || size !== image.length || base + size > 0x100000000) {
    throw new Error('Metadata image range does not match the dump');
  }
  if (!Array.isArray(metadata.sections)) throw new Error('Metadata has no sections');
  const sections = metadata.sections.map(section => {
    const rva = uint32(section.rva, 'section RVA');
    const address = uint32(section.address, 'section address');
    const declaredSize = uint32(section.virtual_size, 'section virtual size');
    const mappedSize = uint32(section.mapped_size ?? declaredSize, 'section mapped size');
    const flags = uint32(section.characteristics, 'section characteristics');
    const unmappedDiscardable = mappedSize === 0 && rva >= size && declaredSize > 0 &&
      (flags & DISCARDABLE) && !(flags & EXECUTE) && section.truncated_to_loaded_image === true;
    if (address !== base + rva || mappedSize > declaredSize ||
        (rva + mappedSize > size && !unmappedDiscardable)) {
      throw new Error(`Section ${section.name} has invalid mapped bounds`);
    }
    if (mappedSize !== declaredSize &&
        (!(flags & DISCARDABLE) || (flags & EXECUTE) || !section.truncated_to_loaded_image)) {
      throw new Error(`Section ${section.name} has an unsafe truncated extent`);
    }
    if (typeof section.name !== 'string') throw new Error('Invalid section name');
    return { name: section.name, address, rva, size: mappedSize, declaredSize, flags };
  });
  const executable = sections.filter(section => section.flags & EXECUTE);
  if (!executable.length) throw new Error('No executable sections in metadata');
  const codeSection = address => executable.find(section =>
    address >= section.address && address + 4 <= section.address + section.size);
  const pdataRva = uint32(metadata.pdata?.rva, 'PDATA RVA');
  const pdataSize = uint32(metadata.pdata?.size, 'PDATA size');
  if (pdataRva + pdataSize > size || pdataSize % 8) {
    throw new Error('Authoritative exception directory has invalid bounds/record size');
  }
  const pdata = [];
  let invalidPdata = 0;
  for (let offset = pdataRva; offset < pdataRva + pdataSize; offset += 8) {
    const start = image.readUInt32BE(offset);
    const packed = image.readUInt32BE(offset + 4);
    const length = Math.max(4, ((packed >>> 8) & 0x3FFFFF) * 4);
    const section = codeSection(start);
    if (start % 4 || !section || start + length > section.address + section.size) {
      invalidPdata++;
      continue;
    }
    pdata.push({ start, end: start + length, length, source: base + offset });
  }
  pdata.sort((a, b) => a.start - b.start || a.end - b.end);
  const starts = new Set(pdata.map(entry => entry.start));
  const prefixEnds = [];
  let maximum = 0;
  for (const entry of pdata) {
    maximum = Math.max(maximum, entry.end);
    prefixEnds.push(maximum);
  }
  function inPdataInterior(address) {
    // Only records starting strictly before the target can make it interior.
    let left = 0, right = pdata.length;
    while (left < right) {
      const middle = (left + right) >>> 1;
      if (pdata[middle].start < address) left = middle + 1;
      else right = middle;
    }
    return left > 0 && prefixEnds[left - 1] > address;
  }
  return { base, size, sections, executable, codeSection, pdata, starts,
    pdataRva, pdataSize, invalidPdata, inPdataInterior };
}

function audit(image, metadata, registrations, options = {}) {
  const info = inspectMetadata(image, metadata);
  const registered = registrations ?? new Set();
  const registeredInCode = [...registered].filter(address => info.codeSection(address)).length;
  if (!options.pdataOnly && (!registered.size || !registeredInCode)) {
    throw new Error('No matching actual registrations; provide generated _register.cpp/_init.cpp or use --pdata-only');
  }
  const warnings = [];
  if (!info.pdataSize) warnings.push('No PDATA directory: interior-function filtering is unavailable');
  if (info.invalidPdata) warnings.push(`${info.invalidPdata} invalid PDATA entries: hints suppressed`);
  const report = {
    image_base: hex(info.base), image_size: info.size,
    registrations: registered.size, registrations_in_code: registeredInCode,
    pdata_records: info.pdataSize / 8, pdata_valid_records: info.pdata.length,
    pdata_invalid_records: info.invalidPdata,
    mode: options.pdataOnly ? 'pdata-inspection-only' : 'callback-candidate-review',
    warnings, lookups: [], scanned_sections: [], excluded_discardable_sections:
      info.sections.filter(section => section.flags & DISCARDABLE).map(section => section.name),
    unregistered_data_targets: 0, rejected_targets: {}, candidates: [], hints: [],
    note: 'Heuristic candidates are not verified calls. Review before adding title-specific hints.'
  };
  for (const value of options.lookups ?? []) {
    const address = uint32(value, 'lookup address');
    report.lookups.push({ address: hex(address), code_section: info.codeSection(address)?.name ?? null,
      registered: options.pdataOnly ? null : registered.has(address),
      pdata_start: info.starts.has(address), pdata_interior: info.inPdataInterior(address),
      containing_pdata: info.pdata.filter(entry => address >= entry.start && address < entry.end)
        .map(entry => ({ start: hex(entry.start), end: hex(entry.end), size: entry.length })),
      words: [-8, -4, 0, 4, 8, 12].map(delta => address + delta)
        .filter(location => info.codeSection(location))
        .map(location => ({ address: hex(location), value: hex(image.readUInt32BE(location - info.base)) }))
    });
  }
  if (options.pdataOnly) return report;

  const sources = info.sections.filter(section => !(section.flags & (EXECUTE | DISCARDABLE)) &&
    (section.flags & READ) && (section.flags & INITIALIZED_DATA) &&
    (options.allData || !(section.flags & WRITE)) &&
    !['.pdata', '.xdata', '.edata', '.idata'].includes(section.name.toLowerCase()));
  report.scanned_sections = sources.map(section => section.name);
  const targets = new Map();
  for (const section of sources) {
    const end = section.rva + section.size;
    for (let offset = Math.ceil(section.rva / 4) * 4; offset + 4 <= end; offset += 4) {
      if (offset >= info.pdataRva && offset < info.pdataRva + info.pdataSize) continue;
      const address = image.readUInt32BE(offset);
      if (address % 4 || !info.codeSection(address) || registered.has(address)) continue;
      let target = targets.get(address);
      if (!target) targets.set(address, target = { references: [], count: 0, registeredNeighbor: false });
      target.count++;
      if (target.references.length < 16) target.references.push(info.base + offset);
      for (const delta of [-4, 4]) {
        const neighborOffset = offset + delta;
        if (neighborOffset < section.rva || neighborOffset + 4 > end) continue;
        const neighbor = image.readUInt32BE(neighborOffset);
        if (registered.has(neighbor) && info.codeSection(neighbor)) target.registeredNeighbor = true;
      }
    }
  }
  report.unregistered_data_targets = targets.size;
  const plausibleOpcodes = new Set([4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15,
    18, 19, 20, 21, 23, 24, 25, 26, 27, 28, 29, 31,
    32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47,
    48, 49, 50, 51, 52, 53, 54, 55, 58, 59, 62, 63]);
  const reject = reason => { report.rejected_targets[reason] = (report.rejected_targets[reason] ?? 0) + 1; };
  for (const [address, evidence] of [...targets].sort((a, b) => a[0] - b[0])) {
    if (info.inPdataInterior(address)) { reject('pdata-interior'); continue; }
    const word = image.readUInt32BE(address - info.base);
    if (!word || word === 0xFFFFFFFF || info.codeSection(word) || !plausibleOpcodes.has(word >>> 26)) {
      reject('implausible-first-instruction-or-text-pointer'); continue;
    }
    const section = info.codeSection(address);
    let boundary = address === section.address;
    if (address >= section.address + 4) {
      const previous = image.readUInt32BE(address - info.base - 4);
      boundary = previous === 0 || previous === 0x4E800020 || previous === 0x4E800420 ||
        ((previous & 0xFC000003) >>> 0) === 0x48000000;
    }
    const pdataStart = info.starts.has(address);
    if (!pdataStart && !(boundary && evidence.registeredNeighbor)) {
      reject('insufficient-start-and-table-evidence'); continue;
    }
    const candidate = { address: hex(address), pdata_start: pdataStart,
      instruction_boundary: boundary, adjacent_registered_pointer: evidence.registeredNeighbor,
      reference_count: evidence.count, references: evidence.references.map(hex),
      confidence: pdataStart ? 'pdata-known-start-missing-registration' : 'table-and-boundary-review' };
    report.candidates.push(candidate);
    if (!info.invalidPdata) report.hints.push(hex(address));
  }
  return report;
}

function readRegistrations(inputs) {
  const files = [];
  for (const input of inputs) {
    const absolute = path.resolve(input);
    if (fs.statSync(absolute).isDirectory()) {
      files.push(...fs.readdirSync(absolute).filter(name => /_(?:register\.cpp|init\.(?:cpp|h))$/i.test(name))
        .map(name => path.join(absolute, name)));
    } else files.push(absolute);
  }
  const registrations = new Set();
  for (const file of files) {
    for (const address of parseRegistrations(fs.readFileSync(file, 'utf8'))) registrations.add(address);
  }
  return { registrations, files };
}

function writeNewReport(file, report) {
  const project = fs.realpathSync(path.resolve(__dirname, '..'));
  const out = fs.realpathSync(path.join(project, 'out'));
  const requested = path.resolve(file);
  const parent = fs.realpathSync(path.dirname(requested));
  const relative = path.relative(out, parent);
  const projectRelative = path.relative(project, out);
  if (relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative) ||
      projectRelative === '..' || projectRelative.startsWith('..' + path.sep) || path.isAbsolute(projectRelative)) {
    throw new Error('Report must be inside this project\'s ignored out/');
  }
  fs.writeFileSync(path.join(parent, path.basename(requested)), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
}

function main(argv) {
  const options = { registers: [], lookups: [] };
  for (let index = 0; index < argv.length; index++) {
    const flag = argv[index];
    if (flag === '--help') {
      console.log('Usage: node audit-callbacks.cjs --image FILE --metadata FILE [--register FILE_OR_DIRECTORY ...] [--pdata-only] [--lookup ADDRESS ...] [--all-data] [--hints] [--report NEW_OUT_FILE]');
      return;
    }
    if (flag === '--pdata-only') options.pdataOnly = true;
    else if (flag === '--all-data') options.allData = true;
    else if (flag === '--hints') options.hintsOnly = true;
    else {
      if (!['--image', '--metadata', '--register', '--lookup', '--report'].includes(flag) || !argv[index + 1]) {
        throw new Error(`Unknown/missing option: ${flag}`);
      }
      const value = argv[++index];
      if (flag === '--register') options.registers.push(value);
      else if (flag === '--lookup') options.lookups.push(value);
      else options[flag.slice(2)] = value;
    }
  }
  if (!options.image || !options.metadata) throw new Error('--image and --metadata are required');
  const loaded = readRegistrations(options.registers);
  const report = audit(fs.readFileSync(options.image), JSON.parse(fs.readFileSync(options.metadata, 'utf8')),
    loaded.registrations, options);
  report.registration_files = loaded.files;
  if (options.report) writeNewReport(options.report, report);
  console.log(JSON.stringify(options.hintsOnly ? report.hints : report, null, 2));
}

if (require.main === module) {
  try { main(process.argv.slice(2)); }
  catch (error) { console.error(`Audit failed: ${error.message}`); process.exitCode = 1; }
}

module.exports = { audit, inspectMetadata, parseRegistrations };
