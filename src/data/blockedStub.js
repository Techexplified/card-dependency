import { queryBlockedCardsSelector } from '../selectors/blocked.js';

// TODO: Unify Overview, Dependencies, and Blocked Cards stub datasets later.
// TODO: Scope is the current board only, so reads can use t.cards()/REST client-side;
// Trello has no "blocked since" field, so waitingDays needs link creation time from our own storage;
// cards-on-board calls cap at 1000, handle truncation; real blocker links need our own database.

export const BLOCKED_STUB_NOW = '2026-11-21T12:00:00.000Z';

const STUB_LISTS = [
  { id: 'In Progress', name: 'In Progress' },
  { id: 'In Review', name: 'In Review' },
  { id: 'To Do', name: 'To Do' },
  { id: 'Backlog', name: 'Backlog' },
  { id: 'Ready for QA', name: 'Ready for QA' },
];

const STUB_MEMBERS = [
  { id: 'member-alice', name: 'Alice Chen' },
  { id: 'member-marcus', name: 'Marcus Vance' },
  { id: 'member-priya', name: 'Priya Nair' },
  { id: 'member-sam', name: 'Sam Rivera' },
];

// 4 distinct overdue blocker cards (due < 2026-11-21 and dueComplete: false)
const OB_API_SPEC = {
  id: 'blk-api-spec',
  title: 'Finalize API spec',
  due: '2026-11-18T12:00:00.000Z',
  dueComplete: false,
};
const OB_OAUTH_KEYS = {
  id: 'blk-oauth-keys',
  title: 'Approve OAuth keys',
  due: '2026-11-19T12:00:00.000Z',
  dueComplete: false,
};
const OB_SEC_AUDIT = {
  id: 'blk-sec-audit',
  title: 'Complete security audit',
  due: '2026-11-15T12:00:00.000Z',
  dueComplete: false,
};
const OB_STAGING_CLUSTER = {
  id: 'blk-staging-cluster',
  title: 'Provision staging cluster',
  due: '2026-11-20T12:00:00.000Z',
  dueComplete: false,
};

// Non-overdue blockers (future due date, null due, or dueComplete: true)
const NB_WEBHOOK_PAYLOAD = {
  id: 'blk-webhook-payload',
  title: 'Confirm webhook payload',
  due: '2026-11-24T12:00:00.000Z',
  dueComplete: false,
};
const NB_DESIGN_TOKENS = {
  id: 'blk-design-tokens',
  title: 'Design token sign-off',
  due: null,
  dueComplete: false,
};
const NB_ANALYTICS_PLAN = {
  id: 'blk-analytics-plan',
  title: 'Set up analytics plan',
  due: '2026-11-26T12:00:00.000Z',
  dueComplete: false,
};
const NB_COMPLETED_PAST_DUE = {
  id: 'blk-completed-past',
  title: 'Legacy schema freeze',
  due: '2026-11-14T12:00:00.000Z',
  dueComplete: true,
};

const STUB_BLOCKED_ROWS = [
  // 1–4: Exact default rows required
  {
    card: {
      id: 'blocked-onboarding',
      title: 'Build onboarding flow',
      listName: 'In Progress',
      due: '2026-11-20T12:00:00.000Z',
      dueComplete: false,
      memberIds: ['member-alice', 'member-marcus'],
    },
    blockedBy: [OB_API_SPEC, NB_DESIGN_TOKENS],
    waitingDays: 9,
  },
  {
    card: {
      id: 'blocked-payment-sdk',
      title: 'Integrate payment SDK',
      listName: 'In Progress',
      due: '2026-11-22T12:00:00.000Z',
      dueComplete: false,
      memberIds: ['member-marcus'],
    },
    blockedBy: [OB_OAUTH_KEYS],
    waitingDays: 7,
  },
  {
    card: {
      id: 'blocked-ui-design',
      title: 'Finalize UI design',
      listName: 'In Review',
      due: '2026-11-25T12:00:00.000Z',
      dueComplete: false,
      memberIds: ['member-priya'],
    },
    blockedBy: [NB_DESIGN_TOKENS, NB_ANALYTICS_PLAN],
    waitingDays: 5,
  },
  {
    card: {
      id: 'blocked-qa-regression',
      title: 'QA regression testing',
      listName: 'To Do',
      due: '2026-11-27T12:00:00.000Z',
      dueComplete: false,
      memberIds: ['member-sam'],
    },
    blockedBy: [NB_WEBHOOK_PAYLOAD],
    waitingDays: 3,
  },

  // 5–12: 8 additional rows (exactly 3 more with waitingDays >= 7 for waiting7 = 5)
  {
    card: {
      id: 'blocked-sso-rollout',
      title: 'Roll out enterprise SSO allowlist',
      listName: 'In Progress',
      due: '2026-11-19T12:00:00.000Z',
      dueComplete: false,
      memberIds: ['member-alice'],
    },
    blockedBy: [OB_SEC_AUDIT, OB_OAUTH_KEYS],
    waitingDays: 15,
  },
  {
    card: {
      id: 'blocked-webhook-retry',
      title: 'Implement multi-region webhook retry queue with exponential backoff and dead-letter notifications',
      listName: 'Backlog',
      due: null,
      dueComplete: false,
      memberIds: ['member-marcus', 'member-sam'],
    },
    blockedBy: [OB_STAGING_CLUSTER],
    waitingDays: 11,
  },
  {
    card: {
      id: 'blocked-billing-worker',
      title: 'Migrate invoice export worker',
      listName: 'In Review',
      due: '2026-11-28T12:00:00.000Z',
      dueComplete: false,
      memberIds: ['member-priya'],
    },
    blockedBy: [OB_API_SPEC],
    waitingDays: 8,
  },
  {
    card: {
      id: 'blocked-html-test',
      title: '<b>Test</b> card',
      listName: 'Ready for QA',
      due: '2026-11-29T12:00:00.000Z',
      dueComplete: false,
      memberIds: ['member-sam'],
    },
    blockedBy: [NB_WEBHOOK_PAYLOAD, NB_COMPLETED_PAST_DUE],
    waitingDays: 6,
  },
  {
    card: {
      id: 'blocked-rate-limiter',
      title: 'Configure edge rate limiter rules',
      listName: 'To Do',
      due: null,
      dueComplete: false,
      memberIds: ['member-alice', 'member-priya'],
    },
    blockedBy: [NB_ANALYTICS_PLAN],
    waitingDays: 4,
  },
  {
    card: {
      id: 'blocked-empty-illustrations',
      title: 'Add empty state illustrations',
      listName: 'Backlog',
      due: '2026-12-03T12:00:00.000Z',
      dueComplete: false,
      memberIds: ['member-priya'],
    },
    blockedBy: [NB_DESIGN_TOKENS],
    waitingDays: 2,
  },
  {
    card: {
      id: 'blocked-release-checklist',
      title: 'Publish release readiness checklist',
      listName: 'Ready for QA',
      due: '2026-12-01T12:00:00.000Z',
      dueComplete: false,
      memberIds: ['member-marcus'],
    },
    blockedBy: [NB_COMPLETED_PAST_DUE],
    waitingDays: 1,
  },
  {
    card: {
      id: 'blocked-audit-export',
      title: 'Enable CSV audit log export',
      listName: 'Backlog',
      due: null,
      dueComplete: false,
      memberIds: [],
    },
    blockedBy: [NB_WEBHOOK_PAYLOAD],
    waitingDays: null,
  },
];

function getStubMode() {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  return params.get('stub');
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function queryBlockedCards(params = {}) {
  const mode = getStubMode();

  if (mode === 'slow') {
    await wait(650);
  }

  if (mode === 'error') {
    return {
      items: [],
      summary: { blocked: 0, overdueBlockers: 0, waiting7: 0 },
      now: BLOCKED_STUB_NOW,
      error: 'Stub error: could not load blocked cards.',
    };
  }

  if (mode === 'empty') {
    return queryBlockedCardsSelector([], params, BLOCKED_STUB_NOW);
  }

  return queryBlockedCardsSelector(STUB_BLOCKED_ROWS, params, BLOCKED_STUB_NOW);
}

export async function getBlockedFilterOptions() {
  const mode = getStubMode();

  if (mode === 'error') {
    return {
      lists: [],
      members: [],
      error: 'Stub error: could not load blocked card filter options.',
    };
  }

  if (mode === 'empty') {
    return { lists: [], members: [] };
  }

  return {
    lists: STUB_LISTS,
    members: STUB_MEMBERS,
  };
}
