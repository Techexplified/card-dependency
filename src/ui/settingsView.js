import { CARD_SECTION_STATUS_MAP } from '../config/cardSection.js';
import {
  DEFAULT_SETTINGS,
  SETTINGS_COPY,
  SETTINGS_OPTIONS,
  SETTINGS_PREVIEW_NEIGHBORHOOD,
  SETTINGS_STATUS_LEGEND,
} from '../config/settings.js';
import { loadSettings, saveSettings } from '../data/settingsStore.js';
import { validateSettings } from '../selectors/settings.js';
import { renderDependencySection } from './dependencySection.js';
import { createIconSpan } from './icons.js';

function areSettingsEqual(a, b) {
  if (!a || !b) return false;
  return (
    a.showWaitingTime === b.showWaitingTime &&
    a.useStatusColors === b.useStatusColors &&
    a.showBlocksSection === b.showBlocksSection &&
    a.expandBlocks === b.expandBlocks &&
    a.hideResolved === b.hideResolved &&
    a.rowLimit === b.rowLimit &&
    a.defaultView === b.defaultView
  );
}

export function createSettingsView({ announce }) {
  const store = {
    saved: { ...DEFAULT_SETTINGS },
    form: { ...DEFAULT_SETTINGS },
    status: 'loading', // 'loading' | 'ready'
    loadError: '',
    saving: false,
    saveError: '',
    savedNotice: false,
    hasLoadedOnce: false,
    requestId: 0,
  };

  let rootEl = null;
  let optionsColEl = null;
  let previewInnerEl = null;
  let cancelBtnEl = null;
  let saveBtnEl = null;
  let statusMsgEl = null;
  let savedTimer = null;
  const controlRefs = new Map();

  function isDirty() {
    return !areSettingsEqual(store.form, store.saved);
  }

  function clearSavedTimer() {
    if (savedTimer) {
      clearTimeout(savedTimer);
      savedTimer = null;
    }
  }

  function getAnnouncement() {
    if (store.status === 'loading') {
      return SETTINGS_COPY.loadingAnnouncement;
    }
    if (store.loadError) {
      return SETTINGS_COPY.errorAnnouncement;
    }
    return SETTINGS_COPY.readyAnnouncement;
  }

  function buildHeader() {
    const header = document.createElement('div');
    header.className = 'settings-page-header';

    const h2 = document.createElement('h2');
    h2.className = 'page-title';
    h2.textContent = SETTINGS_COPY.title;

    const subtitle = document.createElement('p');
    subtitle.className = 'page-subtitle';
    subtitle.textContent = SETTINGS_COPY.subtitle;

    header.appendChild(h2);
    header.appendChild(subtitle);
    return header;
  }

  function renderPreview() {
    if (!previewInnerEl) return;
    renderDependencySection(previewInnerEl, {
      neighborhood: SETTINGS_PREVIEW_NEIGHBORHOOD,
      settings: store.form,
    });
  }

  function syncFooterControls() {
    const dirty = isDirty();
    if (cancelBtnEl) {
      cancelBtnEl.disabled = !dirty || store.saving;
    }
    if (saveBtnEl) {
      saveBtnEl.disabled = !dirty || store.saving;
      saveBtnEl.textContent = store.saving
        ? SETTINGS_COPY.savingLabel
        : SETTINGS_COPY.saveLabel;
      if (store.saving || !dirty) {
        saveBtnEl.setAttribute('aria-disabled', 'true');
      } else {
        saveBtnEl.removeAttribute('aria-disabled');
      }
    }

    if (statusMsgEl) {
      if (store.saveError) {
        statusMsgEl.className = 'settings-status-msg settings-status-error';
        statusMsgEl.setAttribute('role', 'alert');
        statusMsgEl.removeAttribute('aria-live');
        statusMsgEl.textContent = store.saveError;
        statusMsgEl.hidden = false;
      } else if (store.savedNotice) {
        statusMsgEl.className = 'settings-status-msg settings-status-saved';
        statusMsgEl.setAttribute('aria-live', 'polite');
        statusMsgEl.removeAttribute('role');
        statusMsgEl.textContent = SETTINGS_COPY.savedMessage;
        statusMsgEl.hidden = false;
      } else {
        statusMsgEl.className = 'settings-status-msg';
        statusMsgEl.setAttribute('aria-live', 'polite');
        statusMsgEl.removeAttribute('role');
        statusMsgEl.textContent = '';
        statusMsgEl.hidden = true;
      }
    }
  }

  function syncOptionControlStates() {
    for (const opt of SETTINGS_OPTIONS) {
      const refs = controlRefs.get(opt.id);
      if (!refs) continue;

      const isDisabled = Boolean(opt.dependsOn && !store.form[opt.dependsOn]);
      refs.rowEl.classList.toggle('is-disabled', isDisabled);

      if (opt.control === 'switch') {
        refs.inputEl.checked = Boolean(store.form[opt.id]);
        if (isDisabled) {
          refs.inputEl.setAttribute('aria-disabled', 'true');
        } else {
          refs.inputEl.removeAttribute('aria-disabled');
        }
      } else {
        refs.inputEl.value = String(store.form[opt.id]);
      }

      if (opt.disabledDescription) {
        refs.descEl.textContent = isDisabled
          ? opt.disabledDescription
          : opt.description;
      }
    }
  }

  function handleOptionChange(optionId, nextValue) {
    clearSavedTimer();
    store.savedNotice = false;
    store.saveError = '';
    store.form = validateSettings({
      ...store.form,
      [optionId]: nextValue,
    });
    syncOptionControlStates();
    renderPreview();
    syncFooterControls();
  }

  function buildOptionRow(opt) {
    const row = document.createElement('div');
    row.className = 'settings-option-row';

    const left = document.createElement('div');
    left.className = 'settings-option-main';
    left.appendChild(createIconSpan(opt.icon, 'settings-option-icon'));

    const textCol = document.createElement('div');
    textCol.className = 'settings-option-text';

    const controlId = `cd-setting-${opt.id}`;
    const descId = `cd-setting-${opt.id}-desc`;

    const label = document.createElement('label');
    label.className = 'settings-option-label';
    label.setAttribute('for', controlId);
    label.textContent = opt.label;
    textCol.appendChild(label);

    const desc = document.createElement('p');
    desc.id = descId;
    desc.className = 'settings-option-desc';
    desc.textContent = opt.description;
    textCol.appendChild(desc);

    left.appendChild(textCol);
    row.appendChild(left);

    const right = document.createElement('div');
    right.className = 'settings-option-control';

    let inputEl;
    if (opt.control === 'switch') {
      const switchLabel = document.createElement('label');
      switchLabel.className = 'settings-switch';

      const input = document.createElement('input');
      input.id = controlId;
      input.type = 'checkbox';
      input.setAttribute('role', 'switch');
      input.className = 'settings-switch-input';
      input.checked = Boolean(store.form[opt.id]);
      input.setAttribute('aria-describedby', descId);

      input.addEventListener('click', (event) => {
        if (input.getAttribute('aria-disabled') === 'true') {
          event.preventDefault();
        }
      });

      input.addEventListener('change', () => {
        if (input.getAttribute('aria-disabled') === 'true') {
          input.checked = Boolean(store.form[opt.id]);
          return;
        }
        handleOptionChange(opt.id, input.checked);
      });

      const track = document.createElement('span');
      track.className = 'settings-switch-track';
      track.setAttribute('aria-hidden', 'true');

      switchLabel.appendChild(input);
      switchLabel.appendChild(track);
      right.appendChild(switchLabel);
      inputEl = input;
    } else {
      const selectWrap = document.createElement('div');
      selectWrap.className = 'filter-control settings-select-wrap';

      const select = document.createElement('select');
      select.id = controlId;
      select.className = 'filter-select settings-select';
      select.setAttribute('aria-describedby', descId);

      for (const choice of opt.options ?? []) {
        const optionEl = document.createElement('option');
        optionEl.value = String(choice.value);
        optionEl.textContent = choice.label;
        select.appendChild(optionEl);
      }
      select.value = String(store.form[opt.id]);

      select.addEventListener('change', () => {
        const nextVal =
          opt.id === 'rowLimit' ? Number(select.value) : select.value;
        handleOptionChange(opt.id, nextVal);
      });

      selectWrap.appendChild(select);
      selectWrap.appendChild(createIconSpan('chevronDown', 'filter-chevron'));
      right.appendChild(selectWrap);
      inputEl = select;
    }

    row.appendChild(right);
    controlRefs.set(opt.id, { rowEl: row, inputEl, descEl: desc });
    return row;
  }

  function renderOptionsColumn() {
    if (!optionsColEl) return;
    controlRefs.clear();
    optionsColEl.replaceChildren();

    if (store.status === 'loading') {
      const skelList = document.createElement('div');
      skelList.className = 'settings-skeleton-list';
      skelList.setAttribute('aria-hidden', 'true');
      for (let i = 0; i < SETTINGS_OPTIONS.length; i += 1) {
        const skel = document.createElement('div');
        skel.className = 'settings-skeleton-row';
        skelList.appendChild(skel);
      }
      optionsColEl.appendChild(skelList);
      return;
    }

    if (store.loadError) {
      const errBanner = document.createElement('div');
      errBanner.className = 'settings-load-error';
      errBanner.setAttribute('role', 'alert');

      const msg = document.createElement('span');
      msg.className = 'settings-load-error-text';
      msg.textContent = store.loadError;
      errBanner.appendChild(msg);

      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'settings-retry-btn';
      retryBtn.textContent = SETTINGS_COPY.retryLabel;
      retryBtn.addEventListener('click', () => {
        fetchSettings();
      });
      errBanner.appendChild(retryBtn);

      optionsColEl.appendChild(errBanner);
    }

    const list = document.createElement('div');
    list.className = 'settings-options-list';
    for (const opt of SETTINGS_OPTIONS) {
      list.appendChild(buildOptionRow(opt));
    }
    optionsColEl.appendChild(list);
    syncOptionControlStates();
  }

  function buildLegendSection() {
    const wrap = document.createElement('div');
    wrap.className = 'settings-legend-section';

    const heading = document.createElement('h4');
    heading.className = 'settings-preview-heading';
    heading.textContent = SETTINGS_COPY.statusColorsHeading;
    wrap.appendChild(heading);

    const list = document.createElement('ul');
    list.className = 'settings-legend-list';

    for (const entry of SETTINGS_STATUS_LEGEND) {
      const li = document.createElement('li');
      li.className = 'settings-legend-item';

      const badgeSlot = document.createElement('div');
      badgeSlot.className = 'settings-legend-badge-slot';

      if (entry.kind === 'pill') {
        const pill = document.createElement('span');
        pill.className = `cs-status-pill cs-status-pill-${entry.tone}`;
        if (entry.icon) {
          pill.appendChild(createIconSpan(entry.icon, 'cs-pill-icon'));
        }
        const txt = document.createElement('span');
        txt.textContent = entry.label;
        pill.appendChild(txt);
        badgeSlot.appendChild(pill);
      } else {
        const chipMeta =
          Object.values(CARD_SECTION_STATUS_MAP).find(
            (item) => item.label === entry.label
          ) ?? null;
        const tone = chipMeta?.tone ?? entry.tone;
        const chip = document.createElement('span');
        chip.className = `cs-status-chip cs-status-chip-${tone}`;
        chip.textContent = entry.label;
        badgeSlot.appendChild(chip);
      }

      const desc = document.createElement('span');
      desc.className = 'settings-legend-desc';
      desc.textContent = entry.description;

      li.appendChild(badgeSlot);
      li.appendChild(desc);
      list.appendChild(li);
    }

    wrap.appendChild(list);
    return wrap;
  }

  function buildPanel() {
    const panel = document.createElement('section');
    panel.className = 'settings-panel';
    panel.setAttribute('aria-labelledby', 'cd-settings-panel-title');

    const panelHead = document.createElement('div');
    panelHead.className = 'settings-panel-header';

    const h3 = document.createElement('h3');
    h3.id = 'cd-settings-panel-title';
    h3.className = 'settings-panel-title';
    h3.textContent = SETTINGS_COPY.panelTitle;

    const sub = document.createElement('p');
    sub.className = 'settings-panel-subtitle';
    sub.textContent = SETTINGS_COPY.panelSubtitle;

    const personalNote = document.createElement('p');
    personalNote.className = 'settings-personal-note';
    personalNote.textContent = SETTINGS_COPY.personalNote;

    panelHead.appendChild(h3);
    panelHead.appendChild(sub);
    panelHead.appendChild(personalNote);
    panel.appendChild(panelHead);

    const grid = document.createElement('div');
    grid.className = 'settings-panel-grid';

    optionsColEl = document.createElement('div');
    optionsColEl.className = 'settings-options-col';
    grid.appendChild(optionsColEl);

    const rightCol = document.createElement('div');
    rightCol.className = 'settings-preview-col';

    const previewHeading = document.createElement('h4');
    previewHeading.className = 'settings-preview-heading';
    previewHeading.textContent = SETTINGS_COPY.previewHeading;
    rightCol.appendChild(previewHeading);

    const previewBox = document.createElement('div');
    previewBox.className = 'settings-preview-box';
    previewBox.setAttribute('data-theme', 'dark');
    previewBox.setAttribute('aria-label', SETTINGS_COPY.previewAriaLabel);
    previewBox.setAttribute('inert', '');
    previewBox.inert = true;

    previewInnerEl = document.createElement('div');
    previewInnerEl.className = 'settings-preview-inner';
    previewBox.appendChild(previewInnerEl);
    rightCol.appendChild(previewBox);

    rightCol.appendChild(buildLegendSection());
    grid.appendChild(rightCol);
    panel.appendChild(grid);

    const footer = document.createElement('div');
    footer.className = 'settings-panel-footer';

    statusMsgEl = document.createElement('div');
    statusMsgEl.className = 'settings-status-msg';
    statusMsgEl.setAttribute('aria-live', 'polite');
    statusMsgEl.hidden = true;
    footer.appendChild(statusMsgEl);

    const actions = document.createElement('div');
    actions.className = 'settings-footer-actions';

    cancelBtnEl = document.createElement('button');
    cancelBtnEl.type = 'button';
    cancelBtnEl.className = 'dialog-secondary-btn';
    cancelBtnEl.textContent = SETTINGS_COPY.cancelLabel;
    cancelBtnEl.addEventListener('click', () => {
      if (store.saving) return;
      clearSavedTimer();
      store.form = { ...store.saved };
      store.saveError = '';
      store.savedNotice = false;
      syncOptionControlStates();
      renderPreview();
      syncFooterControls();
    });

    saveBtnEl = document.createElement('button');
    saveBtnEl.type = 'button';
    saveBtnEl.className = 'dialog-primary-btn';
    saveBtnEl.textContent = SETTINGS_COPY.saveLabel;
    saveBtnEl.addEventListener('click', async () => {
      if (!isDirty() || store.saving) return;
      clearSavedTimer();
      store.saving = true;
      store.saveError = '';
      store.savedNotice = false;
      syncFooterControls();

      const candidate = validateSettings(store.form);
      try {
        await saveSettings(candidate);
        store.saved = { ...candidate };
        store.form = { ...candidate };
        store.saving = false;
        store.savedNotice = true;
        syncOptionControlStates();
        renderPreview();
        syncFooterControls();

        savedTimer = setTimeout(() => {
          savedTimer = null;
          store.savedNotice = false;
          syncFooterControls();
        }, SETTINGS_COPY.savedClearMs);
      } catch {
        store.saving = false;
        store.saveError = SETTINGS_COPY.saveErrorMessage;
        syncFooterControls();
      }
    });

    actions.appendChild(cancelBtnEl);
    actions.appendChild(saveBtnEl);
    footer.appendChild(actions);
    panel.appendChild(footer);

    return panel;
  }

  async function fetchSettings() {
    const reqId = store.requestId + 1;
    store.requestId = reqId;
    store.status = 'loading';
    store.loadError = '';
    clearSavedTimer();
    store.savedNotice = false;
    store.saveError = '';
    renderOptionsColumn();
    renderPreview();
    syncFooterControls();
    announce(getAnnouncement());

    try {
      const loaded = await loadSettings();
      if (reqId !== store.requestId) return;
      const safe = validateSettings(loaded);
      store.saved = { ...safe };
      store.form = { ...safe };
      store.status = 'ready';
      store.loadError = '';
      store.hasLoadedOnce = true;
    } catch {
      if (reqId !== store.requestId) return;
      store.saved = { ...DEFAULT_SETTINGS };
      store.form = { ...DEFAULT_SETTINGS };
      store.status = 'ready';
      store.loadError = SETTINGS_COPY.loadErrorMessage;
      store.hasLoadedOnce = true;
    }

    renderOptionsColumn();
    renderPreview();
    syncFooterControls();
    announce(getAnnouncement());
  }

  function mount(container) {
    const wasConnected = Boolean(rootEl?.isConnected);
    if (!rootEl) {
      rootEl = document.createElement('div');
      rootEl.className = 'settings-view';
      rootEl.appendChild(buildHeader());
      rootEl.appendChild(buildPanel());
    } else if (!wasConnected) {
      // Discards any unsaved changes silently when returning from another view.
      clearSavedTimer();
      store.form = { ...store.saved };
      store.saveError = '';
      store.savedNotice = false;
    }

    container.appendChild(rootEl);

    if (!store.hasLoadedOnce) {
      fetchSettings();
    } else {
      renderOptionsColumn();
      renderPreview();
      syncFooterControls();
      announce(getAnnouncement());
    }
  }

  return {
    mount,
    getAnnouncement,
  };
}
