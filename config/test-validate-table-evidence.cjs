'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { validateInventory, sha256 } = require('./validate-table-evidence.cjs');
const { reviewBatches, classify } = require('./review-callback-batches.cjs');

// In-memory synthetic fixtures only; no game files or reports are written.
const BASE = 0xA2000000;
const address = rva => BASE + rva;
function fixture() {
  const image = Buffer.alloc(0x1000);
  const source = { sha256: sha256(Buffer.from('synthetic-source')), size: 16 };
  const section = (name, rva, size, flags) => ({ name, rva, address: address(rva),
    virtual_size: size, mapped_size: size, characteristics: flags });
  const metadata = { schema_version: 1, source_size: source.size,
    image_base: BASE, image_size: image.length, pdata: { rva: 0xA00, size: 24 },
    sections: [section('.text', 0x100, 0x700, 0x60000020),
      section('.rdata', 0x800, 0x200, 0x40000040),
      section('.pdata', 0xA00, 0x40, 0x40000040),
      section('.data', 0xD00, 0x80, 0xC0000040)] };
  const words = (rva, values) => values.forEach((v, n) => image.writeUInt32BE(v >>> 0, rva + n * 4));
  words(0x100, [0x3D60A200, 0x38800001, 0x394B0800, 0x90830004, 0x91430000]);
  words(0x180, [0x3D60A200, 0x394B0840, 0x915F0034]);
  words(0x200, [0x38600000, 0x4E800020]);
  words(0x4FC, [0x4E800020, 0x81630000, 0x3C806361, 0x60846C6C,
    0x814B002C, 0x7D4903A6, 0x4E800420]);
  words(0x51C, [0x4E800020, 0x80630028, 0x4E800020,
    0x38600000, 0x4E800020]);
  words(0x530, [0x3D60A200, 0x3C806361, 0x60846C6C, 0x806B0D00,
    0x81430000, 0x812A0030, 0x7D2903A6, 0x4E800420]);
  for (let rva = 0x800; rva <= 0x840; rva += 4) words(rva, [address(0x200)]);
  [0x500, 0x520, 0x528, 0x530].forEach((rva, n) => words(0x800 + n * 4, [address(rva)]));
  [0x100, 0x180, 0x200].forEach((rva, n) => words(0xA00 + n * 8,
    [address(rva), (0x20 / 4) << 8]));
  const proof = (owner, first, store, reg, offset) => ({ function: address(owner),
    window_start: address(first), store: address(store), object_register: reg, object_offset: offset });
  const inventory = { schema_version: 1, source_xex_sha256: source.sha256,
    source_xex_size: source.size, loaded_image_sha256: sha256(image), tables: [{
      id: 'synthetic-interface', start: address(0x800), end: address(0x840), slot_count: 16,
      constructors: [proof(0x100, 0x100, 0x110, 3, 0)],
      end_boundary: { kind: 'adjacent-constructed-table', address: address(0x840),
        constructors: [proof(0x180, 0x180, 0x188, 31, 52)] },
      reviewed_leaves: [0x500, 0x520, 0x528, 0x530].map(address)
    }] };
  return { image, metadata, source, inventory,
    registered: new Set([address(0x100), address(0x180), address(0x200)]) };
}
function run(f) { return validateInventory(f.image, f.metadata, f.registered, f.inventory, f.source); }

function partialFixture() {
  const f = fixture();
  f.inventory.tables[0].reviewed_leaves.pop();
  f.inventory.tables[0].unreviewed_leaves = [address(0x530)];
  return f;
}
test('explicit partial table review keeps unresolved entries visible and unregistered', () => {
  const f = partialFixture(), report = run(f), table = report.tables[0];
  assert.equal(report.validated, true); assert.equal(table.fully_reviewed, false);
  assert.equal(report.missing_count, 3); assert.equal(report.unreviewed_count, 1);
  assert.deepEqual(table.unreviewed, [{ address: '0xA2000530', slots: ['0xA200080C'] }]);
  assert.equal(table.reviewed_callbacks.some(c => c.address === '0xA2000530'), false);
  assert.equal(f.registered.has(address(0x530)), false);
  changeWord(f, 0x530, 0x12345678); // Unreviewed bytes are not accepted implementations.
  assert.equal(run(f).unreviewed_count, 1);
});
test('partial review requires the exact unresolved ledger, with no omitted, duplicate or invented entries', () => {
  for (const value of [undefined, null, {}, [], [address(0x530), address(0x530)],
    [address(0x534)], [address(0x500)], [address(0x530), address(0x600)]]) {
    const f = partialFixture(); f.inventory.tables[0].unreviewed_leaves = value;
    assert.throws(() => run(f));
  }
});
test('unresolved entries cannot be promoted to accepted callbacks without an exact body proof', () => {
  const f = partialFixture(); changeWord(f, 0x530, 0x12345678);
  f.inventory.tables[0].unreviewed_leaves = [];
  f.inventory.tables[0].reviewed_leaves.push(address(0x530));
  assert.throws(() => run(f), /supported leaf pattern/);
});
test('partial reviews retain constructor, storage, boundary and PDATA-interior checks for all slots', () => {
  for (const mutate of [f => f.registered.delete(address(0x100)),
    f => changeWord(f, 0x110, 0x91430004),
    f => { f.metadata.sections[1].characteristics = 0xC0000040; },
    f => { f.inventory.tables[0].end_boundary.kind = 'non-code'; },
    f => changeWord(f, 0x80C, address(0x104)),
    f => changeWord(f, 0x80C, address(0xD00))]) {
    const f = partialFixture(); mutate(f); assert.throws(() => run(f));
  }
});
test('partial reviews still reject altered accepted instructions and unregistered dispatchers', () => {
  const f = partialFixture(); changeWord(f, 0x514, 0x4E800421);
  assert.throws(() => run(f), /supported leaf pattern/);
  const g = partialFixture(); g.registered.delete(address(0x200));
  assert.throws(() => run(g));
});
test('resolved ledger entries require an explicit update using actual registrations', () => {
  const f = partialFixture(); f.registered.add(address(0x530));
  assert.throws(() => run(f), /stale unresolved ledger/);
  f.inventory.tables[0].unreviewed_leaves = [];
  assert.equal(run(f).unreviewed_count, 0); assert.equal(run(f).tables[0].fully_reviewed, true);
});

test('explicit pointer-only inventory uses original pointer proofs without inventing a table', () => {
  const f = pointerFixture(); f.inventory.tables = []; f.inventory.pointer_only = true;
  const result = run(f); assert.equal(result.tables.length, 0); assert.equal(result.pointer_callbacks.length, 1);
  const empty = fixture(); empty.inventory.tables = []; empty.inventory.pointer_only = true;
  assert.equal(run(empty).missing_count, 0);
});
test('empty tables fail without explicit mode; mixed or nonboolean modes fail', () => {
  const f = fixture(); f.inventory.tables = []; assert.throws(() => run(f), /explicit pointer-only/);
  for (const mode of [1, 'true', null]) { const g = fixture(); g.inventory.pointer_only = mode; assert.throws(() => run(g)); }
  const g = fixture(); g.inventory.pointer_only = true; assert.throws(() => run(g), /cannot claim/);
});

const RECORD_ACCUMULATOR_WORDS = [0x38600000, 0x2B040000, 0x4D9A0020, 0xA124028A,
  0x2B090000, 0x419A004C, 0x3944000D, 0x7D2903A6, 0x896A0000, 0x2B0B0000,
  0x419A001C, 0x2B0B0001, 0x419A0014, 0x2B0B0009, 0x419A000C, 0x2B0B000D,
  0x409A0010, 0xA16AFFF9, 0x7D6B0734, 0x7C6B1A14, 0x394A0010, 0x4200FFCC,
  0x2F030000, 0x4C9A0020, 0x2B090001, 0x4C9A0020, 0x8964028F, 0x2B0B0000,
  0x4D9A0020, 0x8964000D, 0x2F0B0003, 0x419A0024, 0x2F0B0004, 0x419A001C,
  0x2F0B0006, 0x419A0014, 0x2F0B0007, 0x419A000C, 0x2F0B0008, 0x4C9A0020,
  0xA1640006, 0x7D630734, 0x4E800020];
function boundedWordsFixture(words, extent = words.length * 4) {
  const f = fixture(); f.inventory.tables[0].reviewed_leaves[3] = address(0x600);
  changeWord(f, 0x80C, address(0x600)); changeWord(f, 0x5FC, 0x4E800420);
  words.forEach((word, n) => changeWord(f, 0x600 + n * 4, word));
  f.registered.add(address(0x600 + extent));
  if (extent >= words.length * 4) changeWord(f, 0x600 + extent, 0x4E800020);
  return f;
}

test('object-address return preserves original r3+376 and its independent next entry', () => {
  const f = boundedWordsFixture([0x38630178, 0x4E800020]), c = run(f).tables[0].reviewed_callbacks[3];
  assert.equal(c.size, 8); assert.equal(c.pattern, 'object-address-return');
  assert.equal(c.receiver_adjustment, 376); assert.equal(c.next_registered_entry, '0xA2000608');
  assert.equal(c.underlying_target, undefined);
});
test('object-address return rejects changed register, offset, terminal and missing following entry', () => {
  for (const words of [[0x38630177, 0x4E800020], [0x38630179, 0x4E800020],
    [0x38840178, 0x4E800020], [0x38630178, 0x4E800420]]) {
    assert.throws(() => run(boundedWordsFixture(words)));
  }
  const f = boundedWordsFixture([0x38630178, 0x4E800020]); f.registered.delete(address(0x608));
  assert.throws(() => run(f), /following boundary/);
});
test('record accumulator retains all 43 words, counted loop, signed loads and final fallback', () => {
  const f = boundedWordsFixture(RECORD_ACCUMULATOR_WORDS), c = run(f).tables[0].reviewed_callbacks[3];
  assert.equal(c.pattern, 'argument-record-accumulator'); assert.equal(c.size, 172);
  assert.equal(c.next_registered_entry, '0xA20006AC'); assert.equal(c.underlying_target, undefined);
  f.registered.delete(address(0x6AC)); changeWord(f, 0x6AC, 0); f.registered.add(address(0x6B0));
  assert.equal(run(f).tables[0].reviewed_callbacks[3].next_registered_entry, '0xA20006B0');
});
test('record accumulator independently rejects every changed instruction, including early and loop exits', () => {
  RECORD_ACCUMULATOR_WORDS.forEach((word, n) => {
    const f = boundedWordsFixture(RECORD_ACCUMULATOR_WORDS); changeWord(f, 0x600 + n * 4, word ^ 4);
    assert.throws(() => run(f), /supported leaf pattern/);
  });
});
test('record accumulator requires complete nonoverlapping extent and independent actual following boundary', () => {
  for (const mutate of [f => changeWord(f, 0x5FC, 0),
    f => f.registered.add(address(0x654)), f => f.registered.delete(address(0x6AC)),
    f => { f.registered.delete(address(0x6AC)); changeWord(f, 0x6AC, 0); changeWord(f, 0x6B0, 0); f.registered.add(address(0x6B4)); },
    f => { f.metadata.sections[0].mapped_size = f.metadata.sections[0].virtual_size = 0x580; }]) {
    const f = boundedWordsFixture(RECORD_ACCUMULATOR_WORDS); mutate(f); assert.throws(() => run(f));
  }
  const f = boundedWordsFixture(RECORD_ACCUMULATOR_WORDS);
  f.metadata.pdata.size = 32; changeWord(f, 0xA18, address(0x640)); changeWord(f, 0xA1C, 0x400);
  assert.throws(() => run(f), /overlaps PDATA/);
});
test('individual pointer proof cannot establish the record accumulator interface', () => {
  assert.throws(() => run(exactPointerFixture(RECORD_ACCUMULATOR_WORDS)), /does not establish this callback pattern/);
});
function indexPrefixFixture() {
  const branch = (pc, target) => (0x48000000 | ((target - pc) & 0x03FFFFFC)) >>> 0;
  const words = [0x5488043E, 0x7CA72B78, 0x2B08FFFF, 0x419A0024,
    0x2B087FFF, 0x419A001C, 0x3D60A200, 0x38A00000, 0x38CB0880,
    0x38800000, 0x38600000, branch(0x62C, 0x200), 0x3D60A200,
    0x7CE33B78, 0x388B0884, branch(0x63C, 0x300)];
  const f = boundedWordsFixture(words, 48); f.registered.add(address(0x300));
  changeWord(f, 0x300, 0x4E800020); return f;
}
test('index-checked prefix preserves two sentinels and tails without absorbing registered continuation', () => {
  const c = run(indexPrefixFixture()).tables[0].reviewed_callbacks[3];
  assert.equal(c.pattern, 'argument-index-checked-prefix'); assert.equal(c.size, 48);
  assert.equal(c.registered_continuation_target, '0xA2000630');
  assert.deepEqual(c.direct_tail_targets, ['0xA2000200', '0xA2000300']);
  assert.deepEqual(c.readonly_constant_addresses, ['0xA2000880', '0xA2000884']);
});
test('index-checked prefix rejects changed instructions, branch forms and continuation body', () => {
  for (let n = 0; n < 16; n++) {
    const f = indexPrefixFixture(), rva = 0x600 + n * 4;
    changeWord(f, rva, f.image.readUInt32BE(rva) ^ 0x00200000); assert.throws(() => run(f));
  }
  for (const offset of [0x62C, 0x63C]) for (const low of [1, 2, 3]) {
    const f = indexPrefixFixture(); changeWord(f, offset, f.image.readUInt32BE(offset) | low);
    assert.throws(() => run(f));
  }
});
test('index-checked prefix requires both real destinations, continuation and safe constants', () => {
  for (const target of [0x200, 0x300, 0x630]) {
    const f = indexPrefixFixture(); f.registered.delete(address(target)); assert.throws(() => run(f));
  }
  for (const [rva, upper] of [[0x620, 0x38CB0000], [0x638, 0x388B0000]]) {
    for (const offset of [0xD00, 0x100, 0xA00, 0xE00, 0x881]) {
      const f = indexPrefixFixture(); changeWord(f, rva, upper | offset);
      assert.throws(() => run(f), /aligned read-only data/);
    }
  }
  const f = indexPrefixFixture(); f.registered.add(address(0x61C));
  assert.throws(() => run(f), /registered interior/);
});
test('index-checked prefix requires constructed table proof, not an isolated pointer', () => {
  const f = indexPrefixFixture(), words = Array.from({ length: 16 }, (_, n) => f.image.readUInt32BE(0x600 + n * 4));
  const g = exactPointerFixture(words); g.registered.add(address(0x630)); g.registered.add(address(0x300));
  assert.throws(() => run(g), /does not establish this callback pattern/);
});

function constructedFixture() {
  const f = fixture(), start = address(0x600), companion = start - 40;
  f.metadata.pdata.size = 32;
  f.registered.add(address(0x280)); f.registered.add(address(0x618));
  f.image.writeUInt32BE(address(0x280), 0xA18);
  f.image.writeUInt32BE((0x60 / 4) << 8, 0xA1C);
  const words = (rva, values) => values.forEach((v, n) =>
    f.image.writeUInt32BE(v >>> 0, rva + n * 4));
  const high = value => ((value + 0x8000) >>> 16) & 0xFFFF;
  words(0x280, [0x815F0028, 0x3CE00000 | high(companion), 0x93DF000C,
    0x3CC00000 | high(start), 0x38870000 | (companion & 0xFFFF),
    0x38660000 | (start & 0xFFFF), 0x93EA0028, 0x3D60821D,
    0x813F0028, 0x38C00038, 0x90890020, 0x38AB1560, 0x811F0028, 0x90680024]);
  words(0x5FC, [0x4E800420, 0x80630004, 0x38A00000, 0x81630000,
    0x814B000C, 0x7D4903A6, 0x4E800420, 0x4E800020]);
  f.inventory.constructed_leaves = [{ address: start, installation: {
    kind: 'member-40-slot-36', function: address(0x280),
    window_start: address(0x280), store: address(0x2B4) } }];
  f.inventory.loaded_image_sha256 = sha256(f.image);
  return f;
}

test('exact constructed callback proves both immediate address and freshly loaded object base', () => {
  const f = constructedFixture(), report = run(f), callback = report.constructed_callbacks[0];
  assert.equal(report.missing_count, 5);
  assert.equal(callback.pattern, 'object-member-zero-virtual-forwarder');
  assert.equal(callback.size, 24); assert.equal(callback.object_member_offset, 4);
  assert.equal(callback.member_virtual_offset, 12);
  assert.equal(callback.evidence_kind, 'constructed-function-pointer');
  assert.equal(callback.installation.object_base_load, '0xA20002B0');
  assert.equal(callback.installation.stored_address, '0xA2000600');
  assert.equal(callback.installation.object_register, 8);
  assert.equal(callback.installation.object_offset, 36);
  assert.equal(callback.next_registered_entry, '0xA2000618');
  assert.equal(callback.underlying_target, undefined);
  assert.equal(callback.slot, undefined);
  f.registered.add(address(0x600)); assert.equal(run(f).missing_count, 4);
});

function r7ConstructedFixture() {
  const f = constructedFixture(), start = address(0x600), companion = start - 40, argument = address(0x880);
  const high = value => ((value + 0x8000) >>> 16) & 0xFFFF;
  const words = [0x813F0028, 0x3CE00000 | high(companion), 0x3CC00000 | high(start),
    0x38670000 | (companion & 0xFFFF), 0x39660000 | (start & 0xFFFF), 0x93E90028,
    0x3D400000 | high(argument), 0x811F0028, 0x38A00038, 0x90680020,
    0x388A0000 | (argument & 0xFFFF), 0x80FF0028, 0x91670024];
  words.forEach((v, n) => changeWord(f, 0x280 + 4 * n, v));
  f.registered.add(companion); changeWord(f, 0x5D8, 0x4E800020);
  f.inventory.constructed_leaves[0].installation = { kind: 'member-40-slot-36-r7',
    function: address(0x280), window_start: address(0x280), store: address(0x2B0), readonly_argument: argument };
  return f;
}
test('R7 constructed callback retains its exact independent thirteen-word installation', () => {
  const c = run(r7ConstructedFixture()).constructed_callbacks[0];
  assert.equal(c.size, 24); assert.equal(c.installation.object_register, 7);
  assert.equal(c.installation.object_base_load, '0xA20002AC');
  assert.equal(c.installation.object_offset, 36); assert.equal(c.installation.base_member_offset, 40);
  assert.equal(c.next_registered_entry, '0xA2000618'); assert.equal(c.underlying_target, undefined);
});
test('R7 installation rejects every changed instruction and every changed forwarding instruction', () => {
  for (const [first, count] of [[0x280, 13], [0x600, 6]]) for (let n = 0; n < count; n++) {
    const f = r7ConstructedFixture(), offset = first + 4 * n;
    changeWord(f, offset, f.image.readUInt32BE(offset) ^ 4); assert.throws(() => run(f));
  }
});
test('R7 installation requires registered companion and aligned read-only argument', () => {
  const f = r7ConstructedFixture(); f.registered.delete(address(0x5D8)); assert.throws(() => run(f), /actual registered companion/);
  for (const offset of [0x100, 0x881, 0xA00, 0xD00, 0xE00]) {
    const g = r7ConstructedFixture(); g.inventory.constructed_leaves[0].installation.readonly_argument = address(offset);
    assert.throws(() => run(g));
  }
});
test('R7 installation retains owner, PDATA, following-entry and overlap checks', () => {
  for (const mutate of [f => f.registered.delete(address(0x280)), f => f.registered.delete(address(0x618)),
    f => f.registered.add(address(0x610)), f => { f.inventory.constructed_leaves[0].installation.store += 4; },
    f => changeWord(f, 0xA1C, 0x400)]) {
    const f = r7ConstructedFixture(); mutate(f); assert.throws(() => run(f));
  }
});
test('R7 and original R8 proof windows cannot be interchanged', () => {
  const f = r7ConstructedFixture(); f.inventory.constructed_leaves[0].installation.kind = 'member-40-slot-36';
  assert.throws(() => run(f));
  const g = constructedFixture(); g.inventory.constructed_leaves[0].installation.kind = 'member-40-slot-36-r7';
  g.inventory.constructed_leaves[0].installation.readonly_argument = address(0x880); assert.throws(() => run(g));
});
test('constructed callback rejects every mutated installation or callback instruction', () => {
  for (let n = 0; n < 14; n++) {
    const f = constructedFixture(), rva = 0x280 + n * 4;
    changeWord(f, rva, f.image.readUInt32BE(rva) ^ 4);
    assert.throws(() => run(f), /exact approved instruction sequence/);
  }
  for (let n = 0; n < 6; n++) {
    const f = constructedFixture(), rva = 0x600 + n * 4;
    changeWord(f, rva, f.image.readUInt32BE(rva) ^ 4);
    assert.throws(() => run(f), /supported leaf pattern|does not establish this callback pattern/);
  }
});
test('constructed callback requires a registered PDATA owner and exact proof window', () => {
  for (const mutate of [f => f.registered.delete(address(0x280)),
    f => { f.inventory.constructed_leaves[0].installation.function = address(0x284); },
    f => { f.inventory.constructed_leaves[0].installation.window_start += 4; },
    f => { f.inventory.constructed_leaves[0].installation.store += 4; },
    f => { f.inventory.constructed_leaves[0].installation.store = address(0x314); },
    f => changeWord(f, 0xA1C, (0x20 / 4) << 8)]) {
    const f = constructedFixture(); mutate(f);
    assert.throws(() => run(f), /registered PDATA function/);
  }
});
test('constructed callback requires independent terminal, extent and following registration boundaries', () => {
  const f = constructedFixture(); changeWord(f, 0x5FC, 0x60000000);
  assert.throws(() => run(f), /preceding terminal boundary/);
  const g = constructedFixture(); g.registered.add(address(0x604));
  assert.throws(() => run(g), /registered interior/);
  const j = constructedFixture(); j.registered.delete(address(0x618));
  assert.throws(() => run(j), /exact registered following boundary/);
  const k = constructedFixture(); k.registered.delete(address(0x618));
  changeWord(k, 0x618, 0); k.registered.add(address(0x61C));
  assert.throws(() => run(k), /exact registered following boundary/);
  const p = constructedFixture(); changeWord(p, 0xA18, address(0x600));
  p.registered.add(address(0x600));
  assert.throws(() => run(p), /registered PDATA function|overlaps PDATA/);
});
test('constructed evidence rejects malformed, duplicate and overlapping proofs', () => {
  for (const value of [null, {}, [null], [[]]]) {
    const f = constructedFixture(); f.inventory.constructed_leaves = value;
    assert.throws(() => run(f), /Invalid constructed leaf/);
  }
  const f = constructedFixture(); f.inventory.constructed_leaves.push(f.inventory.constructed_leaves[0]);
  assert.throws(() => run(f), /Duplicate constructed leaf/);
  const g = constructedFixture(); g.inventory.constructed_leaves[0].installation.kind = 'guessed';
  assert.throws(() => run(g), /Unsupported callback installation proof/);
  const j = constructedFixture();
  changeWord(j, 0x800, address(0x600));
  j.inventory.tables[0].reviewed_leaves[0] = address(0x600);
  assert.throws(() => run(j), /overlaps reviewed callback evidence/);
});
function selectedCallFixture() {
  const f = fixture(), starts = [0x600, 0x618, 0x630, 0x648, 0x660].map(address);
  f.metadata.pdata.size = 32; f.registered.add(address(0x280));
  f.registered.add(starts[0]); f.registered.add(address(0x678));
  f.image.writeUInt32BE(address(0x280), 0xA18);
  f.image.writeUInt32BE((0x140 / 4) << 8, 0xA1C);
  const words = (rva, values) => values.forEach((v, n) => f.image.writeUInt32BE(v >>> 0, rva + n * 4));
  const high = value => ((value + 0x8000) >>> 16) & 0xFFFF;
  const selection = [0x3B600000, 0x7C7D1B78, 0x2B040004, 0x7F7ADB78,
    0x41990120, 0x7C8903A6, 0x2F040000, 0x405A001C, 0x405A0024, 0x405A002C, 0x409A0034];
  [2, 3, 0, 4, 1].forEach((index, n) => {
    selection.push(0x3D600000 | high(starts[index]), 0x3B8B0000 | (starts[index] & 0xFFFF));
    if (n < 4) selection.push(0x48000000 | (0x30 - n * 12));
  });
  selection.push(0x2B1C0000, 0x419A00BC, 0x7FA3EB78, 0x809D0000, 0x7F8903A6, 0x4E800421);
  words(0x280, selection); words(0x5FC, [0x4E800020]);
  starts.forEach((start, n) => words(start - BASE,
    [0x3D60A200, 0x806B0D00, 0x81430000, 0x812A0000 | [8, 24, 12, 16, 20][n], 0x7D2903A6, 0x4E800420]));
  f.inventory.selected_call_groups = [{ function: address(0x280), window_start: address(0x280),
    call: address(0x2F8), callbacks: starts }];
  // Keep the unrelated baseline global-forwarder fixture in read-only data so
  // negative .data mapping tests exercise these selected callbacks directly.
  f.image.writeUInt32BE(0x806B0880, 0x53C);
  f.inventory.loaded_image_sha256 = sha256(f.image); return f;
}
test('code-selected group checks five original handlers, selection branches, global storage and final call', () => {
  const f = selectedCallFixture(), report = run(f);
  assert.equal(report.missing_count, 8);
  assert.equal(report.selected_callbacks.length, 5);
  assert.deepEqual(report.selected_callbacks.map(c => c.member_virtual_offset), [8, 24, 12, 16, 20]);
  for (const c of report.selected_callbacks) {
    assert.equal(c.pattern, 'global-object-virtual-tail'); assert.equal(c.size, 24);
    assert.equal(c.global_storage_address, '0xA2000D00');
    assert.equal(c.group_following_entry, '0xA2000678');
    assert.equal(c.evidence_kind, 'code-selected-immediate-call');
    assert.equal(c.underlying_target, undefined); assert.equal(c.slot, undefined);
  }
  assert.equal(report.selected_callbacks[0].registered, true);
  f.inventory.selected_call_groups[0].callbacks.forEach(a => f.registered.add(a));
  assert.equal(run(f).missing_count, 4);
});
test('code-selected group independently rejects every changed selection or handler instruction', () => {
  for (const [first, count] of [[0x280, 31], [0x600, 30]]) {
    for (let n = 0; n < count; n++) {
      const f = selectedCallFixture(), rva = first + n * 4;
      changeWord(f, rva, f.image.readUInt32BE(rva) ^ 4);
      assert.throws(() => run(f));
    }
  }
});
test('code-selected group requires complete registered owner, exact window and each extent boundary', () => {
  for (const mutate of [f => f.registered.delete(address(0x280)),
    f => { f.inventory.selected_call_groups[0].function += 4; },
    f => { f.inventory.selected_call_groups[0].window_start += 4; },
    f => { f.inventory.selected_call_groups[0].call -= 4; },
    f => changeWord(f, 0xA1C, (0x80 / 4) << 8),
    f => f.registered.delete(address(0x678)), f => f.registered.add(address(0x604)),
    f => changeWord(f, 0x5FC, 0x60000000),
    f => { f.inventory.selected_call_groups[0].callbacks[2] += 4; }]) {
    const f = selectedCallFixture(); mutate(f); assert.throws(() => run(f));
  }
});
test('code-selected global storage rejects unsafe mappings and differing object sources', () => {
  for (const offset of [0xD01, 0xE00, 0xA00, 0x100]) {
    const f = selectedCallFixture(); changeWord(f, 0x604, 0x806B0000 | offset);
    assert.throws(() => run(f), /Global virtual-tail storage/);
  }
  for (const flags of [0x80000040, 0xC0000000, 0xC2000040]) {
    const f = selectedCallFixture(); f.metadata.sections[3].characteristics = flags;
    assert.throws(() => run(f), /Global virtual-tail storage/);
  }
  const g = selectedCallFixture(); changeWord(g, 0x61C, 0x806B0D04);
  assert.throws(() => run(g), /share the proven global storage/);
});
test('code-selected group rejects malformed, duplicate and overlapping evidence', () => {
  for (const value of [null, {}, [null], [{}]]) {
    const f = selectedCallFixture(); f.inventory.selected_call_groups = value;
    assert.throws(() => run(f), /Invalid selected-call group/);
  }
  const f = selectedCallFixture(); f.inventory.selected_call_groups[0].callbacks.pop();
  assert.throws(() => run(f), /Invalid selected-call group/);
  const g = selectedCallFixture(); g.inventory.selected_call_groups.push(g.inventory.selected_call_groups[0]);
  assert.throws(() => run(g), /overlaps reviewed callback evidence/);
  const j = selectedCallFixture(); changeWord(j, 0x800, address(0x600));
  j.inventory.tables[0].reviewed_leaves[0] = address(0x600);
  assert.throws(() => run(j), /overlaps reviewed callback evidence/);
});
function changeWord(f, rva, value) {
  f.image.writeUInt32BE(value >>> 0, rva);
  f.inventory.loaded_image_sha256 = sha256(f.image);
}

test('complete bounded table validates signed constants, nonadjacent stores and four exact leaf patterns', () => {
  const f = fixture(), report = run(f);
  assert.equal(report.validated, true);
  assert.equal(report.missing_count, 4);
  assert.deepEqual(report.tables[0].reviewed_callbacks.map(c => c.size), [24, 8, 8, 32]);
  assert.equal(report.tables[0].reviewed_callbacks[0].underlying_target, '0xA2000200');
  assert.equal(report.tables[0].reviewed_callbacks[3].global_interface_address, '0xA2000D00');
});
test('registered leaves remain checked and are not reported missing', () => {
  const f = fixture(); f.inventory.tables[0].reviewed_leaves.forEach(a => f.registered.add(a));
  assert.equal(run(f).missing_count, 0);
});

test('tag forwarders retain exact registers and admit the reviewed virtual +52 form', () => {
  const f = fixture(); changeWord(f, 0x50C, 0x814B0034);
  changeWord(f, 0x544, 0x812A0034);
  const callbacks = run(f).tables[0].reviewed_callbacks;
  assert.equal(callbacks[0].pattern, 'tag-virtual-forwarder');
  assert.equal(callbacks[0].virtual_offset, 52);
  assert.equal(callbacks[0].underlying_target, '0xA2000200');
  assert.equal(callbacks[3].pattern, 'global-tag-forwarder');
  assert.equal(callbacks[3].size, 32);
  assert.equal(callbacks[3].global_interface_address, '0xA2000D00');
});

test('virtual +52 tag forwarders reject wrong registers, linked tails and unsupported slots', () => {
  for (const [rva, value] of [[0x500, 0x81830000], [0x504, 0x3CA06361],
    [0x508, 0x60A56C6C], [0x50C, 0x814B0038], [0x510, 0x7D6903A6],
    [0x514, 0x4E800421], [0x530, 0x3D40A200], [0x534, 0x3CA06361],
    [0x538, 0x60A56C6C], [0x53C, 0x806A0D00], [0x540, 0x81830000],
    [0x544, 0x812A0038], [0x548, 0x7D4903A6], [0x54C, 0x4E800421]]) {
    const f = fixture(); changeWord(f, 0x50C, 0x814B0034);
    changeWord(f, 0x544, 0x812A0034); changeWord(f, rva, value);
    assert.throws(() => run(f), /supported leaf pattern/);
  }
  const f = fixture(); changeWord(f, 0x50C, 0x814B0034);
  changeWord(f, 0x834, address(0x520));
  assert.throws(() => run(f), /dispatcher is not registered/);
});
test('exact object and argument adjustors preserve relative registered tail calls', () => {
  for (const adjust of [0x3863FFF0, 0x3884FFF0, 0x38630008, 0x3863FFFC,
    0x3863FF50, 0x3863FFF8, 0x3884FF50, 0x3884FFF8, 0x3863FF30, 0x3863FF44,
    0x3863FFEC, 0x3884FF30, 0x3884FFEC, 0x3863FFE0, 0x3884FFE0,
    0x3863FF90, 0x3884FF90, 0x3863FF80, 0x3863FF94,
    0x3863FD98, 0x3863FD9C, 0x3863FDA0, 0x3863FF8C, 0x3863FFDC, 0x3863FFB0, 0x3884FF80,
    0x3863FFC8, 0x3884FFC8, 0x3863FFD8, 0x3863FFE8, 0x3884FFE8]) {
    const f = fixture(); changeWord(f, 0x528, adjust);
    changeWord(f, 0x52C, (0x48000000 | ((0x200 - 0x52C) & 0x03FFFFFC)) >>> 0);
    const callback = run(f).tables[0].reviewed_callbacks[2];
    assert.equal(callback.size, 8);
    assert.equal(callback.direct_tail_target, '0xA2000200');
    assert.equal(callback.pattern, ((adjust >>> 16) & 31) === 4 ?
      'argument-adjust-tail' : 'object-adjust-tail');
  }
});
test('tail calls cannot target missing entries, interiors or linked/absolute branches', () => {
  for (const adjust of [0x3863FFF0, 0x3884FFF0, 0x38630008, 0x3863FFFC,
    0x3863FF50, 0x3863FFF8, 0x3884FF50, 0x3884FFF8, 0x3863FF30, 0x3863FF44,
    0x3863FFEC, 0x3884FF30, 0x3884FFEC, 0x3863FFE0, 0x3884FFE0,
    0x3863FF90, 0x3884FF90, 0x3863FF80, 0x3863FF94,
    0x3863FD98, 0x3863FD9C, 0x3863FDA0, 0x3863FF8C, 0x3863FFDC, 0x3863FFB0, 0x3884FF80,
    0x3863FFC8, 0x3884FFC8, 0x3863FFD8, 0x3863FFE8, 0x3884FFE8]) {
    for (const [target, low, reason] of [[0x520, 0, /registered executable entry/],
      [0x104, 0, /registered executable entry/], [0x200, 1, /supported leaf pattern/],
      [0x200, 2, /supported leaf pattern/]]) {
      const f = fixture(); changeWord(f, 0x528, adjust);
      changeWord(f, 0x52C, (0x48000000 | ((target - 0x52C) & 0x03FFFFFC) | low) >>> 0);
      if (target === 0x104) f.registered.add(address(target));
      assert.throws(() => run(f), reason);
    }
  }
});
test('object adjustors do not admit arbitrary displacements or argument adjustments', () => {
  for (const adjust of [0x3863FFF4, 0x3863FFFD, 0x3863000C, 0x3884FFFC,
    0x38630010, 0x3884FFF4, 0x3884FFFD, 0x38840008, 0x3884FF44,
    0x3863FFE4, 0x3884FFE4, 0x3863FFE9, 0x3884FFE9,
    0x3884FFDC, 0x3863FFD4, 0x3863FFD9, 0x3884FFD8, 0x3864FFE0, 0x3883FFE0,
    0x3863FF98, 0x3884FF94, 0x3884FF8C, 0x3863FF88, 0x3884FF88,
    0x3863FD94, 0x3863FDA4, 0x3884FD98, 0x3884FD9C, 0x3884FDA0,
    0x3863FF84, 0x3863FF7C, 0x3884FF84, 0x3884FF7C,
    0x3863FFAC, 0x3863FFB4, 0x3884FFB0,
    0x3863FFC4, 0x3863FFCC, 0x3884FFC4, 0x3884FFCC]) {
    const f = fixture(); changeWord(f, 0x528, adjust);
    changeWord(f, 0x52C, (0x48000000 | ((0x200 - 0x52C) & 0x03FFFFFC)) >>> 0);
    assert.throws(() => run(f), /supported leaf pattern/);
  }
});
function tagArgumentFixture(slot = 0x50) {
  const f = fixture(), table = f.inventory.tables[0];
  table.end = address(0x880); table.slot_count = 32;
  table.end_boundary.address = address(0x880);
  for (let rva = 0x840; rva <= 0x880; rva += 4) changeWord(f, rva, address(0x200));
  changeWord(f, 0x184, 0x394B0880);
  [0x81630000, 0x7C852378, 0x3C80AF4F, 0x38C00000,
    0x608421CA, 0x814B0000 | slot, 0x7D4903A6, 0x4E800420].forEach(
    (word, n) => changeWord(f, 0x500 + n * 4, word));
  return f;
}
test('tag/argument forwarder preserves argument move, zero argument and registered virtual slot', () => {
  for (const slot of [0x50, 0x58]) {
    const callback = run(tagArgumentFixture(slot)).tables[0].reviewed_callbacks[0];
    assert.equal(callback.pattern, 'tag-argument-virtual-forwarder');
    assert.equal(callback.size, 32);
    assert.equal(callback.virtual_offset, slot);
    assert.equal(callback.underlying_target, '0xA2000200');
  }
});
test('tag/argument forwarder rejects changed registers, nonzero arguments and linked tails', () => {
  for (const [n, word] of [[0, 0x81640000], [1, 0x7C862378], [2, 0x3CA0AF4F],
    [3, 0x38C00001], [3, 0x38A00000], [4, 0x60A521CA], [5, 0x814B0060],
    [6, 0x7D2903A6], [7, 0x4E800421]]) {
    const f = tagArgumentFixture(); changeWord(f, 0x500 + n * 4, word);
    assert.throws(() => run(f), /supported leaf pattern/);
  }
});
test('tag/argument forwarder requires a bounded registered dispatcher slot', () => {
  const f = tagArgumentFixture(); changeWord(f, 0x850, address(0x520));
  assert.throws(() => run(f), /dispatcher is not registered/);
  const g = tagArgumentFixture(); g.inventory.tables[0].end = address(0x840);
  g.inventory.tables[0].slot_count = 16; g.inventory.tables[0].end_boundary.address = address(0x840);
  changeWord(g, 0x184, 0x394B0840);
  assert.throws(() => run(g), /slot is outside this table/);
});
test('source and loaded-image fingerprints fail closed', () => {
  const f = fixture(); f.source.sha256 = '0'.repeat(64);
  assert.throws(() => run(f), /fingerprint/);
  const g = fixture(); g.image[0] = 1;
  assert.throws(() => run(g), /fingerprint/);
});
test('member forwarding preserves the exact signed field load and registered relative tail', () => {
  for (const [load, offset] of [[0x80630134, 308], [0x8063FFF0, -16]]) {
    const f = fixture(); changeWord(f, 0x528, load);
    changeWord(f, 0x52C, (0x48000000 | ((0x200 - 0x52C) & 0x03FFFFFC)) >>> 0);
    const callback = run(f).tables[0].reviewed_callbacks[2];
    assert.equal(callback.pattern, 'object-member-tail');
    assert.equal(callback.object_member_offset, offset);
    assert.equal(callback.direct_tail_target, '0xA2000200');
    assert.equal(callback.size, 8);
  }
});
test('member forwarding rejects wrong registers, updating loads and non-entry tail targets', () => {
  for (const load of [0x80640134, 0x80830134, 0x84630134, 0x90630134]) {
    const f = fixture(); changeWord(f, 0x528, load);
    changeWord(f, 0x52C, (0x48000000 | ((0x200 - 0x52C) & 0x03FFFFFC)) >>> 0);
    assert.throws(() => run(f), /supported leaf pattern/);
  }
  for (const [target, low, reason] of [[0x520, 0, /registered executable entry/],
    [0x104, 0, /registered executable entry/], [0xD00, 0, /registered executable entry/],
    [0x200, 1, /supported leaf pattern/], [0x200, 2, /supported leaf pattern/]]) {
    const f = fixture(); changeWord(f, 0x528, 0x80630134);
    changeWord(f, 0x52C, (0x48000000 | ((target - 0x52C) & 0x03FFFFFC) | low) >>> 0);
    if (target === 0x104 || target === 0xD00) f.registered.add(address(target));
    assert.throws(() => run(f), reason);
  }
});
test('unsigned-byte getter retains its exact original leaf pattern', () => {
  const f = fixture(); changeWord(f, 0x528, 0x88630068);
  assert.equal(run(f).tables[0].reviewed_callbacks[2].pattern, 'object-byte-getter');
});
test('nested-field getter preserves both signed offsets and the exact pointer walk', () => {
  for (const [outer, inner, offsets] of [[0x8163000C, 0x806B0018, [12, 24]],
    [0x8163FFF0, 0x806BFFF4, [-16, -12]]]) {
    const f = fixture(); changeWord(f, 0x500, outer);
    changeWord(f, 0x504, inner); changeWord(f, 0x508, 0x4E800020);
    const callback = run(f).tables[0].reviewed_callbacks[0];
    assert.equal(callback.pattern, 'object-nested-field-getter');
    assert.deepEqual([callback.outer_member_offset, callback.inner_member_offset], offsets);
    assert.equal(callback.size, 12);
  }
});
test('nested-field getter rejects changed registers, updating loads and indirect tails', () => {
  for (const [outer, inner, last] of [[0x8123000C, 0x806B0018, 0x4E800020],
    [0x8164000C, 0x806B0018, 0x4E800020], [0x8163000C, 0x808B0018, 0x4E800020],
    [0x8163000C, 0x806A0018, 0x4E800020], [0x8563000C, 0x806B0018, 0x4E800020],
    [0x8163000C, 0x846B0018, 0x4E800020], [0x8163000C, 0x806B0018, 0x4E800420]]) {
    const f = fixture(); changeWord(f, 0x500, outer);
    changeWord(f, 0x504, inner); changeWord(f, 0x508, last);
    assert.throws(() => run(f), /supported leaf pattern/);
  }
});
test('field/argument forwarding preserves all signed loads and a registered relative tail', () => {
  for (const [loads, offsets] of [[[0x8163000C, 0x80630008, 0x808B0014], [12, 8, 20]],
    [[0x8163FFF0, 0x8063FFF4, 0x808BFFF8], [-16, -12, -8]]]) {
    const f = fixture(); loads.forEach((word, n) => changeWord(f, 0x500 + n * 4, word));
    changeWord(f, 0x50C, (0x48000000 | ((0x200 - 0x50C) & 0x03FFFFFC)) >>> 0);
    const callback = run(f).tables[0].reviewed_callbacks[0];
    assert.equal(callback.pattern, 'object-fields-argument-tail');
    assert.deepEqual([callback.outer_member_offset, callback.object_member_offset,
      callback.inner_member_offset], offsets);
    assert.equal(callback.direct_tail_target, '0xA2000200');
    assert.equal(callback.size, 16);
  }
});
test('field/argument forwarding rejects altered registers and updating loads', () => {
  for (const [n, word] of [[0, 0x8164000C], [0, 0x8123000C], [0, 0x8563000C],
    [1, 0x806B0008], [1, 0x80830008], [1, 0x84630008],
    [2, 0x80830014], [2, 0x806B0014], [2, 0x848B0014]]) {
    const f = fixture(); [0x8163000C, 0x80630008, 0x808B0014].forEach(
      (load, j) => changeWord(f, 0x500 + j * 4, load));
    changeWord(f, 0x50C, (0x48000000 | ((0x200 - 0x50C) & 0x03FFFFFC)) >>> 0);
    changeWord(f, 0x500 + n * 4, word);
    assert.throws(() => run(f), /supported leaf pattern/);
  }
});
test('field/argument forwarding rejects missing, interior, non-code and linked/absolute tails', () => {
  for (const [target, low, reason] of [[0x520, 0, /registered executable entry/],
    [0x104, 0, /registered executable entry/], [0xD00, 0, /registered executable entry/],
    [0x200, 1, /supported leaf pattern/], [0x200, 2, /supported leaf pattern/]]) {
    const f = fixture(); [0x8163000C, 0x80630008, 0x808B0014].forEach(
      (load, n) => changeWord(f, 0x500 + n * 4, load));
    changeWord(f, 0x50C, (0x48000000 | ((target - 0x50C) & 0x03FFFFFC) | low) >>> 0);
    if (target === 0x104 || target === 0xD00) f.registered.add(address(target));
    assert.throws(() => run(f), reason);
  }
});
test('constant-pointer getter preserves the original address including a signed lower half', () => {
  for (const [high, low, expected] of [[0xA200, 0x0880, '0xA2000880'],
    [0xA201, 0x8000, '0xA2008000']]) {
    const f = fixture();
    if (low === 0x8000) {
      f.image = Buffer.concat([f.image, Buffer.alloc(0xF000)]);
      f.metadata.image_size = f.image.length;
      f.metadata.sections.push({ name: '.constants', rva: 0x8000, address: address(0x8000),
        virtual_size: 32, mapped_size: 32, characteristics: 0x40000040 });
    }
    changeWord(f, 0x500, 0x3D600000 | high);
    changeWord(f, 0x504, 0x386B0000 | low); changeWord(f, 0x508, 0x4E800020);
    const callback = run(f).tables[0].reviewed_callbacks[0];
    assert.equal(callback.pattern, 'readonly-constant-pointer-getter');
    assert.equal(callback.constant_pointer_address, expected);
    assert.equal(callback.size, 12);
  }
});
test('constant-pointer getter rejects executable, writable, exception and unmapped targets', () => {
  for (const low of [0x0200, 0x0D00, 0x0A00, 0x1000]) {
    const f = fixture(); changeWord(f, 0x500, 0x3D60A200);
    changeWord(f, 0x504, 0x386B0000 | low); changeWord(f, 0x508, 0x4E800020);
    assert.throws(() => run(f), /not mapped read-only data/);
  }
});
test('constant-pointer getter rejects changed registers, arithmetic and indirect returns', () => {
  for (const [n, word] of [[0, 0x3D40A200], [1, 0x386A0880], [1, 0x388B0880],
    [1, 0x3C6B0880], [2, 0x4E800420], [2, 0x4E800021]]) {
    const f = fixture(); changeWord(f, 0x500, 0x3D60A200);
    changeWord(f, 0x504, 0x386B0880); changeWord(f, 0x508, 0x4E800020);
    changeWord(f, 0x500 + n * 4, word);
    assert.throws(() => run(f), /supported leaf pattern/);
  }
});
test('non-code table end is accepted only when the boundary word is not executable', () => {
  const f = fixture(); f.inventory.tables[0].end_boundary = { kind: 'non-code', address: address(0x840) };
  assert.throws(() => run(f), /contains an executable pointer/);
  changeWord(f, 0x840, 0x46495645);
  assert.equal(run(f).tables[0].end_boundary_kind, 'non-code');
});

const COUNT_LINK_WORDS = [0x81430024, 0x39630004, 0x396AFFFF, 0x91630024,
  0x81430014, 0x91440000, 0x90830014, 0x4E800020];
const SHUFFLE_MEMBER_WORDS = [0x7CAB2B78, 0x7C862378, 0x38A00001,
  0x7D645B78, 0x38630208];
const FIELD_CARRY_WORDS = [0x81630008, 0x396BFFFA, 0x314BFFFF,
  0x7C6A5910, 0x4E800020];
const LIST_PREPEND_WORDS = [0x2B040000, 0x4D9A0020, 0x3963FFFC,
  0x9164000C, 0x81430004, 0x91440004, 0x90830004, 0x4E800020];
const HALFWORD_STATE_WORDS = [0x81650000, 0xA14B0002, 0x91431874,
  0x81250000, 0xA109000E, 0x550BE8FE, 0x91631878];
const EMBEDDED_FORWARD_WORDS = [0x81630048, 0x386B0040, 0x816B0040,
  0x816B0014, 0x7D6903A6, 0x4E800420];
const SENTINEL_PREFIX_WORDS = [0x81642680, 0x2B0B1FFF, 0x409A000C,
  0x38600002, 0x4E800020];
const GUARDED_STATE_WORDS = [0x2B040000, 0x4D9A0020, 0xA1640008,
  0x2B0B000C, 0x4C9A0020, 0x81630010, 0x2F0B0003, 0x4D9A0020,
  0x39600001, 0x91630010, 0x4E800020];
const TAGGED_MEMBER_PREFIX_WORDS = [0x3D6003A4, 0x616AF7B8, 0x7F045000, 0x4D9A0020,
  0x81630034, 0x2B0B0000, 0x419A0038, 0x3D408C54,
  0x61493DAD, 0x7F044800, 0x419A0014, 0x3D401C2B,
  0x6149B15C, 0x7F044800, 0x409A0018, 0x814B0000,
  0x7D635B78, 0x812A0008, 0x7D2903A6, 0x4E800420,
  0x3D609086, 0x616A1267, 0x7F045000, 0x409A000C,
  0x3863002C, 0x4E800020];
function exactPointerFixture(values, relativeTail = false) {
  const f = pointerFixture(), start = 0x600;
  f.registered.delete(address(0x608));
  values.forEach((word, n) => changeWord(f, start + n * 4, word));
  const size = values.length * 4 + (relativeTail ? 4 : 0);
  if (relativeTail) changeWord(f, start + size - 4,
    (0x48000000 | ((0x200 - start - size + 4) & 0x03FFFFFC)) >>> 0);
  f.registered.add(address(start + size)); changeWord(f, start + size, 0x4E800020);
  return f;
}
test('single-branch pointer leaf preserves a signed relative tail and independent following boundary', () => {
  for (const target of [0x200, 0x700]) {
    const f = exactPointerFixture([0x48000000 | ((target - 0x600) & 0x03FFFFFC)]);
    f.registered.add(address(target));
    const callback = run(f).pointer_callbacks[0];
    assert.equal(callback.pattern, 'direct-branch-tail'); assert.equal(callback.size, 4);
    assert.equal(callback.direct_tail_target, `0x${address(target).toString(16).toUpperCase()}`);
    assert.equal(callback.next_registered_entry, '0xA2000604');
  }
});
test('single-branch pointer leaf rejects linked, absolute, missing, interior and non-code destinations', () => {
  for (const [target, low, reason] of [[0x200, 1, /supported leaf pattern/],
    [0x200, 2, /supported leaf pattern/], [0x520, 0, /registered executable entry/],
    [0x104, 0, /registered executable entry/], [0xD00, 0, /registered executable entry/]]) {
    const f = exactPointerFixture([(0x48000000 | ((target - 0x600) & 0x03FFFFFC) | low) >>> 0]);
    if ([0x104, 0xD00].includes(target)) f.registered.add(address(target));
    assert.throws(() => run(f), reason);
  }
});
test('single-branch pointer leaf retains immediate registered neighbours and preceding/following boundaries', () => {
  const word = (0x48000000 | ((0x200 - 0x600) & 0x03FFFFFC)) >>> 0;
  for (const slot of [0x8FC, 0x904]) {
    const f = exactPointerFixture([word]); changeWord(f, slot, address(0xD00));
    assert.throws(() => run(f), /two registered executable neighbours/);
  }
  const p = exactPointerFixture([word]); changeWord(p, 0x5FC, 0x60000000);
  assert.throws(() => run(p), /preceding terminal/);
  const n = exactPointerFixture([word]); n.registered.delete(address(0x604));
  assert.throws(() => run(n), /registered following boundary/);
});
test('exact constructor low-bit clear tracks constants and refuses stale or object-base clobbers', () => {
  const f = fixture(); changeWord(f, 0x104, 0x5568003C); changeWord(f, 0x108, 0x39480800);
  assert.equal(run(f).validated, true);
  const unknown = fixture(); changeWord(unknown, 0x100, 0x3D00A200);
  changeWord(unknown, 0x104, 0x5568003C); changeWord(unknown, 0x108, 0x39480800);
  assert.throws(() => run(unknown), /declared table address/);
  const clobber = fixture(); changeWord(clobber, 0x104, 0x5568003C);
  clobber.inventory.tables[0].constructors[0].object_register = 8;
  changeWord(clobber, 0x110, 0x91480000);
  assert.throws(() => run(clobber), /clobbers its object base/);
});
test('constructor low-bit clear does not admit changed rotation, mask or registers', () => {
  for (const instruction of [0x5568003E, 0x5468003C, 0x5569003C, 0x5568083C]) {
    const f = fixture(); changeWord(f, 0x104, instruction);
    assert.throws(() => run(f), /Unsupported or branching instruction/);
  }
});
test('constructor flag extraction and comparison preserve table dataflow without hiding clobbers', () => {
  const f = fixture(); changeWord(f, 0x104, 0x548A07FE); changeWord(f, 0x10C, 0x2B0A0000);
  assert.equal(run(f).validated, true);
  const c = fixture(); changeWord(c, 0x10C, 0x548A07FE);
  assert.throws(() => run(c), /store does not establish/);
  const b = fixture(); changeWord(b, 0x104, 0x548A07FE);
  b.inventory.tables[0].constructors[0].object_register = 10;
  assert.throws(() => run(b), /clobbers its object base/);
});
test('constructor flag instructions do not admit arbitrary masks, registers or comparisons', () => {
  for (const word of [0x548A07FC, 0x548B07FE, 0x54AA07FE, 0x2B0B0000, 0x2B0A0001]) {
    const f = fixture(); changeWord(f, 0x104, word);
    assert.throws(() => run(f), /Unsupported or branching/);
  }
});
function objectVirtualFixture(slot = 0x54) {
  const f = embeddedTailFixture();
  const table = f.inventory.tables[0]; table.end = address(0x860); table.slot_count = 24;
  table.end_boundary.address = address(0x860); changeWord(f, 0x184, 0x394B0860);
  for (let rva = 0x840; rva <= 0x860; rva += 4) changeWord(f, rva, address(0x200));
  [0x81630000, 0x814B0000 | slot, 0x7D4903A6, 0x4E800420].forEach(
    (word, n) => changeWord(f, 0x600 + n * 4, word));
  return f;
}
test('object-virtual tails retain the original dynamic dispatch and bounded registered slot', () => {
  for (const slot of [0x08, 0x54, 0x58]) {
    const callback = run(objectVirtualFixture(slot)).tables[0].reviewed_callbacks[0];
    assert.equal(callback.pattern, 'object-virtual-tail'); assert.equal(callback.size, 16);
    assert.equal(callback.virtual_offset, slot); assert.equal(callback.underlying_target, '0xA2000200');
  }
});
test('object-virtual tails reject altered opcodes, registers, slots and linked dispatch', () => {
  for (const [n, word] of [[0, 0x81640000], [0, 0x85630000], [1, 0x814A0054],
    [1, 0x812B0054], [1, 0x814B0050], [2, 0x7D2903A6], [3, 0x4E800421]]) {
    const f = objectVirtualFixture(); changeWord(f, 0x600 + n * 4, word);
    assert.throws(() => run(f), /supported leaf pattern/);
  }
});
test('object-virtual tails cannot use missing or out-of-bounds enclosing table slots', () => {
  const f = objectVirtualFixture(); changeWord(f, 0x854, address(0x600));
  assert.throws(() => run(f), /dispatcher is not registered/);
  const b = objectVirtualFixture(); b.inventory.tables[0].slot_count = 16;
  b.inventory.tables[0].end = b.inventory.tables[0].end_boundary.address = address(0x840);
  changeWord(b, 0x184, 0x394B0840);
  assert.throws(() => run(b), /slot is outside this table/);
  const p = exactPointerFixture([0x81630000, 0x814B0054, 0x7D4903A6, 0x4E800420]);
  assert.throws(() => run(p), /Pointer proof does not establish/);
});
test('adjusted member-argument tail preserves the old receiver for the argument load and registered tail', () => {
  const f = exactPointerFixture([0x7C6B1B78, 0x3863FFE0, 0x808B0008], true);
  const callback = run(f).pointer_callbacks[0];
  assert.equal(callback.pattern, 'receiver-adjust-member-argument-tail'); assert.equal(callback.size, 16);
  assert.equal(callback.receiver_adjustment, -32); assert.equal(callback.argument_member_offset, 8);
  assert.equal(callback.direct_tail_target, '0xA2000200'); assert.equal(callback.next_registered_entry, '0xA2000610');
});
test('adjusted member-argument tail rejects changed move, receiver, load and linked/absolute branch', () => {
  for (const [n, word] of [[0, 0x7C6A1B78], [0, 0x7C8B2378], [1, 0x3864FFE0],
    [1, 0x3863FFE4], [2, 0x80830008], [2, 0x80AB0008], [2, 0x848B0008]]) {
    const f = exactPointerFixture([0x7C6B1B78, 0x3863FFE0, 0x808B0008], true);
    changeWord(f, 0x600 + n * 4, word); assert.throws(() => run(f), /supported leaf pattern/);
  }
  for (const low of [1, 2]) {
    const f = exactPointerFixture([0x7C6B1B78, 0x3863FFE0, 0x808B0008], true);
    changeWord(f, 0x60C, (0x48000000 | ((0x200 - 0x60C) & 0x03FFFFFC) | low) >>> 0);
    assert.throws(() => run(f), /supported leaf pattern/);
  }
});
test('adjusted member-argument tail rejects missing and interior destinations, truncation and overlapping entries', () => {
  for (const target of [0x520, 0x104, 0xD00]) {
    const f = exactPointerFixture([0x7C6B1B78, 0x3863FFE0, 0x808B0008], true);
    changeWord(f, 0x60C, (0x48000000 | ((target - 0x60C) & 0x03FFFFFC)) >>> 0);
    if (target !== 0x520) f.registered.add(address(target));
    assert.throws(() => run(f), /registered executable entry/);
  }
  const i = exactPointerFixture([0x7C6B1B78, 0x3863FFE0, 0x808B0008], true);
  i.registered.add(address(0x608)); assert.throws(() => run(i), /registered interior/);
  const t = exactPointerFixture([0x7C6B1B78, 0x3863FFE0, 0x808B0008], true);
  t.metadata.sections[0].mapped_size = t.metadata.sections[0].virtual_size = 0x50C;
  assert.throws(() => run(t), /supported leaf pattern/);
});
const BYTE_CLEAR_VIRTUAL_WORDS = [0x81430000, 0x39600000, 0x80830048,
  0x9963004C, 0x812A0054, 0x7D2903A6, 0x4E800420];
function byteClearVirtualFixture() {
  const f = objectVirtualFixture();
  BYTE_CLEAR_VIRTUAL_WORDS.forEach((word, n) => changeWord(f, 0x600 + n * 4, word));
  return f;
}
test('byte-clear virtual tail retains the complete state write and argument load before bounded dynamic dispatch', () => {
  const callback = run(byteClearVirtualFixture()).tables[0].reviewed_callbacks[0];
  assert.equal(callback.pattern, 'object-clear-byte-argument-virtual-tail'); assert.equal(callback.size, 28);
  assert.equal(callback.object_member_offset, 72); assert.equal(callback.byte_clear_offset, 76);
  assert.equal(callback.virtual_offset, 84); assert.equal(callback.underlying_target, '0xA2000200');
});
test('byte-clear virtual tail rejects every altered register, zero constant, state offset and terminal', () => {
  BYTE_CLEAR_VIRTUAL_WORDS.forEach((word, n) => {
    const f = byteClearVirtualFixture(); changeWord(f, 0x600 + n * 4, word ^ 4);
    assert.throws(() => run(f), /supported leaf pattern/);
  });
  const f = byteClearVirtualFixture(); changeWord(f, 0x618, 0x4E800421);
  assert.throws(() => run(f), /supported leaf pattern/);
});
test('byte-clear virtual tail requires complete nonoverlapping extent and a registered bounded destination', () => {
  const r = byteClearVirtualFixture(); changeWord(r, 0x854, address(0x600));
  assert.throws(() => run(r), /dispatcher is not registered/);
  const i = byteClearVirtualFixture(); i.registered.add(address(0x610));
  assert.throws(() => run(i), /registered interior/);
  const t = byteClearVirtualFixture();
  t.metadata.sections[0].mapped_size = t.metadata.sections[0].virtual_size = 0x518;
  assert.throws(() => run(t), /supported leaf pattern/);
  const p = exactPointerFixture(BYTE_CLEAR_VIRTUAL_WORDS);
  assert.throws(() => run(p), /Pointer proof does not establish/);
});
function embeddedTailWords(member, receiver, slot) {
  return [0x81630000 | member, 0x386B0000 | receiver, 0x816B0000 | receiver,
    0x814B0000 | slot, 0x7D4903A6, 0x4E800420];
}
function embeddedTailFixture(member = 12, receiver = 40, slot = 8) {
  const f = fixture();
  [0x500, 0x520, 0x528, 0x530].forEach(rva => changeWord(f, rva, address(0x200)));
  for (let rva = 0x800; rva < 0x840; rva += 4) changeWord(f, rva, address(0x200));
  changeWord(f, 0x800, address(0x600)); changeWord(f, 0x5FC, 0x4E800420);
  embeddedTailWords(member, receiver, slot).forEach((word, n) => changeWord(f, 0x600 + n * 4, word));
  f.inventory.tables[0].reviewed_leaves = [address(0x600)];
  return f;
}
test('embedded-interface tails retain six exact dynamic member, receiver and slot variants', () => {
  for (const [member, receiver, slot] of [[8, 44, 8], [12, 40, 4], [12, 40, 8], [12, 40, 12], [40, 12, 20], [40, 12, 24]]) {
    const f = embeddedTailFixture(member, receiver, slot), callback = run(f).tables[0].reviewed_callbacks[0];
    assert.equal(callback.pattern, 'embedded-interface-virtual-tail');
    assert.equal(callback.size, 24);
    assert.deepEqual([callback.object_member_offset, callback.member_receiver_offset,
      callback.member_virtual_offset], [member, receiver, slot]);
    assert.equal(callback.underlying_target, undefined);
    assert.equal(callback.direct_tail_target, undefined);
    f.registered.add(address(0x600)); assert.equal(run(f).missing_count, 0);
  }
});
test('embedded-interface tails reject every altered opcode, register and terminal', () => {
  for (const values of [[8, 44, 8], [12, 40, 4], [12, 40, 8], [12, 40, 12], [40, 12, 20], [40, 12, 24]]) {
    embeddedTailWords(...values).forEach((word, n) => {
      const f = embeddedTailFixture(...values); changeWord(f, 0x600 + n * 4, word ^ 0x00200000);
      assert.throws(() => run(f), /supported leaf pattern/);
    });
  }
});
test('embedded-interface tails reject unreviewed offset combinations and linked dispatch', () => {
  for (const values of [[8, 44, 4], [8, 44, 12], [8, 40, 8], [12, 44, 8], [12, 40, 16],
    [40, 12, 16], [40, 12, 28], [40, 40, 20], [12, 12, 20], [40, 44, 24]]) {
    assert.throws(() => run(embeddedTailFixture(...values)), /supported leaf pattern/);
  }
  const f = embeddedTailFixture(); changeWord(f, 0x614, 0x4E800421);
  assert.throws(() => run(f), /supported leaf pattern/);
});
test('embedded-interface tails require the complete body, terminal boundary and nonoverlapping extent', () => {
  const f = embeddedTailFixture(); f.registered.add(address(0x610));
  assert.throws(() => run(f), /registered interior/);
  const g = embeddedTailFixture(); changeWord(g, 0x5FC, 0x60000000);
  assert.throws(() => run(g), /preceding terminal/);
  const p = embeddedTailFixture(); changeWord(p, 0xA18, address(0x608));
  changeWord(p, 0xA1C, (0x10 / 4) << 8); p.metadata.pdata.size = 32;
  assert.throws(() => run(p), /overlaps PDATA/);
  const t = embeddedTailFixture();
  t.metadata.sections[0].mapped_size = t.metadata.sections[0].virtual_size = 0x514;
  assert.throws(() => run(t), /supported leaf pattern/);
});
function sentinelPointerFixture() {
  const f = exactPointerFixture(SENTINEL_PREFIX_WORDS);
  changeWord(f, 0x614, (0x48000000 | ((0x200 - 0x614) & 0x03FFFFFC)) >>> 0);
  return f;
}

function dynamicPointerFixture(words) {
  const f = exactPointerFixture(words);
  f.inventory.dynamic_pointer_leaves = f.inventory.pointer_leaves;
  f.inventory.pointer_leaves = []; return f;
}
const DYNAMIC_FORWARD_WORDS = [
  [0x81630000, 0x814B0010, 0x7D4903A6, 0x4E800420],
  [0x81630008, 0x38630008, 0x814B001C, 0x7D4903A6, 0x4E800420],
  [0x81630000, 0x7C661B78, 0x814B0004, 0x7D4903A6, 0x4E800420]
];
test('dynamic pointer evidence proves three exact forwarding families without a static destination claim', () => {
  for (const [n, words] of DYNAMIC_FORWARD_WORDS.entries()) {
    const f = dynamicPointerFixture(words), report = run(f), c = report.dynamic_callbacks[0];
    assert.equal(report.pointer_callbacks.length, 0); assert.equal(report.missing_count, 5);
    assert.equal(c.size, n ? 20 : 16);
    assert.equal(c.evidence_kind, 'individual-dynamic-forwarder-reference');
    assert.equal(c.underlying_target, undefined); assert.equal(c.direct_tail_target, undefined);
    if (n === 0) assert.equal(c.dynamic_virtual_offset, 16);
    if (n === 1) assert.deepEqual([c.object_member_offset, c.member_receiver_offset, c.member_virtual_offset], [8, 8, 28]);
    if (n === 2) assert.deepEqual([c.receiver_argument_register, c.member_virtual_offset], [6, 4]);
    f.registered.add(address(0x600)); assert.equal(run(f).missing_count, 4);
    const g = exactPointerFixture(words);
    assert.throws(() => run(g), /Pointer proof does not establish|supported leaf pattern/);
  }
});
test('dynamic object virtual tails admit only the explicitly reviewed aligned slots', () => {
  for (const slot of [4, 8, 12, 16, 64, 84, 88, 156, 208]) {
    const words = [...DYNAMIC_FORWARD_WORDS[0]]; words[1] = 0x814B0000 | slot;
    assert.equal(run(dynamicPointerFixture(words)).dynamic_callbacks[0].dynamic_virtual_offset, slot);
  }
  for (const slot of [0, 5, 20, 24, 28, 32, 160, 212, 0xFFFC]) {
    const words = [...DYNAMIC_FORWARD_WORDS[0]]; words[1] = 0x814B0000 | slot;
    assert.throws(() => run(dynamicPointerFixture(words)), /supported leaf pattern/);
  }
});
test('dynamic proofs independently reject all changed registers, instruction forms and tails', () => {
  for (const words of DYNAMIC_FORWARD_WORDS) {
    words.forEach((word, n) => {
      const f = dynamicPointerFixture(words); changeWord(f, 0x600 + n * 4, word ^ 0x00200000);
      assert.throws(() => run(f));
    });
    const f = dynamicPointerFixture(words); changeWord(f, 0x600 + (words.length - 1) * 4, 0x4E800421);
    assert.throws(() => run(f));
  }
});
test('dynamic proofs retain independent readonly neighbours, exact extents and following registrations', () => {
  for (const words of DYNAMIC_FORWARD_WORDS) {
    for (const mutate of [f => changeWord(f, 0x8FC, address(0xD00)),
      f => changeWord(f, 0x904, address(0xD00)), f => changeWord(f, 0x5FC, 0x60000000),
      f => f.registered.delete(address(0x600 + words.length * 4)),
      f => f.registered.add(address(0x604)),
      f => { f.metadata.sections[0].mapped_size = f.metadata.sections[0].virtual_size = 0x508; },
      f => { changeWord(f, 0xA18, address(0x608)); changeWord(f, 0xA1C, (0x10 / 4) << 8); f.metadata.pdata.size = 32; }]) {
      const f = dynamicPointerFixture(words); mutate(f); assert.throws(() => run(f));
    }
    const f = dynamicPointerFixture(words);
    [address(0x200), address(0x600), address(0x200)].forEach((value, n) => changeWord(f, 0xD00 + n * 4, value));
    f.inventory.dynamic_pointer_leaves[0].slot = address(0xD04);
    assert.throws(() => run(f), /Pointer slot/);
  }
});
test('dynamic proofs reject duplicates, wrong categories and malformed evidence lists', () => {
  const f = dynamicPointerFixture(DYNAMIC_FORWARD_WORDS[0]);
  f.inventory.pointer_leaves = [...f.inventory.dynamic_pointer_leaves];
  assert.throws(() => run(f));
  const g = dynamicPointerFixture(DYNAMIC_FORWARD_WORDS[0]);
  g.inventory.dynamic_pointer_leaves.push(g.inventory.dynamic_pointer_leaves[0]);
  assert.throws(() => run(g), /Duplicate pointer leaf/);
  const j = dynamicPointerFixture([0x38600000, 0x4E800020]);
  assert.throws(() => run(j), /Dynamic proof does not establish/);
  for (const value of [null, {}, [null]]) {
    const k = fixture(); k.inventory.dynamic_pointer_leaves = value; assert.throws(() => run(k));
  }
});

test('tagged member prefix retains its complete extent and separate registered continuation', () => {
  const f = exactPointerFixture(TAGGED_MEMBER_PREFIX_WORDS);
  const callback = run(f).pointer_callbacks[0];
  assert.equal(callback.pattern, 'tagged-member-interface-prefix');
  assert.equal(callback.size, 104);
  assert.equal(callback.next_registered_entry, '0xA2000668');
  assert.equal(callback.registered_continuation_target, '0xA2000668');
  assert.equal(callback.object_member_offset, 52);
  assert.equal(callback.member_virtual_offset, 8);
  assert.equal(callback.underlying_target, undefined);
  f.registered.add(address(0x600));
  assert.equal(run(f).pointer_callbacks[0].registered, true);
});
test('tagged member prefix rejects every altered tag, condition, displacement, register and terminal', () => {
  TAGGED_MEMBER_PREFIX_WORDS.forEach((word, n) => {
    const f = exactPointerFixture(TAGGED_MEMBER_PREFIX_WORDS);
    changeWord(f, 0x600 + n * 4, word ^ 4);
    assert.throws(() => run(f), /supported leaf pattern/);
  });
});
test('second tagged member prefix admits only its exact first tag pair and unchanged complete body', () => {
  const words = [0x3D601E19, 0x616A2542, ...TAGGED_MEMBER_PREFIX_WORDS.slice(2)];
  const callback = run(exactPointerFixture(words)).pointer_callbacks[0];
  assert.equal(callback.size, 104);
  assert.equal(callback.pattern, 'tagged-member-interface-prefix');
  assert.equal(callback.registered_continuation_target, '0xA2000668');
  words.forEach((word, n) => {
    const f = exactPointerFixture(words); changeWord(f, 0x600 + n * 4, word ^ 4);
    assert.throws(() => run(f), /supported leaf pattern/);
  });
  for (const pair of [[0x3D601E19, 0x616AF7B8], [0x3D6003A4, 0x616A2542]]) {
    assert.throws(() => run(exactPointerFixture([...pair, ...words.slice(2)])), /supported leaf pattern/);
  }
});
test('second tagged member prefix keeps all independent extent and pointer boundaries', () => {
  const words = [0x3D601E19, 0x616A2542, ...TAGGED_MEMBER_PREFIX_WORDS.slice(2)];
  for (const mutate of [f => f.registered.delete(address(0x668)),
    f => f.registered.add(address(0x660)),
    f => changeWord(f, 0x5FC, 0x60000000),
    f => changeWord(f, 0x8FC, address(0xD00)),
    f => { f.metadata.sections[0].mapped_size = f.metadata.sections[0].virtual_size = 0x560; }]) {
    const f = exactPointerFixture(words); mutate(f); assert.throws(() => run(f));
  }
});
test('third tagged member prefix checks the complete exact tag pair and all original instructions', () => {
  const words = [0x3D60FD55, 0x616A698C, ...TAGGED_MEMBER_PREFIX_WORDS.slice(2)];
  assert.equal(run(exactPointerFixture(words)).pointer_callbacks[0].size, 104);
  words.forEach((word, n) => {
    const f = exactPointerFixture(words); changeWord(f, 0x600 + n * 4, word ^ 4);
    assert.throws(() => run(f), /supported leaf pattern/);
  });
  for (const pair of [[0x3D60FD55, 0x616AF7B8], [0x3D6003A4, 0x616A698C],
    [0x3D60FD55, 0x616A2542], [0x3D601E19, 0x616A698C]]) {
    assert.throws(() => run(exactPointerFixture([...pair, ...words.slice(2)])), /supported leaf pattern/);
  }
});
test('third tagged member prefix retains independent data, extent and continuation checks', () => {
  const words = [0x3D60FD55, 0x616A698C, ...TAGGED_MEMBER_PREFIX_WORDS.slice(2)];
  for (const mutate of [f => f.registered.delete(address(0x668)),
    f => f.registered.add(address(0x660)), f => changeWord(f, 0x5FC, 0x60000000),
    f => changeWord(f, 0x8FC, address(0xD00)),
    f => { f.metadata.sections[0].mapped_size = f.metadata.sections[0].virtual_size = 0x560; }]) {
    const f = exactPointerFixture(words); mutate(f); assert.throws(() => run(f));
  }
});

function batchFixture(words) {
  const f = exactPointerFixture(words); f.inventory.pointer_leaves = [];
  return f;
}
const FIXED_GLOBAL_MEMBER_WORDS = [0x3D60A200, 0x38A30004, 0x38C00020, 0x38800002,
  0x816B0D00, 0x806B0018, 0x81430000, 0x812A0010, 0x7D2903A6, 0x4E800420];
test('fixed-argument global-member tail retains old receiver argument, constants and dynamic member dispatch', () => {
  const f = exactPointerFixture(FIXED_GLOBAL_MEMBER_WORDS), c = run(f).pointer_callbacks[0];
  assert.equal(c.pattern, 'global-member-fixed-arguments-virtual-tail'); assert.equal(c.size, 40);
  assert.equal(c.global_storage_address, '0xA2000D00');
  assert.equal(c.object_member_offset, 24); assert.equal(c.member_virtual_offset, 16);
  assert.deepEqual(c.receiver_pointer_argument, { register: 5, offset: 4 });
  assert.deepEqual(c.constant_arguments, { r4: 2, r6: 32 });
  assert.equal(c.underlying_target, undefined); assert.equal(c.next_registered_entry, '0xA2000628');
});
test('fixed-argument global-member tail rejects every changed register/opcode and changed argument/slot constants', () => {
  FIXED_GLOBAL_MEMBER_WORDS.forEach((word, n) => {
    const f = exactPointerFixture(FIXED_GLOBAL_MEMBER_WORDS); changeWord(f, 0x600 + n * 4, word ^ 0x00200000);
    assert.throws(() => run(f), /supported leaf pattern/);
  });
  for (const n of [1, 2, 3, 5, 6, 7, 8, 9]) {
    const f = exactPointerFixture(FIXED_GLOBAL_MEMBER_WORDS); changeWord(f, 0x600 + n * 4, FIXED_GLOBAL_MEMBER_WORDS[n] ^ 4);
    assert.throws(() => run(f), /supported leaf pattern/);
  }
});
test('fixed-argument global storage rejects unaligned, unreadable, unmapped, metadata and executable addresses', () => {
  for (const offset of [0xD01, 0xE00, 0x100, 0xA00]) {
    const f = exactPointerFixture(FIXED_GLOBAL_MEMBER_WORDS); changeWord(f, 0x610, 0x816B0000 | offset);
    assert.throws(() => run(f), /Fixed-argument global storage/);
  }
  for (const flags of [0x80000040, 0xC0000000, 0xC2000040]) {
    const f = exactPointerFixture(FIXED_GLOBAL_MEMBER_WORDS); f.metadata.sections[3].characteristics = flags;
    assert.throws(() => run(f));
  }
});
test('fixed-argument global-member tail retains terminal, extent, pointer and actual following checks', () => {
  for (const mutate of [f => changeWord(f, 0x5FC, 0),
    f => f.registered.add(address(0x604)), f => f.registered.delete(address(0x628)),
    f => changeWord(f, 0x8FC, address(0xD00)), f => changeWord(f, 0x904, address(0xD00)),
    f => { f.metadata.sections[0].mapped_size = f.metadata.sections[0].virtual_size = 0x518; }]) {
    const f = exactPointerFixture(FIXED_GLOBAL_MEMBER_WORDS); mutate(f); assert.throws(() => run(f));
  }
});
test('fixed-argument global-member tail rejects PDATA overlap and an unrelated dynamic proof category', () => {
  const f = exactPointerFixture(FIXED_GLOBAL_MEMBER_WORDS);
  f.metadata.pdata.size = 32; changeWord(f, 0xA18, address(0x600)); changeWord(f, 0xA1C, 0x400);
  assert.throws(() => run(f), /overlaps PDATA/);
  const g = dynamicPointerFixture(FIXED_GLOBAL_MEMBER_WORDS);
  assert.throws(() => run(g), /does not establish this exact forwarding family/);
});
const batch = f => reviewBatches(f.image, f.metadata, f.registered, f.inventory, f.source);
const INDEXED_FLOAT_WORDS = [0x2F040002, 0x4C980020, 0x2F050063, 0x4C980020,
  0x1D640063, 0x7D6B2A14, 0x3D40A200, 0x392B01C0, 0x3D00A200, 0x552B103A,
  0xC00A0880, 0xC1A80884, 0x7D8B1C2E, 0xED6C082A, 0xED405828, 0xFD2A582E,
  0xED0D4828, 0xFCE86A6E, 0x7CEB1D2E, 0x4E800020];
function indexedFloatFixture() {
  const f = exactPointerFixture(INDEXED_FLOAT_WORDS);
  changeWord(f, 0x880, 0xBF800000); changeWord(f, 0x884, 0x3F800000); return f;
}
test('indexed float accumulator preserves complete guards, arithmetic, selects and store', () => {
  const c = run(indexedFloatFixture()).pointer_callbacks[0];
  assert.equal(c.pattern, 'argument-indexed-float-accumulator'); assert.equal(c.size, 80);
  assert.equal(c.next_registered_entry, '0xA2000650');
  assert.deepEqual(c.readonly_constant_addresses, ['0xA2000880', '0xA2000884']);
  assert.equal(c.underlying_target, undefined);
});
test('indexed float accumulator rejects every changed opcode/register and all non-address immediate changes', () => {
  INDEXED_FLOAT_WORDS.forEach((word, n) => {
    const f = indexedFloatFixture(); changeWord(f, 0x600 + n * 4, word ^ 0x00200000);
    assert.throws(() => run(f));
    if (![6, 8, 10, 11].includes(n)) {
      const g = indexedFloatFixture(); changeWord(g, 0x600 + n * 4, word ^ 4);
      assert.throws(() => run(g));
    }
  });
});
test('indexed float accumulator requires exact -1/+1 bits in aligned read-only storage', () => {
  for (const bits of [0, 0x7FC00000, 0x7F800000, 0x3F800001, 0xBF800001]) {
    for (const offset of [0x880, 0x884]) {
      const f = indexedFloatFixture(); changeWord(f, offset, bits); assert.throws(() => run(f), /exact aligned read-only/);
    }
  }
  for (const offset of [0x100, 0x881, 0xA00, 0xD00, 0xE00]) {
    for (const [index, upper] of [[10, 0xC00A0000], [11, 0xC1A80000]]) {
      const f = indexedFloatFixture(); changeWord(f, 0x600 + index * 4, upper | offset);
      assert.throws(() => run(f), /exact aligned read-only/);
    }
  }
});
test('indexed float accumulator retains terminal, extent, pointer, PDATA and following boundary checks', () => {
  for (const mutate of [f => changeWord(f, 0x5FC, 0), f => f.registered.add(address(0x614)),
    f => f.registered.delete(address(0x650)), f => changeWord(f, 0x8FC, address(0xD00)),
    f => changeWord(f, 0x904, address(0xD00)),
    f => { f.metadata.sections[0].mapped_size = f.metadata.sections[0].virtual_size = 0x530; }]) {
    const f = indexedFloatFixture(); mutate(f); assert.throws(() => run(f));
  }
  const f = indexedFloatFixture(); f.metadata.pdata.size = 32;
  changeWord(f, 0xA18, address(0x640)); changeWord(f, 0xA1C, 0x400);
  assert.throws(() => run(f), /overlaps PDATA/);
});
test('indexed float accumulator cannot be treated as an approved batch forwarding family', () => {
  const f = indexedFloatFixture(); f.inventory.dynamic_pointer_leaves = f.inventory.pointer_leaves;
  f.inventory.pointer_leaves = []; assert.throws(() => run(f), /does not establish this exact forwarding family/);
  assert.equal(classify(INDEXED_FLOAT_WORDS), undefined);
});
test('batch review proposes exact dynamic families without changing inputs or claiming static destinations', () => {
  for (const words of DYNAMIC_FORWARD_WORDS) {
    const f = batchFixture(words), before = JSON.stringify(f.inventory), bytes = Buffer.from(f.image);
    const registrations = [...f.registered], r = batch(f);
    assert.equal(r.proposal_count, 1); assert.equal(r.proposal_only, true);
    assert.equal(r.combined_evidence_validated, true);
    assert.equal(r.proposals[0].address, '0xA2000600');
    assert.equal(r.proposals[0].category, 'dynamic_pointer_leaves');
    assert.equal(r.proposals[0].underlying_target, undefined);
    assert.deepEqual(r.proposals[0].instructions, words.map(w => `0x${w.toString(16).toUpperCase().padStart(8, '0')}`));
    assert.equal(JSON.stringify(f.inventory), before); assert.deepEqual(f.image, bytes);
    assert.deepEqual([...f.registered], registrations);
  }
});
test('batch review rejects changed forwarding opcodes and unknown virtual slots', () => {
  for (const words of DYNAMIC_FORWARD_WORDS) words.forEach((word, n) => {
    const f = batchFixture(words); changeWord(f, 0x600 + n * 4, word ^ 0x00200000);
    assert.equal(batch(f).proposal_count, 0);
  });
  assert.equal(classify([0x81630000, 0x814B0014, 0x7D4903A6, 0x4E800420]), undefined);
});
test('batch review requires original terminals, complete extents and actual registered boundaries', () => {
  for (const mutate of [f => changeWord(f, 0x5FC, 0),
    f => changeWord(f, 0x5FC, 0x60000000), f => f.registered.add(address(0x604)),
    f => f.registered.delete(address(0x610)), f => changeWord(f, 0x8FC, address(0xD00)),
    f => changeWord(f, 0x904, address(0xD00))]) {
    const f = batchFixture(DYNAMIC_FORWARD_WORDS[0]); mutate(f);
    assert.equal(batch(f).proposal_count, 0);
  }
  const f = batchFixture(DYNAMIC_FORWARD_WORDS[0]); f.metadata.sections[1].characteristics = 0xC0000040;
  assert.throws(() => batch(f), /curated table bounds/);
});
test('batch review skips already reviewed or registered callbacks, and rejects invalid baselines', () => {
  const f = dynamicPointerFixture(DYNAMIC_FORWARD_WORDS[0]); assert.equal(batch(f).proposal_count, 0);
  const g = batchFixture(DYNAMIC_FORWARD_WORDS[0]); g.registered.add(address(0x600));
  assert.equal(batch(g).proposal_count, 0);
  const k = batchFixture(DYNAMIC_FORWARD_WORDS[0]); k.inventory.loaded_image_sha256 = '0'.repeat(64);
  assert.throws(() => batch(k), /fingerprint/);
});
test('batch review groups more than one proven callback without treating proposals as registered neighbours', () => {
  const f = batchFixture(DYNAMIC_FORWARD_WORDS[0]);
  DYNAMIC_FORWARD_WORDS[1].forEach((word, n) => changeWord(f, 0x680 + n * 4, word));
  changeWord(f, 0x67C, 0x4E800420); changeWord(f, 0x694, 0x4E800020);
  f.registered.add(address(0x694)); changeWord(f, 0x920, address(0x200));
  changeWord(f, 0x924, address(0x680)); changeWord(f, 0x928, address(0x200));
  assert.equal(batch(f).proposal_count, 2);
  changeWord(f, 0x928, address(0x600)); assert.equal(batch(f).proposal_count, 1);
});
test('batch review handles approved pure leaves but never invents new constant-return patterns', () => {
  for (const words of [[0x4E800020], [0x38600000, 0x4E800020],
    [0x8063FFF8, 0x4E800020], [0x88630008, 0x4E800020],
    [0xC0230010, 0x4E800020], [0x3C601234, 0x60635678, 0x4E800020]]) {
    const r = batch(batchFixture(words)); assert.equal(r.proposal_count, 1);
    assert.equal(r.proposals[0].category, 'pointer_leaves');
  }
  assert.equal(batch(batchFixture([0x38600001, 0x4E800020])).proposal_count, 0);
});
test('tagged member prefix cannot truncate at its early return or dynamic tail', () => {
  for (const length of [16, 76, 80, 100]) {
    const f = exactPointerFixture(TAGGED_MEMBER_PREFIX_WORDS);
    f.metadata.sections[0].mapped_size = f.metadata.sections[0].virtual_size = 0x500 + length;
    assert.throws(() => run(f), /supported leaf pattern/);
  }
});
test('tagged member prefix requires an actual independently registered executable continuation', () => {
  const f = exactPointerFixture(TAGGED_MEMBER_PREFIX_WORDS); f.registered.delete(address(0x668));
  assert.throws(() => run(f), /continuation.*registered executable/);
  const g = exactPointerFixture(TAGGED_MEMBER_PREFIX_WORDS);
  changeWord(g, 0xA18, address(0x660)); changeWord(g, 0xA1C, (0x20 / 4) << 8);
  g.metadata.pdata.size = 32;
  assert.throws(() => run(g), /continuation.*registered executable/);
});
test('tagged member prefix cannot overlap PDATA or contain registered interiors', () => {
  for (const offset of [4, 60, 80, 100]) {
    const f = exactPointerFixture(TAGGED_MEMBER_PREFIX_WORDS); f.registered.add(address(0x600 + offset));
    assert.throws(() => run(f), /registered interior/);
  }
  const f = exactPointerFixture(TAGGED_MEMBER_PREFIX_WORDS);
  changeWord(f, 0xA18, address(0x620)); changeWord(f, 0xA1C, (0x10 / 4) << 8);
  f.metadata.pdata.size = 32;
  assert.throws(() => run(f), /overlaps PDATA/);
});
test('tagged member prefix retains independent immediate pointer neighbours and preceding terminal checks', () => {
  for (const slot of [0x8FC, 0x904]) {
    const f = exactPointerFixture(TAGGED_MEMBER_PREFIX_WORDS); changeWord(f, slot, address(0xD00));
    assert.throws(() => run(f), /two registered executable neighbours/);
  }
  const f = exactPointerFixture(TAGGED_MEMBER_PREFIX_WORDS); changeWord(f, 0x5FC, 0x60000000);
  assert.throws(() => run(f), /preceding terminal/);
});
test('tagged member prefix pointer must remain in initialized read-only non-code memory', () => {
  const f = exactPointerFixture(TAGGED_MEMBER_PREFIX_WORDS);
  [address(0x200), address(0x600), address(0x200)].forEach((word, n) => changeWord(f, 0xD00 + n * 4, word));
  f.inventory.pointer_leaves[0].slot = address(0xD04);
  assert.throws(() => run(f), /Pointer slot/);
});

test('guarded state update preserves all three early returns and the complete conditional write', () => {
  const f = exactPointerFixture(GUARDED_STATE_WORDS);
  const callback = run(f).pointer_callbacks[0];
  assert.equal(callback.pattern, 'argument-type-guarded-state-update');
  assert.equal(callback.size, 44);
  assert.equal(callback.next_registered_entry, '0xA200062C');
  assert.equal(callback.direct_tail_target, undefined);
  f.registered.add(address(0x600));
  assert.equal(run(f).pointer_callbacks[0].registered, true);
});
test('guarded state update rejects every changed guard, return, field, register, constant and store', () => {
  GUARDED_STATE_WORDS.forEach((word, n) => {
    const f = exactPointerFixture(GUARDED_STATE_WORDS);
    changeWord(f, 0x600 + n * 4, word ^ 4);
    assert.throws(() => run(f), /supported leaf pattern/);
  });
});
test('guarded state update cannot stop at any early return or omit its final write and return', () => {
  for (const length of [8, 20, 32, 40]) {
    const f = exactPointerFixture(GUARDED_STATE_WORDS);
    f.metadata.sections[0].mapped_size = f.metadata.sections[0].virtual_size = 0x500 + length;
    assert.throws(() => run(f), /supported leaf pattern/);
  }
});
test('guarded state update rejects registered interiors and PDATA overlap', () => {
  for (const offset of [4, 16, 28, 40]) {
    const f = exactPointerFixture(GUARDED_STATE_WORDS); f.registered.add(address(0x600 + offset));
    assert.throws(() => run(f), /registered interior/);
  }
  const f = exactPointerFixture(GUARDED_STATE_WORDS);
  changeWord(f, 0xA18, address(0x620)); changeWord(f, 0xA1C, (0x10 / 4) << 8);
  f.metadata.pdata.size = 32;
  assert.throws(() => run(f), /overlaps PDATA/);
});
test('guarded state update requires both registered neighbours and its preceding terminal', () => {
  for (const slot of [0x8FC, 0x904]) {
    const f = exactPointerFixture(GUARDED_STATE_WORDS); changeWord(f, slot, address(0xD00));
    assert.throws(() => run(f), /two registered executable neighbours/);
  }
  const f = exactPointerFixture(GUARDED_STATE_WORDS); changeWord(f, 0x5FC, 0x60000000);
  assert.throws(() => run(f), /preceding terminal/);
});
test('guarded state update allows one zero pad before a registered next entry but not an unproved end', () => {
  const f = exactPointerFixture(GUARDED_STATE_WORDS);
  f.registered.delete(address(0x62C)); changeWord(f, 0x62C, 0);
  f.registered.add(address(0x630)); changeWord(f, 0x630, 0x4E800020);
  assert.equal(run(f).pointer_callbacks[0].next_registered_entry, '0xA2000630');
  f.registered.delete(address(0x630));
  assert.throws(() => run(f), /registered following boundary/);
});

test('sentinel prefix preserves its condition and exits to the separate registered tail', () => {
  const callback = run(sentinelPointerFixture()).pointer_callbacks[0];
  assert.equal(callback.pattern, 'argument-sentinel-conditional-prefix');
  assert.equal(callback.size, 20);
  assert.equal(callback.argument_field_offset, 0x2680);
  assert.equal(callback.sentinel_value, 0x1FFF);
  assert.equal(callback.sentinel_result, 2);
  assert.equal(callback.conditional_tail_target, '0xA2000614');
  assert.equal(callback.forwarded_tail_target, '0xA2000200');
  assert.equal(callback.next_registered_entry, '0xA2000614');
  assert.equal(callback.direct_tail_target, undefined);
});

test('sentinel prefix rejects altered fields, registers, compare, condition, result and return', () => {
  SENTINEL_PREFIX_WORDS.forEach((word, n) => {
    const f = sentinelPointerFixture(); changeWord(f, 0x600 + n * 4, word ^ 4);
    assert.throws(() => run(f), /supported leaf pattern/);
  });
  for (const word of [0x409A000D, 0x409A000E, 0x419A000C]) {
    const f = sentinelPointerFixture(); changeWord(f, 0x608, word);
    assert.throws(() => run(f), /supported leaf pattern/);
  }
});

test('sentinel prefix requires its immediate conditional target to be independently registered', () => {
  const f = sentinelPointerFixture(); f.registered.delete(address(0x614));
  assert.throws(() => run(f), /Conditional tail.*registered executable entry/);
  const g = sentinelPointerFixture(); changeWord(g, 0x614, 0);
  g.registered.delete(address(0x614)); g.registered.add(address(0x618));
  changeWord(g, 0x618, 0x4E800020);
  assert.throws(() => run(g), /Conditional tail.*registered executable entry/);
});

test('sentinel prefix rejects linked, absolute and replacement registered-tail instructions', () => {
  for (const word of [0x4BFFFBED, 0x4BFFFBEE, 0x4E800020, 0x60000000]) {
    const f = sentinelPointerFixture(); changeWord(f, 0x614, word);
    assert.throws(() => run(f), /unlinked relative branch/);
  }
});

test('sentinel prefix requires a registered executable destination for the existing tail', () => {
  for (const target of [0x700, 0x104, 0xD00]) {
    const f = sentinelPointerFixture();
    changeWord(f, 0x614, (0x48000000 | ((target - 0x614) & 0x03FFFFFC)) >>> 0);
    if (target !== 0x700) f.registered.add(address(target));
    assert.throws(() => run(f), /Forwarded tail.*registered executable entry/);
  }
});

test('sentinel prefix rejects truncated tail evidence, PDATA overlap and registered interiors', () => {
  const f = sentinelPointerFixture();
  f.metadata.sections[0].mapped_size = f.metadata.sections[0].virtual_size = 0x514;
  assert.throws(() => run(f), /Conditional tail.*registered executable entry/);
  const g = sentinelPointerFixture(); g.registered.add(address(0x610));
  assert.throws(() => run(g), /registered interior/);
  const j = sentinelPointerFixture();
  changeWord(j, 0xA18, address(0x610)); changeWord(j, 0xA1C, (0x10 / 4) << 8);
  j.metadata.pdata.size = 32;
  assert.throws(() => run(j), /Conditional tail.*registered executable entry/);
});

test('sentinel prefix still requires independent pointer neighbours and a preceding terminal', () => {
  const f = sentinelPointerFixture(); changeWord(f, 0x904, address(0xD00));
  assert.throws(() => run(f), /two registered executable neighbours/);
  const g = sentinelPointerFixture(); changeWord(g, 0x5FC, 0x60000000);
  assert.throws(() => run(g), /preceding terminal/);
});

test('field carry predicate preserves the exact load, arithmetic, carry operation and return', () => {
  const callback = run(exactPointerFixture(FIELD_CARRY_WORDS)).pointer_callbacks[0];
  assert.equal(callback.pattern, 'object-field-carry-predicate');
  assert.equal(callback.size, 20);
  assert.equal(callback.object_member_offset, 8);
  assert.equal(callback.next_registered_entry, '0xA2000614');
  assert.equal(callback.direct_tail_target, undefined);
});

test('field carry predicate rejects changed offsets, registers, constants, carry and return', () => {
  FIELD_CARRY_WORDS.forEach((word, n) => {
    const f = exactPointerFixture(FIELD_CARRY_WORDS);
    changeWord(f, 0x600 + n * 4, word ^ 4);
    assert.throws(() => run(f), /supported leaf pattern/);
  });
});

test('field carry predicate rejects truncated code, registered interiors and PDATA overlap', () => {
  const f = exactPointerFixture(FIELD_CARRY_WORDS); f.registered.add(address(0x608));
  assert.throws(() => run(f), /registered interior/);
  const g = exactPointerFixture(FIELD_CARRY_WORDS);
  g.metadata.sections[0].mapped_size = g.metadata.sections[0].virtual_size = 0x510;
  assert.throws(() => run(g), /supported leaf pattern/);
  const j = exactPointerFixture(FIELD_CARRY_WORDS);
  changeWord(j, 0xA18, address(0x610)); changeWord(j, 0xA1C, (0x10 / 4) << 8);
  j.metadata.pdata.size = 32;
  assert.throws(() => run(j), /overlaps PDATA/);
});

test('field carry predicate requires independent pointer neighbours, terminal and following entry', () => {
  const f = exactPointerFixture(FIELD_CARRY_WORDS); changeWord(f, 0x904, address(0xD00));
  assert.throws(() => run(f), /two registered executable neighbours/);
  const g = exactPointerFixture(FIELD_CARRY_WORDS); changeWord(g, 0x5FC, 0x60000000);
  assert.throws(() => run(g), /preceding terminal/);
  const j = exactPointerFixture(FIELD_CARRY_WORDS); j.registered.delete(address(0x614));
  assert.throws(() => run(j), /registered following boundary/);
});

test('field carry predicate permits exactly one zero padding word before its following entry', () => {
  const f = exactPointerFixture(FIELD_CARRY_WORDS); f.registered.delete(address(0x614));
  changeWord(f, 0x614, 0); f.registered.add(address(0x618));
  changeWord(f, 0x618, 0x4E800020);
  assert.equal(run(f).pointer_callbacks[0].next_registered_entry, '0xA2000618');
  const g = exactPointerFixture(FIELD_CARRY_WORDS); g.registered.delete(address(0x614));
  changeWord(g, 0x614, 0); changeWord(g, 0x618, 0);
  g.registered.add(address(0x61C)); changeWord(g, 0x61C, 0x4E800020);
  assert.throws(() => run(g), /registered following boundary/);
});

test('embedded member forwarding preserves its exact dynamic receiver and method slot', () => {
  const callback = run(exactPointerFixture(EMBEDDED_FORWARD_WORDS)).pointer_callbacks[0];
  assert.equal(callback.pattern, 'embedded-member-virtual-forwarder');
  assert.equal(callback.size, 24);
  assert.equal(callback.object_member_offset, 72);
  assert.equal(callback.member_receiver_offset, 64);
  assert.equal(callback.member_virtual_offset, 20);
  assert.equal(callback.next_registered_entry, '0xA2000618');
  assert.equal(callback.virtual_offset, undefined);
  assert.equal(callback.underlying_target, undefined);
  assert.equal(callback.direct_tail_target, undefined);
});

test('embedded member forwarding rejects every changed member, receiver, method, register and tail', () => {
  EMBEDDED_FORWARD_WORDS.forEach((word, n) => {
    const f = exactPointerFixture(EMBEDDED_FORWARD_WORDS);
    changeWord(f, 0x600 + n * 4, word ^ 4);
    assert.throws(() => run(f), /supported leaf pattern/);
  });
  const f = exactPointerFixture(EMBEDDED_FORWARD_WORDS); changeWord(f, 0x614, 0x4E800421);
  assert.throws(() => run(f), /supported leaf pattern/);
});

test('embedded member forwarding rejects updating loads and replacement receiver arithmetic', () => {
  for (const [n, word] of [[0, 0x85630048], [1, 0x806B0040],
    [2, 0x856B0040], [3, 0x856B0014], [4, 0x7D4903A6]]) {
    const f = exactPointerFixture(EMBEDDED_FORWARD_WORDS);
    changeWord(f, 0x600 + n * 4, word);
    assert.throws(() => run(f), /supported leaf pattern/);
  }
});

test('embedded member forwarding needs its complete extent without registered or PDATA interiors', () => {
  const f = exactPointerFixture(EMBEDDED_FORWARD_WORDS); f.registered.add(address(0x610));
  assert.throws(() => run(f), /registered interior/);
  const g = exactPointerFixture(EMBEDDED_FORWARD_WORDS);
  g.metadata.sections[0].mapped_size = g.metadata.sections[0].virtual_size = 0x514;
  assert.throws(() => run(g), /supported leaf pattern/);
  const j = exactPointerFixture(EMBEDDED_FORWARD_WORDS);
  changeWord(j, 0xA18, address(0x610)); changeWord(j, 0xA1C, (0x10 / 4) << 8);
  j.metadata.pdata.size = 32;
  assert.throws(() => run(j), /overlaps PDATA/);
});

test('embedded member forwarding retains independent neighbours and both terminal boundaries', () => {
  const f = exactPointerFixture(EMBEDDED_FORWARD_WORDS); changeWord(f, 0x904, address(0xD00));
  assert.throws(() => run(f), /two registered executable neighbours/);
  const g = exactPointerFixture(EMBEDDED_FORWARD_WORDS); changeWord(g, 0x5FC, 0x60000000);
  assert.throws(() => run(g), /preceding terminal/);
  const j = exactPointerFixture(EMBEDDED_FORWARD_WORDS); j.registered.delete(address(0x618));
  assert.throws(() => run(j), /registered following boundary/);
});

test('halfword state tail preserves both argument walks, halfword loads, rotate-mask and stores', () => {
  const callback = run(exactPointerFixture(HALFWORD_STATE_WORDS, true)).pointer_callbacks[0];
  assert.equal(callback.pattern, 'argument-halfword-state-tail');
  assert.equal(callback.size, 32);
  assert.equal(callback.direct_tail_target, '0xA2000200');
  assert.equal(callback.next_registered_entry, '0xA2000620');
});

test('halfword state tail rejects every changed load, field, register, rotate-mask and store', () => {
  HALFWORD_STATE_WORDS.forEach((word, n) => {
    const f = exactPointerFixture(HALFWORD_STATE_WORDS, true);
    changeWord(f, 0x600 + n * 4, word ^ 4);
    assert.throws(() => run(f), /supported leaf pattern/);
  });
});

test('halfword state tail requires a relative unlinked registered executable destination', () => {
  for (const [target, low, reason] of [[0x520, 0, /registered executable entry/],
    [0x104, 0, /registered executable entry/], [0x200, 1, /supported leaf pattern/],
    [0x200, 2, /supported leaf pattern/]]) {
    const f = exactPointerFixture(HALFWORD_STATE_WORDS, true);
    changeWord(f, 0x61C, (0x48000000 | ((target - 0x61C) & 0x03FFFFFC) | low) >>> 0);
    if (target === 0x104) f.registered.add(address(target));
    assert.throws(() => run(f), reason);
  }
  const g = exactPointerFixture(HALFWORD_STATE_WORDS, true); changeWord(g, 0x61C, 0x4E800420);
  assert.throws(() => run(g), /supported leaf pattern/);
});

test('halfword state tail retains the full extent and rejects truncation and interior overlaps', () => {
  const f = exactPointerFixture(HALFWORD_STATE_WORDS, true); f.registered.add(address(0x610));
  assert.throws(() => run(f), /registered interior/);
  const g = exactPointerFixture(HALFWORD_STATE_WORDS, true);
  g.metadata.sections[0].mapped_size = g.metadata.sections[0].virtual_size = 0x51C;
  assert.throws(() => run(g), /supported leaf pattern/);
  const j = exactPointerFixture(HALFWORD_STATE_WORDS, true);
  changeWord(j, 0xA18, address(0x610)); changeWord(j, 0xA1C, (0x10 / 4) << 8);
  j.metadata.pdata.size = 32;
  assert.throws(() => run(j), /overlaps PDATA/);
});

test('halfword state tail needs independent pointer neighbours, preceding terminal and next entry', () => {
  const f = exactPointerFixture(HALFWORD_STATE_WORDS, true); changeWord(f, 0x904, address(0xD00));
  assert.throws(() => run(f), /two registered executable neighbours/);
  const g = exactPointerFixture(HALFWORD_STATE_WORDS, true); changeWord(g, 0x5FC, 0x60000000);
  assert.throws(() => run(g), /preceding terminal/);
  const j = exactPointerFixture(HALFWORD_STATE_WORDS, true); j.registered.delete(address(0x620));
  assert.throws(() => run(j), /registered following boundary/);
});

test('list prepend preserves its null guard and complete original link update', () => {
  const f = exactPointerFixture(LIST_PREPEND_WORDS);
  const callback = run(f).pointer_callbacks[0];
  assert.equal(callback.pattern, 'object-list-prepend');
  assert.equal(callback.size, 32);
  assert.equal(callback.next_registered_entry, '0xA2000620');
  assert.equal(callback.direct_tail_target, undefined);
  f.registered.add(address(0x600));
  assert.equal(run(f).pointer_callbacks[0].registered, true);
});

test('list prepend rejects every altered guard, return, register, displacement, load and store', () => {
  LIST_PREPEND_WORDS.forEach((word, n) => {
    const f = exactPointerFixture(LIST_PREPEND_WORDS);
    changeWord(f, 0x600 + n * 4, word ^ 4);
    assert.throws(() => run(f), /supported leaf pattern/);
  });
});

test('list prepend cannot truncate at its conditional return or overlap another entry', () => {
  for (const size of [0x508, 0x51C]) {
    const f = exactPointerFixture(LIST_PREPEND_WORDS);
    f.metadata.sections[0].mapped_size = f.metadata.sections[0].virtual_size = size;
    assert.throws(() => run(f), /supported leaf pattern/);
  }
  const g = exactPointerFixture(LIST_PREPEND_WORDS); g.registered.add(address(0x608));
  assert.throws(() => run(g), /registered interior/);
  const j = exactPointerFixture(LIST_PREPEND_WORDS);
  changeWord(j, 0xA18, address(0x610)); changeWord(j, 0xA1C, (0x10 / 4) << 8);
  j.metadata.pdata.size = 32;
  assert.throws(() => run(j), /overlaps PDATA/);
});

test('list prepend requires independent read-only neighbours and complete terminal boundaries', () => {
  const f = exactPointerFixture(LIST_PREPEND_WORDS); changeWord(f, 0x904, address(0xD00));
  assert.throws(() => run(f), /two registered executable neighbours/);
  const g = exactPointerFixture(LIST_PREPEND_WORDS); changeWord(g, 0x5FC, 0x60000000);
  assert.throws(() => run(g), /preceding terminal/);
  const j = exactPointerFixture(LIST_PREPEND_WORDS); j.registered.delete(address(0x620));
  assert.throws(() => run(j), /registered following boundary/);
  const k = exactPointerFixture(LIST_PREPEND_WORDS);
  k.metadata.sections[1].characteristics = 0xC0000040;
  assert.throws(() => run(k), /bounds or slot count/);
});

test('count/link exchange preserves the complete original eight-word state update', () => {
  const callback = run(exactPointerFixture(COUNT_LINK_WORDS)).pointer_callbacks[0];
  assert.equal(callback.pattern, 'object-count-link-exchange');
  assert.equal(callback.size, 32);
  assert.equal(callback.next_registered_entry, '0xA2000620');
  assert.equal(callback.direct_tail_target, undefined);
});
test('count/link exchange rejects every changed load, register, arithmetic, store and return', () => {
  COUNT_LINK_WORDS.forEach((word, n) => {
    const f = exactPointerFixture(COUNT_LINK_WORDS);
    changeWord(f, 0x600 + n * 4, word ^ 4);
    assert.throws(() => run(f), /supported leaf pattern/);
  });
});
test('count/link exchange retains complete extent and rejects interior overlap or truncation', () => {
  const f = exactPointerFixture(COUNT_LINK_WORDS); f.registered.add(address(0x610));
  assert.throws(() => run(f), /registered interior/);
  const g = exactPointerFixture(COUNT_LINK_WORDS); g.metadata.sections[0].mapped_size = 0x518;
  g.metadata.sections[0].virtual_size = 0x518;
  assert.throws(() => run(g), /supported leaf pattern/);
  const j = exactPointerFixture(COUNT_LINK_WORDS); j.registered.delete(address(0x620));
  assert.throws(() => run(j), /registered following boundary/);
});
test('count/link exchange requires the same independent pointer and terminal evidence', () => {
  const f = exactPointerFixture(COUNT_LINK_WORDS); changeWord(f, 0x5FC, 0x60000000);
  assert.throws(() => run(f), /preceding terminal/);
  const g = exactPointerFixture(COUNT_LINK_WORDS); changeWord(g, 0x904, address(0x620));
  g.registered.delete(address(0x620));
  assert.throws(() => run(g), /two registered executable neighbours/);
  const j = exactPointerFixture(COUNT_LINK_WORDS);
  changeWord(j, 0xA18, address(0x610)); changeWord(j, 0xA1C, (0x10 / 4) << 8);
  j.metadata.pdata.size = 32;
  assert.throws(() => run(j), /overlaps PDATA/);
});
test('argument-shuffle tail preserves argument moves, flag, member offset and registered target', () => {
  const callback = run(exactPointerFixture(SHUFFLE_MEMBER_WORDS, true)).pointer_callbacks[0];
  assert.equal(callback.pattern, 'argument-shuffle-member-tail');
  assert.equal(callback.size, 24);
  assert.equal(callback.object_member_offset, 520);
  assert.equal(callback.direct_tail_target, '0xA2000200');
  assert.equal(callback.next_registered_entry, '0xA2000618');
  assert.equal(callback.underlying_target, undefined);
});
test('argument-shuffle tail rejects changed moves, flag, object displacement and branch forms', () => {
  SHUFFLE_MEMBER_WORDS.forEach((word, n) => {
    const f = exactPointerFixture(SHUFFLE_MEMBER_WORDS, true);
    changeWord(f, 0x600 + n * 4, word ^ 4);
    assert.throws(() => run(f), /supported leaf pattern/);
  });
  for (const [target, low, reason] of [[0x520, 0, /registered executable/],
    [0x104, 0, /registered executable/], [0xD00, 0, /registered executable/],
    [0x200, 1, /supported leaf pattern/], [0x200, 2, /supported leaf pattern/]]) {
    const f = exactPointerFixture(SHUFFLE_MEMBER_WORDS, true);
    if (target === 0x104) f.registered.add(address(target));
    changeWord(f, 0x614, (0x48000000 | ((target - 0x614) & 0x03FFFFFC) | low) >>> 0);
    assert.throws(() => run(f), reason);
  }
});
test('argument-shuffle tail rejects truncated extents, registered interiors and PDATA overlap', () => {
  const f = exactPointerFixture(SHUFFLE_MEMBER_WORDS, true); f.registered.add(address(0x610));
  assert.throws(() => run(f), /registered interior/);
  const g = exactPointerFixture(SHUFFLE_MEMBER_WORDS, true); g.metadata.sections[0].mapped_size = 0x514;
  g.metadata.sections[0].virtual_size = 0x514;
  assert.throws(() => run(g), /supported leaf pattern/);
  const j = exactPointerFixture(SHUFFLE_MEMBER_WORDS, true);
  changeWord(j, 0xA18, address(0x610)); changeWord(j, 0xA1C, (0x10 / 4) << 8);
  j.metadata.pdata.size = 32;
  assert.throws(() => run(j), /overlaps PDATA/);
});
test('argument-shuffle tail still requires both registered pointer neighbours and following boundary', () => {
  const f = exactPointerFixture(SHUFFLE_MEMBER_WORDS, true); f.registered.delete(address(0x618));
  assert.throws(() => run(f), /registered following boundary/);
  const g = exactPointerFixture(SHUFFLE_MEMBER_WORDS, true); changeWord(g, 0x904, address(0xD00));
  assert.throws(() => run(g), /two registered executable neighbours/);
  const j = exactPointerFixture(SHUFFLE_MEMBER_WORDS, true); changeWord(j, 0x5FC, 0x60000000);
  assert.throws(() => run(j), /preceding terminal/);
});

function globalDirectFixture(start = 0x500, individual = false) {
  const f = individual ? pointerFixture() : fixture();
  if (individual) {
    f.registered.delete(address(0x608));
    f.registered.add(address(0x610)); changeWord(f, 0x610, 0x4E800020);
  }
  [0x3D60A200, 0x38A00000, 0x806B0D00,
    (0x48000000 | ((0x200 - start - 12) & 0x03FFFFFC)) >>> 0].forEach(
    (word, n) => changeWord(f, start + n * 4, word));
  return f;
}
test('global direct tail preserves mapped object load, zero argument and registered target', () => {
  const callback = run(globalDirectFixture()).tables[0].reviewed_callbacks[0];
  assert.equal(callback.pattern, 'global-zero-argument-tail');
  assert.equal(callback.size, 16);
  assert.equal(callback.global_storage_address, '0xA2000D00');
  assert.equal(callback.direct_tail_target, '0xA2000200');
  assert.equal(callback.underlying_target, undefined);
});
test('global direct tail rejects changed registers, arguments, updating loads and invalid tails', () => {
  for (const [n, word] of [[0, 0x3D40A200], [1, 0x38800000],
    [1, 0x38A00001], [2, 0x808B0D00], [2, 0x846B0D00]]) {
    const f = globalDirectFixture(); changeWord(f, 0x500 + n * 4, word);
    assert.throws(() => run(f), /supported leaf pattern/);
  }
  for (const [target, low, reason] of [[0x520, 0, /registered executable/],
    [0x104, 0, /registered executable/], [0xD00, 0, /registered executable/],
    [0x200, 1, /supported leaf pattern/], [0x200, 2, /supported leaf pattern/]]) {
    const f = globalDirectFixture();
    if (target === 0x104) f.registered.add(address(target));
    changeWord(f, 0x50C, (0x48000000 | ((target - 0x50C) & 0x03FFFFFC) | low) >>> 0);
    assert.throws(() => run(f), reason);
  }
});
test('global direct-tail storage excludes unaligned, unmapped, unreadable, metadata, executable and discardable data', () => {
  for (const offset of [0xD01, 0xE00, 0xA00, 0x100]) {
    const f = globalDirectFixture(); changeWord(f, 0x508, 0x806B0000 | offset);
    assert.throws(() => run(f), /Global direct-tail storage/);
  }
  for (const flags of [0x80000040, 0xC0000000, 0xC2000040]) {
    const f = globalDirectFixture(); f.metadata.sections[3].characteristics = flags;
    assert.throws(() => run(f), /Global direct-tail storage/);
  }
  for (const name of ['.pdata', '.idata', '.edata']) {
    const f = globalDirectFixture(); f.metadata.sections[3].name = name;
    assert.throws(() => run(f), /Global direct-tail storage/);
  }
});
test('individual pointer proof may establish a global direct tail but not a dynamic dispatcher', () => {
  const callback = run(globalDirectFixture(0x600, true)).pointer_callbacks[0];
  assert.equal(callback.size, 16);
  assert.equal(callback.pattern, 'global-zero-argument-tail');
  assert.equal(callback.global_storage_address, '0xA2000D00');
  assert.equal(callback.direct_tail_target, '0xA2000200');
  assert.equal(callback.next_registered_entry, '0xA2000610');
  assert.equal(callback.virtual_offset, undefined);
  assert.equal(callback.underlying_target, undefined);
});

const CONSTANT_WORD_WORDS = [0x3C60A1C8, 0x606395A1, 0x4E800020];
test('constant word return validates the complete original literal construction', () => {
  const callback = run(exactPointerFixture(CONSTANT_WORD_WORDS)).pointer_callbacks[0];
  assert.equal(callback.pattern, 'constant-word-return');
  assert.equal(callback.size, 12);
  assert.equal(callback.direct_tail_target, undefined);
  assert.equal(callback.next_registered_entry, '0xA200060C');
});
test('constant word return rejects register changes, alternate arithmetic and linked return', () => {
  for (const [n, word] of [[0, 0x3C80A1C8], [1, 0x606495A1], [1, 0x608395A1],
    [1, 0x386395A1], [2, 0x4E800021], [2, 0x4E800420]]) {
    const f = exactPointerFixture(CONSTANT_WORD_WORDS); changeWord(f, 0x600 + n * 4, word);
    assert.throws(() => run(f), /supported leaf pattern|constant-pointer/);
  }
});
test('constant word return permits different immediate signs without changing its instruction form', () => {
  for (const high of [0, 0x7FFF, 0x8000, 0xFFFF]) {
    const f = exactPointerFixture(CONSTANT_WORD_WORDS); changeWord(f, 0x600, 0x3C600000 | high);
    assert.equal(run(f).pointer_callbacks[0].pattern, 'constant-word-return');
  }
});
test('constant word return retains complete extent and rejects registered or PDATA interiors', () => {
  const f = exactPointerFixture(CONSTANT_WORD_WORDS); f.registered.add(address(0x604));
  assert.throws(() => run(f), /registered interior/);
  const g = exactPointerFixture(CONSTANT_WORD_WORDS);
  g.metadata.sections[0].mapped_size = g.metadata.sections[0].virtual_size = 0x508;
  assert.throws(() => run(g), /supported leaf pattern/);
  const j = exactPointerFixture(CONSTANT_WORD_WORDS);
  changeWord(j, 0xA18, address(0x608)); changeWord(j, 0xA1C, (0x10 / 4) << 8);
  j.metadata.pdata.size = 32;
  assert.throws(() => run(j), /overlaps PDATA/);
});
test('constant word return requires independent neighbours and both terminal boundaries', () => {
  const f = exactPointerFixture(CONSTANT_WORD_WORDS); changeWord(f, 0x904, address(0xD00));
  assert.throws(() => run(f), /two registered executable neighbours/);
  const g = exactPointerFixture(CONSTANT_WORD_WORDS); changeWord(g, 0x5FC, 0x60000000);
  assert.throws(() => run(g), /preceding terminal/);
  const j = exactPointerFixture(CONSTANT_WORD_WORDS); j.registered.delete(address(0x60C));
  assert.throws(() => run(j), /registered following boundary/);
});

const GLOBAL_OBJECT_WORDS = [0x3D60A200, 0x806B0D00];
test('global object-only tail preserves its complete load and direct branch without inventing arguments', () => {
  const callback = run(exactPointerFixture(GLOBAL_OBJECT_WORDS, true)).pointer_callbacks[0];
  assert.equal(callback.pattern, 'global-object-tail');
  assert.equal(callback.size, 12);
  assert.equal(callback.global_storage_address, '0xA2000D00');
  assert.equal(callback.direct_tail_target, '0xA2000200');
  assert.equal(callback.next_registered_entry, '0xA200060C');
});
test('global object-only tail rejects changed registers and updating loads', () => {
  for (const [n, word] of [[0, 0x3D40A200], [1, 0x808B0D00], [1, 0x846B0D00]]) {
    const f = exactPointerFixture(GLOBAL_OBJECT_WORDS, true); changeWord(f, 0x600 + n * 4, word);
    assert.throws(() => run(f), /supported leaf pattern/);
  }
});
test('global object-only tail retains aligned initialized non-code storage restrictions', () => {
  for (const offset of [0xD01, 0xE00, 0xA00, 0x100]) {
    const f = exactPointerFixture(GLOBAL_OBJECT_WORDS, true); changeWord(f, 0x604, 0x806B0000 | offset);
    assert.throws(() => run(f), /Global direct-tail storage/);
  }
  for (const flags of [0x80000040, 0xC0000000, 0xC2000040, 0xE0000040]) {
    const f = exactPointerFixture(GLOBAL_OBJECT_WORDS, true); f.metadata.sections[3].characteristics = flags;
    // Isolate this pointer's storage check from the fixture's other global load.
    f.inventory.tables[0].reviewed_leaves.forEach(value => f.registered.add(value));
    f.inventory.tables[0].reviewed_leaves = [];
    assert.throws(() => run(f), /Global direct-tail storage/);
  }
});
test('global object-only tail requires its exact unlinked relative registered destination', () => {
  for (const [target, low] of [[0x520, 0], [0x104, 0], [0xD00, 0], [0x200, 1], [0x200, 2]]) {
    const f = exactPointerFixture(GLOBAL_OBJECT_WORDS, true);
    if (target === 0x104) f.registered.add(address(target));
    changeWord(f, 0x608, (0x48000000 | ((target - 0x608) & 0x03FFFFFC) | low) >>> 0);
    assert.throws(() => run(f));
  }
});
test('global object-only tail retains complete extent, PDATA and registered-interior checks', () => {
  const f = exactPointerFixture(GLOBAL_OBJECT_WORDS, true); f.registered.add(address(0x604));
  assert.throws(() => run(f), /registered interior/);
  const g = exactPointerFixture(GLOBAL_OBJECT_WORDS, true);
  g.metadata.sections[0].mapped_size = g.metadata.sections[0].virtual_size = 0x508;
  assert.throws(() => run(g), /supported leaf pattern/);
  const j = exactPointerFixture(GLOBAL_OBJECT_WORDS, true);
  changeWord(j, 0xA18, address(0x608)); changeWord(j, 0xA1C, (0x10 / 4) << 8);
  j.metadata.pdata.size = 32;
  assert.throws(() => run(j), /overlaps PDATA/);
});
test('global object-only tail retains two independent neighbours and both terminal boundaries', () => {
  const f = exactPointerFixture(GLOBAL_OBJECT_WORDS, true); changeWord(f, 0x904, address(0xD00));
  assert.throws(() => run(f), /two registered executable neighbours/);
  const g = exactPointerFixture(GLOBAL_OBJECT_WORDS, true); changeWord(g, 0x5FC, 0x60000000);
  assert.throws(() => run(g), /preceding terminal/);
  const j = exactPointerFixture(GLOBAL_OBJECT_WORDS, true); j.registered.delete(address(0x60C));
  assert.throws(() => run(j), /registered following boundary/);
});

const ARRAY_NEXT_WORDS = [0x7C6B1B78, 0x81230010, 0x38600000, 0x814B0014,
  0x7F0A4800, 0x4C980020, 0x812B001C, 0x5548103A,
  0x38EA0001, 0x7C68482E, 0x90EB0014, 0x4E800020];
function arrayNextFixture() {
  const f = fixture();
  changeWord(f, 0x800, address(0x600));
  f.inventory.tables[0].reviewed_leaves[0] = address(0x600);
  changeWord(f, 0x5FC, 0x4E800420);
  ARRAY_NEXT_WORDS.forEach((word, n) => changeWord(f, 0x600 + n * 4, word));
  return f;
}
test('array-next iterator retains its full conditional return, indexed load and index update', () => {
  const callback = run(arrayNextFixture()).tables[0].reviewed_callbacks.find(
    c => c.address === '0xA2000600');
  assert.equal(callback.pattern, 'object-array-next');
  assert.equal(callback.size, 48);
  assert.equal(callback.registered, false);
});
test('array-next iterator rejects altered registers, fields, condition, index arithmetic and stores', () => {
  for (const [n, word] of [[0, 0x7C8B2378], [1, 0x81230014],
    [2, 0x38600001], [3, 0x814B0010], [4, 0x7F0A4840],
    [5, 0x4C990020], [5, 0x4E800020], [6, 0x812B0020],
    [7, 0x55481038], [8, 0x38EA0002], [9, 0x7C69482E],
    [10, 0x90EB0010], [11, 0x4E800420]]) {
    const f = arrayNextFixture(); changeWord(f, 0x600 + n * 4, word);
    assert.throws(() => run(f), /supported leaf pattern/);
  }
});
test('array-next iterator rejects truncated extents and overlapping registrations or PDATA', () => {
  const f = arrayNextFixture();
  f.metadata.sections[0].mapped_size = 0x52C;
  f.metadata.sections[0].virtual_size = 0x52C;
  assert.throws(() => run(f), /supported leaf pattern/);
  const g = arrayNextFixture(); g.registered.add(address(0x624));
  assert.throws(() => run(g), /registered interior/);
  const j = arrayNextFixture(); changeWord(j, 0xA10, address(0x620));
  assert.throws(() => run(j), /overlaps PDATA/);
});
test('individual pointer evidence does not establish the array-next iterator interface', () => {
  const f = pointerFixture(); f.registered.delete(address(0x608));
  f.registered.add(address(0x630));
  ARRAY_NEXT_WORDS.forEach((word, n) => changeWord(f, 0x600 + n * 4, word));
  assert.throws(() => run(f), /does not establish this callback pattern/);
});

function memberVirtualFixture(carry = false, offset = 12) {
  const f = fixture(), start = carry ? 0x600 : 0x500;
  if (carry) {
    changeWord(f, 0x800, address(start));
    f.inventory.tables[0].reviewed_leaves[0] = address(start);
    changeWord(f, start - 4, 0x4E800020);
  }
  const words = carry ? [0x80630000 | (offset & 0xFFFF), 0x7CAB2B78,
    0x3146FFFF, 0x7C852378, 0x7CCA3110, 0x7D645B78, 0x81230000,
    0x81090008, 0x7D0903A6, 0x4E800420] : [0x80630000 | (offset & 0xFFFF),
    0x38A00000, 0x81630000, 0x814B000C, 0x7D4903A6, 0x4E800420];
  words.forEach((word, n) => changeWord(f, start + n * 4, word));
  return { f, start };
}
test('member virtual forwarding retains signed loads and zero argument without inventing an outer dispatcher', () => {
  for (const offset of [8, 12, -16]) {
    const { f } = memberVirtualFixture(false, offset);
    const callback = run(f).tables[0].reviewed_callbacks.find(c => c.address === '0xA2000500');
    assert.equal(callback.pattern, 'object-member-zero-virtual-forwarder');
    assert.equal(callback.size, 24);
    assert.equal(callback.object_member_offset, offset);
    assert.equal(callback.member_virtual_offset, 12);
    assert.equal(callback.virtual_offset, undefined);
    assert.equal(callback.underlying_target, undefined);
  }
});
test('member virtual forwarding rejects altered loads, arguments, table registers and linked tails', () => {
  for (const [n, word] of [[0, 0x8064000C], [0, 0x8463000C], [1, 0x38A00001],
    [1, 0x38C00000], [2, 0x81640000], [3, 0x814B0008], [3, 0x814A000C],
    [4, 0x7D2903A6], [5, 0x4E800421]]) {
    const { f, start } = memberVirtualFixture(); changeWord(f, start + n * 4, word);
    assert.throws(() => run(f), /supported leaf pattern/);
  }
});
test('ten-word member forwarder retains argument moves and carry arithmetic with a dynamic member slot', () => {
  for (const offset of [12, -16]) {
    const { f } = memberVirtualFixture(true, offset);
    const callback = run(f).tables[0].reviewed_callbacks.find(c => c.address === '0xA2000600');
    assert.equal(callback.pattern, 'object-member-carry-argument-virtual-forwarder');
    assert.equal(callback.size, 40);
    assert.equal(callback.object_member_offset, offset);
    assert.equal(callback.member_virtual_offset, 8);
    assert.equal(callback.underlying_target, undefined);
  }
});
test('ten-word member forwarder rejects altered registers, carry instructions and tail forms', () => {
  for (const [n, word] of [[0, 0x8064000C], [0, 0x8463000C], [1, 0x7C8B2378],
    [2, 0x3946FFFF], [3, 0x7C862378], [4, 0x7CCA3010], [5, 0x7D655B78],
    [6, 0x81240000], [7, 0x8109000C], [8, 0x7D2903A6], [9, 0x4E800421]]) {
    const { f, start } = memberVirtualFixture(true); changeWord(f, start + n * 4, word);
    assert.throws(() => run(f), /supported leaf pattern/);
  }
  const { f } = memberVirtualFixture(true);
  f.metadata.sections[0].mapped_size = 0x524;
  f.metadata.sections[0].virtual_size = 0x524;
  assert.throws(() => run(f), /supported leaf pattern/);
});
test('float getter loads the original signed field into f1 and returns', () => {
  for (const offset of [4, -16]) {
    const f = fixture(); changeWord(f, 0x528, 0xC0230000 | (offset & 0xFFFF));
    const callback = run(f).tables[0].reviewed_callbacks[2];
    assert.equal(callback.pattern, 'object-float-getter');
    assert.equal(callback.size, 8);
    assert.equal(callback.object_member_offset, offset);
  }
});
test('float getter rejects changed FPRs, bases, updating loads and indirect returns', () => {
  for (const [first, last] of [[0xC0430004, 0x4E800020], [0xC0240004, 0x4E800020],
    [0xC4230004, 0x4E800020], [0xC0230004, 0x4E800420], [0xC0230004, 0x4E800021]]) {
    const f = fixture(); changeWord(f, 0x528, first); changeWord(f, 0x52C, last);
    assert.throws(() => run(f), /supported leaf pattern/);
  }
});
test('exact constructor mtctr r9 preserves source GPR constants without branching', () => {
  const f = fixture();
  changeWord(f, 0x100, 0x3D20A200);
  changeWord(f, 0x104, 0x7D2903A6);
  changeWord(f, 0x108, 0x39490800);
  assert.equal(run(f).tables[0].construction[0].stored_address, '0xA2000800');
});

test('constructor CTR support does not admit other SPR moves, registers or branches', () => {
  for (const instruction of [0x7D2803A6, 0x7D4903A6, 0x4E800420,
    0x4E800421, 0x48000004, 0x48000005]) {
    const f = fixture(); changeWord(f, 0x104, instruction);
    assert.throws(() => run(f), /Unsupported or branching/);
  }
});

test('non-updating constructor float loads leave same-numbered object and constant GPRs intact', () => {
  for (const load of [0xC06B0010, 0xC16B0010]) {
    const f = fixture(); changeWord(f, 0x104, load);
    assert.equal(run(f).tables[0].construction[0].stored_address, '0xA2000800');
  }
});
test('updating constructor float loads remain unsupported', () => {
  const f = fixture(); changeWord(f, 0x104, 0xC46B0010);
  assert.throws(() => run(f), /Unsupported or branching/);
});
test('unknown table-boundary kinds fail closed', () => {
  const f = fixture(); f.inventory.tables[0].end_boundary.kind = 'inferred';
  assert.throws(() => run(f), /Unsupported end boundary/);
});
test('source size and metadata source size must agree', () => {
  const f = fixture(); f.metadata.source_size++;
  assert.throws(() => run(f), /size mismatch/);
});
test('real exception directory and executable registrations are required', () => {
  const f = fixture(); f.metadata.pdata.size = 0;
  assert.throws(() => run(f), /exception-directory/);
  const g = fixture(); g.registered.clear();
  assert.throws(() => run(g), /registrations/);
});
test('constructor owner must be registered and its proof must fit PDATA', () => {
  const f = fixture(); f.registered.delete(address(0x100));
  assert.throws(() => run(f), /registered PDATA/);
  const g = fixture(); g.inventory.tables[0].constructors[0].store = address(0x130);
  assert.throws(() => run(g), /registered PDATA/);
});
test('constructor clobbers and branches are not accepted as proof', () => {
  const f = fixture(); changeWord(f, 0x104, 0x38600001);
  assert.throws(() => run(f), /clobbers/);
  const g = fixture(); changeWord(g, 0x104, 0x48000004);
  assert.throws(() => run(g), /Unsupported or branching/);
});
test('wrong stored table pointer and object field are rejected', () => {
  const f = fixture(); changeWord(f, 0x108, 0x394B0804);
  assert.throws(() => run(f), /declared table address/);
  const g = fixture(); changeWord(g, 0x110, 0x91430008);
  assert.throws(() => run(g), /declared table address/);
});
test('separately constructed adjacent boundary is required', () => {
  const f = fixture(); f.inventory.tables[0].end_boundary.constructors = [];
  assert.throws(() => run(f), /adjacent-table proof/);
  const g = fixture(); changeWord(g, 0x184, 0x394B0844);
  assert.throws(() => run(g), /declared table address/);
});
test('slot counts and table uniqueness are checked', () => {
  const f = fixture(); f.inventory.tables[0].slot_count++;
  assert.throws(() => run(f), /bounds or slot count/);
  const g = fixture(); g.inventory.tables.push(structuredClone(g.inventory.tables[0]));
  assert.throws(() => run(g), /duplicate table identifier/);
});
test('writable and discardable table storage is rejected', () => {
  for (const flags of [0xC0000040, 0x42000040]) {
    const f = fixture(); f.metadata.sections[1].characteristics = flags;
    assert.throws(() => run(f), /bounds or slot count/);
  }
});
test('unaligned, non-code and PDATA-interior slots are rejected', () => {
  for (const [target, reason] of [[address(0x501), /unaligned/], [address(0xD00), /non-executable/],
    [address(0x104), /PDATA interior/]]) {
    const f = fixture(); changeWord(f, 0x810, target); f.registered.add(target);
    assert.throws(() => run(f), reason);
  }
});
test('missing callbacks cannot be silently left unreviewed', () => {
  const f = fixture(); f.inventory.tables[0].reviewed_leaves.pop();
  assert.throws(() => run(f), /unreviewed missing/);
});
test('unsupported leaf instructions and preceding boundaries are rejected', () => {
  const f = fixture(); changeWord(f, 0x504, 0x48000004);
  assert.throws(() => run(f), /supported leaf pattern/);
  const g = fixture(); changeWord(g, 0x4FC, 0x60000000);
  assert.throws(() => run(g), /preceding terminal/);
});
test('registered interiors and PDATA overlaps remain hard failures', () => {
  const f = fixture(); f.registered.add(address(0x504));
  assert.throws(() => run(f), /registered interior/);
  const g = fixture(); changeWord(g, 0xA10, address(0x500));
  assert.throws(() => run(g), /overlaps PDATA/);
});
test('underlying dispatcher must be registered and global reads must be mapped', () => {
  const f = fixture(); changeWord(f, 0x82C, address(0x520));
  assert.throws(() => run(f), /dispatcher is not registered/);
  const g = fixture(); changeWord(g, 0x530, 0x3D60FFFF);
  assert.throws(() => run(g), /outside readable mapped memory/);
});

function pointerFixture(returnOnly = false) {
  const f = fixture();
  [0x4E800020, returnOnly ? 0x4E800020 : 0x80630010,
    returnOnly ? 0 : 0x4E800020, 0x4E800020].forEach(
    (word, n) => changeWord(f, 0x5FC + n * 4, word));
  [address(0x200), address(0x600), address(0x200)].forEach(
    (word, n) => changeWord(f, 0x8FC + n * 4, word));
  f.registered.add(address(0x608));
  f.inventory.pointer_leaves = [{ address: address(0x600), slot: address(0x900) }];
  return f;
}
test('individual pointer proof preserves exact code without inventing whole-table bounds', () => {
  const f = pointerFixture(), report = run(f), callback = report.pointer_callbacks[0];
  assert.equal(report.missing_count, 5);
  assert.equal(callback.pattern, 'object-field-getter');
  assert.equal(callback.size, 8);
  assert.equal(callback.slot, '0xA2000900');
  assert.equal(callback.next_registered_entry, '0xA2000608');
  assert.equal(callback.evidence_kind, 'individual-pointer-reference');
  f.registered.add(address(0x600));
  assert.equal(run(f).missing_count, 4);
});
test('return-only proof excludes the original zero padding and preserves the single return', () => {
  const f = pointerFixture(true), callback = run(f).pointer_callbacks[0];
  assert.equal(callback.pattern, 'return-only');
  assert.equal(callback.size, 4);
  assert.equal(callback.next_registered_entry, '0xA2000608');
  changeWord(f, 0x600, 0x4E800021);
  assert.throws(() => run(f), /supported leaf pattern/);
});
test('pointer proofs require the exact recorded target in aligned read-only storage', () => {
  const f = pointerFixture(); changeWord(f, 0x900, address(0x608));
  assert.throws(() => run(f), /declared callback/);
  const g = pointerFixture(); g.inventory.pointer_leaves[0].slot++;
  assert.throws(() => run(g), /Unaligned/);
  const j = pointerFixture(); j.inventory.pointer_leaves[0].slot = address(0xD04);
  [address(0x200), address(0x600), address(0x200)].forEach(
    (word, n) => changeWord(j, 0xD00 + n * 4, word));
  assert.throws(() => run(j), /declared callback/);
});
test('both pointer neighbours must be actual registered executable entries outside PDATA interiors', () => {
  for (const slot of [0x8FC, 0x904]) {
    const f = pointerFixture(); changeWord(f, slot, address(0x520));
    assert.throws(() => run(f), /two registered executable neighbours/);
    const g = pointerFixture(); changeWord(g, slot, address(0x104));
    g.registered.add(address(0x104));
    assert.throws(() => run(g), /two registered executable neighbours/);
    const j = pointerFixture(); changeWord(j, slot, address(0xD00));
    j.registered.add(address(0xD00));
    assert.throws(() => run(j), /two registered executable neighbours/);
    const k = pointerFixture(); changeWord(k, slot, address(0x609));
    k.registered.add(address(0x609));
    assert.throws(() => run(k), /two registered executable neighbours/);
  }
});
test('individual proofs require an immediate registered next entry or a single zero pad', () => {
  const f = pointerFixture(); f.registered.delete(address(0x608));
  assert.throws(() => run(f), /registered following boundary/);
  const g = pointerFixture(); changeWord(g, 0x608, 0);
  changeWord(g, 0x60C, 0x4E800020); g.registered.add(address(0x60C));
  assert.equal(run(g).pointer_callbacks[0].next_registered_entry, '0xA200060C');
  const j = pointerFixture(); changeWord(j, 0x608, 0); changeWord(j, 0x60C, 0);
  j.registered.add(address(0x610));
  assert.throws(() => run(j), /registered following boundary/);
});
test('individual proofs reject duplicate targets, duplicate slots and malformed lists', () => {
  const f = pointerFixture(); f.inventory.pointer_leaves.push({ ...f.inventory.pointer_leaves[0] });
  assert.throws(() => run(f), /Duplicate pointer leaf/);
  const g = pointerFixture(); g.inventory.pointer_leaves.push({ address: address(0x608), slot: address(0x900) });
  assert.throws(() => run(g), /Duplicate pointer leaf/);
  const j = pointerFixture(); j.inventory.pointer_leaves = {};
  assert.throws(() => run(j), /Invalid pointer leaf list/);
  const k = pointerFixture(); k.inventory.pointer_leaves = [null];
  assert.throws(() => run(k), /Invalid pointer leaf proof/);
});
test('individual proofs cannot overlap constructor-bounded or other individual leaf extents', () => {
  const f = pointerFixture(); changeWord(f, 0x900, address(0x500));
  f.inventory.pointer_leaves[0].address = address(0x500);
  assert.throws(() => run(f), /overlaps reviewed callback evidence/);
  const g = pointerFixture();
  [address(0x200), address(0x604), address(0x200)].forEach(
    (word, n) => changeWord(g, 0x91C + n * 4, word));
  g.inventory.pointer_leaves.push({ address: address(0x604), slot: address(0x920) });
  assert.throws(() => run(g), /overlaps reviewed callback evidence/);
});
test('individual proofs retain preceding-terminal, PDATA and registered-interior checks', () => {
  const f = pointerFixture(); changeWord(f, 0x5FC, 0x60000000);
  assert.throws(() => run(f), /preceding terminal/);
  const g = pointerFixture(); changeWord(g, 0xA10, address(0x600));
  assert.throws(() => run(g), /overlaps PDATA/);
  const j = pointerFixture(); j.registered.add(address(0x604));
  assert.throws(() => run(j), /registered interior/);
});
test('individual pointer proof cannot substitute for virtual or global interface construction proof', () => {
  const f = pointerFixture();
  [0x81630000, 0x3C806361, 0x60846C6C, 0x814B002C,
    0x7D4903A6, 0x4E800420].forEach((word, n) => changeWord(f, 0x600 + n * 4, word));
  f.registered.delete(address(0x608));
  assert.throws(() => run(f), /does not establish this callback pattern/);
  const g = pointerFixture();
  [0x3D60A200, 0x3C806361, 0x60846C6C, 0x806B0D00,
    0x81430000, 0x812A0030, 0x7D2903A6, 0x4E800420].forEach(
    (word, n) => changeWord(g, 0x600 + n * 4, word));
  g.registered.delete(address(0x608));
  assert.throws(() => run(g), /does not establish this callback pattern/);
});
