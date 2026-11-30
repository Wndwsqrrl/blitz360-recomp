'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const { packagePortable, crc32, VC_RUNTIME, CANDIDATE_FILES, LAUNCHER, FOLDER } = require('./package-portable.cjs');

const OUT = path.join(__dirname, '..', 'out');
fs.mkdirSync(OUT, { recursive: true });
const DATE = new Date(Date.UTC(2026, 10, 30, 12, 0, 0));
const COMMIT = 'c'.repeat(40);
const sha = data => crypto.createHash('sha256').update(data).digest('hex').toUpperCase();

function fixture(receiptExtra = {}) {
  const root = fs.mkdtempSync(path.join(OUT, 'package-test-'));
  const build = path.join(root, 'build'), vc = path.join(root, 'vc');
  fs.mkdirSync(build); fs.mkdirSync(vc);
  const candidate_files = CANDIDATE_FILES.map(name => {
    const data = Buffer.from('synthetic candidate ' + name);
    fs.writeFileSync(path.join(build, name), data);
    return { name, bytes: data.length, sha256: sha(data) };
  });
  // Build-local settings with personal overrides must never be packaged.
  fs.writeFileSync(path.join(build, 'blitz360.toml'), 'license_mask = 1\nd3d12_adapter = 1\n');
  fs.writeFileSync(path.join(build, 'stray.log'), 'not packaged');
  for (const name of VC_RUNTIME) fs.writeFileSync(path.join(vc, name), 'synthetic runtime ' + name);
  const launcher = path.join(root, LAUNCHER);
  fs.writeFileSync(launcher, 'synthetic launcher');
  const receipt = path.join(root, 'receipt.json');
  fs.writeFileSync(receipt, JSON.stringify({
    build_succeeded: true,
    sdk_inputs: { sdk_commit: '1'.repeat(40), compiler: 'synthetic', patches: [{ name: '0001-x.patch', sha256: 'A'.repeat(64) }], fast_callbacks: false, focused_callbacks: false },
    candidate_files, ...receiptExtra,
  }));
  return { root, build, vc, launcher, receipt, out: path.join(root, 'out') };
}
const run = (f, extra = {}) => packagePortable({ version: 'v0.1.0', build: f.build, receipt: f.receipt, out: f.out, vcruntime: f.vc, launcher: f.launcher, projectCommit: COMMIT, date: DATE, ...extra });

function readZip(file) {
  const buf = fs.readFileSync(file), end = buf.lastIndexOf(Buffer.from([0x50, 0x4B, 0x05, 0x06]));
  assert.ok(end >= 0, 'end of central directory');
  const count = buf.readUInt16LE(end + 10), entries = new Map();
  let p = buf.readUInt32LE(end + 16);
  for (let i = 0; i < count; i++) {
    assert.equal(buf.readUInt32LE(p), 0x02014B50);
    const method = buf.readUInt16LE(p + 10), crc = buf.readUInt32LE(p + 16), packed = buf.readUInt32LE(p + 20), size = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28), extraLen = buf.readUInt16LE(p + 30), commentLen = buf.readUInt16LE(p + 32), offset = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    const dataStart = offset + 30 + buf.readUInt16LE(offset + 26) + buf.readUInt16LE(offset + 28);
    const raw = buf.subarray(dataStart, dataStart + packed), data = method === 8 ? zlib.inflateRawSync(raw) : raw;
    assert.equal(data.length, size, name + ' size'); assert.equal(crc32(data), crc, name + ' CRC');
    entries.set(name, data);
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

test('packages the receipt candidate in the release layout with launcher, manifest and notices', () => {
  const f = fixture(), result = run(f);
  assert.equal(path.basename(result.zipFile), 'blitz360-recomp-v0.1.0-win64.zip');
  const prefix = FOLDER + '/', zip = readZip(result.zipFile);
  assert.ok([...zip.keys()].every(n => n.startsWith(prefix)), 'everything inside one top-level folder');
  const names = [...zip.keys()].filter(n => !n.endsWith('/')).map(n => n.slice(prefix.length)).sort();
  for (const name of [...CANDIDATE_FILES, ...VC_RUNTIME, LAUNCHER, 'blitz360.toml', 'recomplauncher.json', 'README.txt', 'SOURCE.txt',
    'SHA256SUMS.txt', 'licenses/blitz360.txt', 'licenses/THIRD_PARTY.md', 'licenses/FFmpeg-LGPL-2.1.txt', 'licenses/dotnet-LICENSE.txt']) {
    assert.ok(names.includes(name), 'missing ' + name);
  }
  assert.ok(!names.some(n => /\.(xex|ast|log)$/i.test(n) || n === 'stray.log' || n.startsWith('game/')), 'no game data or logs');
  const toml = zip.get(prefix + 'blitz360.toml').toString('utf8');
  assert.equal(toml, fs.readFileSync(path.join(__dirname, '..', 'blitz360.toml'), 'utf8'), 'tracked settings, not build-local');
  assert.doesNotMatch(toml, /^d3d12_adapter/m, 'no machine-specific GPU choice');
  const manifest = JSON.parse(zip.get(prefix + 'recomplauncher.json').toString('utf8'));
  assert.equal(manifest.repo, 'Wndwsqrrl/blitz360-recomp');
  assert.deepEqual(manifest.prepare.program, [LAUNCHER]);
  assert.deepEqual(manifest.start.program, ['blitz360.exe']);
  assert.deepEqual(manifest.inputs[0].check.ids, ['58411235']);
  for (const doc of ['README.txt', 'SOURCE.txt']) {
    const text = zip.get(prefix + doc).toString('utf8');
    assert.doesNotMatch(text, /\{\{|\}\}/, doc + ' placeholders filled');
  }
  assert.match(zip.get(prefix + 'SOURCE.txt').toString('utf8'), new RegExp(COMMIT + '[\\s\\S]*1{40}[\\s\\S]*0001-x\\.patch'));
  const sums = zip.get(prefix + 'SHA256SUMS.txt').toString('utf8').trim().split(/\r\n/);
  assert.equal(sums.length, names.length - 1);
  for (const line of sums) { const [hash, name] = line.split('  '); assert.equal(sha(zip.get(prefix + name)), hash, name); }
  assert.equal(fs.readFileSync(result.zipFile + '.sha256', 'utf8'), result.zipHash + '  blitz360-recomp-v0.1.0-win64.zip\r\n');
  assert.equal(sha(fs.readFileSync(result.zipFile)), result.zipHash);
});

test('identical inputs produce an identical archive', () => {
  const f = fixture(), a = run(f), b = run(f, { out: path.join(f.root, 'out2') });
  assert.equal(a.zipHash, b.zipHash);
});

test('binary that differs from the receipt is refused and leaves nothing behind', () => {
  const f = fixture();
  fs.writeFileSync(path.join(f.build, 'rexruntime.dll'), 'synthetic candidate rexruntime.dlX');
  assert.throws(() => run(f), /rexruntime\.dll does not match/);
  assert.ok(!fs.existsSync(path.join(f.out, 'blitz360-recomp-v0.1.0-win64')) && !fs.existsSync(path.join(f.out, 'blitz360-recomp-v0.1.0-win64.zip')));
});

test('existing package output is never replaced', () => {
  const f = fixture(); run(f);
  assert.throws(() => run(f), /Refusing to replace/);
});

test('iteration builds, failed builds, missing launcher or runtime files and bad versions are refused', () => {
  assert.throws(() => run(fixture({ fast_callbacks: true })), /iteration/);
  assert.throws(() => run(fixture({ build_succeeded: false })), /successful build/);
  const f = fixture(); fs.rmSync(path.join(f.vc, 'vcruntime140_1.dll'));
  assert.throws(() => run(f), /vcruntime140_1\.dll/);
  const g = fixture(); fs.rmSync(g.launcher);
  assert.throws(() => run(g), /Launcher not found/);
  for (const version of ['', '0.1.0', 'v1', 'v0.1.0/../x', 'v0.1.0 rc']) assert.throws(() => run(fixture(), { version }), /Version/);
});
