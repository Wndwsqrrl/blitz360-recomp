'use strict';

// Read-only LIVE/PIRS import, following the NHL recomp STFS block layout.
// Mutable CON packages and SVOD are deliberately outside this importer's scope.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const BLOCK = 0x1000, LEVEL = 0xAA, END = 0xFFFFFF;
const u24le = (b, n) => b[n] | (b[n + 1] << 8) | (b[n + 2] << 16);
const u24be = (b, n) => (b[n] << 16) | (b[n + 1] << 8) | b[n + 2];
const fail = message => { throw new Error(message); };
function safeName(name) {
  if (!name || name === '.' || name === '..' || /[\\/<>:"|?*\x00-\x1F]/.test(name) ||
      /[. ]$/.test(name) || /^(CON|PRN|AUX|NUL|COM[0-9]|LPT[0-9])(?:\.|$)/i.test(name)) {
    fail('Unsafe package entry name.');
  }
  return name;
}
function dataOffset(index, start) {
  if (!Number.isInteger(index) || index < 0 || index >= END) fail('Invalid block index.');
  let block = index, level = LEVEL;
  for (let n = 0; n < 3; n++, level *= LEVEL) {
    block += Math.floor((index + level) / level);
    if (index < level) break;
  }
  return start + block * BLOCK;
}
function hashOffset(index, start) {
  let block = 0;
  if (index >= LEVEL) {
    block = Math.floor(index / LEVEL) * 0xAB + Math.floor(index / 0x70E4) + 1;
    if (index >= 0x70E4) block++;
  }
  return start + block * BLOCK;
}
class Package {
  constructor(file) {
    this.fd = fs.openSync(file, 'r'); this.hashes = new Map();
    try {
      const stat = fs.fstatSync(this.fd);
      if (!stat.isFile() || stat.size < 0xB000) fail('Package is not a complete regular file.');
      this.length = stat.size;
      const h = this.read(0, BLOCK), magic = h.toString('ascii', 0, 4);
      if (!['LIVE', 'PIRS'].includes(magic) || !(h[0x37B] & 1) || h.readUInt32BE(0x3A9) !== 0) {
        fail('Only read-only LIVE/PIRS STFS packages are supported.');
      }
      const headerSize = h.readUInt32BE(0x340);
      this.start = Math.ceil(headerSize / BLOCK) * BLOCK;
      if (headerSize < 0x971A || this.start >= this.length) fail('Invalid package header size.');
      this.blockCount = h.readUInt32BE(0x395);
      if (!this.blockCount || this.blockCount >= END || dataOffset(this.blockCount - 1, this.start) + BLOCK > this.length) {
        fail('Declared data blocks extend outside the package.');
      }
      this.tableCount = h.readUInt16LE(0x37C); this.tableStart = u24le(h, 0x37E);
      if (!this.tableCount || this.tableCount > this.blockCount) fail('Invalid file table count.');
      this.info = { magic, title_id: '0x' + h.readUInt32BE(0x360).toString(16).toUpperCase(),
        content_type: '0x' + h.readUInt32BE(0x344).toString(16).toUpperCase(),
        display_name: Buffer.from(h.subarray(0x411, 0x491)).swap16().toString('utf16le').split('\0')[0],
        source_size: this.length, allocated_blocks: this.blockCount };
    } catch (error) { this.close(); throw error; }
  }
  close() { if (this.fd !== undefined) { fs.closeSync(this.fd); this.fd = undefined; } }
  read(offset, count) {
    if (!Number.isSafeInteger(offset) || offset < 0 || offset + count > this.length) fail('Read outside package bounds.');
    const b = Buffer.alloc(count); let done = 0;
    while (done < count) {
      const n = fs.readSync(this.fd, b, done, count - done, offset + done);
      if (!n) fail('Truncated package read.'); done += n;
    }
    return b;
  }
  record(index) {
    if (!Number.isInteger(index) || index < 0 || index >= this.blockCount) fail('Block chain outside declared data.');
    const offset = hashOffset(index, this.start);
    if (!this.hashes.has(offset)) this.hashes.set(offset, this.read(offset, BLOCK));
    return this.hashes.get(offset).subarray((index % LEVEL) * 24, (index % LEVEL + 1) * 24);
  }
  verify(index, bytes) {
    if (!crypto.createHash('sha1').update(bytes).digest().equals(this.record(index).subarray(0, 20))) {
      fail('STFS data-block SHA-1 mismatch.');
    }
  }
  chain(start, count) {
    if (!Number.isInteger(count) || count < 0 || count > this.blockCount) fail('Invalid block count.');
    const result = [], seen = new Set(); let index = start;
    for (let n = 0; n < count; n++) {
      if (seen.has(index)) fail('Cyclic block chain.'); seen.add(index);
      const record = this.record(index); result.push(index); index = u24be(record, 21);
    }
    if (count && index !== END) fail('Block chain length does not match its declared count.');
    return result;
  }
  entries() {
    const table = this.chain(this.tableStart, this.tableCount), raw = [], used = new Set(table);
    for (const index of table) {
      const b = this.read(dataOffset(index, this.start), BLOCK); this.verify(index, b);
      for (let p = 0; p < BLOCK; p += 64) {
        const size = b[p + 40] & 63;
        if (!size) { raw.push(null); continue; }
        if (size > 40) fail('Invalid directory name length.');
        raw.push({ name: safeName(b.toString('latin1', p, p + size)),
          directory: !!(b[p + 40] & 128), parent: b.readUInt16BE(p + 50),
          blocks: u24le(b, p + 41), start: u24le(b, p + 47), size: b.readUInt32BE(p + 52) });
      }
    }
    const resolve = (index, seen = new Set()) => {
      if (seen.has(index) || !raw[index]) fail('Invalid or cyclic parent entry.'); seen.add(index);
      const e = raw[index];
      if (e.parent === 0xFFFF) return e.name;
      if (!raw[e.parent]?.directory) fail('Parent entry is not a directory.');
      return resolve(e.parent, seen) + '/' + e.name;
    };
    const paths = new Set(), entries = [];
    raw.forEach((e, index) => {
      if (!e) return;
      const name = resolve(index), key = name.toLowerCase();
      if (paths.has(key)) fail('Duplicate case-insensitive output path.'); paths.add(key);
      const blocks = e.directory ? [] : this.chain(e.start, e.blocks);
      if (!e.directory && Math.ceil(e.size / BLOCK) !== blocks.length) fail('File size and allocation do not agree.');
      for (const block of blocks) { if (used.has(block)) fail('Overlapping package file allocations.'); used.add(block); }
      entries.push({ path: name, directory: e.directory, size: e.size, blocks });
    });
    return entries;
  }
  extract(destination, entries) {
    const requested = path.resolve(destination), parent = fs.realpathSync(path.dirname(requested));
    const target = path.join(parent, path.basename(requested));
    if (fs.existsSync(target) || (() => { try { fs.lstatSync(target); return true; } catch { return false; } })()) {
      fail('Extraction target already exists; choose a new staging directory.');
    }
    fs.mkdirSync(target);
    const hashes = [];
    for (const e of entries) {
      const dest = path.join(target, ...e.path.split('/'));
      if (e.directory) { fs.mkdirSync(dest, { recursive: true }); continue; }
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      const fd = fs.openSync(dest, 'wx'), hash = crypto.createHash('sha256'); let written = 0;
      try {
        for (let n = 0; n < e.blocks.length;) {
          const first = n, offset = dataOffset(e.blocks[n], this.start);
          while (n + 1 < e.blocks.length && n - first < 255 &&
              dataOffset(e.blocks[n + 1], this.start) === offset + (n - first + 1) * BLOCK) n++;
          const b = this.read(offset, (n - first + 1) * BLOCK);
          for (let k = first; k <= n; k++) this.verify(e.blocks[k], b.subarray((k - first) * BLOCK, (k - first + 1) * BLOCK));
          const chunk = b.subarray(0, Math.min(b.length, e.size - written)); hash.update(chunk);
          let done = 0;
          while (done < chunk.length) { const count = fs.writeSync(fd, chunk, done, chunk.length - done); if (!count) fail('Short output write.'); done += count; }
          written += chunk.length; n++;
        }
      } finally { fs.closeSync(fd); }
      if (written !== e.size || fs.statSync(dest).size !== e.size) fail('Extracted file length mismatch.');
      hashes.push({ path: e.path, size: e.size, sha256: hash.digest('hex').toUpperCase() });
    }
    return { ...this.info, files: hashes, data_block_sha1_verified: true,
      package_signature_verified: false, extracted_bytes: hashes.reduce((s, e) => s + e.size, 0) };
  }
}
function main(args) {
  if (!['--list', '--extract'].includes(args[0]) || args.length !== (args[0] === '--list' ? 2 : 3)) {
    fail('Usage: node config/extract-stfs.cjs --list PACKAGE | --extract PACKAGE NEW_DIRECTORY');
  }
  const p = new Package(args[1]);
  try {
    const entries = p.entries();
    const result = args[0] === '--list' ? { ...p.info, entries: entries.map(({ blocks, ...e }) => ({ ...e, blocks: blocks.length })) } : p.extract(args[2], entries);
    console.log(JSON.stringify(result, null, 2));
  } finally { p.close(); }
}
module.exports = { Package, safeName, dataOffset, hashOffset };
if (require.main === module) try { main(process.argv.slice(2)); } catch (error) { console.error('Import failed: ' + error.message); process.exitCode = 1; }
