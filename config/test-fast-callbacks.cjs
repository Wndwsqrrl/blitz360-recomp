'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { selectCallbacks, renderCallbacks } = require('./fast-callbacks.cjs');

function fixture(register = 3, delta = -128) {
  const image = Buffer.alloc(0x1000), base = 0xA2000000, start = base + 0x100, tail = base + 0x200;
  image.writeUInt32BE(((register === 3 ? 0x38630000 : 0x38840000) | (delta & 0xFFFF)) >>> 0, 0x100);
  image.writeUInt32BE((0x48000000 | (tail - start - 4)) >>> 0, 0x104);
  const callback = { address: '0xA2000100', size: 8, registered: false,
    pattern: register === 3 ? 'object-adjust-tail' : 'argument-adjust-tail', direct_tail_target: '0xA2000200' };
  const report = { validated: true, tables: [{ reviewed_callbacks: [callback] }], pointer_callbacks: [] };
  return { image, base, registered: new Set([tail]), report, callback,
    selection: { schema_version: 1, callbacks: ['0xA2000100'] } };
}
const run = f => selectCallbacks(f.image, f.base, f.registered, f.report, f.selection);

test('unreviewed table entries are never selected or emitted as callbacks', () => {
  const f = fixture(); f.report.tables[0].unreviewed = [{ address: '0xA2000300' }];
  f.report.unreviewed_count = 1;
  assert.equal(run(f).length, 1);
  f.selection.callbacks.push('0xA2000300');
  assert.throws(() => run(f), /approved missing small callback/);
});

test('exact object-address return emits only original 64-bit r3 addition and return', () => {
  const f = fixture(); f.callback.pattern = 'object-address-return'; f.callback.receiver_adjustment = 376;
  f.image.writeUInt32BE(0x38630178, 0x100); f.image.writeUInt32BE(0x4E800020, 0x104);
  const text = renderCallbacks(run(f)); assert.match(text, /ctx.r3.s64 = ctx.r3.s64 \+ 376;/);
  assert.doesNotMatch(text, /sub_|REX_LOAD|REX_CALL|ctx.r4/);
  for (const [offset, word] of [[0x100, 0x38630177], [0x100, 0x38840178], [0x104, 0x4E800420]]) {
    const g = { ...f, image: Buffer.from(f.image) }; g.image.writeUInt32BE(word, offset);
    assert.throws(() => run(g), /exact approved/);
  }
  f.callback.receiver_adjustment = 375; assert.throws(() => run(f), /exact approved/);
});

for (const register of [3, 4]) {
  test(`original r${register} adjustment and registered relative tail render exactly`, () => {
    const f = fixture(register), result = run(f), text = renderCallbacks(result);
    assert.deepEqual(result, [{ address: f.base + 0x100, register, delta: -128, target: f.base + 0x200 }]);
    assert.match(text, new RegExp(`ctx.r${register}.s64 = ctx.r${register}.s64 \\+ -128;`));
    assert.match(text, /sub_A2000200\(ctx, base\);/);
    assert.match(text, /\{ 0xA2000100, Blitz360Fast_A2000100 \}/);
    assert.match(text, /\{ 0, nullptr \}/);
  });
}
test('negative branch displacement and positive adjustment retain their original values', () => {
  const f = fixture(3, 8);
  f.image.writeUInt32BE(0x4BFFFF7C, 0x104);
  f.callback.direct_tail_target = '0xA2000080'; f.registered = new Set([f.base + 0x80]);
  assert.equal(run(f)[0].target, f.base + 0x80);
  assert.equal(run(f)[0].delta, 8);
});
test('individual pointer evidence is included in complete missing coverage', () => {
  const f = fixture(); f.report.tables = []; f.report.pointer_callbacks = [f.callback];
  assert.equal(run(f).length, 1);
});
test('empty selection is valid only when the entire curated inventory is already generated', () => {
  const f = fixture();
  f.registered.add(f.base + 0x100); f.callback.registered = true;
  f.selection.callbacks = [];
  assert.deepEqual(run(f), []);
  assert.match(renderCallbacks([]), /kFastCallbackMappings\[\] = \{\n  \{ 0, nullptr \}/);
  f.callback.registered = false;
  assert.throws(() => run(f), /every missing callback/);
});
function globalFixture() {
  const f = fixture();
  f.image.writeUInt32BE(0x3D60A200, 0x100);
  f.image.writeUInt32BE(0x806B0D00, 0x104);
  f.image.writeUInt32BE(0x480000F8, 0x108);
  f.callback.size = 12; f.callback.pattern = 'global-object-tail';
  f.callback.global_storage_address = '0xA2000D00';
  return f;
}
test('global object tail preserves signed r11, zero-extended object load and original tail', () => {
  const result = run(globalFixture()), text = renderCallbacks(result);
  assert.deepEqual(result, [{ address: 0xA2000100, kind: 'global-object-tail',
    lisValue: -1577058304, loadOffset: 3328, target: 0xA2000200 }]);
  assert.match(text, /ctx.r11.s64 = -1577058304;/);
  assert.match(text, /ctx.r3.u64 = REX_LOAD_U32\(ctx.r11.u32 \+ 3328\);/);
  assert.match(text, /sub_A2000200\(ctx, base\);/);
  assert.doesNotMatch(text, /ctx.r4|ctx.r5/);
});
for (const [name, mutate] of [
  ['global base register change', f => { f.image.writeUInt32BE(0x3D40A200, 0x100); }],
  ['global destination register change', f => { f.image.writeUInt32BE(0x808B0D00, 0x104); }],
  ['global updating load', f => { f.image.writeUInt32BE(0x846B0D00, 0x104); }],
  ['global storage mismatch', f => { f.callback.global_storage_address = '0xA2000D04'; }],
  ['global linked branch', f => { f.image.writeUInt32BE(0x480000F9, 0x108); }],
  ['global absolute branch', f => { f.image.writeUInt32BE(0x480000FA, 0x108); }],
  ['global truncation', f => { f.image = f.image.subarray(0, 0x108); }]
]) {
  test(`rejects ${name}`, () => { const f = globalFixture(); mutate(f); assert.throws(() => run(f)); });
}
function directBranchFixture(target = 0x200) {
  const f = fixture();
  f.image.writeUInt32BE((0x48000000 | ((target - 0x100) & 0x03FFFFFC)) >>> 0, 0x100);
  f.callback.size = 4; f.callback.pattern = 'direct-branch-tail';
  f.callback.direct_tail_target = `0x${(f.base + target).toString(16).toUpperCase()}`;
  f.registered = new Set([f.base + target]); return f;
}
test('single-branch fast path retains positive and negative original destinations without register writes', () => {
  for (const target of [0x200, 0x80]) {
    const f = directBranchFixture(target), result = run(f), text = renderCallbacks(result);
    assert.deepEqual(result, [{ address: 0xA2000100, kind: 'direct-branch-tail', target: f.base + target }]);
    assert.match(text, new RegExp(`sub_${(f.base + target).toString(16).toUpperCase()}\\(ctx, base\\);`));
    assert.doesNotMatch(text, /ctx.r|ctx.lr|REX_LOAD|REX_STORE/);
  }
});
test('single-branch fast path independently rejects linked/absolute, mismatched and missing destinations', () => {
  for (const low of [1, 2, 3]) {
    const f = directBranchFixture(); f.image.writeUInt32BE(0x48000100 | low, 0x100);
    assert.throws(() => run(f), /unlinked relative tail/);
  }
  const m = directBranchFixture(); m.callback.direct_tail_target = '0xA2000204';
  assert.throws(() => run(m), /checked generated entry/);
  const n = directBranchFixture(); n.registered.clear();
  assert.throws(() => run(n), /checked generated entry/);
  const t = directBranchFixture(); t.image = t.image.subarray(0, 0x103);
  assert.throws(() => run(t), /outside the loaded image/);
});
function objectVirtualFastFixture(slot = 0x54) {
  const f = fixture(); [0x81630000, 0x814B0000 | slot, 0x7D4903A6, 0x4E800420].forEach(
    (word, n) => f.image.writeUInt32BE(word >>> 0, 0x100 + n * 4));
  f.callback.size = 16; f.callback.pattern = 'object-virtual-tail';
  f.callback.virtual_offset = slot; f.callback.underlying_target = '0xA2000200';
  delete f.callback.direct_tail_target; return f;
}
test('object-virtual fast tail preserves zero-extended loads, CTR and dynamic dispatch without static substitution', () => {
  for (const slot of [0x08, 0x54, 0x58]) {
    const result = run(objectVirtualFastFixture(slot));
    assert.deepEqual(result, [{ address: 0xA2000100, kind: 'object-virtual-tail', virtualOffset: slot }]);
    const body = renderCallbacks(result).match(/static REX_FUNC\([^)]*\) \{([\s\S]*?)\n\}/)[1].trim();
    assert.equal(body, ['REX_FUNC_PROLOGUE();', '  ctx.r11.u64 = REX_LOAD_U32(ctx.r3.u32);',
      `  ctx.r10.u64 = REX_LOAD_U32(ctx.r11.u32 + ${slot});`, '  ctx.ctr.u64 = ctx.r10.u64;',
      '  REX_CALL_INDIRECT_FUNC(ctx.ctr.u32);', '  return;'].join('\n'));
    assert.doesNotMatch(body, /ctx.lr|sub_|ctx.r3\.[us]64 =|REX_STORE/);
  }
});
test('object-virtual fast tail independently rejects all changed instructions and evidence offsets', () => {
  for (let n = 0; n < 4; n++) {
    const f = objectVirtualFastFixture(), offset = 0x100 + n * 4;
    f.image.writeUInt32BE((f.image.readUInt32BE(offset) ^ 0x00200000) >>> 0, offset);
    assert.throws(() => run(f), /approved instructions/);
  }
  const s = objectVirtualFastFixture(0x50); assert.throws(() => run(s), /approved instructions/);
  const m = objectVirtualFastFixture(); m.callback.virtual_offset = 0x58;
  assert.throws(() => run(m), /bounded slot evidence/);
  const t = objectVirtualFastFixture(); t.image.writeUInt32BE(0x4E800421, 0x10C);
  assert.throws(() => run(t), /approved instructions/);
  const r = objectVirtualFastFixture(); r.registered.clear();
  assert.throws(() => run(r), /bounded slot evidence/);
  const x = objectVirtualFastFixture(); x.image = x.image.subarray(0, 0x10C);
  assert.throws(() => run(x), /outside the loaded image/);
});
function adjustedMemberFastFixture() {
  const f = fixture(); [0x7C6B1B78, 0x3863FFE0, 0x808B0008, 0x480000F4].forEach(
    (word, n) => f.image.writeUInt32BE(word >>> 0, 0x100 + n * 4));
  f.callback.size = 16; f.callback.pattern = 'receiver-adjust-member-argument-tail';
  f.callback.receiver_adjustment = -32; f.callback.argument_member_offset = 8; return f;
}
test('adjusted member fast tail renders the original ordered register move, subtraction, argument load and tail', () => {
  const result = run(adjustedMemberFastFixture());
  assert.deepEqual(result, [{ address: 0xA2000100, kind: 'receiver-adjust-member-argument-tail', target: 0xA2000200 }]);
  const body = renderCallbacks(result).match(/static REX_FUNC\([^)]*\) \{([\s\S]*?)\n\}/)[1].trim();
  assert.equal(body, ['REX_FUNC_PROLOGUE();', '  ctx.r11.u64 = ctx.r3.u64;',
    '  ctx.r3.s64 = ctx.r3.s64 + -32;', '  ctx.r4.u64 = REX_LOAD_U32(ctx.r11.u32 + 8);',
    '  sub_A2000200(ctx, base);', '  return;'].join('\n'));
  assert.doesNotMatch(body, /ctx.lr|REX_STORE/);
});
test('adjusted member fast tail independently rejects altered instructions, offsets, branch and destination', () => {
  for (let n = 0; n < 3; n++) {
    const f = adjustedMemberFastFixture(), offset = 0x100 + n * 4;
    f.image.writeUInt32BE((f.image.readUInt32BE(offset) ^ 0x00200000) >>> 0, offset);
    assert.throws(() => run(f), /exact approved instructions/);
  }
  for (const field of ['receiver_adjustment', 'argument_member_offset']) {
    const f = adjustedMemberFastFixture(); f.callback[field] += 4;
    assert.throws(() => run(f), /exact approved instructions/);
  }
  const l = adjustedMemberFastFixture(); l.image.writeUInt32BE(0x480000F5, 0x10C);
  assert.throws(() => run(l), /unlinked relative tail/);
  const n = adjustedMemberFastFixture(); n.registered.clear();
  assert.throws(() => run(n), /checked generated entry/);
});
function byteClearFastFixture() {
  const f = fixture(); [0x81430000, 0x39600000, 0x80830048, 0x9963004C,
    0x812A0054, 0x7D2903A6, 0x4E800420].forEach(
    (word, n) => f.image.writeUInt32BE(word >>> 0, 0x100 + n * 4));
  f.callback.size = 28; f.callback.pattern = 'object-clear-byte-argument-virtual-tail';
  f.callback.object_member_offset = 72; f.callback.byte_clear_offset = 76;
  f.callback.virtual_offset = 84; f.callback.underlying_target = '0xA2000200';
  delete f.callback.direct_tail_target; return f;
}
test('byte-clear fast tail emits all original loads, full-width zero, byte store and dynamic tail in order', () => {
  const result = run(byteClearFastFixture());
  assert.deepEqual(result, [{ address: 0xA2000100, kind: 'object-clear-byte-argument-virtual-tail' }]);
  const body = renderCallbacks(result).match(/static REX_FUNC\([^)]*\) \{([\s\S]*?)\n\}/)[1].trim();
  assert.equal(body, ['REX_FUNC_PROLOGUE();', '  ctx.r10.u64 = REX_LOAD_U32(ctx.r3.u32);',
    '  ctx.r11.s64 = 0;', '  ctx.r4.u64 = REX_LOAD_U32(ctx.r3.u32 + 72);',
    '  REX_STORE_U8(ctx.r3.u32 + 76, ctx.r11.u8);',
    '  ctx.r9.u64 = REX_LOAD_U32(ctx.r10.u32 + 84);', '  ctx.ctr.u64 = ctx.r9.u64;',
    '  REX_CALL_INDIRECT_FUNC(ctx.ctr.u32);', '  return;'].join('\n'));
  assert.doesNotMatch(body, /ctx.lr|sub_/);
});
test('byte-clear fast tail independently rejects every altered instruction and evidence field', () => {
  for (let n = 0; n < 7; n++) {
    const f = byteClearFastFixture(), offset = 0x100 + n * 4;
    f.image.writeUInt32BE((f.image.readUInt32BE(offset) ^ 4) >>> 0, offset);
    assert.throws(() => run(f), /exact approved instructions/);
  }
  for (const field of ['object_member_offset', 'byte_clear_offset', 'virtual_offset']) {
    const f = byteClearFastFixture(); f.callback[field] += 4;
    assert.throws(() => run(f), /bounded slot evidence/);
  }
  const r = byteClearFastFixture(); r.registered.clear();
  assert.throws(() => run(r), /bounded slot evidence/);
  const t = byteClearFastFixture(); t.image = t.image.subarray(0, 0x118);
  assert.throws(() => run(t), /outside the loaded image/);
});
function embeddedFixture(member = 12, receiver = 40, slot = 8) {
  const f = fixture();
  [0x81630000 | member, 0x386B0000 | receiver, 0x816B0000 | receiver,
    0x814B0000 | slot, 0x7D4903A6, 0x4E800420].forEach(
    (word, n) => f.image.writeUInt32BE(word >>> 0, 0x100 + n * 4));
  f.callback.size = 24; f.callback.pattern = 'embedded-interface-virtual-tail';
  f.callback.object_member_offset = member; f.callback.member_receiver_offset = receiver;
  f.callback.member_virtual_offset = slot; delete f.callback.direct_tail_target;
  return f;
}
test('six embedded-interface variants render the original load, signed addition and dynamic tail order', () => {
  for (const [member, receiver, slot] of [[8, 44, 8], [12, 40, 4], [12, 40, 8], [12, 40, 12], [40, 12, 20], [40, 12, 24]]) {
    const result = run(embeddedFixture(member, receiver, slot));
    assert.deepEqual(result, [{ address: 0xA2000100, kind: 'embedded-interface-virtual-tail',
      memberOffset: member, receiverOffset: receiver, virtualOffset: slot }]);
    const body = renderCallbacks(result).match(/static REX_FUNC\([^)]*\) \{([\s\S]*?)\n\}/)[1].trim();
    assert.equal(body, ['REX_FUNC_PROLOGUE();',
      `  ctx.r11.u64 = REX_LOAD_U32(ctx.r3.u32 + ${member});`,
      `  ctx.r3.s64 = ctx.r11.s64 + ${receiver};`,
      `  ctx.r11.u64 = REX_LOAD_U32(ctx.r11.u32 + ${receiver});`,
      `  ctx.r10.u64 = REX_LOAD_U32(ctx.r11.u32 + ${slot});`,
      '  ctx.ctr.u64 = ctx.r10.u64;', '  REX_CALL_INDIRECT_FUNC(ctx.ctr.u32);', '  return;'].join('\n'));
    assert.doesNotMatch(body, /ctx.lr|sub_|REX_STORE|ctx.r4/);
  }
});
test('embedded-interface fast path rejects every changed instruction independently of evidence metadata', () => {
  for (const values of [[8, 44, 8], [12, 40, 4], [12, 40, 8], [12, 40, 12], [40, 12, 20], [40, 12, 24]]) {
    for (let n = 0; n < 6; n++) {
      const f = embeddedFixture(...values), offset = 0x100 + n * 4;
      f.image.writeUInt32BE((f.image.readUInt32BE(offset) ^ 0x00200000) >>> 0, offset);
      assert.throws(() => run(f), /exact approved instructions/);
    }
  }
});
test('embedded-interface fast path rejects unreviewed combinations, linked tails and evidence mismatches', () => {
  for (const values of [[8, 44, 4], [8, 44, 12], [8, 40, 8], [12, 44, 8], [12, 40, 16],
    [40, 12, 16], [40, 12, 28], [40, 40, 20], [12, 12, 20], [40, 44, 24]]) {
    assert.throws(() => run(embeddedFixture(...values)), /exact approved instructions/);
  }
  for (const field of ['object_member_offset', 'member_receiver_offset', 'member_virtual_offset']) {
    const f = embeddedFixture(); f.callback[field] += 4;
    assert.throws(() => run(f), /exact approved instructions/);
  }
  const f = embeddedFixture(); f.image.writeUInt32BE(0x4E800421, 0x114);
  assert.throws(() => run(f), /exact approved instructions/);
  const t = embeddedFixture(); t.image = t.image.subarray(0, 0x114);
  assert.throws(() => run(t), /outside the loaded image/);
});
test('fast selection includes code-selected evidence in complete missing coverage', () => {
  const f = fixture(); f.report.pointer_callbacks = [];
  f.report.selected_callbacks = [f.callback];
  assert.equal(run(f).length, 1);
  f.selection.callbacks = [];
  assert.throws(() => run(f), /cover every missing callback/);
});
test('unsupported code-selected global virtual tails require normal generation', () => {
  const f = fixture(); f.report.pointer_callbacks = [];
  f.report.selected_callbacks = [f.callback];
  f.callback.pattern = 'global-object-virtual-tail'; f.callback.size = 24;
  assert.throws(() => run(f), /approved missing small callback/);
});
test('dynamic pointer evidence participates in coverage but cannot bypass normal generation', () => {
  const f = fixture(); f.report.pointer_callbacks = []; f.report.dynamic_callbacks = [f.callback];
  f.callback.evidence_kind = 'individual-dynamic-forwarder-reference';
  assert.throws(() => run(f), /Dynamic forwarding proofs require normal generation/);
  f.selection.callbacks = [];
  assert.throws(() => run(f), /cover every missing callback/);
});
function memberZeroFastFixture() {
  const f = fixture();
  [0x80630004, 0x38A00000, 0x81630000, 0x814B000C, 0x7D4903A6, 0x4E800420].forEach(
    (word, n) => f.image.writeUInt32BE(word >>> 0, 0x100 + n * 4));
  f.callback.size = 24; f.callback.pattern = 'object-member-zero-virtual-forwarder';
  f.callback.object_member_offset = 4; f.callback.member_virtual_offset = 12;
  delete f.callback.direct_tail_target;
  f.report.pointer_callbacks = []; f.report.constructed_callbacks = [f.callback];
  return f;
}
test('constructed member-zero fast tail preserves original receiver, zero and dynamic virtual call order', () => {
  const result = run(memberZeroFastFixture());
  assert.deepEqual(result, [{ address: 0xA2000100, kind: 'object-member-zero-virtual-forwarder' }]);
  const body = renderCallbacks(result).match(/static REX_FUNC\([^)]*\) \{([\s\S]*?)\n\}/)[1].trim();
  assert.equal(body, ['REX_FUNC_PROLOGUE();', '  ctx.r3.u64 = REX_LOAD_U32(ctx.r3.u32 + 4);',
    '  ctx.r5.s64 = 0;', '  ctx.r11.u64 = REX_LOAD_U32(ctx.r3.u32);',
    '  ctx.r10.u64 = REX_LOAD_U32(ctx.r11.u32 + 12);', '  ctx.ctr.u64 = ctx.r10.u64;',
    '  REX_CALL_INDIRECT_FUNC(ctx.ctr.u32);', '  return;'].join('\n'));
  assert.doesNotMatch(body, /ctx.lr|sub_|ctx.r4/);
});
test('member-zero fast tail independently rejects every altered instruction or metadata offset', () => {
  for (let n = 0; n < 6; n++) {
    const f = memberZeroFastFixture(), offset = 0x100 + n * 4;
    f.image.writeUInt32BE((f.image.readUInt32BE(offset) ^ 4) >>> 0, offset);
    assert.throws(() => run(f), /exact approved instructions/);
  }
  for (const field of ['object_member_offset', 'member_virtual_offset']) {
    const f = memberZeroFastFixture(); f.callback[field] += 4;
    assert.throws(() => run(f), /exact approved instructions/);
  }
  const t = memberZeroFastFixture(); t.image = t.image.subarray(0, 0x114);
  assert.throws(() => run(t), /outside the loaded image/);
});
function constantFixture() {
  const f = fixture();
  f.image.writeUInt32BE(0x3C60A1C8, 0x100);
  f.image.writeUInt32BE(0x606395A1, 0x104);
  f.image.writeUInt32BE(0x4E800020, 0x108);
  f.callback.size = 12; f.callback.pattern = 'constant-word-return';
  delete f.callback.direct_tail_target;
  return f;
}
test('constant return preserves signed lis followed by a 64-bit OR rather than zero-extending', () => {
  const result = run(constantFixture()), text = renderCallbacks(result);
  assert.deepEqual(result, [{ address: 0xA2000100, kind: 'constant-word-return',
    lisValue: -24120 * 65536, oriValue: 0x95A1 }]);
  assert.match(text, /ctx.r3.s64 = -1580728320;/);
  assert.match(text, /ctx.r3.u64 = ctx.r3.u64 \| 38305;/);
  assert.doesNotMatch(text, /sub_|REX_LOAD|ctx.r4/);
});
test('record loops and index-checked prefixes require normal generation', () => {
  for (const [pattern, size] of [['argument-record-accumulator', 172], ['argument-index-checked-prefix', 48],
    ['global-member-fixed-arguments-virtual-tail', 40], ['argument-indexed-float-accumulator', 80]]) {
    const f = fixture(); f.callback.pattern = pattern; f.callback.size = size;
    assert.throws(() => run(f), /not an approved missing small callback/);
  }
});
for (const [name, mutate] of [
  ['constant base register', f => { f.image.writeUInt32BE(0x3C80A1C8, 0x100); }],
  ['constant OR destination', f => { f.image.writeUInt32BE(0x606495A1, 0x104); }],
  ['constant OR source', f => { f.image.writeUInt32BE(0x608395A1, 0x104); }],
  ['constant linked return', f => { f.image.writeUInt32BE(0x4E800021, 0x108); }],
  ['constant truncated return', f => { f.image = f.image.subarray(0, 0x108); }]
]) {
  test(`rejects ${name}`, () => { const f = constantFixture(); mutate(f); assert.throws(() => run(f)); });
}
for (const [name, mutate] of [
  ['unvalidated inventory', f => { f.report.validated = false; }],
  ['unknown selection schema', f => { f.selection.schema_version = 2; }],
  ['unknown selection field', f => { f.selection.automatic = true; }],
  ['empty selection', f => { f.selection.callbacks = []; }],
  ['noncanonical address', f => { f.selection.callbacks = ['0xa2000100']; }],
  ['unaligned address', f => { f.selection.callbacks = ['0xA2000101']; }],
  ['duplicate selection', f => { f.selection.callbacks.push('0xA2000100'); }],
  ['generated callback replacement', f => { f.registered.add(f.base + 0x100); }],
  ['unreviewed callback', f => { f.selection.callbacks = ['0xA2000300']; }],
  ['incomplete missing coverage', f => { f.report.pointer_callbacks.push({ ...f.callback, address: '0xA2000300' }); }],
  ['unsupported leaf pattern', f => { f.callback.pattern = 'object-member-tail'; }],
  ['longer leaf extent', f => { f.callback.size = 12; }],
  ['wrong adjustment register', f => { f.image.writeUInt32BE(0x3884FF80, 0x100); }],
  ['wrong opcode', f => { f.image.writeUInt32BE(0x8063FF80, 0x100); }],
  ['linked branch', f => { f.image.writeUInt32BE(0x480000FD, 0x104); }],
  ['absolute branch', f => { f.image.writeUInt32BE(0x480000FE, 0x104); }],
  ['nongenerated tail', f => { f.registered.clear(); }],
  ['mismatched tail proof', f => { f.callback.direct_tail_target = '0xA2000204'; }],
  ['truncated image', f => { f.image = f.image.subarray(0, 0x104); }],
  ['callback before image', f => { f.base += 0x200; }]
]) {
  test(`rejects ${name}`, () => { const f = fixture(); mutate(f); assert.throws(() => run(f)); });
}
