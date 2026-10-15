'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { verifyGame } = require('./verify-game.cjs');
fs.mkdirSync(path.join(__dirname, '..', 'out'), { recursive: true });
function fixture() {
  const root = fs.mkdtempSync(path.join(__dirname, '..', 'out', 'revision-test-'));
  const files = ['default.xex', 'sample.ast'].map((name, n) => {
    const data = Buffer.from('synthetic-' + n); fs.writeFileSync(path.join(root, name), data, { flag: 'wx' });
    return { path: name, size: data.length, sha256: crypto.createHash('sha256').update(data).digest('hex').toUpperCase() };
  });
  return { root, revision: { schema_version: 1, files } };
}
test('default check verifies lengths and executable hash; full check verifies all hashes', () => {
  const f = fixture(); assert.deepEqual(verifyGame(f.root, f.revision).map(r => r.sha256_verified), [true, false]);
  assert.deepEqual(verifyGame(f.root, f.revision, true).map(r => r.sha256_verified), [true, true]);
});
test('same-sized changed executable fails the default build guard', () => {
  const f = fixture(); fs.writeFileSync(path.join(f.root, 'default.xex'), 'synthetic-X');
  assert.throws(() => verifyGame(f.root, f.revision), /fingerprint/);
});
test('same-sized changed asset is caught by full verification, not claimed by length-only check', () => {
  const f = fixture(); fs.writeFileSync(path.join(f.root, 'sample.ast'), 'synthetic-X');
  assert.equal(verifyGame(f.root, f.revision)[1].sha256_verified, false);
  assert.throws(() => verifyGame(f.root, f.revision, true), /fingerprint/);
});
test('missing and shortened files fail before code generation', () => {
  const f = fixture(); f.revision.files[1].path = 'missing.ast'; assert.throws(() => verifyGame(f.root, f.revision));
  const g = fixture(); g.revision.files[1].size++; assert.throws(() => verifyGame(g.root, g.revision), /length/);
});
test('invalid manifest entries and traversal are rejected', () => {
  for (const mutate of [r => { r.schema_version = 2; }, r => { r.files = []; },
    r => { r.files[0].path = '../default.xex'; }, r => { r.files[0].sha256 = 'invalid'; },
    r => { r.files[0].size = -1; }, r => { r.files.push({ ...r.files[0] }); }]) {
    const f = fixture(); mutate(f.revision); assert.throws(() => verifyGame(f.root, f.revision));
  }
});
test('manifest must contain an executable and directory entries cannot stand in for files', () => {
  const f = fixture(); f.revision.files.shift(); assert.throws(() => verifyGame(f.root, f.revision), /default.xex/);
  const g = fixture(); fs.mkdirSync(path.join(g.root, 'directory')); g.revision.files[1].path = 'directory';
  assert.throws(() => verifyGame(g.root, g.revision), /type\/length/);
});
