const DAY_MS = 24 * 60 * 60 * 1000;
const STUB_NOW = '2026-11-30T12:00:00.000Z';

function daysBeforeNow(days) {
  return new Date(Date.parse(STUB_NOW) - days * DAY_MS).toISOString();
}

function buildStubDataset() {
  const cards = [
    // Active needs-attention blockers (3)
    {
      id: 'blocker-api-docs',
      title: 'Finalize API documentation',
      due: '2026-11-20T12:00:00.000Z',
      dueComplete: false,
    },
    {
      id: 'blocker-checkout-design',
      title: 'Approve checkout design',
      due: '2026-12-06T12:00:00.000Z',
      dueComplete: false,
    },
    {
      id: 'blocker-rc-build',
      title: 'Release candidate build',
      due: null,
      dueComplete: false,
    },

    // Recent non-overdue active blockers (2) for the remaining 6 blocked cards
    {
      id: 'blocker-auth-audit',
      title: 'Complete auth token audit',
      due: '2026-12-08T12:00:00.000Z',
      dueComplete: false,
    },
    {
      id: 'blocker-db-backup',
      title: 'Verify staging snapshot',
      due: null,
      dueComplete: false,
    },

    // Additional overdue blockers (3) whose downstream cards are already completed,
    // contributing to the 4 overdue blockers count without appearing as active attention rows.
    {
      id: 'blocker-overdue-1',
      title: 'Archive legacy webhook specs',
      due: '2026-11-18T12:00:00.000Z',
      dueComplete: false,
    },
    {
      id: 'blocker-overdue-2',
      title: 'Confirm Q4 vendor SLA',
      due: '2026-11-19T12:00:00.000Z',
      dueComplete: false,
    },
    {
      id: 'blocker-overdue-3',
      title: 'Sign off compliance checklist',
      due: '2026-11-22T12:00:00.000Z',
      dueComplete: false,
    },

    // Completed blockers (2) unblocking the 8 ready-to-start cards
    {
      id: 'blocker-done-1',
      title: 'Provision CI runners',
      due: '2026-11-15T12:00:00.000Z',
      dueComplete: true,
    },
    {
      id: 'blocker-done-2',
      title: 'Publish design tokens v2',
      due: null,
      dueComplete: true,
    },

    // 12 blocked cards (incomplete)
    ...Array.from({ length: 12 }, (_, index) => ({
      id: `blocked-${index + 1}`,
      title: `Blocked work item ${index + 1}`,
      due: null,
      dueComplete: false,
    })),

    // 8 ready-to-start cards (incomplete, all dependencies complete)
    ...Array.from({ length: 8 }, (_, index) => ({
      id: `ready-${index + 1}`,
      title: `Ready work item ${index + 1}`,
      due: null,
      dueComplete: false,
    })),

    // 3 already-completed downstream cards for the 3 non-active overdue blockers
    ...Array.from({ length: 3 }, (_, index) => ({
      id: `done-downstream-${index + 1}`,
      title: `Completed downstream item ${index + 1}`,
      due: '2026-11-21T12:00:00.000Z',
      dueComplete: true,
    })),
  ];

  const links = [
    // Finalize API documentation: blocks 3 cards (2 waiting 8 days, 1 waiting 3 days)
    { blockerId: 'blocker-api-docs', blockedId: 'blocked-1', createdAt: daysBeforeNow(8) },
    { blockerId: 'blocker-api-docs', blockedId: 'blocked-2', createdAt: daysBeforeNow(8) },
    { blockerId: 'blocker-api-docs', blockedId: 'blocked-3', createdAt: daysBeforeNow(3) },

    // Approve checkout design: blocks 2 cards (waiting 9 days)
    { blockerId: 'blocker-checkout-design', blockedId: 'blocked-4', createdAt: daysBeforeNow(9) },
    { blockerId: 'blocker-checkout-design', blockedId: 'blocked-5', createdAt: daysBeforeNow(9) },

    // Release candidate build: blocks 1 card (waiting 7 days)
    { blockerId: 'blocker-rc-build', blockedId: 'blocked-6', createdAt: daysBeforeNow(7) },

    // Recent blockers: remaining 6 blocked cards (waiting 2 days -> < 7 days threshold)
    { blockerId: 'blocker-auth-audit', blockedId: 'blocked-7', createdAt: daysBeforeNow(2) },
    { blockerId: 'blocker-auth-audit', blockedId: 'blocked-8', createdAt: daysBeforeNow(2) },
    { blockerId: 'blocker-auth-audit', blockedId: 'blocked-9', createdAt: daysBeforeNow(2) },
    { blockerId: 'blocker-db-backup', blockedId: 'blocked-10', createdAt: daysBeforeNow(2) },
    { blockerId: 'blocker-db-backup', blockedId: 'blocked-11', createdAt: daysBeforeNow(2) },
    { blockerId: 'blocker-db-backup', blockedId: 'blocked-12', createdAt: daysBeforeNow(2) },

    // 8 ready-to-start cards (all blockers dueComplete: true)
    ...Array.from({ length: 4 }, (_, index) => ({
      blockerId: 'blocker-done-1',
      blockedId: `ready-${index + 1}`,
      createdAt: daysBeforeNow(10),
    })),
    ...Array.from({ length: 4 }, (_, index) => ({
      blockerId: 'blocker-done-2',
      blockedId: `ready-${index + 5}`,
      createdAt: daysBeforeNow(6),
    })),

    // 3 overdue blockers linked to already-completed downstream cards
    { blockerId: 'blocker-overdue-1', blockedId: 'done-downstream-1', createdAt: daysBeforeNow(4) },
    { blockerId: 'blocker-overdue-2', blockedId: 'done-downstream-2', createdAt: daysBeforeNow(4) },
    { blockerId: 'blocker-overdue-3', blockedId: 'done-downstream-3', createdAt: daysBeforeNow(4) },
  ];

  return {
    now: STUB_NOW,
    cards,
    links,
  };
}

function getDevStubMode() {
  if (typeof window === 'undefined') return null;
  const isLocalDev =
    import.meta.env?.DEV ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1';
  if (!isLocalDev) return null;

  const params = new URLSearchParams(window.location.search);
  return params.get('stub');
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function loadBoardDependencies() {
  const mode = getDevStubMode();

  if (mode === 'slow') {
    await wait(900);
  }

  if (mode === 'error') {
    throw new Error('Stub error: could not fetch board dependency data.');
  }

  if (mode === 'empty') {
    return {
      now: STUB_NOW,
      cards: [],
      links: [],
    };
  }

  return buildStubDataset();
}

export function openCard(cardId) {
  // TODO: t.showCard(id), verify whether it closes the modal
  console.debug('[stubSource] openCard:', cardId);
}
