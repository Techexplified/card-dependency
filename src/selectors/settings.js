import {
  DEFAULT_SETTINGS,
  SETTINGS_ALLOWED_DEFAULT_VIEWS,
  SETTINGS_ALLOWED_ROW_LIMITS,
} from '../config/settings.js';

const ROW_LIMIT_SET = new Set(SETTINGS_ALLOWED_ROW_LIMITS);
const DEFAULT_VIEW_SET = new Set(SETTINGS_ALLOWED_DEFAULT_VIEWS);

/**
 * Validates and normalizes an untrusted settings object, accepting only known keys
 * with valid types and allowed values, replacing anything invalid with defaults.
 */
export function validateSettings(raw) {
  const input =
    raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};

  return {
    showWaitingTime:
      typeof input.showWaitingTime === 'boolean'
        ? input.showWaitingTime
        : DEFAULT_SETTINGS.showWaitingTime,
    useStatusColors:
      typeof input.useStatusColors === 'boolean'
        ? input.useStatusColors
        : DEFAULT_SETTINGS.useStatusColors,
    showBlocksSection:
      typeof input.showBlocksSection === 'boolean'
        ? input.showBlocksSection
        : DEFAULT_SETTINGS.showBlocksSection,
    expandBlocks:
      typeof input.expandBlocks === 'boolean'
        ? input.expandBlocks
        : DEFAULT_SETTINGS.expandBlocks,
    hideResolved:
      typeof input.hideResolved === 'boolean'
        ? input.hideResolved
        : DEFAULT_SETTINGS.hideResolved,
    rowLimit:
      typeof input.rowLimit === 'number' && ROW_LIMIT_SET.has(input.rowLimit)
        ? input.rowLimit
        : DEFAULT_SETTINGS.rowLimit,
    defaultView:
      typeof input.defaultView === 'string' &&
      DEFAULT_VIEW_SET.has(input.defaultView)
        ? input.defaultView
        : DEFAULT_SETTINGS.defaultView,
  };
}

/**
 * Transforms a raw 1-hop card neighborhood + user Settings into the section view-model.
 * Status badge ("Blocked" / "Ready to start") is always derived from the full unfiltered data.
 */
export function applySectionSettings(neighborhood, settings) {
  const safeSettings = validateSettings(settings);
  const selected = neighborhood?.selected ?? null;
  const fullBlockers = neighborhood?.blockers ?? [];
  const fullDependents = neighborhood?.dependents ?? [];

  if (!selected) {
    return {
      selected: null,
      isEmpty: true,
      showWaitingTime: false,
      waitingDays: 0,
      blockers: [],
      allBlockersResolved: false,
      showDependentsSection: false,
      dependents: [],
      expandBlocks: safeSettings.expandBlocks,
      rowLimit: safeSettings.rowLimit,
      useStatusColors: safeSettings.useStatusColors,
    };
  }

  const isEmpty = fullBlockers.length === 0 && fullDependents.length === 0;

  const blockers = safeSettings.hideResolved
    ? fullBlockers.filter((item) => item.status !== 'resolved')
    : [...fullBlockers];

  const allBlockersResolved =
    safeSettings.hideResolved &&
    fullBlockers.length > 0 &&
    blockers.length === 0;

  const dependents = !safeSettings.showBlocksSection
    ? []
    : safeSettings.hideResolved
      ? fullDependents.filter((item) => item.status !== 'resolved')
      : [...fullDependents];

  const showDependentsSection =
    safeSettings.showBlocksSection && dependents.length > 0;

  const unresolvedBlockers = fullBlockers.filter(
    (item) => item.status !== 'resolved'
  );
  const waitingDays = unresolvedBlockers.reduce(
    (max, item) => Math.max(max, item.waitingDays ?? 0),
    0
  );

  return {
    selected,
    isEmpty,
    showWaitingTime:
      safeSettings.showWaitingTime && selected.badge === 'blocked',
    waitingDays,
    blockers,
    allBlockersResolved,
    showDependentsSection,
    dependents,
    expandBlocks: safeSettings.expandBlocks,
    rowLimit: safeSettings.rowLimit,
    useStatusColors: safeSettings.useStatusColors,
  };
}
