'use strict';

// Opt-in local iteration for exact, evidence-checked small callbacks.
const fs = require('node:fs');
const path = require('node:path');
const { validateInventory, sha256 } = require('./validate-table-evidence.cjs');
const { parseRegistrations } = require('./audit-callbacks.cjs');
const { inspectGeneratedDirectory, formatDiagnostics } = require('./check-generated.cjs');

function address(value) {
  if (typeof value !== 'string' || !/^0x[0-9A-F]{8}$/.test(value)) {
    throw new Error('Fast callback addresses must use canonical eight-digit hexadecimal.');
  }
  const result = Number(value);
  if (!result || result % 4) throw new Error('Invalid fast callback address.');
  return result;
}
const hex = value => `0x${value.toString(16).toUpperCase().padStart(8, '0')}`;

function selectCallbacks(image, imageBase, registered, report, selection) {
  if (!report.validated || selection.schema_version !== 1 ||
      !Array.isArray(selection.callbacks) ||
      Object.keys(selection).some(key => !['schema_version', 'callbacks'].includes(key))) {
    throw new Error('Invalid fast callback selection or unvalidated evidence.');
  }
  const missing = new Map();
  for (const callback of [...report.tables.flatMap(table => table.reviewed_callbacks),
    ...report.pointer_callbacks, ...(report.dynamic_callbacks ?? []),
    ...(report.constructed_callbacks ?? []), ...(report.selected_callbacks ?? [])]) {
    if (!callback.registered) missing.set(address(callback.address), callback);
  }
  const seen = new Set();
  const selected = selection.callbacks.map(value => {
    const start = address(value);
    if (seen.has(start) || registered.has(start)) throw new Error('Duplicate or already generated fast callback.');
    seen.add(start);
    const callback = missing.get(start);
    if (callback?.evidence_kind === 'individual-dynamic-forwarder-reference') {
      throw new Error('Dynamic forwarding proofs require normal generation.');
    }
    const adjustment = callback?.size === 8 &&
      ['object-adjust-tail', 'argument-adjust-tail'].includes(callback.pattern);
    const globalObject = callback?.size === 12 && callback.pattern === 'global-object-tail';
    const constantWord = callback?.size === 12 && callback.pattern === 'constant-word-return';
    const embeddedTail = callback?.size === 24 && callback.pattern === 'embedded-interface-virtual-tail';
    const directBranch = callback?.size === 4 && callback.pattern === 'direct-branch-tail';
    const objectVirtual = callback?.size === 16 && callback.pattern === 'object-virtual-tail';
    const adjustedMemberArgument = callback?.size === 16 && callback.pattern === 'receiver-adjust-member-argument-tail';
    const clearByteVirtual = callback?.size === 28 && callback.pattern === 'object-clear-byte-argument-virtual-tail';
    const memberZeroVirtual = callback?.size === 24 && callback.pattern === 'object-member-zero-virtual-forwarder';
    const addressReturn = callback?.size === 8 && callback.pattern === 'object-address-return';
    if (!adjustment && !globalObject && !constantWord && !embeddedTail && !directBranch && !objectVirtual && !adjustedMemberArgument && !clearByteVirtual && !memberZeroVirtual && !addressReturn) {
      throw new Error('Fast callback is not an approved missing small callback.');
    }
    const offset = start - imageBase;
    if (!Number.isInteger(offset) || offset < 0 || offset + callback.size > image.length) {
      throw new Error('Fast callback is outside the loaded image.');
    }
    const first = image.readUInt32BE(offset);
    if (addressReturn) {
      if (first !== 0x38630178 || image.readUInt32BE(offset + 4) !== 0x4E800020 || callback.receiver_adjustment !== 376) {
        throw new Error('Fast object-address return differs from the exact approved instructions or adjustment.');
      }
      return { address: start, kind: 'object-address-return' };
    }
    if (memberZeroVirtual) {
      if (![0x80630004, 0x38A00000, 0x81630000, 0x814B000C, 0x7D4903A6, 0x4E800420].every(
        (instruction, n) => image.readUInt32BE(offset + n * 4) === instruction) ||
          callback.object_member_offset !== 4 || callback.member_virtual_offset !== 12) {
        throw new Error('Fast member-zero virtual tail differs from its exact approved instructions or offsets.');
      }
      return { address: start, kind: 'object-member-zero-virtual-forwarder' };
    }
    if (clearByteVirtual) {
      if (![0x81430000, 0x39600000, 0x80830048, 0x9963004C,
          0x812A0054, 0x7D2903A6, 0x4E800420].every(
          (instruction, n) => image.readUInt32BE(offset + n * 4) === instruction) ||
          callback.object_member_offset !== 72 || callback.byte_clear_offset !== 76 ||
          callback.virtual_offset !== 84 || !registered.has(address(callback.underlying_target))) {
        throw new Error('Fast byte-clear virtual tail differs from its exact approved instructions or bounded slot evidence.');
      }
      return { address: start, kind: 'object-clear-byte-argument-virtual-tail' };
    }
    if (objectVirtual) {
      const slot = image.readUInt32BE(offset + 4), ctr = image.readUInt32BE(offset + 8),
        terminal = image.readUInt32BE(offset + 12);
      if (first !== 0x81630000 || ![0x814B0008, 0x814B0054, 0x814B0058].includes(slot) ||
          ctr !== 0x7D4903A6 || terminal !== 0x4E800420 ||
          (slot & 0xFFFF) !== callback.virtual_offset ||
          !registered.has(address(callback.underlying_target))) {
        throw new Error('Fast object-virtual tail differs from its approved instructions or bounded slot evidence.');
      }
      return { address: start, kind: 'object-virtual-tail', virtualOffset: slot & 0xFFFF };
    }
    if (embeddedTail) {
      const words = Array.from({ length: 6 }, (_, n) => image.readUInt32BE(offset + n * 4));
      const variant = (words[0] === 0x81630008 && words[1] === 0x386B002C &&
          words[2] === 0x816B002C && words[3] === 0x814B0008) ||
        (words[0] === 0x8163000C && words[1] === 0x386B0028 &&
          words[2] === 0x816B0028 && [0x814B0004, 0x814B0008, 0x814B000C].includes(words[3])) ||
        (words[0] === 0x81630028 && words[1] === 0x386B000C &&
          words[2] === 0x816B000C && [0x814B0014, 0x814B0018].includes(words[3]));
      const memberOffset = words[0] & 0xFFFF, receiverOffset = words[1] & 0xFFFF,
        virtualOffset = words[3] & 0xFFFF;
      if (!variant || words[4] !== 0x7D4903A6 || words[5] !== 0x4E800420 ||
          memberOffset !== callback.object_member_offset ||
          receiverOffset !== callback.member_receiver_offset ||
          virtualOffset !== callback.member_virtual_offset) {
        throw new Error('Fast embedded-interface tail differs from its exact approved instructions or offsets.');
      }
      return { address: start, kind: 'embedded-interface-virtual-tail', memberOffset, receiverOffset, virtualOffset };
    }
    if (constantWord) {
      const immediate = image.readUInt32BE(offset + 4), terminal = image.readUInt32BE(offset + 8);
      if ((first >>> 16) !== 0x3C60 || (immediate >>> 16) !== 0x6063 || terminal !== 0x4E800020) {
        throw new Error('Fast callback constant return differs from its approved instructions.');
      }
      return { address: start, kind: 'constant-word-return',
        lisValue: ((first << 16) >> 16) * 65536, oriValue: immediate & 0xFFFF };
    }
    const branchOffset = directBranch ? 0 : adjustedMemberArgument ? 12 : globalObject ? 8 : 4;
    const branch = image.readUInt32BE(offset + branchOffset);
    if ((branch >>> 26) !== 18 || (branch & 3)) throw new Error('Fast callback requires an unlinked relative tail.');
    const displacement = (branch << 6) >> 6;
    const target = (start + branchOffset + displacement) >>> 0;
    if (hex(target) !== callback.direct_tail_target || !registered.has(target)) {
      throw new Error('Fast callback tail is not the checked generated entry.');
    }
    if (directBranch) return { address: start, kind: 'direct-branch-tail', target };
    if (adjustedMemberArgument) {
      if (first !== 0x7C6B1B78 || image.readUInt32BE(offset + 4) !== 0x3863FFE0 ||
          image.readUInt32BE(offset + 8) !== 0x808B0008 ||
          callback.receiver_adjustment !== -32 || callback.argument_member_offset !== 8) {
        throw new Error('Fast adjusted member-argument tail differs from its exact approved instructions.');
      }
      return { address: start, kind: 'receiver-adjust-member-argument-tail', target };
    }
    if (globalObject) {
      const load = image.readUInt32BE(offset + 4);
      if ((first >>> 16) !== 0x3D60 || (load >>> 16) !== 0x806B) {
        throw new Error('Fast callback global load does not match the approved registers and opcodes.');
      }
      const lisValue = ((first << 16) >> 16) * 65536, loadOffset = (load << 16) >> 16;
      if (hex((lisValue + loadOffset) >>> 0) !== callback.global_storage_address) {
        throw new Error('Fast callback global storage differs from its evidence.');
      }
      return { address: start, kind: 'global-object-tail', lisValue, loadOffset, target };
    }
    const register = callback.pattern === 'object-adjust-tail' ? 3 : 4;
    const prefix = register === 3 ? 0x38630000 : 0x38840000;
    if ((first >>> 16) !== (prefix >>> 16)) {
      throw new Error('Fast callback instructions do not match the approved form.');
    }
    const delta = (first << 16) >> 16;
    return { address: start, register, delta, target };
  });
  if (selected.length !== missing.size || [...missing.keys()].some(value => !seen.has(value))) {
    throw new Error('Fast selection must cover every missing callback in the curated inventory.');
  }
  return selected.sort((a, b) => a.address - b.address);
}

function renderCallbacks(callbacks) {
  const lines = ['// Locally generated from validated original instructions. Do not distribute.', ''];
  for (const callback of callbacks) {
    const name = `Blitz360Fast_${hex(callback.address).slice(2)}`;
    lines.push(`static REX_FUNC(${name}) {`, '  REX_FUNC_PROLOGUE();');
    if (callback.kind === 'object-address-return') {
      lines.push('  ctx.r3.s64 = ctx.r3.s64 + 376;');
    } else if (callback.kind === 'object-member-zero-virtual-forwarder') {
      lines.push('  ctx.r3.u64 = REX_LOAD_U32(ctx.r3.u32 + 4);', '  ctx.r5.s64 = 0;',
        '  ctx.r11.u64 = REX_LOAD_U32(ctx.r3.u32);',
        '  ctx.r10.u64 = REX_LOAD_U32(ctx.r11.u32 + 12);',
        '  ctx.ctr.u64 = ctx.r10.u64;', '  REX_CALL_INDIRECT_FUNC(ctx.ctr.u32);');
    } else if (callback.kind === 'object-clear-byte-argument-virtual-tail') {
      lines.push('  ctx.r10.u64 = REX_LOAD_U32(ctx.r3.u32);', '  ctx.r11.s64 = 0;',
        '  ctx.r4.u64 = REX_LOAD_U32(ctx.r3.u32 + 72);',
        '  REX_STORE_U8(ctx.r3.u32 + 76, ctx.r11.u8);',
        '  ctx.r9.u64 = REX_LOAD_U32(ctx.r10.u32 + 84);',
        '  ctx.ctr.u64 = ctx.r9.u64;', '  REX_CALL_INDIRECT_FUNC(ctx.ctr.u32);');
    } else if (callback.kind === 'object-virtual-tail') {
      lines.push('  ctx.r11.u64 = REX_LOAD_U32(ctx.r3.u32);',
        `  ctx.r10.u64 = REX_LOAD_U32(ctx.r11.u32 + ${callback.virtualOffset});`,
        '  ctx.ctr.u64 = ctx.r10.u64;', '  REX_CALL_INDIRECT_FUNC(ctx.ctr.u32);');
    } else if (callback.kind === 'embedded-interface-virtual-tail') {
      lines.push(`  ctx.r11.u64 = REX_LOAD_U32(ctx.r3.u32 + ${callback.memberOffset});`,
        `  ctx.r3.s64 = ctx.r11.s64 + ${callback.receiverOffset};`,
        `  ctx.r11.u64 = REX_LOAD_U32(ctx.r11.u32 + ${callback.receiverOffset});`,
        `  ctx.r10.u64 = REX_LOAD_U32(ctx.r11.u32 + ${callback.virtualOffset});`,
        '  ctx.ctr.u64 = ctx.r10.u64;', '  REX_CALL_INDIRECT_FUNC(ctx.ctr.u32);');
    } else if (callback.kind === 'receiver-adjust-member-argument-tail') {
      lines.push('  ctx.r11.u64 = ctx.r3.u64;', '  ctx.r3.s64 = ctx.r3.s64 + -32;',
        '  ctx.r4.u64 = REX_LOAD_U32(ctx.r11.u32 + 8);');
    } else if (callback.kind === 'constant-word-return') {
      lines.push(`  ctx.r3.s64 = ${callback.lisValue};`,
        `  ctx.r3.u64 = ctx.r3.u64 | ${callback.oriValue};`);
    } else if (callback.kind === 'global-object-tail') {
      lines.push(`  ctx.r11.s64 = ${callback.lisValue};`,
        `  ctx.r3.u64 = REX_LOAD_U32(ctx.r11.u32 + ${callback.loadOffset});`);
    } else if (callback.kind !== 'direct-branch-tail') {
      lines.push(`  ctx.r${callback.register}.s64 = ctx.r${callback.register}.s64 + ${callback.delta};`);
    }
    if (!['constant-word-return', 'embedded-interface-virtual-tail', 'object-virtual-tail',
      'object-clear-byte-argument-virtual-tail', 'object-member-zero-virtual-forwarder', 'object-address-return'].includes(callback.kind)) {
      lines.push(`  sub_${hex(callback.target).slice(2)}(ctx, base);`);
    }
    lines.push('  return;', '}', '');
  }
  lines.push('static const PPCFuncMapping kFastCallbackMappings[] = {');
  for (const callback of callbacks) {
    lines.push(`  { ${hex(callback.address)}, Blitz360Fast_${hex(callback.address).slice(2)} },`);
  }
  lines.push('  { 0, nullptr }', '};', '');
  return lines.join('\n');
}

function main(args) {
  if (args.length > 1 || (args.length && args[0] !== '--emit')) {
    throw new Error('Usage: node config/fast-callbacks.cjs [--emit]');
  }
  const root = path.resolve(__dirname, '..');
  const generated = path.join(root, 'generated/default');
  const guard = inspectGeneratedDirectory(generated);
  if (!guard.ok) throw new Error(formatDiagnostics(guard).join('\n'));
  const source = fs.readFileSync(path.join(root, 'game/extracted/default.xex'));
  const image = fs.readFileSync(path.join(root, 'out/inspect-default-001/loaded-image.bin'));
  const metadata = JSON.parse(fs.readFileSync(path.join(root, 'out/inspect-default-001/metadata.json'), 'utf8'));
  const inventory = JSON.parse(fs.readFileSync(path.join(root, 'config/table-evidence.json'), 'utf8'));
  const selection = JSON.parse(fs.readFileSync(path.join(root, 'config/fast-callbacks.json'), 'utf8'));
  const registered = parseRegistrations(fs.readFileSync(path.join(generated, 'blitz360_register.cpp'), 'utf8'));
  const report = validateInventory(image, metadata, registered, inventory,
    { sha256: sha256(source), size: source.length });
  const callbacks = selectCallbacks(image, metadata.image_base, registered, report, selection);
  if (args[0] === '--emit') {
    const parent = fs.realpathSync(path.join(root, 'generated'));
    const directory = path.join(parent, 'fast');
    if (!fs.existsSync(directory)) fs.mkdirSync(directory);
    if (!fs.lstatSync(directory).isDirectory() || fs.realpathSync(directory) !== directory) {
      throw new Error('Fast output directory must be a regular local generated directory.');
    }
    const output = path.join(directory, 'fast_callbacks.inc');
    if (fs.existsSync(output) && !fs.lstatSync(output).isFile()) throw new Error('Invalid fast output file.');
    const text = renderCallbacks(callbacks);
    if (!fs.existsSync(output) || fs.readFileSync(output, 'utf8') !== text) fs.writeFileSync(output, text);
  }
  console.log(`Generated guard passed: ${guard.sourceCount} parts, ${guard.registrationCount} registrations. ` +
    `Fast evidence passed: ${report.tables.length} tables, ${report.pointer_callbacks.length} pointer proofs, ` +
    `${report.dynamic_callbacks.length} dynamic proofs, ${report.selected_callbacks.length} code-selected proofs, ` +
    `${report.constructed_callbacks.length} constructed proofs, ` +
    `${callbacks.length} original callbacks; ${report.unreviewed_count ?? 0} explicitly unreviewed entries remain unregistered. Full regeneration remains required for the normal build.`);
}

module.exports = { selectCallbacks, renderCallbacks, main };
if (require.main === module) {
  try { main(process.argv.slice(2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
