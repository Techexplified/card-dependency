export const BLOCKED_TILE_IDS = ['blocked', 'overdue', 'waiting'];

export const BLOCKED_SEARCH_DEBOUNCE_MS = 250;

export const BLOCKED_WAITING_OPTIONS = [
  { id: '3', label: '3+ days', minDays: 3 },
  { id: '7', label: '7+ days', minDays: 7 },
  { id: '14', label: '14+ days', minDays: 14 },
];

export const BLOCKED_FILTERS = [
  { id: 'waitingMin', label: 'Waiting Time', options: BLOCKED_WAITING_OPTIONS },
  { id: 'listId', label: 'List', source: 'lists' },
  { id: 'assigneeId', label: 'Assignee', source: 'members' },
];

export const BLOCKED_COLUMNS = [
  { id: 'select', label: '', kind: 'select', width: '34px' },
  { id: 'card', label: 'Card', kind: 'card', sortable: true, sortKey: 'card' },
  {
    id: 'blockedBy',
    label: 'Blocked by',
    kind: 'blockedBy',
    sortable: true,
    sortKey: 'blockedBy',
    width: '104px',
  },
  {
    id: 'waitingFor',
    label: 'Waiting for',
    kind: 'waitingFor',
    sortable: true,
    sortKey: 'waitingDays',
    width: '104px',
  },
  { id: 'due', label: 'Due date', kind: 'due', sortable: true, sortKey: 'due', width: '124px' },
  { id: 'action', label: '', srLabel: 'Open card', kind: 'action', sortable: false, width: '30px' },
];

export const BLOCKED_WAITING_THRESHOLDS = {
  dangerMinDays: 7,
  warningMinDays: 4,
};

export const BLOCKED_WAITING_TONES = {
  danger: 'waiting-chip-danger',
  warning: 'waiting-chip-warning',
  neutral: 'waiting-chip-neutral',
};

export const BLOCKED_COPY = {
  title: 'Blocked Cards – Action Center',
  subtitle: 'Cards that are waiting on other work so you can unblock them faster.',
  metricsAriaLabel: 'Blocked card summary metrics',
  searchPlaceholder: 'Search cards...',
  searchAriaLabel: 'Search blocked cards',
  allOptionLabel: 'All',
  selectAllLabel: 'Select all visible blocked cards',
  selectRowPrefix: 'Select',
  openCardPrefix: 'Open card',
  overdueChipLabel: 'Overdue',
  selectedSuffix: 'selected',
  changeDependencyLabel: 'Change dependency',
  menuComingSoonLabel: 'Coming soon',
  clearFiltersLabel: 'Clear filters',
  retryLabel: 'Retry',
  emptyTitle: 'No blocked cards',
  emptyDescription: 'All dependency cards on this board are unblocked and ready to move forward.',
  filteredEmptyTitle: 'No matching blocked cards',
  filteredEmptyDescription: 'Try adjusting your search or filter selections.',
  errorTitle: 'Unable to load blocked cards',
  errorFallback: 'Something went wrong while loading blocked cards.',
  loadingAnnouncement: 'Loading blocked cards…',
  emptyAnnouncement: 'No blocked cards.',
  filteredEmptyAnnouncement: 'No blocked cards match the current filters.',
  errorAnnouncement: 'Failed to load blocked cards.',
};
