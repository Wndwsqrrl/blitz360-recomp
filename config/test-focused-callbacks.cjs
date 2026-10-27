'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { selectBodies, validateEmission, renderBodies, emitBodies } = require('./focused-callbacks.cjs');
const { sha256 } = require('./validate-table-evidence.cjs');
const BASE = 0xA2000000;
function fixture() {
  const image = Buffer.alloc(0x800);
  const section = (name, rva, size, characteristics) => ({ name, address: BASE + rva,
    rva, virtual_size: size, mapped_size: size, characteristics });
  const metadata = { schema_version: 1, image_base: BASE, image_size: image.length,
    sections: [section('.text', 0x100, 0x300, 0x60000020), section('.rdata', 0x400, 0x100, 0x40000040),
      section('.pdata', 0x600, 0x40, 0x40000040)], pdata: { rva: 0x600, size: 16 } };
  for (const [n, rva] of [0x100, 0x200].entries()) {
    image.writeUInt32BE(BASE + rva, 0x600 + n * 8); image.writeUInt32BE(0x800, 0x604 + n * 8);
  }
  for (const [rva, word] of [[0x2FC, 0x4E800020], [0x300, 0x3863FFF0], [0x304, 0x4800007C],
    [0x308, 0x4E800020], [0x400, BASE + 0x100], [0x404, BASE + 0x300], [0x408, BASE + 0x200]])
    image.writeUInt32BE(word, rva);
  return { image, metadata, registered: new Set([BASE + 0x100, BASE + 0x200, BASE + 0x308, BASE + 0x380]),
    selection: { schema_version: 1, callbacks: [{ address: '0xA2000300', size: 8,
      body_sha256: sha256(image.subarray(0x300, 0x308)), slot: '0xA2000404' }] } };
}
const run = f => selectBodies(f.image, f.metadata, f.registered, f.selection, new Map(), f.source);
function constructedFixture() {
  const f = fixture();
  f.source = { sha256: sha256(Buffer.from('synthetic-source')), size: 16 };
  f.metadata.source_size = 16;
  [0x3D60A200, 0x394B0400, 0x91430000, 0x4E800020].forEach(
    (word, n) => f.image.writeUInt32BE(word, 0x100 + n * 4));
  const callback = f.selection.callbacks[0]; delete callback.slot;
  callback.table = { slot:'0xA2000404', definition: {
    id:'synthetic-constructed-entry', start:'0xA2000400', end:'0xA200040C', slot_count:3,
    constructors:[{ function:'0xA2000100',window_start:'0xA2000100',store:'0xA2000108',
      object_register:3,object_offset:0 }],
    end_boundary:{kind:'non-code',address:'0xA200040C'},
    reviewed_leaves:[],unreviewed_leaves:['0xA2000300']
  }};
  return f;
}
test('constructed-table entries retain independent constructor, bounded table and full original body proofs', () => {
  const f = constructedFixture(), result = run(f);
  assert.equal(result.length,1); assert.equal(result[0].reachable_instructions,2);
  assert.deepEqual(result[0].registered_external_destinations,['0xA2000380']);
});
test('adjacent constructed entries can bound each other without becoming reference neighbors or external destinations', () => {
  const f = constructedFixture(), table = f.selection.callbacks[0].table.definition;
  f.registered.delete(BASE+0x308); f.registered.add(BASE+0x30C); f.image.writeUInt32BE(0x4E800020,0x30C);
  f.image.writeUInt32BE(BASE+0x308,0x408); f.image.writeUInt32BE(BASE+0x200,0x40C);
  table.end='0xA2000410'; table.slot_count=4; table.end_boundary.address=table.end;
  table.unreviewed_leaves.push('0xA2000308');
  f.selection.callbacks.push({address:'0xA2000308',size:4,
    body_sha256:sha256(f.image.subarray(0x308,0x30C)),table:{slot:'0xA2000408',definition:table}});
  assert.equal(run(f).length,2);
  f.selection.callbacks.pop(); assert.throws(()=>run(f),/following/);
});
test('constructed proof requires a verified source and entry-only exact schema', () => {
  for (const mutate of [f=>delete f.source, f=>f.source.size=17,
    f=>f.source.sha256='invalid', f=>f.selection.callbacks[0].table.extra=true,
    f=>f.selection.callbacks[0].table.definition.extra=true,
    f=>f.selection.callbacks[0].table.definition.reviewed_leaves.push('0xA2000300')]) {
    const f=constructedFixture(); mutate(f); assert.throws(()=>run(f));
  }
});
test('constructed evidence cannot omit, duplicate or invent unresolved entries or substitute another slot', () => {
  for (const mutate of [f=>f.selection.callbacks[0].table.definition.unreviewed_leaves=[],
    f=>f.selection.callbacks[0].table.definition.unreviewed_leaves.push('0xA2000300'),
    f=>f.selection.callbacks[0].table.definition.unreviewed_leaves.push('0xA2000350'),
    f=>f.selection.callbacks[0].table.slot='0xA2000400',
    f=>f.selection.callbacks[0].table.slot='0xA2000410']) {
    const f=constructedFixture(); mutate(f); assert.throws(()=>run(f));
  }
});
test('constructed proof preserves actual owner, original stores, read-only storage and independent end bounds', () => {
  for (const mutate of [f=>f.registered.delete(BASE+0x100),
    f=>f.image.writeUInt32BE(0x91430004,0x108),
    f=>f.metadata.sections[1].characteristics=0xC0000040,
    f=>f.selection.callbacks[0].table.definition.end_boundary.kind='adjacent-constructed-table',
    f=>f.image.writeUInt32BE(BASE+0x104,0x400)]) {
    const f=constructedFixture(); mutate(f); assert.throws(()=>run(f));
  }
});
test('constructed entry evidence cannot admit incomplete code or selected external tail destinations', () => {
  const f=constructedFixture(); f.image.writeUInt32BE(0,0x304);
  f.selection.callbacks[0].body_sha256=sha256(f.image.subarray(0x300,0x308));
  assert.throws(()=>run(f),/reachable|fallthrough|zero/);
  const g=constructedFixture(); g.registered.delete(BASE+0x380);
  assert.throws(()=>run(g),/destination/);
});
test('independent read-only neighbors and full original extent admit a missing body', () => {
  const r = run(fixture()); assert.equal(r.length, 1); assert.equal(r[0].reachable_instructions, 2);
  assert.deepEqual(r[0].registered_external_destinations, ['0xA2000380']);
});
test('explicit empty selection is allowed without fabricating entries', () => {
  const f = fixture(); f.selection.callbacks = []; assert.deepEqual(run(f), []);
});
test('unexpected selection/body fields and schema fail', () => {
  for (const mutate of [f => f.selection.schema_version = 2, f => f.selection.unknown = true,
    f => f.selection.callbacks[0].unknown = true, f => delete f.selection.callbacks[0].slot]) {
    const f = fixture(); mutate(f); assert.throws(() => run(f));
  }
});
test('duplicate and already registered selections fail', () => {
  const f = fixture(); f.selection.callbacks.push(f.selection.callbacks[0]); assert.throws(() => run(f), /Duplicate/);
  const g = fixture(); g.registered.add(BASE + 0x300); assert.throws(() => run(g), /registered/);
});
test('canonical addresses, aligned bounds and exact body fingerprints are mandatory', () => {
  for (const mutate of [f => f.selection.callbacks[0].address = '0xa2000300',
    f => f.selection.callbacks[0].slot = '0xA2000405', f => f.selection.callbacks[0].size = 5,
    f => f.selection.callbacks[0].size = 4096, f => f.selection.callbacks[0].body_sha256 = '0'.repeat(64),
    f => f.image.writeUInt32BE(0x3863FFF1, 0x300)]) {
    const f = fixture(); mutate(f); assert.throws(() => run(f));
  }
});
test('unregistered, wrong, writable, executable and discardable reference evidence fails', () => {
  for (const mutate of [f => f.registered.delete(BASE + 0x100),
    f => f.image.writeUInt32BE(BASE + 0x304, 0x404),
    f => f.metadata.sections[1].characteristics = 0xC0000040,
    f => f.metadata.sections[1].characteristics = 0x60000040,
    f => f.metadata.sections[1].characteristics = 0x42000040]) {
    const f = fixture(); mutate(f); assert.throws(() => run(f), /reference neighbors/);
  }
});
test('independent actual following boundary and preceding terminal remain required', () => {
  const f = fixture(); f.registered.delete(BASE + 0x308); assert.throws(() => run(f), /following/);
  const g = fixture(); g.image.writeUInt32BE(0, 0x2FC); assert.throws(() => run(g), /preceding/);
});
test('adjacent selected boundary requires its own independent original entry proof', () => {
  const f = fixture(); f.registered.delete(BASE + 0x308); f.registered.add(BASE + 0x30C);
  f.image.writeUInt32BE(0x4E800020, 0x30C);
  f.image.writeUInt32BE(BASE + 0x308, 0x40C); f.image.writeUInt32BE(BASE + 0x380, 0x410);
  f.selection.callbacks.push({ address: '0xA2000308', size: 4,
    body_sha256: sha256(f.image.subarray(0x308, 0x30C)), slot: '0xA200040C' });
  assert.equal(run(f).length, 2);
  f.image.writeUInt32BE(BASE + 0x304, 0x410); assert.throws(() => run(f), /reference neighbors/);
});
test('selected entries never become external dispatch destinations', () => {
  const f = fixture(); f.registered.delete(BASE + 0x380);
  f.image.writeUInt32BE(0x4E800020, 0x37C); f.image.writeUInt32BE(0x4E800020, 0x380);
  f.image.writeUInt32BE(0x4E800020, 0x384); f.registered.add(BASE + 0x384);
  f.image.writeUInt32BE(BASE + 0x380, 0x40C); f.image.writeUInt32BE(BASE + 0x200, 0x410);
  f.selection.callbacks.push({ address: '0xA2000380', size: 4,
    body_sha256: sha256(f.image.subarray(0x380, 0x384)), slot: '0xA200040C' });
  assert.throws(() => run(f), /actual normal registrations/);
});
test('missing external destinations and actual registered interiors fail', () => {
  const f = fixture(); f.registered.delete(BASE + 0x380); assert.throws(() => run(f), /destination/);
  const g = fixture(); g.registered.add(BASE + 0x304); assert.throws(() => run(g), /overlaps/);
});
function runtimeFixture() {
  const f = fixture(), callback = f.selection.callbacks[0];
  delete callback.slot;
  f.image.writeUInt32BE(0x4E800421, 0x104);
  const log = '[FATAL] Call to invalid or unregistered function at guest address 0xA2000300 (LR=A2000108, CTR=A2000300, r3=00000000, r4=00000000)\n';
  callback.runtime = { log: 'blitz360_001.log', log_sha256: sha256(Buffer.from(log)),
    caller: '0xA2000100', lr: '0xA2000108' };
  f.logs = new Map([['blitz360_001.log', log]]);
  return f;
}
const runRuntime = f => selectBodies(f.image, f.metadata, f.registered, f.selection, f.logs);
test('fingerprinted runtime target and actual PDATA bctrl caller are separate entry evidence', () => {
  assert.equal(runRuntime(runtimeFixture()).length, 1);
});
test('live runtime entry can close at a full unconditional terminal before an unregistered next function', () => {
  const f = runtimeFixture(); f.registered.delete(BASE + 0x308);
  assert.equal(runRuntime(f)[0].reachable_instructions, 2);
});
test('runtime evidence cannot truncate a conditional return or unresolved continuation', () => {
  for (const word of [0x4D9A0020, 0x48000088]) {
    const f = runtimeFixture(); f.registered.delete(BASE + 0x308); f.image.writeUInt32BE(word, 0x304);
    f.selection.callbacks[0].body_sha256 = sha256(f.image.subarray(0x300, 0x308));
    assert.throws(() => runRuntime(f));
  }
});
test('runtime proof rejects absent, altered, duplicate or wrong-target fatal evidence', () => {
  for (const mutate of [f => f.logs.clear(), f => f.logs.set('blitz360_001.log', 'changed'),
    f => { const log = f.logs.get('blitz360_001.log').replace('CTR=A2000300', 'CTR=A2000304');
      f.logs.set('blitz360_001.log', log); f.selection.callbacks[0].runtime.log_sha256 = sha256(Buffer.from(log)); },
    f => { const log = f.logs.get('blitz360_001.log').repeat(2);
      f.logs.set('blitz360_001.log', log); f.selection.callbacks[0].runtime.log_sha256 = sha256(Buffer.from(log)); }]) {
    const f = runtimeFixture(); mutate(f); assert.throws(() => runRuntime(f));
  }
});
test('runtime proof cannot replace actual caller, PDATA containment or original bctrl', () => {
  for (const mutate of [f => f.registered.delete(BASE + 0x100),
    f => f.selection.callbacks[0].runtime.caller = '0xA2000200',
    f => f.image.writeUInt32BE(0x4E800020, 0x104),
    f => f.selection.callbacks[0].runtime.lr = '0xA2000208']) {
    const f = runtimeFixture(); mutate(f); assert.throws(() => runRuntime(f));
  }
});
test('runtime paths, extra proof fields and mixed reference claims fail closed', () => {
  for (const mutate of [f => f.selection.callbacks[0].runtime.log = '../blitz360_001.log',
    f => f.selection.callbacks[0].runtime.unknown = true,
    f => f.selection.callbacks[0].slot = '0xA2000404']) {
    const f = runtimeFixture(); mutate(f); assert.throws(() => runRuntime(f));
  }
});
test('original linked call to an actual destination can preserve LR through unlinked tails', () => {
  const f = runtimeFixture(); f.image.writeUInt32BE(0x480000FD, 0x104);
  assert.equal(runRuntime(f).length, 1);
  f.registered.delete(BASE + 0x200); assert.throws(() => runRuntime(f));
});
test('unlinked, absolute and missing-target LR-site branches are not runtime call proof', () => {
  for (const word of [0x480000FC, 0x480000FF, 0x48000101]) {
    const f = runtimeFixture(); f.image.writeUInt32BE(word, 0x104); assert.throws(() => runRuntime(f));
  }
});
const body = { address: BASE + 0x300, size: 8 };
const emission = 'DEFINE_REX_FUNC(sub_A2000300) {\n\tREX_FUNC_PROLOGUE();\n\t// addi r3,r3,-16\n\tctx.r3.s64 -= 16;\n\t// b target\n\tsub_A2000380(ctx, base);\n\treturn;\n}\n';
test('complete single-body output preserves its source instruction count', () => {
  assert.equal(validateEmission(emission, body), emission);
  assert.match(renderBodies([body], [emission]), /0xA2000300, sub_A2000300/);
});
test('independently checked small originals merge without replacing SDK-emitted bodies', () => {
  const text = renderBodies([body], [emission], [{ address: BASE + 0x340, register: 3,
    delta: -32, target: BASE + 0x380 }]);
  assert.match(text, /Blitz360Fast_A2000340/);
  assert.equal((text.match(/static const PPCFuncMapping kFastCallbackMappings/g) ?? []).length, 1);
  assert.match(text, /0xA2000300, sub_A2000300/);
});
test('small/SDK overlaps and duplicate selected mappings are refused', () => {
  assert.throws(() => renderBodies([body], [emission], [{ address: body.address }]), /overlap/);
  assert.throws(() => renderBodies([body, body], [emission, emission]), /Duplicate/);
});
test('fatal, unimplemented, stub, directive, wrong symbol and truncated emission fail', () => {
  for (const text of [emission.replace('return;', 'REX_FATAL("bad");'),
    emission.replace('return;', 'REX_UNIMPLEMENTED();'), emission + '// STUB: absent',
    emission.replace('// b target', '// .long 0x1'), emission.replace('// b target', '// .word 0x0'),
    emission + '#include "bad.h"', emission.replace('sub_A2000300', 'sub_A2000304'),
    emission.replace('// b target\n', ''), emission.slice(0, -3), emission + emission])
    assert.throws(() => validateEmission(text, body));
  assert.throws(() => renderBodies([body], []));
});
test('bounded batch emission accepts hexadecimal-string image bases and exact ordered bodies', () => {
  let calls = 0;
  const outputs = emitBodies([{ ...body, registered_external_destinations: ['0xA2000380'] }],
    'emitter.exe', 'image.bin', '0xA2000000', new Map([[BASE + 0x380, 'sub_A2000380']]), (_exe, args) => {
      calls++;
      assert.deepEqual(args, ['--batch', 'image.bin', '0xA2000000', '0xA2000300:0x00000008:0xA2000380=sub_A2000380']);
      return { status: 0, stdout: emission, stderr: '' };
    });
  assert.equal(calls, 1); assert.equal(outputs[0], emission);
});
test('large selections use bounded multi-function batches without omitting bodies', () => {
  const bodies = Array.from({ length: 65 }, (_, n) => ({ address: BASE + 0x300 + n * 8,
    size: 8, registered_external_destinations: [] }));
  const sizes = [];
  const outputs = emitBodies(bodies, 'emitter.exe', 'image.bin', BASE, new Map(), (_exe, args) => {
    sizes.push(args.length - 3);
    const stdout = args.slice(3).map(spec => emission.replace('sub_A2000300',
      `sub_${Number(spec.split(':')[0]).toString(16).toUpperCase()}`)).join('\n');
    return { status: 0, stdout, stderr: '' };
  });
  assert.deepEqual(sizes, [64, 1]); assert.equal(outputs.length, 65);
});
test('missing symbols, native failure, wrong order and partial batch output fail closed', () => {
  const bodies = [{ ...body, registered_external_destinations: ['0xA2000380'] }];
  assert.throws(() => emitBodies(bodies, 'e', 'i', BASE, new Map(), () => { throw new Error('Must not run'); }));
  for (const result of [{ status: 1, stdout: '', stderr: '' },
    { status: 0, stdout: emission, stderr: 'warning' }, { status: 0, stdout: '', stderr: '' },
    { status: 0, stdout: emission + emission, stderr: '' },
    { status: 0, stdout: emission.replace('sub_A2000300', 'sub_A2000308'), stderr: '' }])
    assert.throws(() => emitBodies(bodies, 'e', 'i', BASE,
      new Map([[BASE + 0x380, 'sub_A2000380']]), () => result));
  let called = false;
  assert.deepEqual(emitBodies([], 'e', 'i', BASE, new Map(), () => { called = true; }), []);
  assert.equal(called, false);
});
