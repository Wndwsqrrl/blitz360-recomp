'use strict';

// All fixtures are synthetic strings held in memory. No game files are read.
const assert = require('node:assert/strict');
const { scanGeneratedText, validateGeneratedFiles, formatDiagnostics } = require('./check-generated.cjs');

function fixture() {
  return {
    'blitz360_init.h': '#pragma once\n#include "blitz360_pch.h"\n#include "blitz360_funcs.h"\n',
    'blitz360_pch.h': '#pragma once\n',
    'blitz360_funcs.h': 'PPC_FUNC(synthetic_function);\n',
    'blitz360_init.cpp': 'const rex::PPCImageInfo PPCImageConfig = {\n  .func_mappings = PPCFuncMappings,\n};\n' +
      'PPCFuncMapping PPCFuncMappings[] = {\n  { 0x1000, synthetic_function },\n  { 0, nullptr }\n};\n',
    'blitz360_register.cpp': 'void blitz360_RegisterFunctions(rex::runtime::IModuleRegistrar* registrar) {\n' +
      '  registrar->SetFunction(0x1000, synthetic_function);\n}\n',
    'blitz360_recomp.0.cpp': 'DEFINE_REX_FUNC(synthetic_function) {\n  return;\n}\n'
  };
}

function check(files) {
  return validateGeneratedFiles(Object.keys(files), name => files[name]);
}

let count = 0;
function test(name, body) {
  body();
  count++;
  console.log(`PASS ${name}`);
}

function rejects(name, change, reason) {
  test(name, () => {
    const files = fixture();
    change(files);
    const result = check(files);
    assert.equal(result.ok, false);
    assert(result.diagnostics.some(item => item.reason.includes(reason)), reason);
  });
}

test('valid single-executable layout', () => {
  const result = check(fixture());
  assert.equal(result.ok, true);
  assert.equal(result.sourceCount, 1);
  assert.equal(result.registrationCount, 1);
});

test('multiple contiguous source parts', () => {
  const files = fixture();
  files['blitz360_recomp.1.cpp'] = 'DEFINE_REX_FUNC(synthetic_second) { return; }';
  assert.equal(check(files).ok, true);
});

rejects('missing source set', files => { delete files['blitz360_recomp.0.cpp']; }, 'no generated source');
for (const name of ['blitz360_init.h', 'blitz360_init.cpp', 'blitz360_register.cpp', 'blitz360_pch.h', 'blitz360_funcs.h']) {
  rejects(`missing ${name}`, files => { delete files[name]; }, 'required generated file missing');
}
rejects('empty source', files => { files['blitz360_recomp.0.cpp'] = ' \r\n'; }, 'empty generated');
rejects('empty initialization header', files => { files['blitz360_init.h'] = ''; }, 'empty generated');
rejects('source without real function body', files => {
  files['blitz360_recomp.0.cpp'] = '// DEFINE_REX_FUNC(synthetic_function) { return; }\n';
}, 'no function body');
rejects('macro definition is not a real function body', files => {
  files['blitz360_recomp.0.cpp'] = '#define SYNTHETIC_BODY DEFINE_REX_FUNC(synthetic_function) { return; }\n';
}, 'no function body');
rejects('missing source part', files => {
  files['blitz360_recomp.2.cpp'] = files['blitz360_recomp.0.cpp'];
}, 'not contiguous');
rejects('unsupported source name', files => { files['blitz360_recomp.bad.cpp'] = 'return;'; }, 'unsupported');
rejects('generated error marker', files => {
  files['blitz360_recomp.0.cpp'] += '\n  // ERROR: synthetic unresolved site\n';
}, 'error marker');
rejects('generated fatal marker', files => {
  files['blitz360_recomp.0.cpp'] += '\n// FATAL: synthetic unresolved site\n';
}, 'error marker');
rejects('unimplemented invocation', files => {
  files['blitz360_recomp.0.cpp'] += 'REX_UNIMPLEMENTED(0x1000, "synthetic");\n';
}, 'unimplemented invocation');
rejects('multiline unimplemented invocation', files => {
  files['blitz360_recomp.0.cpp'] += 'REX_UNIMPLEMENTED\n /* synthetic gap */ \n(0x1000, "synthetic");';
}, 'unimplemented invocation');
rejects('unresolved branch fatal invocation', files => {
  files['blitz360_recomp.0.cpp'] += 'REX_FATAL("Unresolved branch from synthetic location");\n';
}, 'fatal invocation');
rejects('alternative jump-target fatal invocation', files => {
  files['blitz360_recomp.0.cpp'] += 'REX_FATAL\n("Jump target synthetic unresolved at bctr");\n';
}, 'fatal invocation');
rejects('fatal invocation in registration file', files => {
  files['blitz360_register.cpp'] += 'REX_FATAL("synthetic");';
}, 'fatal invocation');
rejects('unimplemented invocation in initialization file', files => {
  files['blitz360_init.cpp'] += 'REX_UNIMPLEMENTED(0x1000, "synthetic");';
}, 'unimplemented invocation');
rejects('binary source', files => { files['blitz360_recomp.0.cpp'] += '\0'; }, 'binary data');
rejects('missing image hookup', files => {
  files['blitz360_init.cpp'] = files['blitz360_init.cpp'].replace('.func_mappings = PPCFuncMappings,', '');
}, 'no function mappings hookup');
rejects('commented fake image hookup', files => {
  files['blitz360_init.cpp'] = files['blitz360_init.cpp'].replace('.func_mappings = PPCFuncMappings,', '// .func_mappings = PPCFuncMappings,');
}, 'no function mappings hookup');
rejects('empty function mappings', files => {
  files['blitz360_init.cpp'] = files['blitz360_init.cpp'].replace('{ 0x1000, synthetic_function },', '');
}, 'mappings missing, empty');
rejects('missing mapping terminator', files => {
  files['blitz360_init.cpp'] = files['blitz360_init.cpp'].replace('{ 0, nullptr }', '');
}, 'unterminated');
rejects('early mapping terminator', files => {
  files['blitz360_init.cpp'] = files['blitz360_init.cpp'].replace('{ 0x1000, synthetic_function },', '{ 0, nullptr }, { 0x1000, synthetic_function },');
}, 'terminator must occur once at the end');
rejects('duplicate mapping terminators', files => {
  files['blitz360_init.cpp'] = files['blitz360_init.cpp'].replace('{ 0, nullptr }', '{ 0, nullptr }, { 0, nullptr }');
}, 'terminator must occur once at the end');
rejects('empty registrations', files => {
  files['blitz360_register.cpp'] = 'void blitz360_RegisterFunctions(void* registrar) {}';
}, 'registrations missing or empty');
rejects('commented fake registrations', files => {
  files['blitz360_register.cpp'] = '/* ' + files['blitz360_register.cpp'] + ' */';
}, 'registrations missing or empty');
rejects('duplicate mapping address with another symbol', files => {
  files['blitz360_init.cpp'] = files['blitz360_init.cpp'].replace('{ 0, nullptr }', '{ 0x1000, synthetic_other }, { 0, nullptr }');
}, 'duplicate registration address');
rejects('duplicate registration address', files => {
  files['blitz360_register.cpp'] = files['blitz360_register.cpp'].replace('\n}', '\nregistrar->SetFunction(0x1000, synthetic_other);\n}');
}, 'duplicate registration address');
rejects('registration symbol mismatch', files => {
  files['blitz360_register.cpp'] = files['blitz360_register.cpp'].replace('synthetic_function', 'synthetic_other');
}, 'no matching');
rejects('registration address mismatch', files => {
  files['blitz360_register.cpp'] = files['blitz360_register.cpp'].replace('0x1000', '0x2000');
}, 'no matching');
rejects('out-of-range registration address', files => {
  files['blitz360_register.cpp'] = files['blitz360_register.cpp'].replace('0x1000', '0x100000000');
}, 'invalid registration entry');

test('comments, quoted text, raw strings and longer identifiers are not calls', () => {
  const source = '// REX_UNIMPLEMENTED(0x1000, "synthetic");\n' +
    '/* REX_FATAL("synthetic"); */\n' +
    'const char* plain = "REX_FATAL(\\\"synthetic\\\") // ERROR:";\n' +
    'const char* raw = R"tag(REX_UNIMPLEMENTED(0x1000, "synthetic"); // ERROR:)tag";\n' +
    'const char* prefixed = u8R"(REX_FATAL("synthetic"))";\n' +
    'longer_REX_FATAL(1); REX_FATAL_suffix(2);\n';
  assert.deepEqual(scanGeneratedText('blitz360_recomp.0.cpp', source).diagnostics, []);
});

test('normal generated macro definitions and continuations are not calls', () => {
  const files = fixture();
  files['blitz360_pch.h'] += '#define REX_UNIMPLEMENTED(addr, opcode) rex::Unimplemented(addr, opcode)\n' +
    '# define SYNTHETIC_FATAL(message) \\\r\n  REX_FATAL(message)\r\n';
  assert.equal(check(files).ok, true);
});

test('continued line comment is not an invocation', () => {
  const source = '// harmless continuation \\\nREX_FATAL("synthetic");\n';
  assert.deepEqual(scanGeneratedText('blitz360_recomp.0.cpp', source).diagnostics, []);
});

test('CRLF line numbers remain accurate', () => {
  const result = scanGeneratedText('blitz360_recomp.0.cpp', '// harmless\r\n\r\nREX_FATAL\r\n("synthetic");\r\n// ERROR: synthetic\r\n');
  assert.deepEqual(result.diagnostics.map(item => item.line).sort(), [3, 5]);
});

test('read failures are sanitized and fail closed', () => {
  const result = validateGeneratedFiles(Object.keys(fixture()), () => { throw new Error('PRIVATE_SOURCE_DUMP'); });
  assert.equal(result.ok, false);
  assert.equal(formatDiagnostics(result).join('\n').includes('PRIVATE_SOURCE_DUMP'), false);
});

test('diagnostics contain only relative locations and fixed reasons', () => {
  const source = '\n// ERROR: PRIVATE_SOURCE_DUMP\nREX_FATAL("PRIVATE_SOURCE_DUMP");\n';
  const lines = formatDiagnostics({ diagnostics: scanGeneratedText('blitz360_recomp.0.cpp', source).diagnostics });
  assert(lines.every(line => /^generated\/default\/blitz360_recomp\.0\.cpp:[0-9]+: /.test(line)));
  assert.equal(lines.join('\n').includes('PRIVATE_SOURCE_DUMP'), false);
});

test('diagnostic output is bounded without hiding failure', () => {
  const diagnostics = scanGeneratedText('blitz360_recomp.0.cpp', 'REX_FATAL("synthetic");\n'.repeat(150)).diagnostics;
  assert.equal(diagnostics.length, 150);
  assert.equal(diagnostics[149].line, 150);
  const lines = formatDiagnostics({ diagnostics });
  assert.equal(lines.length, 101);
  assert.equal(lines[100], 'generated/default:1: additional failure locations omitted');
});

console.log(`${count} synthetic generated-code checks passed; no files were written.`);
