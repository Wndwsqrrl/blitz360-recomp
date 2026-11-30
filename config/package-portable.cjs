'use strict';
// Assembles a release ZIP in the layout of the other recomp projects:
// one "blitz360/" folder with the launcher, game executable, runtime DLLs,
// settings, RecompLauncher manifest, player README and licenses.
//
// Every game binary must match the candidate receipt, the tracked default
// settings are used (never a build-local file with personal overrides), and
// the source commit is recorded, so a release always names what it was built
// from. Original game files, generated code, logs, caches and saves are never
// staged.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const { execFileSync } = require('node:child_process');

const REPO = path.resolve(__dirname, '..');
const FOLDER = 'blitz360';
const CANDIDATE_FILES = ['blitz360.exe', 'rexruntime.dll', 'rexgpu-xenos.dll'];
const LAUNCHER = 'NFL Blitz Launcher.exe';
// Imported by the candidate binaries (dumpbin /dependents); everything else is
// a Windows 10/11 system DLL. Microsoft permits app-local copies of these files.
const VC_RUNTIME = ['msvcp140.dll', 'msvcp140_atomic_wait.dll', 'vcruntime140.dll', 'vcruntime140_1.dll'];
const FORBIDDEN = /\.(xex|ast|xml|log|pdb|ilk|obj|lib|cpp|h|inc)$/i;

function sha256File(file) {
  const hash = crypto.createHash('sha256'), fd = fs.openSync(file, 'r'), buffer = Buffer.alloc(1 << 20);
  try { let n; while ((n = fs.readSync(fd, buffer, 0, buffer.length, null))) hash.update(buffer.subarray(0, n)); }
  finally { fs.closeSync(fd); }
  return hash.digest('hex').toUpperCase();
}

function checkVersion(version) {
  if (typeof version !== 'string' || !/^v\d+\.\d+\.\d+(-[A-Za-z0-9.]+)?$/.test(version)) throw new Error('Version must look like v0.1.0 or v0.1.0-rc.1.');
  return version;
}

function readReceipt(file) {
  const receipt = JSON.parse(fs.readFileSync(file, 'utf8'));
  const files = new Map();
  for (const entry of receipt.candidate_files || []) {
    if (typeof entry.name !== 'string' || !Number.isSafeInteger(entry.bytes) || !/^[0-9A-F]{64}$/.test(entry.sha256 || '')) throw new Error('Invalid receipt entry.');
    files.set(entry.name.toLowerCase(), entry);
  }
  for (const name of CANDIDATE_FILES) if (!files.has(name)) throw new Error('Receipt does not record ' + name + '.');
  if (receipt.fast_callbacks || receipt.focused_callbacks || receipt.sdk_inputs?.fast_callbacks || receipt.sdk_inputs?.focused_callbacks) throw new Error('Receipt describes a local iteration build.');
  if (receipt.build_succeeded !== true) throw new Error('Receipt does not record a successful build.');
  return { receipt, files };
}

// The commit the package is built from; refuses uncommitted tracked changes
// so SOURCE.txt never names a commit that differs from the shipped source.
function sourceCommit(repo, allowDirty) {
  const git = args => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }).trim();
  const commit = git(['rev-parse', 'HEAD']);
  const dirty = git(['status', '--porcelain', '--untracked-files=no']);
  if (dirty && !allowDirty) throw new Error('Tracked files have uncommitted changes; commit them first.');
  return dirty ? commit + ' (with uncommitted changes)' : commit;
}

function findVcRuntime() {
  const roots = [];
  for (const base of ['C:/Program Files/Microsoft Visual Studio', 'C:/Program Files (x86)/Microsoft Visual Studio']) {
    if (!fs.existsSync(base)) continue;
    for (const year of fs.readdirSync(base)) for (const edition of safeDirs(path.join(base, year))) {
      const redist = path.join(base, year, edition, 'VC', 'Redist', 'MSVC');
      for (const version of safeDirs(redist)) {
        if (!/^\d+\.\d+\.\d+$/.test(version)) continue;
        for (const crt of safeDirs(path.join(redist, version, 'x64'))) {
          if (/^Microsoft\.VC\d+\.CRT$/.test(crt)) roots.push({ version, dir: path.join(redist, version, 'x64', crt) });
        }
      }
    }
  }
  roots.sort((a, b) => compareVersions(b.version, a.version));
  const found = roots.find(r => VC_RUNTIME.every(name => fs.existsSync(path.join(r.dir, name))));
  if (!found) throw new Error('No complete x64 Visual C++ runtime redistributable found; pass --vcruntime <dir>.');
  return found.dir;
}
function safeDirs(dir) { try { return fs.readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name); } catch { return []; } }
function compareVersions(a, b) { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; }

function fill(template, values) {
  return template.replace(/\{\{([A-Z0-9_]+)\}\}/g, (_, key) => {
    if (!(key in values)) throw new Error('Unknown template field ' + key + '.');
    return values[key];
  });
}

// Minimal deterministic ZIP writer (deflate, no ZIP64): entries are sorted and
// share one timestamp, so identical inputs give an identical archive.
const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xFFFFFFFF; for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function dosDateTime(date) {
  const time = (date.getUTCHours() << 11) | (date.getUTCMinutes() << 5) | (date.getUTCSeconds() >> 1);
  const day = ((date.getUTCFullYear() - 1980) << 9) | ((date.getUTCMonth() + 1) << 5) | date.getUTCDate();
  return { time, day };
}
function writeZip(zipFile, root, entries, date) {
  const { time, day } = dosDateTime(date), central = [], fd = fs.openSync(zipFile, 'wx');
  let offset = 0;
  const write = buf => { fs.writeSync(fd, buf); offset += buf.length; };
  try {
    for (const rel of entries) {
      const name = Buffer.from(rel, 'utf8'), isDir = rel.endsWith('/');
      const data = isDir ? Buffer.alloc(0) : fs.readFileSync(path.join(root, rel));
      const packed = isDir ? data : zlib.deflateRawSync(data, { level: 9 });
      const crc = crc32(data), method = isDir ? 0 : 8;
      if (offset + packed.length > 0xFFFFFFF0 || data.length > 0xFFFFFFF0) throw new Error('Package exceeds the non-ZIP64 size limit.');
      const local = Buffer.alloc(30);
      local.writeUInt32LE(0x04034B50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6);
      local.writeUInt16LE(method, 8); local.writeUInt16LE(time, 10); local.writeUInt16LE(day, 12);
      local.writeUInt32LE(crc, 14); local.writeUInt32LE(packed.length, 18); local.writeUInt32LE(data.length, 22);
      local.writeUInt16LE(name.length, 26); local.writeUInt16LE(0, 28);
      const header = Buffer.alloc(46);
      header.writeUInt32LE(0x02014B50, 0); header.writeUInt16LE(20, 4); header.writeUInt16LE(20, 6); header.writeUInt16LE(0x0800, 8);
      header.writeUInt16LE(method, 10); header.writeUInt16LE(time, 12); header.writeUInt16LE(day, 14);
      header.writeUInt32LE(crc, 16); header.writeUInt32LE(packed.length, 20); header.writeUInt32LE(data.length, 24);
      header.writeUInt16LE(name.length, 28); header.writeUInt32LE(isDir ? 0x10 : 0, 38); header.writeUInt32LE(offset, 42);
      central.push(Buffer.concat([header, name]));
      write(local); write(name); write(packed);
    }
    const start = offset, size = central.reduce((n, b) => n + b.length, 0);
    for (const b of central) write(b);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054B50, 0); end.writeUInt16LE(central.length, 8); end.writeUInt16LE(central.length, 10);
    end.writeUInt32LE(size, 12); end.writeUInt32LE(start, 16);
    write(end);
  } finally { fs.closeSync(fd); }
}

function listTree(root, rel = '') {
  const out = [];
  for (const d of fs.readdirSync(path.join(root, rel), { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
    const child = rel ? rel + '/' + d.name : d.name;
    if (d.isDirectory()) { out.push(child + '/'); out.push(...listTree(root, child)); }
    else if (d.isFile()) out.push(child);
    else throw new Error('Unexpected non-file entry: ' + child);
  }
  return out;
}

function packagePortable(options) {
  const version = checkVersion(options.version);
  const repo = options.repo || REPO;
  const { receipt, files } = readReceipt(options.receipt);
  const date = options.date || new Date();
  const name = 'blitz360-recomp-' + version + '-win64';
  const outDir = path.resolve(options.out);
  const work = path.join(outDir, name), stage = path.join(work, FOLDER), zipFile = path.join(outDir, name + '.zip');
  for (const target of [work, zipFile, zipFile + '.sha256']) if (fs.existsSync(target)) throw new Error('Refusing to replace existing ' + target);
  const commit = options.projectCommit || sourceCommit(repo, options.allowDirty);
  const vcDir = options.vcruntime || findVcRuntime();
  const launcher = options.launcher || path.join(repo, 'out', 'launcher', LAUNCHER);

  const plan = []; // [relative destination, source]
  for (const file of CANDIDATE_FILES) {
    const src = path.join(options.build, file), expected = files.get(file);
    if (!fs.existsSync(src) || fs.statSync(src).size !== expected.bytes || sha256File(src) !== expected.sha256) throw new Error(file + ' does not match the candidate receipt.');
    plan.push([file, src]);
  }
  if (!fs.existsSync(launcher)) throw new Error('Launcher not found: ' + launcher + ' (build it with dotnet publish; see BUILDING.md).');
  plan.push([LAUNCHER, launcher]);
  for (const file of VC_RUNTIME) {
    const src = path.join(vcDir, file);
    if (!fs.existsSync(src)) throw new Error('Visual C++ runtime file missing: ' + file);
    plan.push([file, src]);
  }
  plan.push(['blitz360.toml', path.join(repo, 'blitz360.toml')]);
  plan.push(['recomplauncher.json', path.join(repo, 'dist', 'recomplauncher.json')]);
  plan.push(['licenses/blitz360.txt', path.join(repo, 'LICENSE')]);
  plan.push(['licenses/THIRD_PARTY.md', path.join(repo, 'THIRD_PARTY.md')]);
  for (const file of fs.readdirSync(path.join(repo, 'dist', 'licenses')).sort()) {
    plan.push(['licenses/' + file, path.join(repo, 'dist', 'licenses', file)]);
  }
  for (const [dest] of plan) if (FORBIDDEN.test(dest) && !dest.startsWith('licenses/')) throw new Error('Refusing to stage ' + dest);
  JSON.parse(fs.readFileSync(path.join(repo, 'dist', 'recomplauncher.json'), 'utf8'));  // must be valid JSON

  const patches = (receipt.sdk_inputs?.patches || []).map(p => '  ' + p.name + '  SHA-256 ' + p.sha256).join('\r\n') || '  (none recorded)';
  const values = {
    VERSION: version,
    DATE: date.toISOString().slice(0, 10),
    PROJECT_COMMIT: commit,
    SDK_COMMIT: receipt.sdk_inputs?.sdk_commit || 'unknown',
    PATCHES: patches,
    COMPILER: receipt.sdk_inputs?.compiler || 'unknown',
    EXE_SHA256: files.get('blitz360.exe').sha256,
  };

  fs.mkdirSync(stage, { recursive: true });
  try {
    for (const [dest, src] of plan) {
      const target = path.join(stage, ...dest.split('/'));
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.copyFileSync(src, target, fs.constants.COPYFILE_EXCL);
    }
    for (const doc of ['README.txt', 'SOURCE.txt']) {
      const text = fill(fs.readFileSync(path.join(repo, 'dist', doc), 'utf8'), values).replace(/\r?\n/g, '\r\n');
      fs.writeFileSync(path.join(stage, doc), text, { flag: 'wx' });
    }
    const manifest = listTree(stage).filter(e => !e.endsWith('/')).map(e => sha256File(path.join(stage, ...e.split('/'))) + '  ' + e).join('\r\n') + '\r\n';
    fs.writeFileSync(path.join(stage, 'SHA256SUMS.txt'), manifest, { flag: 'wx' });
    const entries = [FOLDER + '/', ...listTree(stage).map(e => FOLDER + '/' + e)];
    writeZip(zipFile, work, entries, date);
  } catch (error) {
    fs.rmSync(work, { recursive: true, force: true }); fs.rmSync(zipFile, { force: true });
    throw error;
  }
  const zipHash = sha256File(zipFile);
  fs.writeFileSync(zipFile + '.sha256', zipHash + '  ' + path.basename(zipFile) + '\r\n', { flag: 'wx' });
  return { stage, zipFile, zipHash, commit, files: listTree(stage).filter(e => !e.endsWith('/')) };
}

module.exports = { packagePortable, writeZip, crc32, VC_RUNTIME, CANDIDATE_FILES, LAUNCHER, FOLDER };

if (require.main === module) try {
  const args = process.argv.slice(2), opts = {};
  const known = { '--version': 'version', '--build': 'build', '--receipt': 'receipt', '--out': 'out', '--vcruntime': 'vcruntime', '--launcher': 'launcher' };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--allow-dirty') { opts.allowDirty = true; continue; }
    if (!known[args[i]] || args[i + 1] === undefined) throw new Error('Usage: node config/package-portable.cjs --version <v0.1.0> --receipt <json> [--build <dir>] [--launcher <exe>] [--out <dir>] [--vcruntime <dir>] [--allow-dirty]');
    opts[known[args[i]]] = args[++i];
  }
  if (!opts.receipt) throw new Error('Pass --receipt <candidate-receipt.json> for the build being released.');
  opts.build ||= path.join(REPO, 'out', 'build', 'win-amd64-release');
  opts.out ||= path.join(REPO, 'out', 'release');
  const result = packagePortable(opts);
  console.log('Source commit: ' + result.commit);
  console.log('Staged ' + result.files.length + ' files: ' + result.stage);
  console.log('Archive: ' + result.zipFile);
  console.log('SHA-256: ' + result.zipHash);
} catch (error) { console.error('Packaging failed: ' + error.message); process.exitCode = 1; }
