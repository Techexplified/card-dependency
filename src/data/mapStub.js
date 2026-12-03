import { ADD_DEPENDENCY_ERRORS } from '../config/addDependency.js';
import {
  DONE_LIST_NAMES,
  NOT_STARTED_LIST_NAMES,
} from '../config/trelloData.js';
import { partitionLinksBySnapshot } from '../selectors/boardBuilders.js';
import { buildNeighborhood, selectDefaultMapCardId } from '../selectors/map.js';

// TODO: Unify Dependency Map stub dataset with Overview/Dependencies/Blocked Cards stubs later.

const DAY_MS = 24 * 60 * 60 * 1000;
export const MAP_STUB_NOW = '2026-11-30T12:00:00.000Z';

const BUILDER_CONFIG = {
  doneListNames: DONE_LIST_NAMES,
  notStartedListNames: NOT_STARTED_LIST_NAMES,
};

function daysBeforeNow(days) {
  return new Date(Date.parse(MAP_STUB_NOW) - days * DAY_MS).toISOString();
}

function buildMapStubDataset() {
  const lists = [
    { id: 'In Progress', name: 'In Progress' },
    { id: 'In Review', name: 'In Review' },
    { id: 'To Do', name: 'To Do' },
    { id: 'Backlog', name: 'Backlog' },
    { id: 'Ready for QA', name: 'Ready for QA' },
    { id: 'Done', name: 'Done' },
  ];

  const cards = [
    // Screenshot hero neighborhood ("Build onboarding flow")
    {
      id: 'map-onboarding',
      title: 'Build onboarding flow',
      listId: 'In Progress',
      listName: 'In Progress',
      due: null,
      dueComplete: false,
    },
    {
      id: 'map-api-design',
      title: 'Finalize API design',
      listId: 'In Review',
      listName: 'In Review',
      due: daysBeforeNow(9),
      dueComplete: false,
    },
    {
      id: 'map-analytics',
      title: 'Set up analytics',
      listId: 'In Progress',
      listName: 'In Progress',
      due: null,
      dueComplete: false,
    },
    {
      id: 'map-payment-sdk',
      title: 'Integrate payment SDK',
      listId: 'To Do',
      listName: 'To Do',
      due: null,
      dueComplete: false,
    },
    {
      id: 'map-qa-regression',
      title: 'QA regression testing',
      listId: 'To Do',
      listName: 'To Do',
      due: null,
      dueComplete: false,
    },
    {
      id: 'map-release-prod',
      title: 'Release to production',
      listId: 'To Do',
      listName: 'To Do',
      due: null,
      dueComplete: false,
    },

    // Card with > 6 blockers (+N more test)
    {
      id: 'map-launch-beta',
      title: 'Launch mobile beta',
      listId: 'In Progress',
      listName: 'In Progress',
      due: null,
      dueComplete: false,
    },
    {
      id: 'map-beta-b1',
      title: 'Finalize crash reporting SDK',
      listId: 'In Review',
      listName: 'In Review',
      due: daysBeforeNow(6),
      dueComplete: false,
    },
    {
      id: 'map-beta-b2',
      title: 'Complete iOS TestFlight review',
      listId: 'In Review',
      listName: 'In Review',
      due: daysBeforeNow(2),
      dueComplete: false,
    },
    {
      id: 'map-beta-b3',
      title: 'Configure push notification keys',
      listId: 'To Do',
      listName: 'To Do',
      due: null,
      dueComplete: false,
    },
    {
      id: 'map-beta-b4',
      title: 'Prepare onboarding tooltips',
      listId: 'Backlog',
      listName: 'Backlog',
      due: null,
      dueComplete: false,
    },
    {
      id: 'map-beta-b5',
      title: 'Verify offline cache hydration',
      listId: 'To Do',
      listName: 'To Do',
      due: null,
      dueComplete: false,
    },
    {
      id: 'map-beta-b6',
      title: 'Audit deep-link routing rules',
      listId: 'In Progress',
      listName: 'In Progress',
      due: null,
      dueComplete: false,
    },
    {
      id: 'map-beta-b7',
      title: 'Set up beta feedback widget',
      listId: 'Backlog',
      listName: 'Backlog',
      due: null,
      dueComplete: false,
    },
    {
      id: 'map-beta-b8',
      title: 'Publish privacy manifest',
      listId: 'Done',
      listName: 'Done',
      due: null,
      dueComplete: true,
    },

    // Card with resolved blocker (green, dashed edge)
    {
      id: 'map-ship-settings',
      title: 'Ship settings preferences',
      listId: 'Ready for QA',
      listName: 'Ready for QA',
      due: null,
      dueComplete: false,
    },
    {
      id: 'map-done-tokens',
      title: 'Audit dark mode contrast tokens',
      listId: 'Done',
      listName: 'Done',
      due: daysBeforeNow(3),
      dueComplete: true,
    },

    // Circular link pair
    {
      id: 'map-cycle-a',
      title: 'Sync auth session state',
      listId: 'In Progress',
      listName: 'In Progress',
      due: null,
      dueComplete: false,
    },
    {
      id: 'map-cycle-b',
      title: 'Refresh OAuth token cache',
      listId: 'In Review',
      listName: 'In Review',
      due: null,
      dueComplete: false,
    },

    // HTML-like title, XSS payload test, and very long title
    {
      id: 'map-html-card',
      title: '<b>Test</b> card',
      listId: 'Ready for QA',
      listName: 'Ready for QA',
      due: null,
      dueComplete: false,
    },
    {
      id: 'map-xss-card',
      title: '<img src=x alt="XSS test"> Sanitization card',
      listId: 'Backlog',
      listName: 'Backlog',
      due: null,
      dueComplete: false,
    },
    {
      id: 'map-long-title',
      title:
        'Implement multi-region webhook retry queue with exponential backoff and dead-letter alert routing across clusters',
      listId: 'Backlog',
      listName: 'Backlog',
      due: null,
      dueComplete: false,
    },

    // Isolated card with no links
    {
      id: 'map-no-links',
      title: 'Standalone documentation cleanup',
      listId: 'Backlog',
      listName: 'Backlog',
      due: null,
      dueComplete: false,
    },
  ];

  const links = [
    // Screenshot hero: 2 blockers -> Build onboarding flow -> 3 To Do dependents
    {
      id: 'map-api-design:map-onboarding',
      blockerId: 'map-api-design',
      blockedId: 'map-onboarding',
      createdAt: daysBeforeNow(10),
      view: 'depends_on',
    },
    {
      id: 'map-analytics:map-onboarding',
      blockerId: 'map-analytics',
      blockedId: 'map-onboarding',
      createdAt: daysBeforeNow(4),
      view: 'depends_on',
    },
    {
      id: 'map-onboarding:map-payment-sdk',
      blockerId: 'map-onboarding',
      blockedId: 'map-payment-sdk',
      createdAt: daysBeforeNow(2),
      view: 'blocks',
    },
    {
      id: 'map-onboarding:map-qa-regression',
      blockerId: 'map-onboarding',
      blockedId: 'map-qa-regression',
      createdAt: daysBeforeNow(2),
      view: 'blocks',
    },
    {
      id: 'map-onboarding:map-release-prod',
      blockerId: 'map-onboarding',
      blockedId: 'map-release-prod',
      createdAt: daysBeforeNow(2),
      view: 'blocks',
    },

    // 8 blockers -> Launch mobile beta
    {
      id: 'map-beta-b1:map-launch-beta',
      blockerId: 'map-beta-b1',
      blockedId: 'map-launch-beta',
      createdAt: daysBeforeNow(8),
      view: 'depends_on',
    },
    {
      id: 'map-beta-b2:map-launch-beta',
      blockerId: 'map-beta-b2',
      blockedId: 'map-launch-beta',
      createdAt: daysBeforeNow(5),
      view: 'depends_on',
    },
    {
      id: 'map-beta-b3:map-launch-beta',
      blockerId: 'map-beta-b3',
      blockedId: 'map-launch-beta',
      createdAt: daysBeforeNow(6),
      view: 'depends_on',
    },
    {
      id: 'map-beta-b4:map-launch-beta',
      blockerId: 'map-beta-b4',
      blockedId: 'map-launch-beta',
      createdAt: daysBeforeNow(4),
      view: 'depends_on',
    },
    {
      id: 'map-beta-b5:map-launch-beta',
      blockerId: 'map-beta-b5',
      blockedId: 'map-launch-beta',
      createdAt: daysBeforeNow(3),
      view: 'depends_on',
    },
    {
      id: 'map-beta-b6:map-launch-beta',
      blockerId: 'map-beta-b6',
      blockedId: 'map-launch-beta',
      createdAt: daysBeforeNow(2),
      view: 'depends_on',
    },
    {
      id: 'map-beta-b7:map-launch-beta',
      blockerId: 'map-beta-b7',
      blockedId: 'map-launch-beta',
      createdAt: daysBeforeNow(1),
      view: 'depends_on',
    },
    {
      id: 'map-beta-b8:map-launch-beta',
      blockerId: 'map-beta-b8',
      blockedId: 'map-launch-beta',
      createdAt: daysBeforeNow(7),
      view: 'depends_on',
    },

    // Resolved blocker -> Ship settings preferences -> long title
    {
      id: 'map-done-tokens:map-ship-settings',
      blockerId: 'map-done-tokens',
      blockedId: 'map-ship-settings',
      createdAt: daysBeforeNow(6),
      view: 'depends_on',
    },
    {
      id: 'map-ship-settings:map-long-title',
      blockerId: 'map-ship-settings',
      blockedId: 'map-long-title',
      createdAt: daysBeforeNow(2),
      view: 'blocks',
    },

    // Circular link
    {
      id: 'map-cycle-a:map-cycle-b',
      blockerId: 'map-cycle-a',
      blockedId: 'map-cycle-b',
      createdAt: daysBeforeNow(3),
      view: 'blocks',
    },
    {
      id: 'map-cycle-b:map-cycle-a',
      blockerId: 'map-cycle-b',
      blockedId: 'map-cycle-a',
      createdAt: daysBeforeNow(1),
      view: 'blocks',
    },

    // HTML-like title and XSS string payload cards
    {
      id: 'map-html-card:map-xss-card',
      blockerId: 'map-html-card',
      blockedId: 'map-xss-card',
      createdAt: daysBeforeNow(2),
      view: 'blocks',
    },
  ];

  return {
    now: MAP_STUB_NOW,
    snapshot: { cards, lists, members: [], truncated: false },
    links,
  };
}

function getStubMode() {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  return params.get('stub');
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function getCardNeighborhood(cardId) {
  const mode = getStubMode();
  if (mode === 'slow') {
    await wait(550);
  }
  if (mode === 'error') {
    return {
      selected: null,
      blockers: [],
      dependents: [],
      hasAnyLinks: false,
      truncated: false,
      error: 'Stub error: could not load dependency map.',
    };
  }
  if (mode === 'empty') {
    return {
      selected: null,
      blockers: [],
      dependents: [],
      hasAnyLinks: false,
      truncated: false,
    };
  }

  const { now, snapshot, links } = buildMapStubDataset();
  const { validLinks } = partitionLinksBySnapshot(snapshot, links);
  const neighborhood = buildNeighborhood(cardId, snapshot, validLinks, now, BUILDER_CONFIG);
  return {
    ...neighborhood,
    hasAnyLinks: validLinks.length > 0,
    truncated: snapshot.truncated,
  };
}

export async function getDefaultMapCardId() {
  const mode = getStubMode();
  if (mode === 'slow') {
    await wait(350);
  }
  if (mode === 'error') {
    const err = new Error('Stub error: could not determine default map card.');
    err.code = 'stub_error';
    throw err;
  }
  if (mode === 'empty') {
    return null;
  }

  const { now, snapshot, links } = buildMapStubDataset();
  return selectDefaultMapCardId(snapshot, links, now, BUILDER_CONFIG);
}

export async function getDependencyFilterOptions() {
  const mode = getStubMode();
  if (mode === 'error') {
    return {
      lists: [],
      error: 'Stub error: could not load dependency filter options.',
    };
  }
  if (mode === 'empty') {
    return { lists: [] };
  }
  const { snapshot } = buildMapStubDataset();
  return { lists: snapshot.lists };
}

export async function searchCards({ query = '', limit = 50, excludeId = null } = {}) {
  const mode = getStubMode();
  if (mode === 'slow') {
    await wait(350);
  }
  if (mode === 'searchError') {
    return { error: ADD_DEPENDENCY_ERRORS.searchFailed };
  }

  const { snapshot } = buildMapStubDataset();
  const normalizedQuery = query.trim().toLowerCase();
  const filtered = snapshot.cards.filter((card) => {
    if (excludeId && card.id === excludeId) return false;
    if (normalizedQuery && !card.title.toLowerCase().includes(normalizedQuery)) {
      return false;
    }
    return true;
  });

  return filtered.slice(0, Math.max(1, limit)).map((card) => ({
    id: card.id,
    title: card.title,
    listName: card.listName,
  }));
}
