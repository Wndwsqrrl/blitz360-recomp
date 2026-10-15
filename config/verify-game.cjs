'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
function verifyGame(root, revision, full = false) {
  if (revision.schema_version !== 1 || !Array.isArray(revision.files) || !revision.files.length) throw new Error('Invalid revision manifest.');
  const names = new Set(), results = [];
  for (const entry of revision.files) {
    if (typeof entry.path !== 'string' || !/^[A-Za-z0-9_.-]+$/.test(entry.path) ||
        ['.', '..'].includes(entry.path) || names.has(entry.path.toLowerCase()) ||
        !Number.isSafeInteger(entry.size) || entry.size < 0 || !/^[0-9A-F]{64}$/.test(entry.sha256)) {
      throw new Error('Invalid revision file entry.');
    }
    names.add(entry.path.toLowerCase());
    const file = path.join(root, entry.path), stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.size !== entry.size) throw new Error('Game file type/length mismatch: ' + entry.path);
    const checkHash = full || entry.path.toLowerCase() === 'default.xex';
    if (checkHash) {
      const fd = fs.openSync(file, 'r'), hash = crypto.createHash('sha256'), buffer = Buffer.alloc(1024 * 1024);
      try { let count; while ((count = fs.readSync(fd, buffer, 0, buffer.length, null))) hash.update(buffer.subarray(0, count)); }
      finally { fs.closeSync(fd); }
      if (hash.digest('hex').toUpperCase() !== entry.sha256) throw new Error('Game file fingerprint mismatch: ' + entry.path);
    }
    results.push({ path: entry.path, sha256_verified: checkHash });
  }
  if (!names.has('default.xex')) throw new Error('Revision does not include default.xex.');
  return results;
}
module.exports = { verifyGame };
if (require.main === module) try {
  const args = process.argv.slice(2);
  if (args.some(a => a !== '--full') || args.length > 1) throw new Error('Usage: node config/verify-game.cjs [--full]');
  const root = path.resolve(__dirname, '..', 'game', 'extracted');
  const result = verifyGame(root, JSON.parse(fs.readFileSync(path.join(__dirname, 'game-revision.json'), 'utf8')), args.includes('--full'));
  console.log('Game revision verified: ' + result.length + ' file lengths; ' + result.filter(r => r.sha256_verified).length + ' SHA-256 checks.');
} catch (error) { console.error('Game verification failed: ' + error.message); process.exitCode = 1; }
