const buildTimeAppKey =
  typeof __TRELLO_APP_KEY__ !== 'undefined' ? __TRELLO_APP_KEY__ : '';

export const TRELLO_CONFIG = {
  appKey: buildTimeAppKey || 'TRELLO_APP_KEY_PLACEHOLDER',
  appName: 'Card Dependencies V2',
  appAuthor: 'Card Dependencies Team',
};

export const MODAL_FULLSCREEN = true;
export const MODAL_COMPACT_BREAKPOINT = 900;

export const BOARD_BUTTON_CONFIG = {
  label: 'Dependencies',
  modalUrl: './modal.html',
  modalHeight: 600,
  modalFullscreen: MODAL_FULLSCREEN,
  icon: {
    dark: './icon-light.svg',
    light: './icon-dark.svg',
  },
};

export const HEADER_CONFIG = {
  title: 'Card Dependency',
};

// TODO: remove or implement when scope is decided
export const SCOPE_OPTIONS = [
  { id: 'this-board', label: 'This Board' },
];

export const OVERVIEW_COPY = {
  title: 'Dependency Health',
  subtitle: "A quick view of your board's dependency status.",
  scopeLabel: 'Dependency scope',
  needsAttentionPrefix: 'Needs attention',
  viewAllLabel: 'View all',
  placeholderMessage: 'Coming soon',
  loadingAnnouncement: 'Loading dependency health overview…',
  readyAnnouncement: 'Dependency health overview loaded.',
  emptyAnnouncement: 'No card dependencies found on this board.',
  errorAnnouncement: 'Failed to load card dependencies.',
  emptyTitle: 'No dependencies yet',
  emptyDescription:
    'This board does not have any card dependency links yet. Links you create will show up here.',
  errorTitle: 'Unable to load dependencies',
  errorFallback: 'Something went wrong while loading dependency data.',
  retryLabel: 'Retry',
  overdueBadge: '(Overdue)',
  dueDatePrefix: 'Due date:',
  blockingPrefix: 'Blocking',
  waitingPrefix: 'Waiting',
};
