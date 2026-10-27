'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseHints, checkBodies } = require('./check-manual-functions.cjs');
const BASE = 0xA2000000;
function fixture(words = [0x3863FFF0, 0x4800007C]) {
  const image = Buffer.alloc(0x800);
  const section = (name, rva, size, flags) => ({ name, address: BASE + rva, rva,
    virtual_size: size, mapped_size: size, characteristics: flags });
  const metadata = { schema_version: 1, image_base: BASE, image_size: image.length,
    sections: [section('.text', 0x100, 0x300, 0x60000020),
      section('.rdata', 0x400, 0x100, 0x40000040),
      section('.pdata', 0x600, 0x40, 0x40000040)], pdata: { rva: 0x600, size: 16 } };
  for (const [n, rva] of [0x100, 0x200].entries()) {
    image.writeUInt32BE(BASE + rva, 0x600 + n * 8);
    image.writeUInt32BE(0x800, 0x604 + n * 8);
  }
  image.writeUInt32BE(0x4E800020, 0x2FC);
  words.forEach((word, n) => image.writeUInt32BE(word >>> 0, 0x300 + n * 4));
  return { image, metadata, registered: new Set([BASE + 0x100, BASE + 0x200, BASE + 0x300, BASE + 0x380]),
    hints: [{ address: BASE + 0x300, size: words.length * 4 }] };
}
const run = f => checkBodies(f.image, f.metadata, f.registered, f.hints);

test('manual hint parser accepts exact extents and rejects missing, malformed and duplicate entries', () => {
  assert.deepEqual(parseHints('# source\n[functions]\n"0xA2000300" = { size = 0x8 } # exact'),
    [{ address: BASE + 0x300, size: 8 }]);
  for (const text of ['', '[functions]', '0xA2000300 = { size = 0x8 }',
    '"0xA2000300" = { size = 0x8 }\n"0xA2000300" = { size = 0x4 }']) assert.throws(() => parseHints(text));
});
test('complete original adjustment and registered tail have exact reachable extent', () => {
  const r = run(fixture())[0]; assert.equal(r.reachable_instructions, 2);
  assert.deepEqual(r.registered_external_destinations, ['0xA2000380']);
});
test('linked direct call excludes LK from displacement and retains fallthrough', () => {
  const r = run(fixture([0x48000081, 0x38600001, 0x4E800020]))[0];
  assert.equal(r.reachable_instructions, 3);
  assert.deepEqual(r.registered_external_destinations, ['0xA2000380']);
});
test('conditional return does not truncate its original fallthrough path', () => {
  const f = fixture([0x38600000, 0x2B040000, 0x4D9A0020, 0x38600001, 0x4E800020]);
  assert.equal(run(f)[0].reachable_instructions, 5);
  f.hints[0].size = 12; assert.throws(() => run(f), /falls through/);
});
test('backward conditional loops retain all instructions without infinite checking', () => {
  assert.equal(run(fixture([0x38840001, 0x2B040000, 0x409AFFF8, 0x4E800020]))[0].reachable_instructions, 4);
});
test('conditional external continuation must be independently registered', () => {
  const f = fixture([0x8063002C, 0x2F030000, 0x409A0010, 0x3D60A200, 0x386B0400, 0x4E800020]);
  assert.throws(() => run(f), /registered destination/);
  f.registered.add(BASE + 0x318);
  assert.deepEqual(run(f)[0].registered_external_destinations, ['0xA2000318']);
});
test('missing external targets and absolute branches fail closed', () => {
  const f = fixture(); f.registered.delete(BASE + 0x380);
  assert.throws(() => run(f), /registered destination/);
  assert.throws(() => run(fixture([0x3863FFF0, 0x4800007E])), /Absolute/);
});
test('reachable zero words and truncated straight-line bodies fail', () => {
  assert.throws(() => run(fixture([0])), /zero padding/);
  assert.throws(() => run(fixture([0x38600000])), /falls through/);
});
test('unreachable trailing returns cannot be absorbed into an extent', () => {
  assert.throws(() => run(fixture([0x3863FFF0, 0x4800007C, 0x4E800020])), /unreachable/);
});
test('actual registered interiors, duplicate extents and PDATA overlap fail', () => {
  const f = fixture(); f.registered.add(BASE + 0x304); assert.throws(() => run(f), /overlaps/);
  const g = fixture(); g.hints.push(g.hints[0]); assert.throws(() => run(g), /overlaps/);
  const h = fixture(); h.hints[0].address = BASE + 0x100; assert.throws(() => run(h), /overlaps/);
});
test('bad extents, missing registration and missing preceding boundary fail', () => {
  for (const size of [0, 5, 4097]) { const f = fixture(); f.hints[0].size = size; assert.throws(() => run(f)); }
  const f = fixture(); f.registered.delete(BASE + 0x300); assert.throws(() => run(f), /actual executable/);
  const g = fixture(); g.image.writeUInt32BE(0, 0x2FC); assert.throws(() => run(g), /preceding/);
  const h = fixture(); h.hints[0] = { address: BASE + 0x3F8, size: 16 }; h.registered.add(BASE + 0x3F8);
  assert.throws(() => run(h), /bounded/);
});
test('linked register calls, linked conditional branches and system calls are not admitted', () => {
  for (const word of [0x4E800421, 0x409A0005, 0x44000002]) assert.throws(() => run(fixture([word])));
});
test('valid exception metadata remains mandatory', () => {
  const f = fixture(); f.metadata.pdata.size = 0; assert.throws(() => run(f));
});
