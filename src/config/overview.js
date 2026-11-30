export const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: 'overview' },
  { id: 'dependencies', label: 'Dependencies', icon: 'dependencies' },
  { id: 'blocked-cards', label: 'Blocked Cards', icon: 'blocked' },
  { id: 'dependency-map', label: 'Dependency Map', icon: 'map' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
];

export const STAT_TILES = [
  {
    id: 'blocked',
    label: 'Blocked cards',
    icon: 'link',
    tone: 'danger',
  },
  {
    id: 'ready',
    label: 'Ready to start',
    icon: 'play',
    tone: 'success',
  },
  {
    id: 'overdue',
    label: 'Overdue blockers',
    icon: 'calendarAlert',
    tone: 'warning',
  },
  {
    id: 'waiting',
    label: 'Waiting 7+ days',
    icon: 'hourglass',
    tone: 'accent',
    labelTone: 'danger',
  },
];

export const THRESHOLDS = {
  waitingDaysMin: 7,
  warningWaitingDays: 9,
  maxNeedsAttention: 3,
};

export const TONE_COLORS = {
  danger: {
    color: '#ef5b6c',
    surface: 'rgba(239, 91, 108, 0.16)',
    border: 'rgba(239, 91, 108, 0.34)',
    glow: 'rgba(239, 91, 108, 0.14)',
  },
  success: {
    color: '#2ad37b',
    surface: 'rgba(42, 211, 123, 0.16)',
    border: 'rgba(42, 211, 123, 0.34)',
    glow: 'rgba(42, 211, 123, 0.14)',
  },
  warning: {
    color: '#f2b824',
    surface: 'rgba(242, 184, 36, 0.16)',
    border: 'rgba(242, 184, 36, 0.34)',
    glow: 'rgba(242, 184, 36, 0.14)',
  },
  accent: {
    color: '#935cff',
    surface: 'rgba(147, 92, 255, 0.18)',
    border: 'rgba(147, 92, 255, 0.36)',
    glow: 'rgba(147, 92, 255, 0.16)',
  },
};
