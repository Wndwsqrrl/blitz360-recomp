'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Package, safeName, dataOffset, hashOffset } = require('./extract-stfs.cjs');
fs.mkdirSync(path.join(__dirname, '..', 'out'), { recursive: true });
const fixtures = fs.mkdtempSync(path.join(__dirname, '..', 'out', 'import-tests-'));
let serial = 0;
function fixture(mutate = () => {}) {
  const b = Buffer.alloc(0xD000); b.write('LIVE');
  b.writeUInt32BE(0xA000, 0x340); b.writeUInt32BE(0xD0000, 0x344);
  b.writeUInt32BE(0x58411235, 0x360); b[0x37B] = 1;
  b.writeUInt16LE(1, 0x37C); b.writeUInt32BE(2, 0x395);
  b.fill(0xFF, 0xA015, 0xA018); b.fill(0xFF, 0xA02D, 0xA030);
  b.write('default.xex', 0xB000); b[0xB028] = 11;
  b[0xB029] = 1; b[0xB02F] = 1; b.writeUInt16BE(0xFFFF, 0xB032);
  b.writeUInt32BE(8, 0xB034); b.write('XEX2test', 0xC000);
  mutate(b);
  crypto.createHash('sha1').update(b.subarray(0xB000, 0xC000)).digest().copy(b, 0xA000);
  crypto.createHash('sha1').update(b.subarray(0xC000, 0xD000)).digest().copy(b, 0xA018);
  const file = path.join(fixtures, 'package-' + serial++); fs.writeFileSync(file, b, { flag: 'wx' });
  return file;
}
function inspect(file, body) { const p = new Package(file); try { return body(p); } finally { p.close(); } }
test('safe names reject traversal, separators, Windows aliases and alternate streams', () => {
  for (const name of ['', '.', '..', '../file', 'dir/file', 'dir\\file', 'C:asset', 'name.', 'name ', 'CON', 'nul.txt', 'COM1', 'LPT9', 'a\0b']) {
    assert.throws(() => safeName(name));
  }
  assert.equal(safeName('qkl_boot.ast'), 'qkl_boot.ast');
});
test('block offsets account for all three hash levels', () => {
  assert.equal(dataOffset(0, 0xA000), 0xB000);
  assert.equal(dataOffset(169, 0), 170 * 4096);
  assert.equal(dataOffset(170, 0), 173 * 4096);
  assert.equal(hashOffset(170, 0), 172 * 4096);
  assert.equal(dataOffset(28900, 0), 29074 * 4096);
  assert.throws(() => dataOffset(-1, 0)); assert.throws(() => dataOffset(0xFFFFFF, 0));
});
test('valid read-only package lists, extracts, verifies hashes and never overwrites', () => {
  inspect(fixture(), p => {
    const entries = p.entries(); assert.equal(entries.length, 1); assert.equal(entries[0].path, 'default.xex');
    const dest = path.join(fixtures, 'extract-' + serial++), result = p.extract(dest, entries);
    assert.equal(result.extracted_bytes, 8); assert.equal(result.data_block_sha1_verified, true);
    assert.equal(result.package_signature_verified, false);
    assert.equal(fs.readFileSync(path.join(dest, 'default.xex'), 'utf8'), 'XEX2test');
    assert.equal(result.files[0].sha256, crypto.createHash('sha256').update('XEX2test').digest('hex').toUpperCase());
    assert.throws(() => p.extract(dest, entries), /already exists/);
  });
});
test('mutable packages, SVOD, invalid headers and unmapped allocations are rejected', () => {
  for (const mutate of [b => b.write('CON '), b => { b[0x37B] = 0; }, b => b.writeUInt32BE(1, 0x3A9),
    b => b.writeUInt32BE(0x100, 0x340), b => b.writeUInt32BE(3, 0x395), b => b.writeUInt16LE(0, 0x37C)]) {
    assert.throws(() => new Package(fixture(mutate)));
  }
});
test('path and parent checks reject malformed entries before extraction', () => {
  for (const mutate of [b => b.write('../bad.xex!', 0xB000), b => { b[0xB028] = 41; },
    b => b.writeUInt16BE(0, 0xB032), b => b.writeUInt16BE(5, 0xB032)]) {
    inspect(fixture(mutate), p => assert.throws(() => p.entries()));
  }
});
test('file size, overlapping allocation and cyclic or short chains are rejected', () => {
  for (const mutate of [b => b.writeUInt32BE(4097, 0xB034), b => { b[0xB02F] = 0; },
    b => b.fill(0, 0xA02D, 0xA030), b => { b[0xB02F] = 5; }]) {
    inspect(fixture(mutate), p => assert.throws(() => p.entries()));
  }
});
test('corrupted table and file data fail their SHA-1 checks', () => {
  for (const offset of [0xB000, 0xC000]) {
    const file = fixture(), fd = fs.openSync(file, 'r+'); fs.writeSync(fd, Buffer.from([0xFF]), 0, 1, offset); fs.closeSync(fd);
    inspect(file, p => assert.throws(() => {
      const entries = p.entries(); p.extract(path.join(fixtures, 'corrupt-' + serial++), entries);
    }, /SHA-1 mismatch/));
  }
});
test('duplicate case-insensitive paths are rejected', () => {
  inspect(fixture(b => b.copy(b, 0xB040, 0xB000, 0xB040)), p => assert.throws(() => p.entries(), /Duplicate/));
});
