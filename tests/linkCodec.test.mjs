import assert from 'node:assert/strict';
import {
  LINK_CAPACITY,
  MAX_STORAGE_CHARS,
  RECORD_LENGTH,
  WARN_RATIO,
} from '../src/config/trelloData.js';
import { decodeLinks, encodeLinks } from '../src/data/links/linkCodec.js';
import { createTrelloStorageAdapter } from '../src/data/links/trelloStorageAdapter.js';

const ID_A = '65000000000000000000000a';
const ID_B = '65000000000000000000000b';
const ID_C = '65000000000000000000000c';

// 1. Capacity math with defaults
assert.equal(MAX_STORAGE_CHARS, 7500);
assert.equal(RECORD_LENGTH, 54);
assert.equal(WARN_RATIO, 0.8);
assert.equal(LINK_CAPACITY, 138);
assert.equal(Math.floor((MAX_STORAGE_CHARS - 3) / RECORD_LENGTH), 138);

// 2. Encode then decode round trip + exact length (3 + 54 * count)
const links = [
  {
    id: `${ID_A}:${ID_B}`,
    blockerId: ID_A,
    blockedId: ID_B,
    createdAt: '2026-11-20T15:42:11.000Z',
    view: 'depends_on',
  },
  {
    id: `${ID_B}:${ID_C}`,
    blockerId: ID_B,
    blockedId: ID_C,
    createdAt: '2026-11-25T03:00:00.000Z',
    view: 'blocks',
  },
];

const encoded = encodeLinks(links);
assert.equal(encoded.startsWith('v2:'), true);
assert.equal(encoded.length, 3 + 54 * 2);

const decoded = decodeLinks(encoded);
assert.deepEqual(decoded, [
  {
    id: `${ID_A}:${ID_B}`,
    blockerId: ID_A,
    blockedId: ID_B,
    createdAt: '2026-11-20T00:00:00.000Z',
    view: 'depends_on',
  },
  {
    id: `${ID_B}:${ID_C}`,
    blockerId: ID_B,
    blockedId: ID_C,
    createdAt: '2026-11-25T00:00:00.000Z',
    view: 'blocks',
  },
]);

// 3. Decode old tuple format converts date to UTC midnight & drops invalid tuples
const epochNov18 = Math.floor(Date.parse('2026-11-18T19:30:00.000Z') / 1000);
const legacyJson = JSON.stringify([
  [ID_A.toUpperCase(), ID_B, epochNov18, 'd'],
  ['short-id', ID_B, epochNov18, 'd'],
  [ID_B, ID_C, -5, 'b'],
  [ID_B, ID_C, epochNov18, 'x'],
  [ID_B, ID_C, epochNov18, 'b'],
]);
const decodedLegacy = decodeLinks(legacyJson);
assert.deepEqual(decodedLegacy, [
  {
    id: `${ID_A}:${ID_B}`,
    blockerId: ID_A,
    blockedId: ID_B,
    createdAt: '2026-11-18T00:00:00.000Z',
    view: 'depends_on',
  },
  {
    id: `${ID_B}:${ID_C}`,
    blockerId: ID_B,
    blockedId: ID_C,
    createdAt: '2026-11-18T00:00:00.000Z',
    view: 'blocks',
  },
]);

// Also support pre-parsed legacy array if returned directly by a mock/client
assert.equal(decodeLinks([[ID_A, ID_B, epochNov18, 'd']]).length, 1);

// 4. Malformed and partial v2 records are silently dropped
const validRecord = encodeLinks([links[0]]).slice(3);
const malformedRecord = 'zzzzzzzzzzzzzzzzzzzzzzzz' + ID_B + '20777' + 'd';
const partialRecord = validRecord.slice(0, 20);
const mixedV2 = `v2:${validRecord}${malformedRecord}${partialRecord}`;
const decodedMixed = decodeLinks(mixedV2);
assert.equal(decodedMixed.length, 1);
assert.equal(decodedMixed[0].id, `${ID_A}:${ID_B}`);

// 5. Non-string or invalid JSON decodes to empty list
for (const badInput of [null, undefined, 42, {}, '{bad json', 'v1:abc', '[[1,2]]']) {
  assert.deepEqual(decodeLinks(badInput), []);
}

// 6. Adapter migration: reading never writes, next write upgrades to v2
const storeMap = new Map();
storeMap.set('board:shared:deps.links', JSON.stringify([[ID_A, ID_B, epochNov18, 'd']]));
let setCalls = 0;

const mockT = {
  async get(scope, vis, key) {
    return storeMap.get(`${scope}:${vis}:${key}`);
  },
  async set(scope, vis, key, val) {
    setCalls += 1;
    storeMap.set(`${scope}:${vis}:${key}`, val);
  },
};

const adapter = createTrelloStorageAdapter(() => mockT);

const readOnly = await adapter.listLinks();
assert.equal(readOnly.length, 1);
assert.equal(setCalls, 0);

await adapter.addLink({
  blockerId: ID_B,
  blockedId: ID_C,
  createdAt: '2026-11-22T12:00:00.000Z',
  view: 'blocks',
});
assert.equal(setCalls, 1);
const rawAfterWrite = storeMap.get('board:shared:deps.links');
assert.equal(typeof rawAfterWrite, 'string');
assert.equal(rawAfterWrite.startsWith('v2:'), true);
assert.equal(rawAfterWrite.length, 3 + 54 * 2);

const usage = await adapter.getUsage();
assert.deepEqual(usage, { count: 2, capacity: 138, ratio: 2 / 138 });

// Duplicate refusal
await assert.rejects(
  () => adapter.addLink({ blockerId: ID_A, blockedId: ID_B, createdAt: '2026-11-22T00:00:00.000Z', view: 'depends_on' }),
  (err) => err.code === 'duplicate'
);

// Capacity limit refusal (138 links fits in 3 + 54*138 = 7455 <= 7500; 139th is 7509 > 7500)
const fullLinks = Array.from({ length: 138 }, (_, i) => ({
  blockerId: String(i).padStart(24, 'a'),
  blockedId: String(i + 1).padStart(24, 'b'),
  createdAt: '2026-11-22T00:00:00.000Z',
  view: 'depends_on',
}));
storeMap.set('board:shared:deps.links', encodeLinks(fullLinks));
assert.equal(storeMap.get('board:shared:deps.links').length, 3 + 54 * 138);

await assert.rejects(
  () => adapter.addLink({ blockerId: ID_A, blockedId: ID_C, createdAt: '2026-11-22T00:00:00.000Z', view: 'depends_on' }),
  (err) => err.code === 'storage_full'
);

process.stdout.write('LINK_CODEC_AND_ADAPTER_TESTS_PASSED\n');
