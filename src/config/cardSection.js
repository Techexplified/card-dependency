export const SECTION_TITLE = 'Card Dependencies V2';
export const CARD_SECTION_ACTION_TEXT = 'Open in Power-Up';

export const CARD_SECTION_CAPABILITY_CONFIG = {
  title: SECTION_TITLE,
  iconPath: './icons/dependencies-gray.svg',
  url: './card-section.html',
  initialHeight: 220,
  maxHeight: 1500,
  actionText: CARD_SECTION_ACTION_TEXT,
};

export const CARD_SECTION_LIMITS = {
  rowCap: 5,
  reloadDebounceMs: 300,
  resizeDebounceMs: 60,
  maxHeightPx: 1500,
};

export const CARD_SECTION_STATUS_MAP = {
  overdue: { label: 'Overdue', tone: 'danger' },
  waiting: { label: 'Waiting', tone: 'warning' },
  resolved: { label: 'Resolved', tone: 'success' },
};

export const CARD_SECTION_COPY = {
  blockedBadge: 'Blocked',
  readyBadge: 'Ready to start',
  waitingPrefix: 'Waiting',
  waitingInfoAriaLabel: 'About waiting time',
  waitingInfoText: 'Days since the oldest unresolved blocker was linked to this card.',
  blockedByHeading: 'Blocked by',
  allResolvedMessage: 'All blockers are resolved.',
  blocksPrefix: 'This card blocks',
  otherCardSingular: 'other card',
  otherCardPlural: 'other cards',
  openCardPrefix: 'Open card',
  showMoreTemplate: 'Show {count} more',
  showLessLabel: 'Show less',
  addDependencyLabel: '+ Add dependency',
  emptyMessage:
    'No dependencies yet. Link this card to cards it depends on or blocks.',
  emptyActionLabel: 'Add dependency',
  errorMessage: "Couldn't load dependencies.",
  retryLabel: 'Retry',
  loadingAnnouncement: 'Loading card dependencies…',
  emptyAnnouncement: 'No dependencies yet for this card.',
  errorAnnouncement: "Couldn't load dependencies.",
};
