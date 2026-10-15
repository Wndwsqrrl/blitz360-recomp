'use strict';

// Read-only checks for the current single-executable generation layout.
const fs = require('node:fs');
const path = require('node:path');

const DISPLAY_ROOT = 'generated/default';
const REQUIRED_FILES = [
  'blitz360_init.h', 'blitz360_init.cpp', 'blitz360_register.cpp',
  'blitz360_pch.h', 'blitz360_funcs.h'
];
const SOURCE_NAME = /^blitz360_recomp\.(0|[1-9][0-9]*)\.cpp$/;
// Preserve positions while removing C++ comments and string/character literals.
// Raw-string delimiters are bounded by the C++ grammar.
const NON_CODE = /(?:u8|[uUL])?R"([^\s()\\]{0,16})\([\s\S]*?\)\1"|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\/\/(?:\\\r?\n|[^\r\n])*|\/\*[\s\S]*?\*\//g;
const NUMBER = '(0[xX][0-9a-fA-F]+|[0-9]+)[uUlL]*';
const SYMBOL = '([A-Za-z_][A-Za-z_0-9]*)';

function lineReader(text) {
  let starts;
  return offset => {
    if (!starts) {
      starts = [0];
      for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) starts.push(i + 1);
    }
    let lower = 0;
    let upper = starts.length;
    while (lower < upper) {
      const middle = (lower + upper) >>> 1;
      if (starts[middle] <= offset) lower = middle + 1;
      else upper = middle;
    }
    return lower;
  };
}

function diagnostic(file, line, reason) {
  return { file: `${DISPLAY_ROOT}/${file}`, line, reason };
}

function scanGeneratedText(file, text) {
  const diagnostics = [];
  if (typeof text !== 'string' || text.trim().length === 0) {
    return { code: '', diagnostics: [diagnostic(file, 1, 'missing or empty generated file')] };
  }
  if (text.includes('\0')) diagnostics.push(diagnostic(file, 1, 'generated file contains binary data'));
  const getLine = lineReader(text);
  const withoutLiterals = text.replace(NON_CODE, (match, _delimiter, offset) => {
    if (/^\/\/\s*(?:ERROR|FATAL)\s*:/.test(match)) {
      diagnostics.push(diagnostic(file, getLine(offset), 'generated error marker'));
    }
    return match.replace(/[^\r\n]/g, ' ');
  });
  // A normal generated header defines these macros. Definitions, including
  // continued bodies, are not executable invocations or function definitions.
  const code = withoutLiterals.replace(/^[\t ]*#[\t ]*define\b(?:\\\r?\n|[^\r\n])*/gm,
    match => match.replace(/[^\r\n]/g, ' '));
  for (const match of code.matchAll(/\b(REX_UNIMPLEMENTED|REX_FATAL)\s*\(/g)) {
    const reason = match[1] === 'REX_UNIMPLEMENTED' ?
      'generated unimplemented invocation' : 'generated fatal invocation';
    diagnostics.push(diagnostic(file, getLine(match.index), reason));
  }
  return { code, diagnostics };
}

function braceBody(code, expression) {
  const match = expression.exec(code);
  if (!match) return null;
  const start = code.indexOf('{', match.index);
  let depth = 1;
  for (let end = start + 1; end < code.length; end++) {
    if (code[end] === '{') depth++;
    else if (code[end] === '}' && --depth === 0) {
      return { text: code.slice(start + 1, end), offset: start + 1 };
    }
  }
  return null;
}

function parseEntries(file, code, body, expression, diagnostics, allowTerminator) {
  const entries = new Map();
  let terminator = false;
  if (!body) return { entries, terminator };
  const getLine = lineReader(code);
  for (const match of body.text.matchAll(expression)) {
    const offset = body.offset + match.index;
    const address = Number(match[1]);
    const symbol = match[2];
    if (allowTerminator && address === 0 && symbol === 'nullptr') {
      if (terminator || !/^[\s,]*$/.test(body.text.slice(match.index + match[0].length))) {
        diagnostics.push(diagnostic(file, getLine(offset), 'mapping terminator must occur once at the end'));
      }
      terminator = true;
      continue;
    }
    if (!Number.isSafeInteger(address) || address <= 0 || address > 0xFFFFFFFF || symbol === 'nullptr') {
      diagnostics.push(diagnostic(file, getLine(offset), 'invalid registration entry'));
      continue;
    }
    if (entries.has(address)) {
      diagnostics.push(diagnostic(file, getLine(offset), 'duplicate registration address'));
    } else entries.set(address, { symbol, offset });
  }
  return { entries, terminator };
}

// Supplying names and a reader keeps the validation core testable entirely in memory.
function validateGeneratedFiles(fileNames, readText) {
  const names = [...fileNames].sort();
  const diagnostics = [];
  const sourceNames = names.filter(name => SOURCE_NAME.test(name));
  const required = new Set(REQUIRED_FILES);
  const inspected = new Map();
  for (const name of REQUIRED_FILES) {
    if (!names.includes(name)) diagnostics.push(diagnostic(name, 1, 'required generated file missing'));
  }
  if (!sourceNames.length) diagnostics.push({ file: DISPLAY_ROOT, line: 1, reason: 'no generated source files' });
  const partNumbers = sourceNames.map(name => Number(SOURCE_NAME.exec(name)[1])).sort((a, b) => a - b);
  if (partNumbers.some((number, index) => !Number.isSafeInteger(number) || number !== index)) {
    diagnostics.push({ file: DISPLAY_ROOT, line: 1, reason: 'generated source parts are not contiguous from zero' });
  }
  for (const name of names) {
    if (/^blitz360_recomp\..*\.cpp$/.test(name) && !SOURCE_NAME.test(name)) {
      diagnostics.push(diagnostic(name, 1, 'unsupported generated source name'));
    }
    if (!required.has(name) && !SOURCE_NAME.test(name)) continue;
    let text;
    try { text = readText(name); } catch {
      diagnostics.push(diagnostic(name, 1, 'generated file could not be read'));
      continue;
    }
    const scan = scanGeneratedText(name, text);
    diagnostics.push(...scan.diagnostics);
    if (required.has(name)) inspected.set(name, scan.code);
    if (SOURCE_NAME.test(name) && !/\bDEFINE_REX_FUNC\s*\(\s*[A-Za-z_][A-Za-z_0-9]*\s*\)\s*\{/.test(scan.code)) {
      diagnostics.push(diagnostic(name, 1, 'generated source has no function body'));
    }
  }

  const initName = 'blitz360_init.cpp';
  const registerName = 'blitz360_register.cpp';
  const initCode = inspected.get(initName) || '';
  const registerCode = inspected.get(registerName) || '';
  const image = braceBody(initCode, /\bPPCImageInfo\s+PPCImageConfig\s*=\s*\{/);
  if (!image || !/\.func_mappings\s*=\s*PPCFuncMappings\b/.test(image.text)) {
    diagnostics.push(diagnostic(initName, 1, 'image configuration has no function mappings hookup'));
  }
  const mappingsBody = braceBody(initCode, /\bPPCFuncMapping\s+PPCFuncMappings\s*\[\s*\]\s*=\s*\{/);
  const mappings = parseEntries(initName, initCode, mappingsBody,
    new RegExp('\\{\\s*' + NUMBER + '\\s*,\\s*' + SYMBOL + '\\s*\\}', 'g'), diagnostics, true);
  if (!mappings.entries.size || !mappings.terminator) {
    diagnostics.push(diagnostic(initName, 1, 'function mappings missing, empty, or unterminated'));
  }
  const registrationsBody = braceBody(registerCode,
    /\bvoid\s+blitz360_RegisterFunctions\s*\([^{};]*\)\s*\{/);
  const registrations = parseEntries(registerName, registerCode, registrationsBody,
    new RegExp('\\bregistrar\\s*->\\s*SetFunction\\s*\\(\\s*' + NUMBER + '\\s*,\\s*' + SYMBOL + '\\s*\\)', 'g'),
    diagnostics, false);
  if (!registrations.entries.size) {
    diagnostics.push(diagnostic(registerName, 1, 'function registrations missing or empty'));
  }
  if (mappings.entries.size && registrations.entries.size) {
    const initLine = lineReader(initCode);
    const registerLine = lineReader(registerCode);
    for (const [address, entry] of mappings.entries) {
      if (registrations.entries.get(address)?.symbol !== entry.symbol) {
        diagnostics.push(diagnostic(initName, initLine(entry.offset), 'mapping has no matching registration'));
      }
    }
    for (const [address, entry] of registrations.entries) {
      if (mappings.entries.get(address)?.symbol !== entry.symbol) {
        diagnostics.push(diagnostic(registerName, registerLine(entry.offset), 'registration has no matching mapping'));
      }
    }
  }
  diagnostics.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.reason.localeCompare(b.reason));
  return { ok: diagnostics.length === 0, sourceCount: sourceNames.length,
    registrationCount: registrations.entries.size, diagnostics };
}

function sameFile(a, b) {
  return a.dev === b.dev && a.ino === b.ino && a.size === b.size &&
    a.mtimeNs === b.mtimeNs && a.ctimeNs === b.ctimeNs;
}

function inspectGeneratedDirectory(directory = path.resolve(__dirname, '..', 'generated', 'default')) {
  const snapshots = new Map();
  let names;
  try {
    if (!fs.lstatSync(directory).isDirectory()) throw new Error('not a directory');
    names = fs.readdirSync(directory).sort();
  } catch {
    return { ok: false, sourceCount: 0, registrationCount: 0,
      diagnostics: [{ file: DISPLAY_ROOT, line: 1, reason: 'generated directory missing or unreadable' }] };
  }
  const selected = names.filter(name => REQUIRED_FILES.includes(name) || /^blitz360_recomp\..*\.cpp$/.test(name));
  const result = validateGeneratedFiles(selected, name => {
    const location = path.join(directory, name);
    const before = fs.lstatSync(location, { bigint: true });
    if (!before.isFile()) throw new Error('not a regular file');
    snapshots.set(name, before);
    const text = fs.readFileSync(location, 'utf8');
    if (!sameFile(before, fs.lstatSync(location, { bigint: true }))) throw new Error('changed file');
    return text;
  });
  for (const [name, before] of snapshots) {
    try {
      if (sameFile(before, fs.lstatSync(path.join(directory, name), { bigint: true }))) continue;
    } catch { /* A disappearing output is incomplete generation. */ }
    result.diagnostics.push(diagnostic(name, 1, 'generated file changed during validation'));
  }
  try {
    const after = fs.readdirSync(directory).filter(name => REQUIRED_FILES.includes(name) || /^blitz360_recomp\..*\.cpp$/.test(name)).sort();
    if (JSON.stringify(selected) !== JSON.stringify(after)) {
      result.diagnostics.push({ file: DISPLAY_ROOT, line: 1, reason: 'generated file list changed during validation' });
    }
  } catch {
    result.diagnostics.push({ file: DISPLAY_ROOT, line: 1, reason: 'generated directory changed during validation' });
  }
  result.ok = result.diagnostics.length === 0;
  return result;
}

function formatDiagnostics(result) {
  const messages = result.diagnostics.slice(0, 100).map(item => `${item.file}:${item.line}: ${item.reason}`);
  if (result.diagnostics.length > 100) messages.push(`${DISPLAY_ROOT}:1: additional failure locations omitted`);
  return messages;
}

function main(args) {
  if (args.length > 1 || args.some(arg => arg.startsWith('--'))) {
    console.error('Usage: node config/check-generated.cjs [generated-directory]');
    return 2;
  }
  const result = inspectGeneratedDirectory(args.length ? path.resolve(args[0]) : undefined);
  if (!result.ok) {
    for (const message of formatDiagnostics(result)) console.error(message);
    return 1;
  }
  console.log(`Generated-code check passed: ${result.sourceCount} source files, ${result.registrationCount} registrations.`);
  return 0;
}

module.exports = { scanGeneratedText, validateGeneratedFiles, inspectGeneratedDirectory, formatDiagnostics, main };
if (require.main === module) process.exitCode = main(process.argv.slice(2));
