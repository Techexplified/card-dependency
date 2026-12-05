export const DEPENDENCY_PAGE_SIZE = 5;

export const SEARCH_DEBOUNCE_MS = 250;

export const DEPENDENCY_TYPE_LABELS = {
  depends_on: { label: 'Depends on', tone: 'purple' },
  blocks: { label: 'Blocks', tone: 'blue' },
};

export const DEPENDENCY_STATUS_MAP = {
  blocked: { label: 'Blocked', icon: 'alertTriangle', tone: 'danger' },
  in_progress: { label: 'In Progress', icon: null, tone: 'info' },
  waiting: { label: 'Waiting', icon: 'clock', tone: 'warning' },
  resolved: { label: 'Resolved', icon: 'checkCircle', tone: 'success' },
};

export const DEPENDENCY_FILTERS = [
  { id: 'listId', label: 'List', source: 'lists' },
  {
    id: 'type',
    label: 'Type',
    options: [
      { id: 'depends_on', label: 'Depends on' },
      { id: 'blocks', label: 'Blocks' },
    ],
  },
  {
    id: 'status',
    label: 'Status',
    options: [
      { id: 'blocked', label: 'Blocked' },
      { id: 'in_progress', label: 'In Progress' },
      { id: 'waiting', label: 'Waiting' },
    ],
  },
];

export const DEPENDENCY_COLUMNS = [
  { id: 'select', label: '', kind: 'select', width: '34px' },
  { id: 'card', label: 'Card', kind: 'card', sortable: true, sortKey: 'card' },
  { id: 'type', label: 'Dependency Type', kind: 'type', sortable: false, width: '102px' },
  { id: 'arrow', label: '', srLabel: 'Direction', kind: 'arrow', sortable: false, width: '20px' },
  { id: 'related', label: 'Related Card', kind: 'related', sortable: true, sortKey: 'related' },
  { id: 'status', label: 'Status', kind: 'status', sortable: false, width: '102px' },
  {
    id: 'waitingFor',
    label: 'Waiting For',
    kind: 'waitingFor',
    sortable: true,
    sortKey: 'waitingDays',
    width: '100px',
  },
  { id: 'action', label: '', srLabel: 'Open card', kind: 'action', sortable: false, width: '30px' },
];

export const DEPENDENCIES_COPY = {
  title: 'Dependencies',
  subtitle: 'All dependency relationships on this board.',
  addButtonLabel: 'Add Dependency',
  dialogTitle: 'Add Dependency',
  dialogMessage: 'Coming soon',
  dialogCloseLabel: 'Close',
  searchPlaceholder: 'Search cards...',
  searchAriaLabel: 'Search cards',
  allOptionLabel: 'All',
  selectAllLabel: 'Select all dependencies on this page',
  selectRowPrefix: 'Select',
  openCardPrefix: 'Open card',
  clearFiltersLabel: 'Clear filters',
  retryLabel: 'Retry',
  emptyTitle: 'No dependencies found',
  emptyDescription: 'There are no card dependency relationships on this board yet.',
  filteredEmptyTitle: 'No matching dependencies',
  filteredEmptyDescription: 'Try adjusting your search or filter selections.',
  errorTitle: 'Unable to load dependencies',
  errorFallback: 'Something went wrong while loading dependencies.',
  loadingAnnouncement: 'Loading dependencies…',
  emptyAnnouncement: 'No dependencies found.',
  filteredEmptyAnnouncement: 'No dependencies match the current filters.',
  errorAnnouncement: 'Failed to load dependencies.',
  previousPageLabel: 'Previous page',
  nextPageLabel: 'Next page',
  paginationLabel: 'Pagination',
};
