'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { audit, inspectMetadata, parseRegistrations } = require('./audit-callbacks.cjs');

// Synthetic only: these tests never open or alter a game file.
const BASE = 0xA2000000;
function fixture() {
  const image = Buffer.alloc(0x800);
  const section = (name, rva, size, flags, extra = {}) => ({ name,
    address: BASE + rva, rva, virtual_size: size, mapped_size: size,
    characteristics: flags, ...extra });
  const metadata = { schema_version: 1, image_base: BASE, image_size: image.length,
    sections: [
      section('.text', 0x100, 0x200, 0x60000020),
      section('.rdata', 0x400, 0x100, 0x40000040),
      section('.pdata', 0x600, 0x40, 0x40000040),
      section('.data', 0x680, 0x40, 0xC0000040),
      section('.reloc', 0x780, 0x200, 0x42000040,
        { mapped_size: 0x80, truncated_to_loaded_image: true })
    ], pdata: { rva: 0x480, size: 16 } };
  for (const offset of [0x100, 0x140, 0x200]) {
    if (offset > 0x100) image.writeUInt32BE(0x4E800020, offset - 4);
    image.writeUInt32BE(0x38600000, offset);
    image.writeUInt32BE(0x4E800020, offset + 4);
  }
  image.writeUInt32BE(BASE + 0x100, 0x400);
  image.writeUInt32BE(BASE + 0x140, 0x404);
  image.writeUInt32BE(BASE + 0x100, 0x480);
  image.writeUInt32BE((0x20 / 4) << 8, 0x484);
  image.writeUInt32BE(BASE + 0x200, 0x488);
  image.writeUInt32BE((0x20 / 4) << 8, 0x48C);
  return { image, metadata, registered: new Set([BASE + 0x100]) };
}

test('parse actual calls/mappings, not declarations or comments', () => {
  const source = `// SetFunction(0xDEADBEEF, fake);
    /* SetFunction(0xDEADC0DE, fake); */
    void sub_A2000300(PPCContext& ctx, uint8_t* base);
    dispatcher.SetFunction(0xA2000100, sub_A2000100);
    PPCFuncMapping PPCFuncMappings[] = {
      {0xA2000200, &sub_A2000200}, {0, nullptr}
    };`;
  assert.deepEqual([...parseRegistrations(source)], [BASE + 0x100, BASE + 0x200]);
});

test('unsigned big-endian table evidence produces a review hint', () => {
  const { image, metadata, registered } = fixture();
  const report = audit(image, metadata, registered);
  assert.deepEqual(report.hints, ['0xA2000140']);
  assert.deepEqual(report.candidates[0].references, ['0xA2000404']);
  assert.equal(report.candidates[0].adjacent_registered_pointer, true);
});

test('authoritative exception directory filters function interiors', () => {
  const { image, metadata, registered } = fixture();
  const info = inspectMetadata(image, metadata);
  assert.equal(info.inPdataInterior(BASE + 0x110), true);
  assert.equal(info.inPdataInterior(BASE + 0x140), false);
  image.writeUInt32BE(BASE + 0x110, 0x404);
  const report = audit(image, metadata, registered);
  assert.deepEqual(report.hints, []);
  assert.equal(report.rejected_targets['pdata-interior'], 1);
});

test('PDATA start can supply start evidence without an adjacent registration', () => {
  const { image, metadata, registered } = fixture();
  image.writeUInt32BE(BASE + 0x200, 0x420);
  const report = audit(image, metadata, registered);
  assert.equal(report.hints.includes('0xA2000200'), true);
  const candidate = report.candidates.find(value => value.address === '0xA2000200');
  assert.equal(candidate.pdata_start, true);
  assert.equal(candidate.adjacent_registered_pointer, false);
});

test('overlapping PDATA records do not hide an earlier containing function', () => {
  const { image, metadata } = fixture();
  image.writeUInt32BE((0x180 / 4) << 8, 0x484);
  const info = inspectMetadata(image, metadata);
  assert.equal(info.inPdataInterior(BASE + 0x200), true);
  assert.equal(info.inPdataInterior(BASE + 0x100), false);
});

test('embedded executable pointer is not treated as an instruction', () => {
  const { image, metadata, registered } = fixture();
  image.writeUInt32BE(BASE + 0x100, 0x140);
  const report = audit(image, metadata, registered);
  assert.deepEqual(report.hints, []);
  assert.equal(report.rejected_targets['implausible-first-instruction-or-text-pointer'], 1);
});

test('writable data is opt-in and discardable sections are always excluded', () => {
  const { image, metadata, registered } = fixture();
  image.writeUInt32BE(0, 0x400);
  image.writeUInt32BE(0, 0x404);
  for (const offset of [0x680, 0x780]) {
    image.writeUInt32BE(BASE + 0x100, offset);
    image.writeUInt32BE(BASE + 0x140, offset + 4);
  }
  assert.deepEqual(audit(image, metadata, registered).hints, []);
  const report = audit(image, metadata, registered, { allData: true });
  assert.deepEqual(report.hints, ['0xA2000140']);
  assert.deepEqual(report.candidates[0].references, ['0xA2000684']);
  assert.equal(report.scanned_sections.includes('.reloc'), false);
});

test('truncated executable extents remain a hard error', () => {
  const { image, metadata } = fixture();
  metadata.sections[4].characteristics = 0x60000020;
  assert.throws(() => inspectMetadata(image, metadata), /unsafe truncated extent/);
});

test('wholly unmapped discardable non-code sections are never read or scanned', () => {
  const { image, metadata, registered } = fixture();
  Object.assign(metadata.sections[4], { address: BASE + 0x900, rva: 0x900, mapped_size: 0 });
  const info = inspectMetadata(image, metadata);
  assert.equal(info.sections[4].size, 0);
  assert.equal(audit(image, metadata, registered).scanned_sections.includes('.reloc'), false);
  for (const change of [{ characteristics: 0x60000020 }, { characteristics: 0x40000040 },
    { mapped_size: 4 }, { truncated_to_loaded_image: false }]) {
    const f = fixture(); Object.assign(f.metadata.sections[4], { address: BASE + 0x900, rva: 0x900, mapped_size: 0 }, change);
    assert.throws(() => inspectMetadata(f.image, f.metadata));
  }
});

test('image mismatch and missing real registrations fail closed', () => {
  const { image, metadata } = fixture();
  assert.throws(() => inspectMetadata(image.subarray(0, 0x700), metadata), /does not match/);
  assert.throws(() => audit(image, metadata, new Set()), /No matching actual registrations/);
});

test('invalid PDATA is reported and prevents emitting any hints', () => {
  const { image, metadata, registered } = fixture();
  image.writeUInt32BE(BASE + 0x700, 0x488);
  const report = audit(image, metadata, registered);
  assert.equal(report.pdata_invalid_records, 1);
  assert.equal(report.candidates.length, 1);
  assert.deepEqual(report.hints, []);
});

test('PDATA-only lookup needs no registration and respects code bounds', () => {
  const { image, metadata } = fixture();
  const report = audit(image, metadata, new Set(), {
    pdataOnly: true, lookups: [BASE + 0x110, BASE + 0x100]
  });
  assert.equal(report.mode, 'pdata-inspection-only');
  assert.equal(report.lookups[0].registered, null);
  assert.equal(report.lookups[0].pdata_interior, true);
  assert.equal(report.lookups[1].pdata_start, true);
  assert.equal(report.lookups[1].words.every(value => Number(value.address) >= BASE + 0x100), true);
  assert.deepEqual(report.hints, []);
});
