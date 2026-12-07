import assert from 'node:assert/strict';
import {
  DEFAULT_SETTINGS,
  SETTINGS_PREVIEW_NEIGHBORHOOD,
  SETTINGS_VERSION,
} from '../src/config/settings.js';
import {
  createTrelloMemberStorageAdapter,
  parseStoredSettings,
} from '../src/data/settings/trelloMemberStorageAdapter.js';
import {
  applySectionSettings,
  validateSettings,
} from '../src/selectors/settings.js';

// 1. validateSettings: missing, invalid types, bad rowLimit/defaultView, unknown keys
assert.deepEqual(validateSettings(null), DEFAULT_SETTINGS);
assert.deepEqual(validateSettings(undefined), DEFAULT_SETTINGS);
assert.deepEqual(validateSettings('bad'), DEFAULT_SETTINGS);
assert.deepEqual(validateSettings([1, 2, 3]), DEFAULT_SETTINGS);

const cleaned = validateSettings({
  showWaitingTime: 'true', // wrong type -> default true
  useStatusColors: false,
  showBlocksSection: false,
  expandBlocks: 1, // wrong type -> default false
  hideResolved: true,
  rowLimit: 7, // invalid enum -> default 5
  defaultView: 'settings', // disallowed -> default 'overview'
  extraSecretKey: 'should-be-dropped',
  v: 99,
});
assert.deepEqual(cleaned, {
  showWaitingTime: true,
  useStatusColors: false,
  showBlocksSection: false,
  expandBlocks: false,
  hideResolved: true,
  rowLimit: 5,
  defaultView: 'overview',
});
assert.equal('extraSecretKey' in cleaned, false);

const validCustom = validateSettings({
  showWaitingTime: false,
  useStatusColors: false,
  showBlocksSection: true,
  expandBlocks: true,
  hideResolved: true,
  rowLimit: 10,
  defaultView: 'map',
});
assert.deepEqual(validCustom, {
  showWaitingTime: false,
  useStatusColors: false,
  showBlocksSection: true,
  expandBlocks: true,
  hideResolved: true,
  rowLimit: 10,
  defaultView: 'map',
});

// 2. applySectionSettings: hideResolved, rowLimit, showBlocksSection, expandBlocks, counts, all-resolved case
{
  const vmDefault = applySectionSettings(
    SETTINGS_PREVIEW_NEIGHBORHOOD,
    DEFAULT_SETTINGS
  );
  assert.equal(vmDefault.selected.badge, 'blocked');
  assert.equal(vmDefault.showWaitingTime, true);
  assert.equal(vmDefault.waitingDays, 5);
  assert.equal(vmDefault.blockers.length, 5);
  assert.equal(vmDefault.allBlockersResolved, false);
  assert.equal(vmDefault.showDependentsSection, true);
  assert.equal(vmDefault.dependents.length, 3);
  assert.equal(vmDefault.expandBlocks, false);
  assert.equal(vmDefault.rowLimit, 5);

  const vmHidden = applySectionSettings(SETTINGS_PREVIEW_NEIGHBORHOOD, {
    ...DEFAULT_SETTINGS,
    hideResolved: true,
    showWaitingTime: false,
    showBlocksSection: false,
    expandBlocks: true,
    rowLimit: 3,
  });
  // Preview neighborhood has 4 unresolved + 1 resolved blocker
  assert.equal(vmHidden.blockers.length, 4);
  assert.equal(vmHidden.allBlockersResolved, false);
  assert.equal(vmHidden.showWaitingTime, false);
  assert.equal(vmHidden.showDependentsSection, false);
  assert.equal(vmHidden.dependents.length, 0);
  assert.equal(vmHidden.rowLimit, 3);
  assert.equal(vmHidden.expandBlocks, true);

  // When all blockers are resolved and hideResolved is ON:
  const allResolvedNeighborhood = {
    selected: {
      card: { id: 'c1', title: 'Card 1', listName: 'To Do' },
      badge: 'ready',
    },
    blockers: [
      {
        linkId: 'l1',
        card: { id: 'b1', title: 'Done 1', listName: 'Done' },
        status: 'resolved',
      },
    ],
    dependents: [],
  };
  const vmAllResolved = applySectionSettings(allResolvedNeighborhood, {
    ...DEFAULT_SETTINGS,
    hideResolved: true,
  });
  assert.equal(vmAllResolved.selected.badge, 'ready');
  assert.equal(vmAllResolved.blockers.length, 0);
  assert.equal(vmAllResolved.allBlockersResolved, true);
  assert.equal(vmAllResolved.isEmpty, false);
}

// 3. Adapter tolerant parsing and member-private storage calls
assert.deepEqual(parseStoredSettings('{not valid json'), DEFAULT_SETTINGS);
assert.deepEqual(parseStoredSettings(null), DEFAULT_SETTINGS);
assert.deepEqual(
  parseStoredSettings(
    JSON.stringify({
      v: 1,
      rowLimit: 3,
      defaultView: 'blocked',
      hideResolved: 'nope',
      unknownProp: 'ignored',
    })
  ),
  {
    ...DEFAULT_SETTINGS,
    rowLimit: 3,
    defaultView: 'blocked',
  }
);

{
  const memberStore = new Map();
  const mockT = {
    async get(scope, vis, key) {
      assert.equal(scope, 'member');
      assert.equal(vis, 'private');
      assert.equal(key, 'deps.settings');
      return memberStore.get(`${scope}:${vis}:${key}`);
    },
    async set(scope, vis, key, val) {
      assert.equal(scope, 'member');
      assert.equal(vis, 'private');
      assert.equal(key, 'deps.settings');
      memberStore.set(`${scope}:${vis}:${key}`, val);
    },
  };

  const adapter = createTrelloMemberStorageAdapter(() => mockT);

  // Missing storage returns defaults without throwing
  assert.deepEqual(await adapter.loadSettings(), DEFAULT_SETTINGS);

  // Corrupted storage falls back cleanly to defaults
  memberStore.set('member:private:deps.settings', '{bad');
  assert.deepEqual(await adapter.loadSettings(), DEFAULT_SETTINGS);

  // saveSettings writes compact JSON with v: 1 and only allowed keys
  await adapter.saveSettings({
    showWaitingTime: false,
    useStatusColors: true,
    showBlocksSection: false,
    expandBlocks: true,
    hideResolved: true,
    rowLimit: 10,
    defaultView: 'dependencies',
    extraData: 'strip-me',
  });

  const savedRaw = JSON.parse(memberStore.get('member:private:deps.settings'));
  assert.equal(savedRaw.v, SETTINGS_VERSION);
  assert.equal('extraData' in savedRaw, false);
  assert.deepEqual(await adapter.loadSettings(), {
    showWaitingTime: false,
    useStatusColors: true,
    showBlocksSection: false,
    expandBlocks: true,
    hideResolved: true,
    rowLimit: 10,
    defaultView: 'dependencies',
  });

  // Uninitialized or rejecting client produces typed errors
  const uninitAdapter = createTrelloMemberStorageAdapter(() => null);
  await assert.rejects(
    () => uninitAdapter.loadSettings(),
    (err) => err.code === 'not_initialized'
  );
  await assert.rejects(
    () => uninitAdapter.saveSettings(DEFAULT_SETTINGS),
    (err) => err.code === 'not_initialized'
  );
}

process.stdout.write('SETTINGS_SELECTORS_AND_ADAPTER_TESTS_PASSED\n');
