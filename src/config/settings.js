import { CARD_SECTION_COPY, CARD_SECTION_STATUS_MAP } from './cardSection.js';

export const SETTINGS_VERSION = 1;

export const SETTINGS_STORAGE_CONFIG = {
  scope: 'member',
  visibility: 'private',
  key: 'deps.settings',
  version: SETTINGS_VERSION,
};

export const SETTINGS_ALLOWED_ROW_LIMITS = [3, 5, 10];
export const SETTINGS_ALLOWED_DEFAULT_VIEWS = [
  'overview',
  'dependencies',
  'blocked',
  'map',
];

export const DEFAULT_SETTINGS = {
  showWaitingTime: true,
  useStatusColors: true,
  showBlocksSection: true,
  expandBlocks: false,
  hideResolved: false,
  rowLimit: 5,
  defaultView: 'overview',
};

export const SETTINGS_OPTIONS = [
  {
    id: 'showWaitingTime',
    label: 'Show waiting time',
    description: 'Show how long the oldest unresolved blocker has been waiting.',
    control: 'switch',
    icon: 'clock',
    default: DEFAULT_SETTINGS.showWaitingTime,
  },
  {
    id: 'useStatusColors',
    label: 'Use status colors',
    description:
      'Color-code Overdue, Waiting and Resolved. When off, chips use a neutral style.',
    control: 'switch',
    icon: 'palette',
    default: DEFAULT_SETTINGS.useStatusColors,
  },
  {
    id: 'showBlocksSection',
    label: 'Show "This card blocks"',
    description: 'List the cards that depend on this card.',
    control: 'switch',
    icon: 'dependencies',
    default: DEFAULT_SETTINGS.showBlocksSection,
  },
  {
    id: 'expandBlocks',
    label: 'Expand dependents by default',
    description: 'Open the "This card blocks" list automatically.',
    disabledDescription:
      'Turn on "Show \\"This card blocks\\"" to enable this option.',
    control: 'switch',
    icon: 'chevronsDown',
    dependsOn: 'showBlocksSection',
    default: DEFAULT_SETTINGS.expandBlocks,
  },
  {
    id: 'hideResolved',
    label: 'Hide resolved dependencies',
    description: 'Hide blockers and dependents that are already complete.',
    control: 'switch',
    icon: 'eyeOff',
    default: DEFAULT_SETTINGS.hideResolved,
  },
  {
    id: 'rowLimit',
    label: 'Rows before "Show more"',
    description: 'How many cards to list before collapsing the rest.',
    control: 'select',
    icon: 'rows',
    options: [
      { value: 3, label: '3' },
      { value: 5, label: '5' },
      { value: 10, label: '10' },
    ],
    default: DEFAULT_SETTINGS.rowLimit,
  },
  {
    id: 'defaultView',
    label: 'Default view',
    description: 'Choose the page to open when the Power-Up starts.',
    control: 'select',
    icon: 'eye',
    options: [
      { value: 'overview', label: 'Overview' },
      { value: 'dependencies', label: 'Dependencies' },
      { value: 'blocked', label: 'Blocked Cards' },
      { value: 'map', label: 'Dependency Map' },
    ],
    default: DEFAULT_SETTINGS.defaultView,
  },
];

export const SETTINGS_PREVIEW_NEIGHBORHOOD = {
  selected: {
    card: {
      id: 'preview-onboarding',
      title: 'Build onboarding flow',
      listName: 'In Progress',
    },
    badge: 'blocked',
  },
  blockers: [
    {
      linkId: 'prev-b1',
      card: {
        id: 'preview-final-ui',
        title: 'Final UI design',
        listName: 'In Review',
      },
      status: 'overdue',
      overdueDays: 4,
      waitingDays: 5,
    },
    {
      linkId: 'prev-b2',
      card: {
        id: 'preview-api',
        title: 'API integration',
        listName: 'In Progress',
      },
      status: 'waiting',
      waitingDays: 3,
    },
    {
      linkId: 'prev-b3',
      card: {
        id: 'preview-handoff',
        title: 'Design handoff',
        listName: 'Done',
      },
      status: 'resolved',
    },
    {
      linkId: 'prev-b4',
      card: {
        id: 'preview-copy',
        title: 'Copy review',
        listName: 'To Do',
      },
      status: 'waiting',
      waitingDays: 2,
    },
    {
      linkId: 'prev-b5',
      card: {
        id: 'preview-legal',
        title: 'Legal sign-off',
        listName: 'To Do',
      },
      status: 'waiting',
      waitingDays: 1,
    },
  ],
  dependents: [
    {
      linkId: 'prev-d1',
      card: {
        id: 'preview-payment',
        title: 'Integrate payment SDK',
        listName: 'In Review',
      },
      status: 'waiting',
      waitingDays: 2,
    },
    {
      linkId: 'prev-d2',
      card: {
        id: 'preview-qa',
        title: 'QA regression testing',
        listName: 'Ready for QA',
      },
      status: 'waiting',
      waitingDays: 2,
    },
    {
      linkId: 'prev-d3',
      card: {
        id: 'preview-release',
        title: 'Release to production',
        listName: 'To Do',
      },
      status: 'waiting',
      waitingDays: 2,
    },
  ],
};

export const SETTINGS_STATUS_LEGEND = [
  {
    kind: 'pill',
    label: CARD_SECTION_COPY.blockedBadge,
    tone: 'danger',
    icon: 'alertTriangle',
    description: 'This card has at least one unresolved blocker',
  },
  {
    kind: 'chip',
    label: CARD_SECTION_STATUS_MAP.overdue.label,
    tone: CARD_SECTION_STATUS_MAP.overdue.tone,
    description: 'The blocker is past its due date',
  },
  {
    kind: 'chip',
    label: CARD_SECTION_STATUS_MAP.waiting.label,
    tone: CARD_SECTION_STATUS_MAP.waiting.tone,
    description: 'The blocker is not done yet and not overdue',
  },
  {
    kind: 'chip',
    label: CARD_SECTION_STATUS_MAP.resolved.label,
    tone: CARD_SECTION_STATUS_MAP.resolved.tone,
    description: 'The blocker is complete',
  },
];

export const SETTINGS_COPY = {
  title: 'Settings',
  subtitle: 'Choose how dependency information appears for you.',
  panelTitle: 'Display Settings',
  panelSubtitle: 'Choose how dependency information appears on Trello cards.',
  personalNote: 'These settings apply only to you.',
  previewHeading: 'Section preview (on Trello card)',
  previewAriaLabel: 'Preview of the card back section',
  statusColorsHeading: 'Status colors',
  cancelLabel: 'Cancel',
  saveLabel: 'Save Changes',
  savingLabel: 'Saving...',
  savedMessage: 'Saved',
  savedClearMs: 3000,
  loadErrorMessage: "Couldn't load your settings. Showing defaults.",
  saveErrorMessage: "Couldn't save settings. Try again.",
  readError: 'Could not read settings from Trello member storage.',
  writeError: 'Could not save settings to Trello member storage.',
  retryLabel: 'Retry',
  loadingAnnouncement: 'Loading display settings…',
  readyAnnouncement: 'Display settings loaded.',
  errorAnnouncement: 'Failed to load display settings.',
};
