import assert from 'node:assert/strict';
import { buildNeighborhood, selectDefaultMapCardId } from '../src/selectors/map.js';
import { computeLayout } from '../src/selectors/mapLayout.js';
import { formatDays } from '../src/utils/formatters.js';

const NOW = '2026-11-30T12:00:00.000Z';
const DAY_MS = 24 * 60 * 60 * 1000;
const daysBeforeNow = (d) => new Date(Date.parse(NOW) - d * DAY_MS).toISOString();

// 1. buildNeighborhood: blocker states, dependent link status, stale exclusion, cycle on both sides
{
  const snapshot = {
    cards: [
      { id: 'c-sel', title: 'Selected', listName: 'In Progress', due: null, dueComplete: false },
      { id: 'c-over', title: 'Overdue Blocker', listName: 'In Review', due: daysBeforeNow(9), dueComplete: false },
      { id: 'c-wait', title: 'Waiting Blocker', listName: 'To Do', due: daysBeforeNow(-3), dueComplete: false },
      { id: 'c-done', title: 'Done List Blocker', listName: 'Done', due: daysBeforeNow(20), dueComplete: false },
      { id: 'c-dep', title: 'Downstream Card', listName: 'To Do', due: null, dueComplete: false },
      { id: 'c-cycle', title: 'Cycle Partner', listName: 'In Review', due: null, dueComplete: false },
    ],
  };

  const links = [
    { id: 'l1', blockerId: 'c-over', blockedId: 'c-sel', createdAt: daysBeforeNow(11) },
    { id: 'l2', blockerId: 'c-wait', blockedId: 'c-sel', createdAt: daysBeforeNow(4) },
    { id: 'l3', blockerId: 'c-done', blockedId: 'c-sel', createdAt: daysBeforeNow(15) },
    { id: 'l4', blockerId: 'c-sel', blockedId: 'c-dep', createdAt: daysBeforeNow(2) },
    // Circular links with c-cycle
    { id: 'l5', blockerId: 'c-cycle', blockedId: 'c-sel', createdAt: daysBeforeNow(1) },
    { id: 'l6', blockerId: 'c-sel', blockedId: 'c-cycle', createdAt: daysBeforeNow(1) },
    // Stale links (missing cards)
    { id: 'l-stale-1', blockerId: 'c-missing', blockedId: 'c-sel', createdAt: daysBeforeNow(5) },
    { id: 'l-stale-2', blockerId: 'c-sel', blockedId: 'c-missing-2', createdAt: daysBeforeNow(5) },
  ];

  const result = buildNeighborhood('c-sel', snapshot, links, NOW);

  assert.equal(result.selected.card.id, 'c-sel');
  assert.equal(result.selected.badge, 'blocked');

  // Stale links excluded -> 4 blockers, 2 dependents
  assert.equal(result.blockers.length, 4);
  assert.equal(result.dependents.length, 2);

  // Overdue blocker sorted first with overdueDays = 9
  assert.equal(result.blockers[0].card.id, 'c-over');
  assert.equal(result.blockers[0].status, 'overdue');
  assert.equal(result.blockers[0].overdueDays, 9);

  // Waiting blocker has waitingDays = 4
  const waitingBlocker = result.blockers.find((b) => b.card.id === 'c-wait');
  assert.equal(waitingBlocker.status, 'waiting');
  assert.equal(waitingBlocker.waitingDays, 4);

  // Done-list card treated as resolved blocker even with past due date
  const resolvedBlocker = result.blockers.find((b) => b.card.id === 'c-done');
  assert.equal(resolvedBlocker.status, 'resolved');

  // Cycle card appears on BOTH blockers and dependents
  assert.equal(result.blockers.some((b) => b.card.id === 'c-cycle'), true);
  assert.equal(result.dependents.some((d) => d.card.id === 'c-cycle'), true);

  // Dependent takes status of link where c-sel is the blocker ('waiting')
  assert.equal(result.dependents[0].card.id, 'c-dep');
  assert.equal(result.dependents[0].status, 'waiting');
}

// 2. buildNeighborhood: selected badge 'ready' (all blockers resolved) and 'list' (no blockers),
// plus resolved dependent edge when selected card is complete, and missing selected card
{
  const snapshot = {
    cards: [
      { id: 'c-done-sel', title: 'Done Card', listName: 'Done', due: null, dueComplete: true },
      { id: 'c-blocker-done', title: 'Done Blocker', listName: 'In Review', due: null, dueComplete: true },
      { id: 'c-dep', title: 'Next', listName: 'To Do', due: null, dueComplete: false },
      { id: 'c-isolated', title: 'Isolated', listName: 'Backlog', due: null, dueComplete: false },
    ],
  };
  const links = [
    { id: 'a', blockerId: 'c-blocker-done', blockedId: 'c-done-sel', createdAt: daysBeforeNow(3) },
    { id: 'b', blockerId: 'c-done-sel', blockedId: 'c-dep', createdAt: daysBeforeNow(1) },
  ];

  const readyRes = buildNeighborhood('c-done-sel', snapshot, links, NOW);
  assert.equal(readyRes.selected.badge, 'ready');
  assert.equal(readyRes.dependents[0].status, 'resolved');

  const isolatedRes = buildNeighborhood('c-isolated', snapshot, links, NOW);
  assert.equal(isolatedRes.selected.badge, 'list');
  assert.equal(isolatedRes.blockers.length, 0);
  assert.equal(isolatedRes.dependents.length, 0);

  const missingRes = buildNeighborhood('c-nope', snapshot, links, NOW);
  assert.equal(missingRes.selected, null);

  // Payload card titles are preserved verbatim as plain data strings
  const payloadTitle = '<img src=x onload=alert(1)>';
  const payloadRes = buildNeighborhood(
    'c-xss',
    {
      cards: [{ id: 'c-xss', title: payloadTitle, listName: 'Backlog', due: null, dueComplete: false }],
    },
    [],
    NOW
  );
  assert.equal(payloadRes.selected.card.title, payloadTitle);
}

// 3. computeLayout: positions, bounds, edge counts for 0, 1, 3, and 7 (6 + more) nodes
{
  const opts = { nodeW: 200, nodeH: 60, gapX: 70, gapY: 20 };

  const layout0 = computeLayout({ blockerCount: 0, dependentCount: 0, ...opts });
  assert.equal(layout0.blockers.length, 0);
  assert.equal(layout0.dependents.length, 0);
  assert.equal(layout0.edges.length, 0);
  assert.equal(layout0.bounds.width, 200);
  assert.equal(layout0.bounds.height, 60);

  const layout1 = computeLayout({ blockerCount: 1, dependentCount: 1, ...opts });
  assert.equal(layout1.blockerEdges.length, 1);
  assert.equal(layout1.dependentEdges.length, 1);
  assert.equal(layout1.selected.y, layout1.blockers[0].y);
  assert.equal(layout1.selected.y, layout1.dependents[0].y);
  assert.equal(layout1.bounds.width, 3 * 200 + 2 * 70);
  assert.equal(layout1.bounds.height, 60);
  assert.equal(layout1.blockerEdges[0].d.startsWith('M '), true);
  assert.equal(layout1.blockerEdges[0].d.includes(' C '), true);

  const layout3 = computeLayout({ blockerCount: 2, dependentCount: 3, ...opts });
  assert.equal(layout3.blockers.length, 2);
  assert.equal(layout3.dependents.length, 3);
  assert.equal(layout3.edges.length, 5);
  // Selected node is vertically centered with middle dependent (index 1)
  assert.equal(layout3.selected.y, layout3.dependents[1].y);
  assert.equal(layout3.bounds.height, 3 * 60 + 2 * 20);

  const layoutMany = computeLayout({ blockerCount: 7, dependentCount: 8, ...opts });
  assert.equal(layoutMany.blockers.length, 7);
  assert.equal(layoutMany.dependents.length, 8);
  assert.equal(layoutMany.edges.length, 15);
  assert.equal(layoutMany.bounds.height, 8 * 60 + 7 * 20);
}

// 4. selectDefaultMapCardId: most unresolved links, oldest tie-breaker, null on empty
{
  assert.equal(selectDefaultMapCardId({ cards: [] }, [], NOW), null);

  const snapshot = {
    cards: [
      { id: 'c1', title: 'Card 1', listName: 'In Progress', dueComplete: false },
      { id: 'c2', title: 'Card 2', listName: 'In Progress', dueComplete: false },
      { id: 'c3', title: 'Card 3', listName: 'Done', dueComplete: true },
      { id: 't1', title: 'Target 1', listName: 'To Do', dueComplete: false },
      { id: 't2', title: 'Target 2', listName: 'To Do', dueComplete: false },
      { id: 't3', title: 'Target 3', listName: 'To Do', dueComplete: false },
    ],
  };

  // c1 blocks 2 (oldest 3 days), c2 blocks 2 (oldest 8 days), c3 blocks 3 (but is resolved!)
  const links = [
    { blockerId: 'c1', blockedId: 't1', createdAt: daysBeforeNow(3) },
    { blockerId: 'c1', blockedId: 't2', createdAt: daysBeforeNow(1) },
    { blockerId: 'c2', blockedId: 't2', createdAt: daysBeforeNow(8) },
    { blockerId: 'c2', blockedId: 't3', createdAt: daysBeforeNow(2) },
    { blockerId: 'c3', blockedId: 't1', createdAt: daysBeforeNow(10) },
    { blockerId: 'c3', blockedId: 't2', createdAt: daysBeforeNow(10) },
    { blockerId: 'c3', blockedId: 't3', createdAt: daysBeforeNow(10) },
  ];

  // Tie between c1 and c2 (2 unresolved each) broken by oldest waiting -> c2 (8 days)
  assert.equal(selectDefaultMapCardId(snapshot, links, NOW), 'c2');

  // If c1 gets a 3rd unresolved link, c1 wins outright
  links.push({ blockerId: 'c1', blockedId: 't3', createdAt: daysBeforeNow(1) });
  assert.equal(selectDefaultMapCardId(snapshot, links, NOW), 'c1');
}

// 5. formatDays helper
assert.equal(formatDays(0), 'today');
assert.equal(formatDays(0, { capitalize: true }), 'Today');
assert.equal(formatDays(1), '1 day');
assert.equal(formatDays(1, { capitalize: true }), '1 day');
assert.equal(formatDays(9), '9 days');
assert.equal(formatDays(9, { capitalize: true }), '9 days');

// 6. 4 blockers + 0 dependents bounds exclude empty dependent column
{
  const layout4x0 = computeLayout({
    blockerCount: 4,
    dependentCount: 0,
    nodeW: 200,
    nodeH: 56,
    gapX: 68,
    gapY: 12,
  });
  assert.equal(layout4x0.bounds.width, 200 + 68 + 200);
  assert.equal(layout4x0.bounds.height, 4 * 56 + 3 * 12);
}

process.stdout.write('MAP_SELECTORS_AND_LAYOUT_TESTS_PASSED\n');
