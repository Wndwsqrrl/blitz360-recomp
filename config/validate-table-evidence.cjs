'use strict';

// Curated evidence only. This utility never writes a generation manifest.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { inspectMetadata, parseRegistrations } = require('./audit-callbacks.cjs');

class EvidenceError extends Error {}
const fail = message => { throw new EvidenceError(message); };
const hex = value => `0x${value.toString(16).toUpperCase().padStart(8, '0')}`;
const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex').toUpperCase();
const signed16 = value => (value << 16) >> 16;
function integer(value, name, max = 0xFFFFFFFF) {
  if (typeof value === 'string' && !/^(?:0x[0-9a-f]+|\d+)$/i.test(value)) fail(`Invalid ${name}.`);
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0 || number > max) fail(`Invalid ${name}.`);
  return number;
}
function hash(value) {
  if (typeof value !== 'string' || !/^[0-9a-f]{64}$/i.test(value)) fail('Invalid fingerprint.');
  return value.toUpperCase();
}

function validateInventory(image, metadata, registered, inventory, source) {
  if (inventory.schema_version !== 1) fail('Unsupported inventory schema.');
  if (hash(inventory.source_xex_sha256) !== hash(source.sha256) ||
      integer(inventory.source_xex_size, 'source size') !== source.size ||
      metadata.source_size !== source.size) fail('Source XEX fingerprint or size mismatch.');
  if (hash(inventory.loaded_image_sha256) !== sha256(image)) fail('Loaded-image fingerprint mismatch.');
  let info;
  try { info = inspectMetadata(image, metadata); } catch { fail('Invalid loaded-image metadata.'); }
  if (!info.pdataSize || !info.pdata.length || info.invalidPdata) fail('Missing or invalid exception-directory entries.');
  if (!(registered instanceof Set) || ![...registered].some(a => info.codeSection(a))) {
    fail('No actual executable registrations supplied.');
  }
  const address = (value, name) => {
    const result = integer(value, name);
    if (result % 4) fail(`Unaligned ${name}.`);
    return result;
  };
  const word = location => {
    if (location < info.base || location + 4 > info.base + info.size) fail('Read outside mapped image.');
    return image.readUInt32BE(location - info.base);
  };
  const readonly = (start, end) => !(start < info.base + info.pdataRva + info.pdataSize &&
    end > info.base + info.pdataRva) && info.sections.find(s => start >= s.address &&
    end <= s.address + s.size && (s.flags & 0x40000000) && (s.flags & 0x40) &&
    !(s.flags & (0x80000000 | 0x20000000 | 0x02000000)) &&
    !['.pdata', '.idata', '.edata'].includes(s.name.toLowerCase()));

  function constructorProof(proof, expected) {
    const owner = address(proof.function, 'constructor');
    const first = address(proof.window_start, 'proof window');
    const last = address(proof.store, 'proof store');
    const objectRegister = integer(proof.object_register, 'object register', 31);
    const offset = integer(proof.object_offset, 'object offset', 32767);
    const extent = info.pdata.find(p => p.start === owner && first >= p.start && last + 4 <= p.end);
    if (!registered.has(owner) || !extent || first > last || last - first > 256 || !objectRegister) {
      fail('Constructor proof is not inside a registered PDATA function.');
    }
    const constants = new Array(32);
    const set = (r, value) => {
      if (r === objectRegister) fail('Constructor proof clobbers its object base.');
      constants[r] = value === undefined ? undefined : value >>> 0;
    };
    for (let pc = first; pc <= last; pc += 4) {
      const instruction = word(pc), op = instruction >>> 26;
      const rt = (instruction >>> 21) & 31, ra = (instruction >>> 16) & 31;
      const rb = (instruction >>> 11) & 31, immediate = instruction & 0xFFFF;
      if (pc === last) {
        if (op !== 36 || ra !== objectRegister || signed16(immediate) !== offset ||
            constants[rt] !== expected) fail('Constructor store does not establish the declared table address.');
        return { function: hex(owner), window_start: hex(first), store: hex(last),
          object_register: objectRegister, object_offset: offset, stored_address: hex(expected) };
      }
      if (op === 14 || op === 15) {
        const sourceValue = ra === 0 ? 0 : constants[ra];
        const delta = op === 15 ? signed16(immediate) * 65536 : signed16(immediate);
        set(rt, sourceValue === undefined ? undefined : sourceValue + delta);
      } else if (op === 24) {
        set(ra, constants[rt] === undefined ? undefined : constants[rt] | immediate);
      } else if (op === 31 && ((instruction >>> 1) & 1023) === 444 && rt === rb) {
        set(ra, constants[rt]); // mr alias, not an arbitrary OR expression.
      } else if (op === 32 || op === 34 || op === 40 || op === 42) {
        set(rt, undefined);
      } else if (op === 36 || op === 38 || op === 44) {
        // Non-updating stores do not change register dataflow.
      } else if (instruction === 0x7D2903A6) {
        // Exact mtctr r9 reads a GPR and writes CTR only; no branch or GPR clobber.
      } else if (instruction === 0x548A07FE) {
        // Exact rlwinm r10,r4,0,31,31 extracts the original flag bit. Track
        // its real destination so it cannot preserve a stale table constant.
        set(10, constants[4] === undefined ? undefined : constants[4] & 1);
      } else if (instruction === 0x5568003C) {
        // Exact rlwinm r8,r11,0,0,30 clears the low bit. Track its
        // destination, including unknown inputs, without preserving stale data.
        set(8, constants[11] === undefined ? undefined : constants[11] & 0xFFFFFFFE);
      } else if (instruction === 0x2B0A0000) {
        // Exact cmplwi cr6,r10,0 changes CR only; there is no branch here.
      } else if (op === 48) {
        // Non-updating lfs writes an FPR, not the same-numbered GPR.
        // Updating floating-point loads remain unsupported.
      } else {
        fail('Unsupported or branching instruction in constructor proof window.');
      }
    }
    fail('Incomplete constructor proof.');
  }

  function leaf(start, tableStart, tableEnd, pointerProof = false, dynamicProof = false) {
    const section = info.codeSection(start);
    if (!section) fail('Reviewed leaf is outside executable memory.');
    const words = [];
    // The longest exact approved body below is 43 words. Reading farther
    // does not admit generic branches, dispatchers or inferred extents.
    for (let i = 0; i < 43 && start + i * 4 + 4 <= section.address + section.size; i++) words.push(word(start + i * 4));
    const masked = (index, value) => words[index] !== undefined && ((words[index] & 0xFFFF0000) >>> 0) === value;
    let size, pattern, virtualOffset, globalAddress, directTarget, memberOffset,
      outerOffset, innerOffset, constantAddress, memberVirtualOffset, receiverOffset,
      conditionalTarget, forwardedTarget, continuationTarget, receiverAdjustment, argumentMemberOffset, byteClearOffset,
      receiverArgument, followingTarget, dualTargets, readonlyConstants;
    if (words[0] === 0x4E800020) {
      size = 4; pattern = 'return-only';
    } else if (words[0] === 0x38630178 && words[1] === 0x4E800020) {
      size = 8; pattern = 'object-address-return'; receiverAdjustment = 376;
      followingTarget = start + size;
      if (!registered.has(followingTarget) || !info.codeSection(followingTarget) || info.inPdataInterior(followingTarget)) {
        fail('Object-address return lacks an exact registered following boundary.');
      }
    } else if ((words[0] >>> 26) === 18 && !(words[0] & 3)) {
      let displacement = words[0] & 0x03FFFFFC;
      if (displacement & 0x02000000) displacement -= 0x04000000;
      directTarget = (start + displacement) >>> 0;
      if (!info.codeSection(directTarget) || info.inPdataInterior(directTarget) ||
          !registered.has(directTarget)) fail('Direct tail target is not a registered executable entry.');
      size = 4; pattern = 'direct-branch-tail';
    } else if (masked(0, 0x3C600000) && masked(1, 0x60630000) && words[2] === 0x4E800020) {
      // lis sign-extends into r3, then ori preserves that register's upper bits.
      size = 12; pattern = 'constant-word-return';
    } else if (masked(0, 0x3D600000) && words[1] === 0x38A30004 && words[2] === 0x38C00020 &&
        words[3] === 0x38800002 && masked(4, 0x816B0000) &&
        [0x806B0018, 0x81430000, 0x812A0010, 0x7D2903A6, 0x4E800420].every(
          (instruction, n) => words[n + 5] === instruction)) {
      size = 40; pattern = 'global-member-fixed-arguments-virtual-tail';
      // Preserve r5 from the old receiver before replacing r3 with the member.
      globalAddress = (((words[0] & 0xFFFF) * 65536) + signed16(words[4] & 0xFFFF)) >>> 0;
      if (globalAddress % 4 || !info.sections.some(s => (s.flags & 0x40000000) &&
          (s.flags & 0x40) && !(s.flags & (0x20000000 | 0x02000000)) &&
          !['.pdata', '.idata', '.edata'].includes(s.name.toLowerCase()) &&
          globalAddress >= s.address && globalAddress + 4 <= s.address + s.size) ||
          (globalAddress < info.base + info.pdataRva + info.pdataSize &&
           globalAddress + 4 > info.base + info.pdataRva)) {
        fail('Fixed-argument global storage is not aligned readable initialized non-code data.');
      }
      memberOffset = 24; memberVirtualOffset = 16;
    } else if ([0x2F040002, 0x4C980020, 0x2F050063, 0x4C980020,
        0x1D640063, 0x7D6B2A14, 0, 0x392B01C0, 0, 0x552B103A,
        0, 0, 0x7D8B1C2E, 0xED6C082A, 0xED405828, 0xFD2A582E,
        0xED0D4828, 0xFCE86A6E, 0x7CEB1D2E, 0x4E800020].every(
        (instruction, n) => [6, 8, 10, 11].includes(n) || words[n] === instruction) &&
        masked(6, 0x3D400000) && masked(8, 0x3D000000) &&
        masked(10, 0xC00A0000) && masked(11, 0xC1A80000)) {
      // Exact signed index guards, indexed single-precision read/add/select/
      // store sequence. Preserve original FP instructions and negative-index
      // behavior; do not replace the two fsel operations with host min/max.
      size = 80; pattern = 'argument-indexed-float-accumulator';
      readonlyConstants = [[6, 10, 0xBF800000], [8, 11, 0x3F800000]].map(([high, low, bits]) => {
        const target = (((words[high] & 0xFFFF) * 65536) + signed16(words[low] & 0xFFFF)) >>> 0;
        if (target % 4 || !readonly(target, target + 4) || word(target) !== bits) {
          fail('Indexed float accumulator requires exact aligned read-only -1/+1 constants.');
        }
        return target;
      });
      followingTarget = start + size;
      if (!registered.has(followingTarget) || !info.codeSection(followingTarget) || info.inPdataInterior(followingTarget)) {
        fail('Indexed float accumulator lacks an exact actual registered following boundary.');
      }
    } else if ([0x38600000, 0x2B040000, 0x4D9A0020, 0xA124028A,
        0x2B090000, 0x419A004C, 0x3944000D, 0x7D2903A6,
        0x896A0000, 0x2B0B0000, 0x419A001C, 0x2B0B0001,
        0x419A0014, 0x2B0B0009, 0x419A000C, 0x2B0B000D,
        0x409A0010, 0xA16AFFF9, 0x7D6B0734, 0x7C6B1A14,
        0x394A0010, 0x4200FFCC, 0x2F030000, 0x4C9A0020,
        0x2B090001, 0x4C9A0020, 0x8964028F, 0x2B0B0000,
        0x4D9A0020, 0x8964000D, 0x2F0B0003, 0x419A0024,
        0x2F0B0004, 0x419A001C, 0x2F0B0006, 0x419A0014,
        0x2F0B0007, 0x419A000C, 0x2F0B0008, 0x4C9A0020,
        0xA1640006, 0x7D630734, 0x4E800020].every(
        (instruction, n) => words[n] === instruction)) {
      // Full exact record loop, not just its first conditional return. Preserve
      // CTR count/decrement, type tests, signed halfwords and final fallback.
      size = 172; pattern = 'argument-record-accumulator';
      followingTarget = start + size;
      if (followingTarget + 4 <= section.address + section.size && word(followingTarget) === 0) followingTarget += 4;
      if (!registered.has(followingTarget) || !info.codeSection(followingTarget) || info.inPdataInterior(followingTarget)) {
        fail('Record accumulator lacks an actual registered following boundary.');
      }
    } else if ([0x5488043E, 0x7CA72B78, 0x2B08FFFF, 0x419A0024,
        0x2B087FFF, 0x419A001C].every((instruction, n) => words[n] === instruction) &&
        masked(6, 0x3D600000) && words[7] === 0x38A00000 && masked(8, 0x38CB0000) &&
        words[9] === 0x38800000 && words[10] === 0x38600000 &&
        (words[11] >>> 26) === 18 && !(words[11] & 3) &&
        masked(12, 0x3D600000) && words[13] === 0x7CE33B78 && masked(14, 0x388B0000) &&
        (words[15] >>> 26) === 18 && !(words[15] & 3)) {
      // The second path begins at a separate actual registered entry. Check
      // its original instructions, but never absorb it into this prefix.
      size = 48; pattern = 'argument-index-checked-prefix';
      dualTargets = [11, 15].map(n => {
        let displacement = words[n] & 0x03FFFFFC;
        if (displacement & 0x02000000) displacement -= 0x04000000;
        const target = (start + n * 4 + displacement) >>> 0;
        if (!registered.has(target) || !info.codeSection(target) || info.inPdataInterior(target)) {
          fail('Index-checked tail target is not an actual registered executable entry.');
        }
        return target;
      });
      readonlyConstants = [[6, 8], [12, 14]].map(([high, low]) => {
        const target = (((words[high] & 0xFFFF) * 65536) + signed16(words[low] & 0xFFFF)) >>> 0;
        if (target % 4 || !readonly(target, target + 4)) fail('Index-checked tail constant is not aligned read-only data.');
        return target;
      });
      followingTarget = start + size;
      continuationTarget = followingTarget;
      if (!registered.has(followingTarget) || !info.codeSection(followingTarget) || info.inPdataInterior(followingTarget)) {
        fail('Index-checked prefix lacks an exact actual registered continuation.');
      }
    } else if ([0x81630008, 0x396BFFFA, 0x314BFFFF, 0x7C6A5910,
        0x4E800020].every((instruction, n) => words[n] === instruction)) {
      // Exact field load, subtraction, carry-setting arithmetic and subfe.
      // Preserve carry behavior; do not substitute a constant or comparison.
      size = 20; pattern = 'object-field-carry-predicate'; memberOffset = 8;
    } else if ([0x81430024, 0x39630004, 0x396AFFFF, 0x91630024,
        0x81430014, 0x91440000, 0x90830014, 0x4E800020].every(
        (instruction, n) => words[n] === instruction)) {
      // Preserve every original arithmetic, load and store, including the
      // overwritten intermediate r11 value. No generic mutable leaf inference.
      size = 32; pattern = 'object-count-link-exchange';
    } else if ([0x2B040000, 0x4D9A0020, 0x3963FFFC, 0x9164000C,
        0x81430004, 0x91440004, 0x90830004, 0x4E800020].every(
        (instruction, n) => words[n] === instruction)) {
      // Exact null-guarded link update; include the full normal path after
      // the conditional early return. Do not infer generic list operations.
      size = 32; pattern = 'object-list-prepend';
    } else if ([0x2B040000, 0x4D9A0020, 0xA1640008, 0x2B0B000C,
        0x4C9A0020, 0x81630010, 0x2F0B0003, 0x4D9A0020,
        0x39600001, 0x91630010, 0x4E800020].every(
        (instruction, n) => words[n] === instruction)) {
      // Exact null/type/state guards and conditional state write. All three
      // early returns and the complete normal path belong to this leaf.
      size = 44; pattern = 'argument-type-guarded-state-update';
    } else if (((words[0] === 0x3D6003A4 && words[1] === 0x616AF7B8) ||
        (words[0] === 0x3D601E19 && words[1] === 0x616A2542) ||
        (words[0] === 0x3D60FD55 && words[1] === 0x616A698C)) &&
        [0x3D6003A4, 0x616AF7B8, 0x7F045000, 0x4D9A0020,
        0x81630034, 0x2B0B0000, 0x419A0038, 0x3D408C54,
        0x61493DAD, 0x7F044800, 0x419A0014, 0x3D401C2B,
        0x6149B15C, 0x7F044800, 0x409A0018, 0x814B0000,
        0x7D635B78, 0x812A0008, 0x7D2903A6, 0x4E800420,
        0x3D609086, 0x616A1267, 0x7F045000, 0x409A000C,
        0x3863002C, 0x4E800020].every(
        (instruction, n) => n < 2 || words[n] === instruction)) {
      // Exact tags, internal conditions and dynamic member tail. The final
      // conditional exit delegates to a separate actual generated entry;
      // never absorb that continuation as an interior of this prefix.
      continuationTarget = (start + 104) >>> 0;
      if (!info.codeSection(continuationTarget) || info.inPdataInterior(continuationTarget) ||
          !registered.has(continuationTarget)) fail('Conditional continuation is not a registered executable entry.');
      size = 104; pattern = 'tagged-member-interface-prefix';
      memberOffset = 52; memberVirtualOffset = 8;
    } else if ([0x7CAB2B78, 0x7C862378, 0x38A00001, 0x7D645B78,
        0x38630208].every((instruction, n) => words[n] === instruction) &&
        (words[5] >>> 26) === 18 && !(words[5] & 3)) {
      let displacement = words[5] & 0x03FFFFFC;
      if (displacement & 0x02000000) displacement -= 0x04000000;
      directTarget = (start + 20 + displacement) >>> 0;
      if (!info.codeSection(directTarget) || info.inPdataInterior(directTarget) ||
          !registered.has(directTarget)) fail('Direct tail target is not a registered executable entry.');
      size = 24; pattern = 'argument-shuffle-member-tail'; memberOffset = 520;
    } else if ([0x81650000, 0xA14B0002, 0x91431874, 0x81250000,
        0xA109000E, 0x550BE8FE, 0x91631878].every(
        (instruction, n) => words[n] === instruction) &&
        (words[7] >>> 26) === 18 && !(words[7] & 3)) {
      let displacement = words[7] & 0x03FFFFFC;
      if (displacement & 0x02000000) displacement -= 0x04000000;
      directTarget = (start + 28 + displacement) >>> 0;
      if (!info.codeSection(directTarget) || info.inPdataInterior(directTarget) ||
          !registered.has(directTarget)) fail('Direct tail target is not a registered executable entry.');
      size = 32; pattern = 'argument-halfword-state-tail';
    } else if (dynamicProof && [0x81630008, 0x38630008, 0x814B001C, 0x7D4903A6, 0x4E800420].every(
        (instruction, n) => words[n] === instruction)) {
      size = 20; pattern = 'embedded-object-virtual-tail';
      memberOffset = 8; receiverOffset = 8; memberVirtualOffset = 28;
    } else if (dynamicProof && [0x81630000, 0x7C661B78, 0x814B0004, 0x7D4903A6, 0x4E800420].every(
        (instruction, n) => words[n] === instruction)) {
      size = 20; pattern = 'object-receiver-argument-virtual-tail';
      memberVirtualOffset = 4; receiverArgument = 6;
    } else if (((words[0] === 0x81630008 && words[1] === 0x386B002C &&
        words[2] === 0x816B002C && words[3] === 0x814B0008) ||
        (words[0] === 0x8163000C && words[1] === 0x386B0028 &&
        words[2] === 0x816B0028 && [0x814B0004, 0x814B0008, 0x814B000C].includes(words[3])) ||
        (words[0] === 0x81630028 && words[1] === 0x386B000C &&
        words[2] === 0x816B000C && [0x814B0014, 0x814B0018].includes(words[3]))) &&
        words[4] === 0x7D4903A6 && words[5] === 0x4E800420) {
      // Six reviewed embedded-interface tails only. Their virtual slot is
      // loaded dynamically, never inferred from the enclosing static table.
      size = 24; pattern = 'embedded-interface-virtual-tail';
      memberOffset = words[0] & 0xFFFF; receiverOffset = words[1] & 0xFFFF;
      memberVirtualOffset = words[3] & 0xFFFF;
    } else if ([0x81630048, 0x386B0040, 0x816B0040, 0x816B0014,
        0x7D6903A6, 0x4E800420].every(
        (instruction, n) => words[n] === instruction)) {
      // The receiver is an embedded interface in a dynamically loaded member.
      // No enclosing-table slot or static destination is inferred.
      size = 24; pattern = 'embedded-member-virtual-forwarder';
      memberOffset = 72; receiverOffset = 64; memberVirtualOffset = 20;
    } else if ([0x81642680, 0x2B0B1FFF, 0x409A000C, 0x38600002,
        0x4E800020].every((instruction, n) => words[n] === instruction)) {
      // This exact conditional prefix exits to an independently registered
      // adjacent branch entry. Do not absorb or relax registered interiors.
      conditionalTarget = (start + 20) >>> 0;
      if (!info.codeSection(conditionalTarget) || info.inPdataInterior(conditionalTarget) ||
          !registered.has(conditionalTarget)) fail('Conditional tail is not a registered executable entry.');
      if (words[5] === undefined || (words[5] >>> 26) !== 18 || (words[5] & 3)) {
        fail('Registered conditional tail is not an unlinked relative branch.');
      }
      let displacement = words[5] & 0x03FFFFFC;
      if (displacement & 0x02000000) displacement -= 0x04000000;
      forwardedTarget = (conditionalTarget + displacement) >>> 0;
      if (!info.codeSection(forwardedTarget) || info.inPdataInterior(forwardedTarget) ||
          !registered.has(forwardedTarget)) fail('Forwarded tail is not a registered executable entry.');
      size = 20; pattern = 'argument-sentinel-conditional-prefix';
    } else if ([0x7C6B1B78, 0x81230010, 0x38600000, 0x814B0014,
        0x7F0A4800, 0x4C980020, 0x812B001C, 0x5548103A,
        0x38EA0001, 0x7C68482E, 0x90EB0014, 0x4E800020].every(
        (instruction, n) => words[n] === instruction)) {
      // Exact twelve-word iterator, including its conditional early return,
      // indexed load and index update. Do not generalize arbitrary branches.
      size = 48; pattern = 'object-array-next';
    } else if ([0x81430000, 0x39600000, 0x80830048, 0x9963004C,
        0x812A0054, 0x7D2903A6, 0x4E800420].every((instruction, n) => words[n] === instruction)) {
      size = 28; pattern = 'object-clear-byte-argument-virtual-tail';
      memberOffset = 72; byteClearOffset = 76; virtualOffset = 84;
    } else if (words[0] === 0x81630000 &&
        ([0x814B0008, 0x814B0054, 0x814B0058].includes(words[1]) ||
          (dynamicProof && [0x814B0004, 0x814B000C, 0x814B0010, 0x814B0040, 0x814B009C, 0x814B00D0].includes(words[1]))) &&
        words[2] === 0x7D4903A6 && words[3] === 0x4E800420) {
      size = 16; pattern = 'object-virtual-tail'; virtualOffset = words[1] & 0xFFFF;
    } else if (words[0] === 0x81630000 && masked(1, 0x3C800000) && masked(2, 0x60840000) &&
        [0x814B002C, 0x814B0030, 0x814B0034].includes(words[3]) && words[4] === 0x7D4903A6 && words[5] === 0x4E800420) {
      size = 24; pattern = 'tag-virtual-forwarder'; virtualOffset = words[3] & 0xFFFF;
    } else if (words[0] === 0x81630000 && words[1] === 0x7C852378 &&
        masked(2, 0x3C800000) && words[3] === 0x38C00000 && masked(4, 0x60840000) &&
        [0x814B0050, 0x814B0058].includes(words[5]) &&
        words[6] === 0x7D4903A6 && words[7] === 0x4E800420) {
      size = 32; pattern = 'tag-argument-virtual-forwarder'; virtualOffset = words[5] & 0xFFFF;
    } else if (masked(0, 0x80630000) && words[1] === 0x38A00000 &&
        words[2] === 0x81630000 && words[3] === 0x814B000C &&
        words[4] === 0x7D4903A6 && words[5] === 0x4E800420) {
      size = 24; pattern = 'object-member-zero-virtual-forwarder';
      memberOffset = signed16(words[0] & 0xFFFF); memberVirtualOffset = 12;
    } else if (masked(0, 0x80630000) && words[1] === 0x7CAB2B78 &&
        words[2] === 0x3146FFFF && words[3] === 0x7C852378 &&
        words[4] === 0x7CCA3110 && words[5] === 0x7D645B78 &&
        words[6] === 0x81230000 && words[7] === 0x81090008 &&
        words[8] === 0x7D0903A6 && words[9] === 0x4E800420) {
      size = 40; pattern = 'object-member-carry-argument-virtual-forwarder';
      memberOffset = signed16(words[0] & 0xFFFF); memberVirtualOffset = 8;
    } else if (masked(0, 0xC0230000) && words[1] === 0x4E800020) {
      size = 8; pattern = 'object-float-getter'; memberOffset = signed16(words[0] & 0xFFFF);
    } else if (masked(0, 0x81630000) && masked(1, 0x806B0000) && words[2] === 0x4E800020) {
      size = 12; pattern = 'object-nested-field-getter';
      outerOffset = signed16(words[0] & 0xFFFF); innerOffset = signed16(words[1] & 0xFFFF);
    } else if (masked(0, 0x3D600000) && masked(1, 0x386B0000) && words[2] === 0x4E800020) {
      size = 12; pattern = 'readonly-constant-pointer-getter';
      constantAddress = (((words[0] & 0xFFFF) * 65536) + signed16(words[1] & 0xFFFF)) >>> 0;
      if (!readonly(constantAddress, constantAddress + 4)) fail('Constant getter target is not mapped read-only data.');
    } else if (masked(0, 0x81630000) && masked(1, 0x80630000) &&
        masked(2, 0x808B0000) && (words[3] >>> 26) === 18 && !(words[3] & 3)) {
      let displacement = words[3] & 0x03FFFFFC;
      if (displacement & 0x02000000) displacement -= 0x04000000;
      directTarget = (start + 12 + displacement) >>> 0;
      if (!info.codeSection(directTarget) || info.inPdataInterior(directTarget) ||
          !registered.has(directTarget)) fail('Direct tail target is not a registered executable entry.');
      size = 16; pattern = 'object-fields-argument-tail';
      outerOffset = signed16(words[0] & 0xFFFF);
      memberOffset = signed16(words[1] & 0xFFFF);
      innerOffset = signed16(words[2] & 0xFFFF);
    } else if (words[0] === 0x7C6B1B78 && words[1] === 0x3863FFE0 && words[2] === 0x808B0008 &&
        (words[3] >>> 26) === 18 && !(words[3] & 3)) {
      let displacement = words[3] & 0x03FFFFFC;
      if (displacement & 0x02000000) displacement -= 0x04000000;
      directTarget = (start + 12 + displacement) >>> 0;
      if (!info.codeSection(directTarget) || info.inPdataInterior(directTarget) ||
          !registered.has(directTarget)) fail('Direct tail target is not a registered executable entry.');
      size = 16; pattern = 'receiver-adjust-member-argument-tail';
      receiverAdjustment = -32; argumentMemberOffset = 8;
    } else if ((words[0] === 0x38600000 || masked(0, 0x80630000) ||
        masked(0, 0x88630000)) && words[1] === 0x4E800020) {
      size = 8; pattern = words[0] === 0x38600000 ? 'zero-return' :
        masked(0, 0x88630000) ? 'object-byte-getter' : 'object-field-getter';
    } else if (masked(0, 0x3D600000) &&
        ((words[1] === 0x38A00000 && masked(2, 0x806B0000) &&
          (words[3] >>> 26) === 18 && !(words[3] & 3)) ||
         (masked(1, 0x806B0000) && (words[2] >>> 26) === 18 && !(words[2] & 3)))) {
      const zeroArgument = words[1] === 0x38A00000;
      const loadIndex = zeroArgument ? 2 : 1, branchIndex = loadIndex + 1;
      globalAddress = (((words[0] & 0xFFFF) * 65536) + signed16(words[loadIndex] & 0xFFFF)) >>> 0;
      if (globalAddress % 4 ||
          (globalAddress < info.base + info.pdataRva + info.pdataSize &&
           globalAddress + 4 > info.base + info.pdataRva) ||
          !info.sections.some(s => (s.flags & 0x40000000) && (s.flags & 0x40) &&
            !(s.flags & (0x20000000 | 0x02000000)) &&
            !['.pdata', '.idata', '.edata'].includes(s.name.toLowerCase()) &&
            globalAddress >= s.address && globalAddress + 4 <= s.address + s.size)) {
        fail('Global direct-tail storage is not aligned readable initialized non-code data.');
      }
      let displacement = words[branchIndex] & 0x03FFFFFC;
      if (displacement & 0x02000000) displacement -= 0x04000000;
      directTarget = (start + branchIndex * 4 + displacement) >>> 0;
      if (!info.codeSection(directTarget) || info.inPdataInterior(directTarget) ||
          !registered.has(directTarget)) fail('Direct tail target is not a registered executable entry.');
      size = zeroArgument ? 16 : 12;
      pattern = zeroArgument ? 'global-zero-argument-tail' : 'global-object-tail';
    } else if (masked(0, 0x3D600000) && masked(1, 0x806B0000) &&
        words[2] === 0x81430000 &&
        [0x812A0008, 0x812A000C, 0x812A0010, 0x812A0014, 0x812A0018].includes(words[3]) &&
        words[4] === 0x7D2903A6 && words[5] === 0x4E800420) {
      size = 24; pattern = 'global-object-virtual-tail';
      globalAddress = (((words[0] & 0xFFFF) * 65536) + signed16(words[1] & 0xFFFF)) >>> 0;
      if (globalAddress % 4 || !info.sections.some(s => (s.flags & 0x40000000) &&
          (s.flags & 0x40) && !(s.flags & (0x20000000 | 0x02000000)) &&
          !['.pdata', '.idata', '.edata'].includes(s.name.toLowerCase()) &&
          globalAddress >= s.address && globalAddress + 4 <= s.address + s.size) ||
          (globalAddress < info.base + info.pdataRva + info.pdataSize &&
           globalAddress + 4 > info.base + info.pdataRva)) {
        fail('Global virtual-tail storage is not aligned readable initialized non-code data.');
      }
      memberVirtualOffset = words[3] & 0xFFFF;
    } else if (masked(0, 0x3D600000) && masked(1, 0x3C800000) && masked(2, 0x60840000) &&
        masked(3, 0x806B0000) && words[4] === 0x81430000 && [0x812A0030, 0x812A0034].includes(words[5]) &&
        words[6] === 0x7D2903A6 && words[7] === 0x4E800420) {
      size = 32; pattern = 'global-tag-forwarder';
      globalAddress = (((words[0] & 0xFFFF) * 65536) + signed16(words[3] & 0xFFFF)) >>> 0;
      if (!info.sections.some(s => (s.flags & 0x40000000) && globalAddress >= s.address &&
          globalAddress + 4 <= s.address + s.size && !(s.flags & 0x02000000))) fail('Global forwarder reads outside readable mapped memory.');
    } else if (([0x3863FFF0, 0x3884FFF0, 0x38630008, 0x3863FFFC,
        0x3863FF50, 0x3863FFF8, 0x3884FF50, 0x3884FFF8,
        0x3863FF30, 0x3863FF44, 0x3863FFEC,
        0x3884FF30, 0x3884FFEC, 0x3863FFE0, 0x3884FFE0,
        0x3863FF90, 0x3884FF90, 0x3863FF80, 0x3863FF94,
        0x3863FD98, 0x3863FD9C, 0x3863FDA0, 0x3863FF8C, 0x3863FFDC,
        0x3863FFB0, 0x3884FF80, 0x3863FFC8, 0x3884FFC8,
        0x3863FFD8, 0x3863FFE8, 0x3884FFE8].includes(words[0]) || masked(0, 0x80630000)) &&
        (words[1] >>> 26) === 18 && !(words[1] & 3)) {
      let displacement = words[1] & 0x03FFFFFC;
      if (displacement & 0x02000000) displacement -= 0x04000000;
      directTarget = (start + 4 + displacement) >>> 0;
      if (!info.codeSection(directTarget) || info.inPdataInterior(directTarget) ||
          !registered.has(directTarget)) fail('Direct tail target is not a registered executable entry.');
      size = 8;
      if (masked(0, 0x80630000)) {
        pattern = 'object-member-tail'; memberOffset = signed16(words[0] & 0xFFFF);
      } else pattern = masked(0, 0x38840000) ? 'argument-adjust-tail' : 'object-adjust-tail';
    } else fail('Reviewed callback has no exact supported leaf pattern.');
    if (dynamicProof && !['object-virtual-tail', 'embedded-object-virtual-tail',
      'object-receiver-argument-virtual-tail'].includes(pattern)) fail('Dynamic proof does not establish this exact forwarding family.');
    if (pointerProof && !['return-only', 'direct-branch-tail', 'zero-return', 'constant-word-return', 'object-field-getter',
      'object-byte-getter', 'object-float-getter', 'object-nested-field-getter',
      'object-adjust-tail', 'argument-adjust-tail', 'object-member-tail',
      'global-zero-argument-tail', 'global-object-tail', 'global-member-fixed-arguments-virtual-tail', 'object-count-link-exchange',
      'argument-shuffle-member-tail', 'object-field-carry-predicate', 'argument-indexed-float-accumulator',
      'object-list-prepend', 'argument-type-guarded-state-update', 'tagged-member-interface-prefix',
      'argument-halfword-state-tail',
      'receiver-adjust-member-argument-tail',
      'embedded-member-virtual-forwarder', 'argument-sentinel-conditional-prefix'].includes(pattern)) {
      fail('Pointer proof does not establish this callback pattern.');
    }
    if (start + size > section.address + section.size) fail('Leaf extends outside executable section.');
    const preceding = start > section.address ? word(start - 4) : 0;
    if (![0x4E800420, 0x4E800020].includes(preceding) &&
        !((preceding >>> 26) === 18 && !(preceding & 3))) fail('Leaf lacks a supported preceding terminal boundary.');
    if (info.pdata.some(p => p.start < start + size && p.end > start)) fail('Reviewed leaf overlaps PDATA.');
    if ([...registered].some(a => a > start && a < start + size)) fail('Reviewed leaf contains a registered interior.');
    const result = { address: hex(start), size, pattern, registered: registered.has(start) };
    if (virtualOffset !== undefined && dynamicProof) {
      // Proves this original forwarding function, not the live object's vtable.
      // Retain runtime indirect-call checking; never assert a static destination.
      result.dynamic_virtual_offset = virtualOffset;
    } else if (virtualOffset !== undefined) {
      if (tableStart + virtualOffset + 4 > tableEnd) fail('Virtual forwarding slot is outside this table.');
      const target = word(tableStart + virtualOffset);
      if (!registered.has(target)) fail('Underlying table dispatcher is not registered.');
      result.virtual_offset = virtualOffset;
      result.underlying_target = hex(target);
    }
    if (globalAddress !== undefined) {
      if (['global-zero-argument-tail', 'global-object-tail', 'global-object-virtual-tail',
        'global-member-fixed-arguments-virtual-tail'].includes(pattern)) result.global_storage_address = hex(globalAddress);
      else result.global_interface_address = hex(globalAddress);
    }
    if (constantAddress !== undefined) result.constant_pointer_address = hex(constantAddress);
    if (directTarget !== undefined) result.direct_tail_target = hex(directTarget);
    if (dualTargets !== undefined) result.direct_tail_targets = dualTargets.map(hex);
    if (readonlyConstants !== undefined) result.readonly_constant_addresses = readonlyConstants.map(hex);
    if (pattern === 'global-member-fixed-arguments-virtual-tail') {
      result.receiver_pointer_argument = { register: 5, offset: 4 };
      result.constant_arguments = { r4: 2, r6: 32 };
    }
    if (followingTarget !== undefined) result.next_registered_entry = hex(followingTarget);
    if (memberOffset !== undefined) result.object_member_offset = memberOffset;
    // These slots belong to the dynamically loaded member interface, not the
    // enclosing curated table. No static underlying target is inferred.
    if (memberVirtualOffset !== undefined) result.member_virtual_offset = memberVirtualOffset;
    if (receiverOffset !== undefined) result.member_receiver_offset = receiverOffset;
    if (receiverAdjustment !== undefined) result.receiver_adjustment = receiverAdjustment;
    if (argumentMemberOffset !== undefined) result.argument_member_offset = argumentMemberOffset;
    if (byteClearOffset !== undefined) result.byte_clear_offset = byteClearOffset;
    if (receiverArgument !== undefined) result.receiver_argument_register = receiverArgument;
    if (continuationTarget !== undefined) result.registered_continuation_target = hex(continuationTarget);
    if (conditionalTarget !== undefined) {
      result.conditional_tail_target = hex(conditionalTarget);
      result.forwarded_tail_target = hex(forwardedTarget);
      result.argument_field_offset = 0x2680;
      result.sentinel_value = 0x1FFF;
      result.sentinel_result = 2;
    }
    if (outerOffset !== undefined) {
      result.outer_member_offset = outerOffset;
      result.inner_member_offset = innerOffset;
    }
    return result;
  }

  if (inventory.pointer_only !== undefined && typeof inventory.pointer_only !== 'boolean') fail('Invalid pointer-only mode.');
  if (!Array.isArray(inventory.tables) || (!inventory.tables.length && inventory.pointer_only !== true)) {
    fail('Inventory has no curated tables; an empty list requires explicit pointer-only mode.');
  }
  if (inventory.pointer_only === true && inventory.tables.length) fail('Pointer-only mode cannot claim constructed tables.');
  const ids = new Set(), ranges = [];
  const tables = inventory.tables.map(table => {
    if (typeof table.id !== 'string' || !/^[a-z][a-z0-9-]{0,47}$/.test(table.id) || ids.has(table.id)) fail('Invalid or duplicate table identifier.');
    ids.add(table.id);
    const start = address(table.start, 'table start'), end = address(table.end, 'table end');
    if (end <= start || !readonly(start, end) || (end - start) / 4 !== table.slot_count) fail('Invalid curated table bounds or slot count.');
    if (ranges.some(r => r.start < end && r.end > start)) fail('Curated tables overlap.');
    ranges.push({ start, end });
    if (!Array.isArray(table.constructors) || !table.constructors.length) fail('Table has no constructor proof.');
    const construction = table.constructors.map(p => constructorProof(p, start));
    const boundary = table.end_boundary;
    if (!boundary || address(boundary.address, 'end boundary') !== end ||
        !readonly(end, end + 4)) fail('Invalid readable end boundary.');
    let adjacent = [];
    if (boundary.kind === 'adjacent-constructed-table') {
      if (!Array.isArray(boundary.constructors) || !boundary.constructors.length ||
          word(end) % 4 || !info.codeSection(word(end)) || info.inPdataInterior(word(end))) {
        fail('End boundary has no adjacent-table proof.');
      }
      adjacent = boundary.constructors.map(p => constructorProof(p, end));
    } else if (boundary.kind === 'non-code') {
      if (info.codeSection(word(end))) fail('Declared non-code boundary contains an executable pointer.');
    } else fail('Unsupported end boundary kind.');
    const slots = new Map();
    for (let slot = start; slot < end; slot += 4) {
      const target = word(slot);
      if (target % 4 || !info.codeSection(target)) fail('Table has an unaligned or non-executable slot.');
      if (info.inPdataInterior(target)) fail('Table slot targets a PDATA interior.');
      if (!slots.has(target)) slots.set(target, []);
      slots.get(target).push(hex(slot));
    }
    if (!Array.isArray(table.reviewed_leaves)) fail('Table has no reviewed leaf list.');
    const reviewed = new Set(table.reviewed_leaves.map(a => address(a, 'reviewed leaf')));
    if (reviewed.size !== table.reviewed_leaves.length || [...reviewed].some(a => !slots.has(a))) fail('Reviewed leaf list has duplicates or non-table targets.');
    const unresolved = [...slots.keys()].filter(a => !registered.has(a) && !reviewed.has(a)).sort((a, b) => a - b);
    // A partial review must explicitly name every unresolved entry. These are
    // never accepted callbacks, registrations, dispatch destinations or ranges.
    const unreviewed = table.unreviewed_leaves === undefined ? [] : table.unreviewed_leaves;
    if (!Array.isArray(unreviewed)) fail('Invalid unreviewed leaf list.');
    const unreviewedStarts = unreviewed.map(a => address(a, 'unreviewed leaf')).sort((a, b) => a - b);
    if (new Set(unreviewedStarts).size !== unreviewedStarts.length ||
        unreviewedStarts.length !== unresolved.length ||
        unreviewedStarts.some((a, n) => a !== unresolved[n])) fail('Table contains an unreviewed missing callback or a stale unresolved ledger.');
    const callbacks = [...reviewed].sort((a, b) => a - b).map(a => ({ ...leaf(a, start, end), slots: slots.get(a) }));
    for (let i = 1; i < callbacks.length; i++) {
      if (Number(callbacks[i - 1].address) + callbacks[i - 1].size > Number(callbacks[i].address)) fail('Reviewed leaf extents overlap.');
    }
    return { id: table.id, start: hex(start), end: hex(end), slot_count: table.slot_count,
      registered_slot_count: [...slots].reduce((n, [a, references]) => n + (registered.has(a) ? references.length : 0), 0),
      construction, end_boundary_kind: boundary.kind, adjacent_boundary: adjacent, reviewed_callbacks: callbacks,
      missing: callbacks.filter(c => !c.registered),
      fully_reviewed: unresolved.length === 0,
      unreviewed: unresolved.map(a => ({ address: hex(a), slots: slots.get(a) })) };
  });
  const pointerProofs = inventory.pointer_leaves === undefined ? [] : inventory.pointer_leaves;
  if (!Array.isArray(pointerProofs)) fail('Invalid pointer leaf list.');
  const dynamicProofs = inventory.dynamic_pointer_leaves === undefined ? [] : inventory.dynamic_pointer_leaves;
  if (!Array.isArray(dynamicProofs)) fail('Invalid dynamic pointer leaf list.');
  const pointerStarts = new Set(), pointerSlots = new Set();
  const reviewedRanges = tables.flatMap(t => t.reviewed_callbacks.map(c => ({
    start: Number(c.address), end: Number(c.address) + c.size })));
  const reviewedPointers = [...pointerProofs.map(proof => ({ proof, dynamic: false })),
    ...dynamicProofs.map(proof => ({ proof, dynamic: true }))].map(({ proof, dynamic }) => {
    if (!proof || typeof proof !== 'object' || Array.isArray(proof)) fail('Invalid pointer leaf proof.');
    const start = address(proof.address, 'pointer leaf'), slot = address(proof.slot, 'pointer slot');
    if (pointerStarts.has(start) || pointerSlots.has(slot)) fail('Duplicate pointer leaf proof.');
    pointerStarts.add(start); pointerSlots.add(slot);
    if (!readonly(slot - 4, slot + 8) || word(slot) !== start) fail('Pointer slot does not establish the declared callback.');
    for (const neighbour of [word(slot - 4), word(slot + 4)]) {
      if (neighbour % 4 || !registered.has(neighbour) || !info.codeSection(neighbour) || info.inPdataInterior(neighbour)) {
        fail('Pointer slot lacks two registered executable neighbours.');
      }
    }
    if (reviewedRanges.some(r => start >= r.start && start < r.end)) fail('Pointer proof overlaps reviewed callback evidence.');
    const callback = leaf(start, 0, 0, !dynamic, dynamic), end = start + callback.size;
    if (reviewedRanges.some(r => r.start < end && r.end > start)) fail('Pointer proof overlaps reviewed callback evidence.');
    const section = info.codeSection(start);
    let next = end;
    if (next + 4 > section.address + section.size) fail('Pointer leaf lacks a registered following boundary.');
    if (word(next) === 0) next += 4;
    if (!registered.has(next) || !info.codeSection(next) || info.inPdataInterior(next)) {
      fail('Pointer leaf lacks a registered following boundary.');
    }
    reviewedRanges.push({ start, end });
    return { ...callback, slot: hex(slot), next_registered_entry: hex(next),
      evidence_kind: dynamic ? 'individual-dynamic-forwarder-reference' : 'individual-pointer-reference' };
  });
  const pointerCallbacks = reviewedPointers.filter(c => c.evidence_kind === 'individual-pointer-reference');
  const dynamicCallbacks = reviewedPointers.filter(c => c.evidence_kind === 'individual-dynamic-forwarder-reference');
  const constructedProofs = inventory.constructed_leaves === undefined ? [] : inventory.constructed_leaves;
  if (!Array.isArray(constructedProofs)) fail('Invalid constructed leaf list.');
  const constructedStarts = new Set();
  const constructedCallbacks = constructedProofs.map(proof => {
    if (!proof || typeof proof !== 'object' || Array.isArray(proof)) fail('Invalid constructed leaf proof.');
    const start = address(proof.address, 'constructed leaf');
    if (constructedStarts.has(start)) fail('Duplicate constructed leaf proof.');
    constructedStarts.add(start);
    const install = proof.installation;
    if (!install || !['member-40-slot-36', 'member-40-slot-36-r7'].includes(install.kind)) fail('Unsupported callback installation proof.');
    const r7Variant = install.kind === 'member-40-slot-36-r7';
    const owner = address(install.function, 'installation function');
    const first = address(install.window_start, 'installation window');
    const last = address(install.store, 'installation store');
    if (!registered.has(owner) || last !== first + (r7Variant ? 48 : 52) || !info.pdata.some(
      p => p.start === owner && first >= p.start && last + 4 <= p.end)) {
      fail('Callback installation is not inside a registered PDATA function.');
    }
    // Exact original linear installation, including the final base load.
    // r8 is established by lwz r8,40(r31), not assumed live across the window.
    // The second immediate pair installs the companion at callback - 40.
    const high = value => ((value + 0x8000) >>> 16) & 0xFFFF;
    const companion = (start - 40) >>> 0;
    let expected = [0x815F0028, 0x3CE00000 | high(companion), 0x93DF000C,
      0x3CC00000 | high(start), 0x38870000 | (companion & 0xFFFF),
      0x38660000 | (start & 0xFFFF), 0x93EA0028, 0x3D60821D,
      0x813F0028, 0x38C00038, 0x90890020, 0x38AB1560, 0x811F0028, 0x90680024];
    if (r7Variant) {
      const argument = address(install.readonly_argument, 'installation read-only argument');
      if (!readonly(argument, argument + 4) || !registered.has(companion) ||
          !info.codeSection(companion) || info.inPdataInterior(companion)) {
        fail('R7 installation requires safe read-only argument and actual registered companion.');
      }
      // Exact thirteen-word original dataflow. The final receiver is loaded
      // freshly into r7 immediately before storing the callback at member+36.
      expected = [0x813F0028, 0x3CE00000 | high(companion), 0x3CC00000 | high(start),
        0x38670000 | (companion & 0xFFFF), 0x39660000 | (start & 0xFFFF), 0x93E90028,
        0x3D400000 | high(argument), 0x811F0028, 0x38A00038, 0x90680020,
        0x388A0000 | (argument & 0xFFFF), 0x80FF0028, 0x91670024];
    }
    if (!expected.every((instruction, n) => word(first + n * 4) === (instruction >>> 0))) {
      fail('Callback installation differs from the exact approved instruction sequence.');
    }
    const callback = leaf(start, 0, 0), end = start + callback.size;
    if (callback.pattern !== 'object-member-zero-virtual-forwarder' ||
        callback.object_member_offset !== 4 || callback.member_virtual_offset !== 12) {
      fail('Constructed proof does not establish this callback pattern.');
    }
    if (reviewedRanges.some(r => r.start < end && r.end > start)) fail('Constructed proof overlaps reviewed callback evidence.');
    if (!registered.has(end) || !info.codeSection(end) || info.inPdataInterior(end)) {
      fail('Constructed leaf lacks an exact registered following boundary.');
    }
    reviewedRanges.push({ start, end });
    return { ...callback, next_registered_entry: hex(end), evidence_kind: 'constructed-function-pointer',
      installation: { kind: install.kind, function: hex(owner), window_start: hex(first), store: hex(last),
        object_register: r7Variant ? 7 : 8, object_offset: 36, object_base_load: hex(last - 4),
        base_member_offset: 40, stored_address: hex(start) } };
  });
  const selectedGroups = inventory.selected_call_groups === undefined ? [] : inventory.selected_call_groups;
  if (!Array.isArray(selectedGroups)) fail('Invalid selected-call group list.');
  const selectedCallbacks = selectedGroups.flatMap(group => {
    if (!group || typeof group !== 'object' || Array.isArray(group) ||
        !Array.isArray(group.callbacks) || group.callbacks.length !== 5) fail('Invalid selected-call group.');
    const owner = address(group.function, 'selection function');
    const first = address(group.window_start, 'selection window');
    const last = address(group.call, 'selection call');
    const extent = info.pdata.find(p => p.start === owner && first >= p.start && last + 4 <= p.end);
    if (!registered.has(owner) || !extent || last !== first + 120 ||
        first + 16 + 0x120 >= extent.end || first + 104 + 0xBC >= extent.end) {
      fail('Selected-call proof is not inside its complete registered PDATA function.');
    }
    const starts = group.callbacks.map(a => address(a, 'selected callback'));
    if (starts.some((a, n) => n && a !== starts[n - 1] + 24)) fail('Selected callbacks are not five contiguous exact extents.');
    const high = value => ((value + 0x8000) >>> 16) & 0xFFFF;
    const expected = [0x3B600000, 0x7C7D1B78, 0x2B040004, 0x7F7ADB78,
      0x41990120, 0x7C8903A6, 0x2F040000, 0x405A001C, 0x405A0024, 0x405A002C, 0x409A0034];
    [2, 3, 0, 4, 1].forEach((index, n) => {
      expected.push((0x3D600000 | high(starts[index])) >>> 0, (0x3B8B0000 | (starts[index] & 0xFFFF)) >>> 0);
      if (n < 4) expected.push(0x48000000 | (0x30 - n * 12));
    });
    expected.push(0x2B1C0000, 0x419A00BC, 0x7FA3EB78, 0x809D0000, 0x7F8903A6, 0x4E800421);
    if (!expected.every((instruction, n) => word(first + n * 4) === instruction)) {
      fail('Selected-call proof differs from the exact approved selection and call sequence.');
    }
    const end = starts[4] + 24;
    if (!registered.has(end) || !info.codeSection(end) || info.inPdataInterior(end)) {
      fail('Selected-call group lacks an exact registered following boundary.');
    }
    let storage;
    return starts.map((start, n) => {
      const callback = leaf(start, 0, 0);
      if (callback.pattern !== 'global-object-virtual-tail' || callback.size !== 24 ||
          callback.member_virtual_offset !== [8, 24, 12, 16, 20][n]) {
        fail('Selected-call proof does not establish this callback pattern or slot.');
      }
      if (n === 0) storage = callback.global_storage_address;
      if (callback.global_storage_address !== storage) fail('Selected callbacks do not share the proven global storage.');
      if (reviewedRanges.some(r => r.start < start + 24 && r.end > start)) fail('Selected-call proof overlaps reviewed callback evidence.');
      reviewedRanges.push({ start, end: start + 24 });
      return { ...callback, evidence_kind: 'code-selected-immediate-call',
        selection_function: hex(owner), selection_window: hex(first), selection_call: hex(last),
        group_following_entry: hex(end) };
    });
  });
  return { schema_version: 1, validated: true, source_xex_sha256: hash(source.sha256),
    loaded_image_sha256: sha256(image), actual_registration_count: registered.size,
    tables, pointer_callbacks: pointerCallbacks, dynamic_callbacks: dynamicCallbacks,
    constructed_callbacks: constructedCallbacks, selected_callbacks: selectedCallbacks,
    unreviewed_count: tables.reduce((n, t) => n + t.unreviewed.length, 0),
    missing_count: tables.reduce((n, t) => n + t.missing.length, 0) +
      pointerCallbacks.filter(c => !c.registered).length + constructedCallbacks.filter(c => !c.registered).length +
      selectedCallbacks.filter(c => !c.registered).length + dynamicCallbacks.filter(c => !c.registered).length };
}

function loadRegistrations(inputs) {
  const result = new Set();
  for (const input of inputs) {
    const files = fs.statSync(input).isDirectory() ? fs.readdirSync(input)
      .filter(name => /_(?:register|init)\.cpp$/i.test(name)).sort().map(name => path.join(input, name)) : [input];
    for (const file of files) for (const value of parseRegistrations(fs.readFileSync(file, 'utf8'))) result.add(value);
  }
  return result;
}
function writeReport(directory, report) {
  const out = fs.realpathSync(path.resolve(__dirname, '../out'));
  const target = path.resolve(directory), parent = fs.realpathSync(path.dirname(target));
  const relative = path.relative(out, parent);
  if (target === out || relative.startsWith('..') || path.isAbsolute(relative) ||
      fs.existsSync(target)) fail('Report directory must be new and inside this project out directory.');
  // Parent must exist already; do not create or traverse unresolved directory chains.
  fs.mkdirSync(target);
  fs.writeFileSync(path.join(target, 'report.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
}
function main(args) {
  const options = { register: [] };
  for (let i = 0; i < args.length; i++) {
    const option = args[i];
    if (option === '--help') {
      console.log('Usage: node validate-table-evidence.cjs --source XEX --image BIN --metadata JSON --inventory JSON --register FILE_OR_DIR [--register FILE_OR_DIR] [--report-dir NEW_OUT_DIR]');
      return;
    }
    if (!['--source', '--image', '--metadata', '--inventory', '--register', '--report-dir'].includes(option) || !args[i + 1] || args[i + 1].startsWith('--')) fail('Invalid command-line options.');
    const key = option.slice(2);
    if (key === 'register') options.register.push(args[++i]);
    else { if (options[key]) fail('Repeated command-line option.'); options[key] = args[++i]; }
  }
  if (!options.source || !options.image || !options.metadata || !options.inventory || !options.register.length) fail('Required inputs are missing.');
  const source = fs.readFileSync(options.source);
  const report = validateInventory(fs.readFileSync(options.image), JSON.parse(fs.readFileSync(options.metadata, 'utf8')),
    loadRegistrations(options.register), JSON.parse(fs.readFileSync(options.inventory, 'utf8')), { sha256: sha256(source), size: source.length });
  if (options['report-dir']) writeReport(options['report-dir'], report);
  console.log(`Validated ${report.tables.length} curated table(s), ${report.pointer_callbacks.length} individual pointer leaf proof(s), ${report.dynamic_callbacks.length} dynamic forwarder proof(s), ${report.constructed_callbacks.length} constructed leaf proof(s), ${report.selected_callbacks.length} code-selected callback proof(s); ${report.missing_count} missing reviewed callback(s); ${report.unreviewed_count} explicitly unreviewed entry(s). No manifest changes.`);
}
if (require.main === module) {
  try { main(process.argv.slice(2)); }
  catch (error) { console.error(error instanceof EvidenceError ? error.message : 'Unable to process required input files.'); process.exitCode = 1; }
}
module.exports = { validateInventory, sha256 };
