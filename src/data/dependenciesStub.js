import { queryDependenciesSelector } from '../selectors/dependencies.js';

// TODO: Unify Overview and Dependencies stub datasets later.
// TODO: Scope is the current board only, so reads can use t.cards()/REST client-side; link storage will need our own database.
// TODO: Real trelloSource.js will need link storage in our own database.
// TODO: Status derivation is undefined and must be defined with the backend.
// TODO: Trello caps cards-on-board calls at 1000 so handle truncation.
// TODO: Real pagination may move server-side.

const STUB_LISTS = [
  { id: 'In Progress', name: 'In Progress' },
  { id: 'In Review', name: 'In Review' },
  { id: 'Backlog', name: 'Backlog' },
  { id: 'Ready for QA', name: 'Ready for QA' },
  { id: 'Done', name: 'Done' },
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
      title: 'Implement multi-region webhook retry queue with exponential backoff and dead-letter alerts',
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

function getStubMode() {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  return params.get('stub');
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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
