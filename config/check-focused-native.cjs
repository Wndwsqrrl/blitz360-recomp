'use strict';

// Synthetic CLI checks only. No game code is executed or modified.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const cp = require('node:child_process'), assert = require('node:assert/strict');
function main(args) {
  if (args.length !== 1) throw new Error('Usage: node config/check-focused-native.cjs EMITTER_EXE');
  const emitter = path.resolve(args[0]);
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'blitz-focused-native-'));
  const fixture = path.join(directory, 'image.bin');
  const image = Buffer.alloc(0x1000);
  for (const [offset, words] of [[0x300, [0x38600007, 0x4E800020]],
    [0x320, [0x48000061, 0x4E800020]], [0x340, [0x00000001, 0x4E800020]],
    [0x360, [0x4C000024, 0x4E800020]], [0x380, [0x4E800020]]])
    words.forEach((word, n) => image.writeUInt32BE(word, offset + n * 4));
  fs.writeFileSync(fixture, image, { flag: 'wx' });
  let checks = 0;
  const run = input => cp.spawnSync(emitter, input, { encoding: 'utf8', windowsHide: true,
    timeout: 30000, maxBuffer: 1048576 });
  const good = (input, pattern) => {
    const result = run(input); assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, ''); assert.match(result.stdout, pattern); checks++;
  };
  const bad = input => {
    const result = run(input); assert.notEqual(result.status, 0);
    assert.doesNotMatch(result.stdout ?? '', /DEFINE_REX_FUNC\(/); checks++;
  };
  try {
    good([fixture, '0xA2000000', '0xA2000300', '8'], /ctx\.r3\.s64 = 7/);
    good([fixture, '0xA2000000', '0xA2000320', '8', '0xA2000380=sub_A2000380'],
      /ctx\.lr = 0xA2000324;[\s\S]*sub_A2000380\(ctx, base\)/);
    good(['--batch', fixture, '0xA2000000', '0xA2000300:8',
      '0xA2000320:8:0xA2000380=sub_A2000380'], /sub_A2000300[\s\S]*sub_A2000320/);
    bad([fixture, '0xA2000000', '0xA2000340', '8']); // undecodable opcode
    bad([fixture, '0xA2000000', '0xA2000360', '8']); // valid opcode without a builder
    bad([fixture, '0xA2000000', '0xA2000320', '8']); // unresolved direct call
    bad([fixture, '0xA2000000', '0xA2000301', '8']);
    bad([fixture, '0xA2000000', '0xA2000FFC', '8']);
    bad([fixture, '0xFFFFFF00', '0xFFFFFF00', '8']);
    bad(['--batch', fixture, '0xA2000000', '0xA2000300:8', '0xA2000300:8']);
    bad(['--batch', fixture, '0xA2000000', '0xA2000300:8', '0xA2000304:4']);
    bad(['--batch', fixture, '0xA2000000', '0xA2000300:8:0xA2000380=bad-name']);
  } finally {
    // Remove only the known synthetic fixture, then its now-empty unique directory.
    fs.unlinkSync(fixture); fs.rmdirSync(directory);
  }
  console.log(`${checks} synthetic native-emitter checks passed; no guest instructions executed.`);
}
if (require.main === module) {
  try { main(process.argv.slice(2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
