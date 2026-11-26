'use strict';

const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const vm = require('node:vm');

const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const align4 = (n) => Math.ceil(n / 4) * 4;
const mainPath = 'dist/main.js';

function parseArchive(bytes) {
  assert.equal(bytes.readUInt32LE(0), 4, 'Unexpected ASAR prefix.');
  const headerSize = bytes.readUInt32LE(4);
  const jsonSize = bytes.readUInt32LE(12);
  assert.equal(headerSize, 4 + align4(4 + jsonSize), 'Unexpected ASAR header layout.');
  assert.equal(bytes.readUInt32LE(8), headerSize - 4, 'Invalid ASAR header.');
  const dataStart = 8 + headerSize;
  assert(dataStart <= bytes.length, 'Truncated ASAR header.');
  const header = JSON.parse(bytes.toString('utf8', 16, 16 + jsonSize));
  const entries = new Map();
  function collect(files, prefix) {
    for (const [name, entry] of Object.entries(files)) {
      const key = prefix + name;
      if (entry.files) collect(entry.files, key + '/');
      else entries.set(key, entry);
    }
  }
  collect(header.files, '');
  return { bytes, header, dataStart, entries };
}

function isPacked(entry) {
  return entry && !entry.unpacked && typeof entry.offset === 'string';
}

function content(archive, entry) {
  assert(isPacked(entry), 'The required ASAR file is not packed.');
  assert.match(entry.offset, /^\d+$/);
  const start = archive.dataStart + Number(entry.offset);
  const end = start + entry.size;
  assert(Number.isSafeInteger(start) && Number.isSafeInteger(end) && end <= archive.bytes.length, 'Truncated ASAR file.');
  return archive.bytes.subarray(start, end);
}

function integrity(bytes, blockSize) {
  assert(Number.isSafeInteger(blockSize) && blockSize > 0, 'Unsupported integrity block size.');
  const blocks = [];
  for (let i = 0; i < bytes.length; i += blockSize) blocks.push(digest(bytes.subarray(i, i + blockSize)));
  if (!blocks.length) blocks.push(digest(Buffer.alloc(0)));
  return { algorithm: 'SHA256', hash: digest(bytes), blockSize, blocks };
}

function readEntry(archive, name) {
  return content(archive, archive.entries.get(name)).toString('utf8');
}

function patchArchive(bytes, widget) {
  const original = parseArchive(bytes);
  const editable = parseArchive(bytes);
  const main = editable.entries.get(mainPath);
  const blockSize = main.integrity.blockSize;
  const oldMain = content(original, original.entries.get(mainPath));
  assert.deepEqual(main.integrity, integrity(oldMain, blockSize), 'Main script integrity mismatch.');
  assert(!oldMain.toString().includes('installLocalQuotaBadge'), 'A quota badge is already present.');
  const utils = readEntry(original, 'dist/utils.js');
  for (const api of ['getLocalHubWindows', 'getHubWebContents']) {
    assert(utils.includes('exports.' + api), 'This Antigravity build does not expose ' + api + '.');
  }
  const patchedMain = Buffer.concat([oldMain, Buffer.from('\n' + widget + '\n')]);
  new vm.Script(patchedMain.toString('utf8'), { filename: mainPath });
  const first = Number(main.offset);
  const last = first + main.size;
  const added = patchedMain.length - main.size;
  for (const [name, entry] of editable.entries) {
    if (name !== mainPath && isPacked(entry) && Number(entry.offset) >= last) {
      entry.offset = String(Number(entry.offset) + added);
    }
  }
  main.size = patchedMain.length;
  main.integrity = integrity(patchedMain, blockSize);

  const json = Buffer.from(JSON.stringify(editable.header));
  const header = Buffer.alloc(4 + align4(4 + json.length));
  header.writeUInt32LE(header.length - 4);
  header.writeUInt32LE(json.length, 4);
  json.copy(header, 8);
  const prefix = Buffer.alloc(8);
  prefix.writeUInt32LE(4);
  prefix.writeUInt32LE(header.length, 4);
  const next = Buffer.concat([prefix, header, bytes.subarray(original.dataStart, original.dataStart + first),
    patchedMain, bytes.subarray(original.dataStart + last)]);

  const checked = parseArchive(next);
  assert.deepEqual([...checked.entries.keys()], [...original.entries.keys()]);
  for (const [name, entry] of original.entries) {
    const candidate = checked.entries.get(name);
    if (name === mainPath) {
      assert.deepEqual(content(checked, candidate), patchedMain);
    } else if (isPacked(entry)) {
      assert.deepEqual(content(checked, candidate), content(original, entry), name);
      assert.deepEqual({ ...candidate, offset: undefined }, { ...entry, offset: undefined }, name);
    } else {
      assert.deepEqual(candidate, entry, name);
    }
  }
  return next;
}

module.exports = { digest, parseArchive, patchArchive, readEntry };

