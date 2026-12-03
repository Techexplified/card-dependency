export const FIT_MIN_SCALE = 0.75;

export const MAP_LAYOUT_CONFIG = {
  nodeWidth: 200,
  nodeHeight: 56,
  gapX: 68,
  gapY: 12,
  sideCap: 6,
  fitPadding: 18,
  maxAutoFitScale: 1,
};

export const MAP_ZOOM_CONFIG = {
  min: 0.5,
  max: 2.0,
  fitMinScale: FIT_MIN_SCALE,
  step: 0.1,
  defaultScale: 1.0,
  keyboardPanStep: 40,
};

export const MAP_VIEW_MODES = [
  { id: 'map', label: 'Map View', icon: 'map' },
  { id: 'list', label: 'List View', icon: 'list' },
];

export const MAP_STATUS_OPTIONS = [
  { id: 'overdue', label: 'Overdue' },
  { id: 'waiting', label: 'Waiting' },
  { id: 'resolved', label: 'Resolved' },
];

export const MAP_FILTERS = [
  { id: 'listId', label: 'List', source: 'lists' },
  { id: 'status', label: 'Status', options: MAP_STATUS_OPTIONS },
];

/**
 * Node and badge colors tuned for >= 4.5:1 text contrast on dark navy surfaces.
 */
export const MAP_NODE_TONES = {
  overdue: {
    border: '#ef5b6c',
    surface: 'rgba(239, 91, 108, 0.1)',
    glow: 'rgba(239, 91, 108, 0.22)',
    pillBg: 'rgba(185, 28, 48, 0.42)',
    pillBorder: 'rgba(239, 91, 108, 0.48)',
    pillText: '#fecdd3',
  },
  waiting: {
    border: '#f2b824',
    surface: 'rgba(242, 184, 36, 0.09)',
    glow: 'rgba(242, 184, 36, 0.2)',
    pillBg: 'rgba(161, 98, 7, 0.44)',
    pillBorder: 'rgba(234, 179, 8, 0.48)',
    pillText: '#fde68a',
  },
  resolved: {
    border: '#2ad37b',
    surface: 'rgba(42, 211, 123, 0.09)',
    glow: 'rgba(42, 211, 123, 0.2)',
    pillBg: 'rgba(21, 128, 61, 0.4)',
    pillBorder: 'rgba(42, 211, 123, 0.48)',
    pillText: '#bbf7d0',
  },
  selected: {
    border: '#8b5cf6',
    surface: 'rgba(107, 62, 244, 0.16)',
    glow: 'rgba(139, 92, 246, 0.34)',
    pillBg: 'rgba(148, 163, 184, 0.16)',
    pillBorder: 'rgba(148, 163, 184, 0.3)',
    pillText: '#e2e8f0',
  },
  dependent: {
    border: '#4c8df6',
    surface: 'rgba(76, 141, 246, 0.09)',
    glow: 'rgba(76, 141, 246, 0.2)',
    pillBg: 'rgba(148, 163, 184, 0.16)',
    pillBorder: 'rgba(148, 163, 184, 0.3)',
    pillText: '#e2e8f0',
  },
};

export const MAP_EDGE_COLORS = {
  unresolved: '#9d7bf9',
  resolved: '#7b88a8',
};

export const MAP_LEGEND_ITEMS = [
  { kind: 'swatch', tone: 'overdue', label: 'Overdue blocker' },
  { kind: 'swatch', tone: 'waiting', label: 'Waiting blocker' },
  { kind: 'swatch', tone: 'resolved', label: 'Resolved blocker' },
  { kind: 'swatch', tone: 'selected', label: 'Selected card' },
  { kind: 'swatch', tone: 'dependent', label: 'Dependent card' },
  { kind: 'arrow', style: 'solid', label: 'Unresolved dependency' },
  { kind: 'arrow', style: 'dashed', label: 'Resolved dependency' },
];

export const MAP_COPY = {
  title: 'Dependency Map',
  subtitle:
    'Visualize how your cards are connected, including blockers and downstream impact.',
  viewSwitchAriaLabel: 'Dependency view mode',
  backLabel: 'Back to previous card',
  cardPickerPlaceholder: 'Select a card',
  cardPickerAriaLabel: 'Select a card',
  allOptionLabel: 'All',
  fitLabel: 'Fit to screen',
  zoomOutLabel: 'Zoom out',
  zoomInLabel: 'Zoom in',
  legendPrefix: 'Legend:',
  canvasAriaLabel: 'Dependency graph canvas',
  canvasHint:
    'Use arrow keys to pan, plus and minus keys to zoom, and 0 to fit the map to screen.',
  openCardPrefix: 'Open card',
  openCardSuffix: 'in Trello',
  circularWarningTooltip: 'Circular dependency',
  badges: {
    blocked: 'Blocked',
    ready: 'Ready to start',
    resolved: 'Resolved',
    overdueChip: 'Overdue',
    waitingChip: 'Waiting',
    overdueTemplate: 'Overdue ({days})',
    waitingTemplate: 'Waiting ({days})',
  },
  expandMoreTemplate: '+{count} more',
  expandSideAriaTemplate: 'Show {count} more {side}',
  emptyBoardTitle: 'No dependencies yet',
  emptyBoardDescription:
    'This board does not have any card dependency links yet. Links you create will show up here.',
  addButtonLabel: 'Add Dependency',
  noCardLinksMessage: 'This card has no dependencies',
  errorTitle: 'Unable to load dependency map',
  errorFallback: 'Something went wrong while loading the dependency map.',
  retryLabel: 'Retry',
  loadingAnnouncement: 'Loading dependency map…',
  emptyBoardAnnouncement: 'No card dependencies found on this board.',
  errorAnnouncement: 'Failed to load dependency map.',
  listView: {
    blockedByHeading: 'Blocked by',
    blocksHeading: 'Blocks',
    shownTemplate: '{shown} of {total} shown',
    emptyBlockedBy: 'No blocking cards.',
    emptyBlocks: 'No dependent cards.',
    filteredEmpty: 'No matching cards for current filters.',
  },
};
