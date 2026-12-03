import { ADD_DEPENDENCY_ERRORS } from '../config/addDependency.js';
import { LINK_CAPACITY } from '../config/trelloData.js';
import { queryDependenciesSelector } from '../selectors/dependencies.js';
import { toLink, validateDependencyLink } from '../selectors/dependencyLinks.js';

// TODO: Unify Overview, Dependencies, and Blocked Cards stub datasets later.
// TODO: Scope is the current board only, so reads can use t.cards()/REST client-side;
// searchCards will use t.cards() or REST client-side for the current board (cap 1000, handle truncation).
// TODO: createDependency and the link store need our own database (card storage caps at 4096 characters, do not use it for links).
// TODO: The backend must repeat validateDependency server-side and dedupe on requestId.
// TODO: Status of a newly created row is undefined and must be defined with the backend.
// TODO: Real pagination may move server-side.

const STUB_LISTS = [
  { id: 'In Progress', name: 'In Progress' },
  { id: 'In Review', name: 'In Review' },
  { id: 'To Do', name: 'To Do' },
  { id: 'Backlog', name: 'Backlog' },
  { id: 'Ready for QA', name: 'Ready for QA' },
  { id: 'Done', name: 'Done' },
];

const STUB_CARDS = [
  // Cards referenced in STUB_DEPENDENCIES
  { id: 'card-onboarding', title: 'Build onboarding flow', listName: 'In Progress' },
  { id: 'card-api-design', title: 'Finalize API design', listName: 'In Review' },
  { id: 'card-analytics', title: 'Set up analytics', listName: 'In Progress' },
  { id: 'card-payment-sdk', title: 'Integrate payment SDK', listName: 'In Progress' },
  { id: 'card-qa-regression', title: 'QA regression testing', listName: 'To Do' },
  { id: 'card-checkout-design', title: 'Approve checkout design', listName: 'In Review' },
  { id: 'card-ui-design', title: 'Finalize UI design', listName: 'In Review' },
  {
    id: 'card-webhook-retry',
    title:
      'Implement multi-region webhook retry queue with exponential backoff and dead-letter alerts',
    listName: 'Backlog',
  },
  { id: 'card-queue-infra', title: 'Provision message broker cluster', listName: 'Backlog' },
  { id: 'card-html-escape-test', title: '<b>Test</b> card', listName: 'Ready for QA' },
  { id: 'card-release-notes', title: 'Publish v2 release notes', listName: 'Ready for QA' },
  { id: 'card-design-tokens', title: 'Audit dark mode contrast tokens', listName: 'Done' },
  { id: 'card-settings-page', title: 'Ship settings preferences panel', listName: 'Done' },
  { id: 'card-sso-callback', title: 'Verify OAuth callback allowlist', listName: 'In Review' },
  { id: 'card-sec-review', title: 'Complete security review', listName: 'In Review' },
  { id: 'card-billing-portal', title: 'Migrate invoice export worker', listName: 'Ready for QA' },
  { id: 'card-finance-uat', title: 'Finance team UAT sign-off', listName: 'Ready for QA' },
  { id: 'card-empty-states', title: 'Design empty state illustrations', listName: 'Backlog' },
  { id: 'card-brand-kit', title: 'Finalize icon grid specs', listName: 'Backlog' },
  { id: 'card-mobile-nav', title: 'Refine responsive modal drawer', listName: 'Done' },
  { id: 'card-accessibility', title: 'Run keyboard focus audit', listName: 'Done' },

  // Additional current-board cards for search & new link demos (~31 total)
  { id: 'card-rate-limiter', title: 'Configure edge rate limiter rules', listName: 'To Do' },
  { id: 'card-audit-export', title: 'Enable CSV audit log export', listName: 'Backlog' },
  { id: 'card-email-templates', title: 'Localize transactional email templates', listName: 'To Do' },
  { id: 'card-cache-warming', title: 'Add Redis cache warming job', listName: 'In Progress' },
  { id: 'card-billing-alerts', title: 'Set up Stripe webhook failure alerts', listName: 'To Do' },
  { id: 'card-dark-charts', title: 'Polish high-contrast chart tooltips', listName: 'In Review' },
  { id: 'card-session-timeout', title: 'Handle idle session expiration banner', listName: 'Backlog' },
  { id: 'card-db-indexes', title: 'Review composite query indexes', listName: 'In Progress' },
  { id: 'card-onboarding-tour', title: 'Draft first-run checklist copy', listName: 'To Do' },
  { id: 'card-load-testing', title: 'Run k6 peak load simulation', listName: 'Ready for QA' },
];

const STUB_DEPENDENCIES = [
  {
    id: 'dep-1',
    card: {
      id: 'card-onboarding',
      title: 'Build onboarding flow',
      listName: 'In Progress',
    },
    type: 'depends_on',
    related: { id: 'card-api-design', title: 'Finalize API design' },
    status: 'blocked',
    waitingDays: 9,
  },
  {
    id: 'dep-2',
    card: {
      id: 'card-onboarding',
      title: 'Build onboarding flow',
      listName: 'In Progress',
    },
    type: 'depends_on',
    related: { id: 'card-analytics', title: 'Set up analytics' },
    status: 'blocked',
    waitingDays: 4,
  },
  {
    id: 'dep-3',
    card: {
      id: 'card-api-design',
      title: 'Finalize API design',
      listName: 'In Review',
    },
    type: 'blocks',
    related: { id: 'card-payment-sdk', title: 'Integrate payment SDK' },
    status: 'in_progress',
    waitingDays: null,
  },
  {
    id: 'dep-4',
    card: {
      id: 'card-analytics',
      title: 'Set up analytics',
      listName: 'In Progress',
    },
    type: 'blocks',
    related: { id: 'card-qa-regression', title: 'QA regression testing' },
    status: 'in_progress',
    waitingDays: null,
  },
  {
    id: 'dep-5',
    card: {
      id: 'card-checkout-design',
      title: 'Approve checkout design',
      listName: 'In Review',
    },
    type: 'depends_on',
    related: { id: 'card-ui-design', title: 'Finalize UI design' },
    status: 'waiting',
    waitingDays: 5,
  },
  {
    id: 'dep-6',
    card: {
      id: 'card-webhook-retry',
      title:
        'Implement multi-region webhook retry queue with exponential backoff and dead-letter alerts',
      listName: 'Backlog',
    },
    type: 'depends_on',
    related: { id: 'card-queue-infra', title: 'Provision message broker cluster' },
    status: 'blocked',
    waitingDays: 1,
  },
  {
    id: 'dep-7',
    card: {
      id: 'card-html-escape-test',
      title: '<b>Test</b> card',
      listName: 'Ready for QA',
    },
    type: 'blocks',
    related: { id: 'card-release-notes', title: 'Publish v2 release notes' },
    status: 'waiting',
    waitingDays: 3,
  },
  {
    id: 'dep-8',
    card: {
      id: 'card-design-tokens',
      title: 'Audit dark mode contrast tokens',
      listName: 'Done',
    },
    type: 'blocks',
    related: { id: 'card-settings-page', title: 'Ship settings preferences panel' },
    status: 'resolved',
    waitingDays: null,
  },
  {
    id: 'dep-9',
    card: {
      id: 'card-sso-callback',
      title: 'Verify OAuth callback allowlist',
      listName: 'In Review',
    },
    type: 'depends_on',
    related: { id: 'card-sec-review', title: 'Complete security review' },
    status: 'waiting',
    waitingDays: 7,
  },
  {
    id: 'dep-10',
    card: {
      id: 'card-billing-portal',
      title: 'Migrate invoice export worker',
      listName: 'Ready for QA',
    },
    type: 'blocks',
    related: { id: 'card-finance-uat', title: 'Finance team UAT sign-off' },
    status: 'in_progress',
    waitingDays: null,
  },
  {
    id: 'dep-11',
    card: {
      id: 'card-empty-states',
      title: 'Design empty state illustrations',
      listName: 'Backlog',
    },
    type: 'depends_on',
    related: { id: 'card-brand-kit', title: 'Finalize icon grid specs' },
    status: 'blocked',
    waitingDays: 12,
  },
  {
    id: 'dep-12',
    card: {
      id: 'card-mobile-nav',
      title: 'Refine responsive modal drawer',
      listName: 'Done',
    },
    type: 'blocks',
    related: { id: 'card-accessibility', title: 'Run keyboard focus audit' },
    status: 'resolved',
    waitingDays: null,
  },
];

const createdByRequestId = new Map();
let createFailedOnce = false;
let nextDepCounter = STUB_DEPENDENCIES.length + 1;

function getStubMode() {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  return params.get('stub');
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getNormalizedLinks() {
  return STUB_DEPENDENCIES.map((row) =>
    toLink(row.card.id, row.related.id, row.type)
  );
}

export async function queryDependencies(params = {}) {
  const mode = getStubMode();

  if (mode === 'slow') {
    await wait(650);
  }

  if (mode === 'error') {
    return {
      items: [],
      total: 0,
      page: params.page ?? 1,
      pageSize: params.pageSize ?? 5,
      error: 'Stub error: could not load dependencies.',
    };
  }

  if (mode === 'empty') {
    return queryDependenciesSelector([], params);
  }

  return queryDependenciesSelector(STUB_DEPENDENCIES, params);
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

  return {
    lists: STUB_LISTS,
  };
}

export async function searchCards({ query = '', limit = 50, excludeId = null } = {}) {
  const mode = getStubMode();

  if (mode === 'slow') {
    await wait(450);
  }

  if (mode === 'searchError') {
    return { error: ADD_DEPENDENCY_ERRORS.searchFailed };
  }

  const normalizedQuery = query.trim().toLowerCase();
  const filtered = STUB_CARDS.filter((card) => {
    if (excludeId && card.id === excludeId) return false;
    if (normalizedQuery && !card.title.toLowerCase().includes(normalizedQuery)) {
      return false;
    }
    return true;
  });

  return filtered.slice(0, Math.max(1, limit));
}

export async function validateDependency({ primaryId, relatedId, relationType }) {
  const mode = getStubMode();

  if (mode === 'slow') {
    await wait(350);
  }

  return validateDependencyLink(
    getNormalizedLinks(),
    { primaryId, relatedId, relationType },
    ADD_DEPENDENCY_ERRORS
  );
}

export async function createDependency({ primaryId, relatedId, relationType, requestId }) {
  const mode = getStubMode();

  if (mode === 'slow') {
    await wait(500);
  }

  if (mode === 'error' && !createFailedOnce) {
    createFailedOnce = true;
    const err = new Error(ADD_DEPENDENCY_ERRORS.createFailed);
    err.code = 'create_failed';
    throw err;
  }

  if (requestId && createdByRequestId.has(requestId)) {
    return { ok: true, id: createdByRequestId.get(requestId) };
  }

  const validation = validateDependencyLink(
    getNormalizedLinks(),
    { primaryId, relatedId, relationType },
    ADD_DEPENDENCY_ERRORS
  );
  if (!validation.ok) {
    const err = new Error(validation.message);
    err.code = validation.code;
    throw err;
  }

  const primaryCard = STUB_CARDS.find((c) => c.id === primaryId);
  const relatedCard = STUB_CARDS.find((c) => c.id === relatedId);
  if (!primaryCard || !relatedCard) {
    const err = new Error(ADD_DEPENDENCY_ERRORS.createFailed);
    err.code = 'card_not_found';
    throw err;
  }

  const id = `dep-${nextDepCounter}`;
  nextDepCounter += 1;

  // TODO: Status of a newly created row is undefined and must be defined with the backend.
  STUB_DEPENDENCIES.push({
    id,
    card: {
      id: primaryCard.id,
      title: primaryCard.title,
      listName: primaryCard.listName,
    },
    type: relationType,
    related: {
      id: relatedCard.id,
      title: relatedCard.title,
    },
    status: relationType === 'depends_on' ? 'blocked' : 'in_progress',
    waitingDays: null,
  });

  if (requestId) {
    createdByRequestId.set(requestId, id);
  }

  return { ok: true, id };
}

export async function getUsage() {
  const count = STUB_DEPENDENCIES.length;
  const capacity = LINK_CAPACITY;
  return {
    count,
    capacity,
    ratio: capacity > 0 ? count / capacity : 0,
  };
}
