import {
  CARD_SECTION_COPY,
  CARD_SECTION_STATUS_MAP,
} from '../config/cardSection.js';
import { applySectionSettings } from '../selectors/settings.js';
import { formatDays, pluralize } from '../utils/formatters.js';
import { createIconSpan } from './icons.js';

const STATUS_RANK = {
  overdue: 0,
  waiting: 1,
  resolved: 2,
};

/**
 * Sorts blockers or dependents:
 * overdue first, then waiting by days descending, then resolved, then title alphabetically.
 */
function sortItems(items) {
  return [...(items ?? [])].sort((a, b) => {
    const rankDiff = (STATUS_RANK[a.status] ?? 9) - (STATUS_RANK[b.status] ?? 9);
    if (rankDiff !== 0) return rankDiff;
    if (a.status === 'waiting' && b.status === 'waiting') {
      const daysDiff = (b.waitingDays ?? 0) - (a.waitingDays ?? 0);
      if (daysDiff !== 0) return daysDiff;
    }
    return String(a.card?.title ?? '').localeCompare(
      String(b.card?.title ?? ''),
      undefined,
      { sensitivity: 'base' }
    );
  });
}

function buildStatusSection(viewModel, { infoOpen, onToggleInfo }) {
  const { selected, showWaitingTime, waitingDays } = viewModel;
  if (!selected || (selected.badge !== 'blocked' && selected.badge !== 'ready')) {
    return null;
  }

  const wrap = document.createElement('div');
  wrap.className = 'cs-status-wrap';

  const row = document.createElement('div');
  row.className = 'cs-status-row';

  const isBlocked = selected.badge === 'blocked';
  const pill = document.createElement('span');
  pill.className = isBlocked
    ? 'cs-status-pill cs-status-pill-danger'
    : 'cs-status-pill cs-status-pill-success';
  pill.appendChild(
    createIconSpan(isBlocked ? 'alertTriangle' : 'checkCircle', 'cs-pill-icon')
  );
  const pillLabel = document.createElement('span');
  pillLabel.textContent = isBlocked
    ? CARD_SECTION_COPY.blockedBadge
    : CARD_SECTION_COPY.readyBadge;
  pill.appendChild(pillLabel);
  row.appendChild(pill);

  if (showWaitingTime) {
    const divider = document.createElement('span');
    divider.className = 'cs-status-divider';
    divider.setAttribute('aria-hidden', 'true');
    row.appendChild(divider);

    const waitingGroup = document.createElement('div');
    waitingGroup.className = 'cs-waiting-group';

    const waitingText = document.createElement('span');
    waitingText.className = 'cs-waiting-text';
    waitingText.textContent = `${CARD_SECTION_COPY.waitingPrefix} ${formatDays(waitingDays)}`;
    waitingGroup.appendChild(waitingText);

    const infoBtn = document.createElement('button');
    infoBtn.type = 'button';
    infoBtn.className = 'cs-info-btn';
    infoBtn.setAttribute('aria-label', CARD_SECTION_COPY.waitingInfoAriaLabel);
    infoBtn.setAttribute('aria-expanded', infoOpen ? 'true' : 'false');
    infoBtn.setAttribute('aria-controls', 'cs-waiting-info');
    infoBtn.appendChild(createIconSpan('info', 'cs-info-icon'));
    if (onToggleInfo) {
      infoBtn.addEventListener('click', onToggleInfo);
    }

    waitingGroup.appendChild(infoBtn);
    row.appendChild(waitingGroup);
  }

  wrap.appendChild(row);

  if (showWaitingTime && infoOpen) {
    const note = document.createElement('p');
    note.id = 'cs-waiting-info';
    note.className = 'cs-waiting-note';
    note.textContent = CARD_SECTION_COPY.waitingInfoText;
    wrap.appendChild(note);
  }

  return wrap;
}

/**
 * Renders a blocker or dependent row.
 * For dependents (`thisCard -> dependent`), the chip reflects the link status:
 * Overdue when this card is overdue, Waiting while unresolved, Resolved when this card is complete.
 */
function buildCardRow(item, { useStatusColors, onOpenCard }) {
  const card = item.card;
  const li = document.createElement('li');
  li.className = 'cs-card-row';

  li.appendChild(createIconSpan('card', 'cs-card-icon'));

  const info = document.createElement('div');
  info.className = 'cs-card-info';

  const titleEl = document.createElement('div');
  titleEl.className = 'cs-card-title';
  titleEl.textContent = card.title;
  titleEl.setAttribute('title', card.title);
  info.appendChild(titleEl);

  const listEl = document.createElement('div');
  listEl.className = 'cs-card-list-name';
  listEl.textContent = card.listName || '';
  if (card.listName) {
    listEl.setAttribute('title', card.listName);
  }
  info.appendChild(listEl);

  li.appendChild(info);

  const statusMeta =
    CARD_SECTION_STATUS_MAP[item.status] ?? CARD_SECTION_STATUS_MAP.waiting;
  const chip = document.createElement('span');
  chip.className = useStatusColors
    ? `cs-status-chip cs-status-chip-${statusMeta.tone}`
    : 'cs-status-chip cs-status-chip-neutral';
  chip.textContent = statusMeta.label;
  li.appendChild(chip);

  const openBtn = document.createElement('button');
  openBtn.type = 'button';
  openBtn.className = 'cs-open-btn';
  const openLabel = `${CARD_SECTION_COPY.openCardPrefix} ${card.title}`;
  openBtn.setAttribute('aria-label', openLabel);
  openBtn.setAttribute('title', openLabel);
  openBtn.appendChild(createIconSpan('externalLink', 'cs-open-icon'));
  if (onOpenCard) {
    openBtn.addEventListener('click', () => onOpenCard(card.id));
  }
  li.appendChild(openBtn);

  return li;
}

function buildRowsWithCap(
  items,
  { rowLimit, useStatusColors, isExpanded, onToggleExpand, onOpenCard }
) {
  const sorted = sortItems(items);
  const cap = rowLimit;
  const hasMore = sorted.length > cap;
  const visible = isExpanded || !hasMore ? sorted : sorted.slice(0, cap);

  const frag = document.createDocumentFragment();

  const ul = document.createElement('ul');
  ul.className = 'cs-card-list';
  for (const item of visible) {
    ul.appendChild(buildCardRow(item, { useStatusColors, onOpenCard }));
  }
  frag.appendChild(ul);

  if (hasMore) {
    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'cs-toggle-more-btn';
    toggleBtn.textContent = isExpanded
      ? CARD_SECTION_COPY.showLessLabel
      : CARD_SECTION_COPY.showMoreTemplate.replace(
          '{count}',
          String(sorted.length - cap)
        );
    if (onToggleExpand) {
      toggleBtn.addEventListener('click', onToggleExpand);
    }
    frag.appendChild(toggleBtn);
  }

  return frag;
}

function buildBlockersSection(viewModel, { expandedBlockers, handlers }) {
  if (viewModel.allBlockersResolved) {
    const note = document.createElement('p');
    note.className = 'cs-all-resolved-note';
    note.textContent = CARD_SECTION_COPY.allResolvedMessage;
    return note;
  }

  const blockers = viewModel.blockers;
  if (blockers.length === 0) {
    return null;
  }

  const section = document.createElement('section');
  section.className = 'cs-section';
  section.setAttribute('aria-labelledby', 'cs-blocked-by-heading');

  const heading = document.createElement('h2');
  heading.id = 'cs-blocked-by-heading';
  heading.className = 'cs-section-heading';
  heading.textContent = `${CARD_SECTION_COPY.blockedByHeading} (${blockers.length})`;
  section.appendChild(heading);

  section.appendChild(
    buildRowsWithCap(blockers, {
      rowLimit: viewModel.rowLimit,
      useStatusColors: viewModel.useStatusColors,
      isExpanded: expandedBlockers,
      onToggleExpand: handlers.onToggleExpandBlockers,
      onOpenCard: handlers.onOpenCard,
    })
  );

  return section;
}

function buildDependentsAccordion(
  viewModel,
  { dependentsOpen, expandedDependents, handlers }
) {
  if (!viewModel.showDependentsSection) {
    return null;
  }

  const dependents = viewModel.dependents;
  const wrap = document.createElement('section');
  wrap.className = 'cs-accordion-wrap';

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'cs-accordion-btn';
  trigger.setAttribute('aria-expanded', dependentsOpen ? 'true' : 'false');
  trigger.setAttribute('aria-controls', 'cs-dependents-panel');

  const left = document.createElement('span');
  left.className = 'cs-accordion-label';
  left.appendChild(createIconSpan('dependencies', 'cs-accordion-icon'));
  left.appendChild(
    document.createTextNode(`${CARD_SECTION_COPY.blocksPrefix} `)
  );

  const countSpan = document.createElement('span');
  countSpan.className = 'cs-accordion-count';
  countSpan.textContent = pluralize(
    dependents.length,
    CARD_SECTION_COPY.otherCardSingular,
    CARD_SECTION_COPY.otherCardPlural
  );
  left.appendChild(countSpan);

  trigger.appendChild(left);
  trigger.appendChild(createIconSpan('chevronRight', 'cs-accordion-chevron'));

  if (handlers.onToggleDependents) {
    trigger.addEventListener('click', handlers.onToggleDependents);
  }

  wrap.appendChild(trigger);

  const panel = document.createElement('div');
  panel.id = 'cs-dependents-panel';
  panel.className = 'cs-dependents-panel';
  panel.hidden = !dependentsOpen;

  if (dependentsOpen) {
    panel.appendChild(
      buildRowsWithCap(dependents, {
        rowLimit: viewModel.rowLimit,
        useStatusColors: viewModel.useStatusColors,
        isExpanded: expandedDependents,
        onToggleExpand: handlers.onToggleExpandDependents,
        onOpenCard: handlers.onOpenCard,
      })
    );
  }

  wrap.appendChild(panel);
  return wrap;
}

function buildAddButton(labelText, onAddDependency) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'cs-add-btn';
  btn.textContent = labelText;
  if (onAddDependency) {
    btn.addEventListener('click', onAddDependency);
  }
  return btn;
}

/**
 * Shared pure renderer for the Trello Card Back Section UI and Settings preview.
 * Performs no Trello calls; interactions delegate through `handlers`.
 */
export function renderDependencySection(
  container,
  { neighborhood, settings, uiState = {}, handlers = {} }
) {
  if (!container) return;

  const viewModel = applySectionSettings(neighborhood, settings);
  const infoOpen = Boolean(uiState.infoOpen);
  const dependentsOpen =
    uiState.dependentsOpen !== undefined
      ? Boolean(uiState.dependentsOpen)
      : viewModel.expandBlocks;
  const expandedBlockers = Boolean(uiState.expandedBlockers);
  const expandedDependents = Boolean(uiState.expandedDependents);

  const wrapper = document.createElement('div');
  wrapper.className = 'cs-section-container';

  if (viewModel.isEmpty) {
    const emptyWrap = document.createElement('div');
    emptyWrap.className = 'cs-empty-state';

    const emptyText = document.createElement('p');
    emptyText.className = 'cs-empty-text';
    emptyText.textContent = CARD_SECTION_COPY.emptyMessage;
    emptyWrap.appendChild(emptyText);

    emptyWrap.appendChild(
      buildAddButton(CARD_SECTION_COPY.emptyActionLabel, handlers.onAddDependency)
    );
    wrapper.appendChild(emptyWrap);
    container.replaceChildren(wrapper);
    return;
  }

  const statusSection = buildStatusSection(viewModel, {
    infoOpen,
    onToggleInfo: handlers.onToggleInfo,
  });
  if (statusSection) {
    wrapper.appendChild(statusSection);
    const hr = document.createElement('hr');
    hr.className = 'cs-divider';
    wrapper.appendChild(hr);
  }

  const blockersSection = buildBlockersSection(viewModel, {
    expandedBlockers,
    handlers,
  });
  if (blockersSection) {
    wrapper.appendChild(blockersSection);
  }

  const dependentsSection = buildDependentsAccordion(viewModel, {
    dependentsOpen,
    expandedDependents,
    handlers,
  });
  if (dependentsSection) {
    wrapper.appendChild(dependentsSection);
  }

  const footer = document.createElement('div');
  footer.className = 'cs-footer';
  footer.appendChild(
    buildAddButton(CARD_SECTION_COPY.addDependencyLabel, handlers.onAddDependency)
  );
  wrapper.appendChild(footer);

  container.replaceChildren(wrapper);
}
