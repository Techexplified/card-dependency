import {
  ADD_DEPENDENCY_COPY,
  ADD_DEPENDENCY_ERRORS,
  RELATION_SENTENCE_TEMPLATES,
  RELATION_TYPES,
} from '../config/addDependency.js';
import {
  formatStorageWarning,
  WARN_RATIO,
} from '../config/trelloData.js';
import {
  createDependency,
  getUsage,
  searchCards,
  validateDependency,
} from '../data/dataSource.js';
import { bumpDataVersion } from '../state/dataVersion.js';
import { createCardCombobox } from './combobox.js';
import { openDialog } from './dialog.js';
import { createIconSpan } from './icons.js';

let requestCounter = 0;
function createRequestId() {
  requestCounter += 1;
  return `req-${Date.now()}-${requestCounter}`;
}

export function buildReviewSentence(relationType, primaryTitle, relatedTitle) {
  const template =
    RELATION_SENTENCE_TEMPLATES[relationType] ?? RELATION_SENTENCE_TEMPLATES.depends_on;
  return template.replace('{primary}', primaryTitle).replace('{related}', relatedTitle);
}

/**
 * Opens the 3-step Add Dependency in-page dialog flow.
 */
export function openAddDependencyDialog({ primaryCardId } = {}) {
  const store = {
    step: 1,
    primaryCard: null,
    relationType: 'depends_on',
    relatedCard: null,
    fieldErrors: {
      primary: '',
      related: '',
    },
    error: '',
    validating: false,
    submitting: false,
    requestId: createRequestId(),
  };

  let primaryCombobox = null;
  let relatedCombobox = null;
  let dialogApi = null;
  let contentSlot = null;
  let liveRegionEl = null;
  let isDisposed = false;

  function announceStep(text) {
    if (liveRegionEl) {
      liveRegionEl.textContent = text;
    }
  }

  function destroyComboboxes() {
    if (primaryCombobox) {
      primaryCombobox.destroy();
      primaryCombobox = null;
    }
    if (relatedCombobox) {
      relatedCombobox.destroy();
      relatedCombobox = null;
    }
  }

  function clearErrors() {
    store.fieldErrors = { primary: '', related: '' };
    store.error = '';
  }

  function renderStep1(focusTarget = 'control') {
    dialogApi.setHeaderTitleVisible(true);
    dialogApi.setTitle(ADD_DEPENDENCY_COPY.stepTitles[1]);
    dialogApi.setLabelledBy('cd-dialog-title');

    const form = document.createElement('div');
    form.className = 'add-dep-step';

    // 1. Primary card combobox
    const primaryGroup = document.createElement('div');
    primaryGroup.className = 'form-field';

    const primaryLabel = document.createElement('label');
    primaryLabel.id = 'add-dep-primary-label';
    primaryLabel.className = 'form-label';
    primaryLabel.setAttribute('for', 'add-dep-primary-input');
    primaryLabel.appendChild(document.createTextNode(`${ADD_DEPENDENCY_COPY.primaryFieldLabel} `));
    const req1 = document.createElement('span');
    req1.className = 'required-star';
    req1.setAttribute('aria-hidden', 'true');
    req1.textContent = ADD_DEPENDENCY_COPY.requiredSymbol;
    primaryLabel.appendChild(req1);

    const primaryErrorEl = document.createElement('p');
    primaryErrorEl.id = 'add-dep-primary-error';
    primaryErrorEl.className = 'field-error';
    primaryErrorEl.hidden = !store.fieldErrors.primary;
    primaryErrorEl.textContent = store.fieldErrors.primary;

    primaryCombobox = createCardCombobox({
      id: 'add-dep-primary-input',
      labelId: 'add-dep-primary-label',
      placeholder: ADD_DEPENDENCY_COPY.primaryPlaceholder,
      selectedCard: store.primaryCard,
      excludeId: null,
      errorId: 'add-dep-primary-error',
      searchFn: searchCards,
      onInputChange: () => {
        if (store.fieldErrors.primary || store.error) {
          clearErrors();
          primaryErrorEl.hidden = true;
          primaryErrorEl.textContent = '';
          primaryCombobox?.setError('');
          updateAlertBanner();
        }
      },
      onSelect: (card) => {
        store.primaryCard = card;
        if (card && store.relatedCard?.id === card.id) {
          store.relatedCard = null;
          relatedCombobox?.setSelectedCard(null);
        }
        relatedCombobox?.setExcludeId(card?.id ?? null);
        clearErrors();
        syncStep1ErrorUI();
      },
    });
    primaryCombobox.setError(store.fieldErrors.primary);

    primaryGroup.appendChild(primaryLabel);
    primaryGroup.appendChild(primaryCombobox.element);
    primaryGroup.appendChild(primaryErrorEl);
    form.appendChild(primaryGroup);

    // 2. Relationship type radiogroup
    const relationGroup = document.createElement('div');
    relationGroup.className = 'form-field';

    const relationLabel = document.createElement('div');
    relationLabel.id = 'add-dep-relation-label';
    relationLabel.className = 'form-label';
    relationLabel.appendChild(
      document.createTextNode(`${ADD_DEPENDENCY_COPY.relationFieldLabel} `)
    );
    const req2 = document.createElement('span');
    req2.className = 'required-star';
    req2.setAttribute('aria-hidden', 'true');
    req2.textContent = ADD_DEPENDENCY_COPY.requiredSymbol;
    relationLabel.appendChild(req2);

    const radioGroup = document.createElement('div');
    radioGroup.className = 'relation-radiogroup';
    radioGroup.setAttribute('role', 'radiogroup');
    radioGroup.setAttribute('aria-labelledby', 'add-dep-relation-label');
    radioGroup.setAttribute('aria-required', 'true');

    const radioChips = [];
    for (const option of RELATION_TYPES) {
      const chip = document.createElement('label');
      chip.className =
        store.relationType === option.id ? 'relation-chip is-selected' : 'relation-chip';

      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'addDepRelationType';
      radio.value = option.id;
      radio.className = 'relation-radio-input';
      radio.checked = store.relationType === option.id;

      radio.addEventListener('change', () => {
        if (!radio.checked) return;
        store.relationType = option.id;
        radioChips.forEach(({ chipEl, radioEl }) => {
          chipEl.classList.toggle('is-selected', radioEl.checked);
        });
        clearErrors();
        syncStep1ErrorUI();
      });

      const dot = document.createElement('span');
      dot.className = 'relation-radio-dot';
      dot.setAttribute('aria-hidden', 'true');

      const text = document.createElement('span');
      text.textContent = option.label;

      chip.appendChild(radio);
      chip.appendChild(dot);
      chip.appendChild(text);
      radioChips.push({ chipEl: chip, radioEl: radio });
      radioGroup.appendChild(chip);
    }

    relationGroup.appendChild(relationLabel);
    relationGroup.appendChild(radioGroup);
    form.appendChild(relationGroup);

    // 3. Related card combobox
    const relatedGroup = document.createElement('div');
    relatedGroup.className = 'form-field';

    const relatedLabel = document.createElement('label');
    relatedLabel.id = 'add-dep-related-label';
    relatedLabel.className = 'form-label';
    relatedLabel.setAttribute('for', 'add-dep-related-input');
    relatedLabel.appendChild(document.createTextNode(`${ADD_DEPENDENCY_COPY.relatedFieldLabel} `));
    const req3 = document.createElement('span');
    req3.className = 'required-star';
    req3.setAttribute('aria-hidden', 'true');
    req3.textContent = ADD_DEPENDENCY_COPY.requiredSymbol;
    relatedLabel.appendChild(req3);

    const relatedErrorEl = document.createElement('p');
    relatedErrorEl.id = 'add-dep-related-error';
    relatedErrorEl.className = 'field-error';
    relatedErrorEl.hidden = !store.fieldErrors.related;
    relatedErrorEl.textContent = store.fieldErrors.related;

    relatedCombobox = createCardCombobox({
      id: 'add-dep-related-input',
      labelId: 'add-dep-related-label',
      placeholder: ADD_DEPENDENCY_COPY.relatedPlaceholder,
      selectedCard: store.relatedCard,
      excludeId: store.primaryCard?.id ?? null,
      errorId: 'add-dep-related-error',
      searchFn: searchCards,
      onInputChange: () => {
        if (store.fieldErrors.related || store.error) {
          clearErrors();
          relatedErrorEl.hidden = true;
          relatedErrorEl.textContent = '';
          relatedCombobox?.setError('');
          updateAlertBanner();
        }
      },
      onSelect: (card) => {
        store.relatedCard = card;
        clearErrors();
        syncStep1ErrorUI();
      },
    });
    relatedCombobox.setError(store.fieldErrors.related);

    relatedGroup.appendChild(relatedLabel);
    relatedGroup.appendChild(relatedCombobox.element);
    relatedGroup.appendChild(relatedErrorEl);
    form.appendChild(relatedGroup);

    // Storage capacity warning notice (shown only when ratio >= WARN_RATIO)
    const usageNoticeEl = document.createElement('div');
    usageNoticeEl.className = 'storage-warning-notice';
    usageNoticeEl.setAttribute('role', 'status');
    usageNoticeEl.hidden = true;
    form.appendChild(usageNoticeEl);

    getUsage()
      .then((usage) => {
        if (isDisposed || store.step !== 1 || !usageNoticeEl.isConnected) return;
        if (usage && !usage.error && usage.ratio >= WARN_RATIO) {
          usageNoticeEl.textContent = formatStorageWarning(usage.count, usage.capacity);
          usageNoticeEl.hidden = false;
        } else {
          usageNoticeEl.textContent = '';
          usageNoticeEl.hidden = true;
        }
      })
      .catch(() => {
        if (usageNoticeEl.isConnected) {
          usageNoticeEl.textContent = '';
          usageNoticeEl.hidden = true;
        }
      });

    // Summary alert
    const alertEl = document.createElement('div');
    alertEl.className = 'dialog-alert';
    alertEl.setAttribute('role', 'alert');
    alertEl.hidden = !store.error;
    alertEl.textContent = store.error;
    form.appendChild(alertEl);

    function updateAlertBanner() {
      alertEl.hidden = !store.error;
      alertEl.textContent = store.error;
    }

    function syncStep1ErrorUI() {
      primaryErrorEl.hidden = !store.fieldErrors.primary;
      primaryErrorEl.textContent = store.fieldErrors.primary;
      primaryCombobox?.setError(store.fieldErrors.primary);

      relatedErrorEl.hidden = !store.fieldErrors.related;
      relatedErrorEl.textContent = store.fieldErrors.related;
      relatedCombobox?.setError(store.fieldErrors.related);

      updateAlertBanner();
    }

    // Footer buttons
    const actions = document.createElement('div');
    actions.className = 'dialog-footer-actions';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'dialog-secondary-btn';
    cancelBtn.textContent = ADD_DEPENDENCY_COPY.cancelLabel;
    cancelBtn.disabled = store.validating;
    cancelBtn.addEventListener('click', () => {
      dialogApi.close();
    });

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'dialog-primary-btn';
    nextBtn.textContent = store.validating
      ? ADD_DEPENDENCY_COPY.validatingLabel
      : ADD_DEPENDENCY_COPY.nextLabel;
    nextBtn.disabled = store.validating;
    if (store.validating) {
      nextBtn.setAttribute('aria-disabled', 'true');
    }

    nextBtn.addEventListener('click', async () => {
      if (store.validating) return;
      clearErrors();

      if (!store.primaryCard) {
        store.fieldErrors.primary = ADD_DEPENDENCY_ERRORS.primaryRequired;
      }
      if (!store.relatedCard) {
        store.fieldErrors.related = ADD_DEPENDENCY_ERRORS.relatedRequired;
      }

      if (store.fieldErrors.primary || store.fieldErrors.related) {
        store.error = store.fieldErrors.primary || store.fieldErrors.related;
        syncStep1ErrorUI();
        if (store.fieldErrors.primary) {
          primaryCombobox.inputEl.focus();
        } else {
          relatedCombobox.inputEl.focus();
        }
        return;
      }

      if (store.primaryCard.id === store.relatedCard.id) {
        store.fieldErrors.related = ADD_DEPENDENCY_ERRORS.same_card;
        store.error = ADD_DEPENDENCY_ERRORS.same_card;
        syncStep1ErrorUI();
        relatedCombobox.inputEl.focus();
        return;
      }

      store.validating = true;
      nextBtn.disabled = true;
      nextBtn.setAttribute('aria-disabled', 'true');
      nextBtn.textContent = ADD_DEPENDENCY_COPY.validatingLabel;
      cancelBtn.disabled = true;

      let result;
      try {
        result = await validateDependency({
          primaryId: store.primaryCard.id,
          relatedId: store.relatedCard.id,
          relationType: store.relationType,
        });
      } catch {
        if (isDisposed || store.step !== 1) return;
        store.validating = false;
        nextBtn.disabled = false;
        nextBtn.removeAttribute('aria-disabled');
        nextBtn.textContent = ADD_DEPENDENCY_COPY.nextLabel;
        cancelBtn.disabled = false;
        store.error = ADD_DEPENDENCY_ERRORS.validateFailed;
        syncStep1ErrorUI();
        return;
      }

      if (isDisposed || store.step !== 1) return;

      store.validating = false;
      nextBtn.disabled = false;
      nextBtn.removeAttribute('aria-disabled');
      nextBtn.textContent = ADD_DEPENDENCY_COPY.nextLabel;
      cancelBtn.disabled = false;

      if (!result?.ok) {
        const message = result?.message || ADD_DEPENDENCY_ERRORS.validateFailed;
        store.error = message;
        if (result?.code === 'same_card') {
          store.fieldErrors.related = message;
        }
        syncStep1ErrorUI();
        return;
      }

      store.step = 2;
      store.error = '';
      renderStep();
    });

    actions.appendChild(cancelBtn);
    actions.appendChild(nextBtn);
    form.appendChild(actions);

    contentSlot.appendChild(form);
    announceStep(ADD_DEPENDENCY_COPY.stepAnnouncements[1]);

    dialogApi.headingEl.tabIndex = -1;
    dialogApi.headingEl.focus();
  }

  function renderStep2() {
    dialogApi.setHeaderTitleVisible(true);
    dialogApi.setTitle(ADD_DEPENDENCY_COPY.stepTitles[2]);
    dialogApi.setLabelledBy('cd-dialog-title');

    const stepEl = document.createElement('div');
    stepEl.className = 'add-dep-step';

    // Card comparison row
    const reviewRow = document.createElement('div');
    reviewRow.className = 'review-cards-row';

    function buildCardTile(card) {
      const tile = document.createElement('div');
      tile.className = 'review-card-tile';
      tile.appendChild(createIconSpan('card', 'review-card-icon'));

      const title = document.createElement('div');
      title.className = 'review-card-title';
      title.textContent = card?.title ?? '';
      tile.appendChild(title);
      return tile;
    }

    const centerCol = document.createElement('div');
    centerCol.className = 'review-relation-col';

    const relationMeta =
      RELATION_TYPES.find((item) => item.id === store.relationType) ?? RELATION_TYPES[0];
    const pill = document.createElement('span');
    pill.className = 'review-relation-pill';
    pill.textContent = relationMeta.label;

    const arrow = document.createElement('span');
    arrow.className = 'review-relation-arrow';
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '→';

    centerCol.appendChild(pill);
    centerCol.appendChild(arrow);

    reviewRow.appendChild(buildCardTile(store.primaryCard));
    reviewRow.appendChild(centerCol);
    reviewRow.appendChild(buildCardTile(store.relatedCard));
    stepEl.appendChild(reviewRow);

    const divider = document.createElement('hr');
    divider.className = 'review-divider';
    stepEl.appendChild(divider);

    const summaryWrap = document.createElement('div');
    summaryWrap.className = 'review-summary';

    const intro = document.createElement('div');
    intro.className = 'review-summary-intro';
    intro.textContent = ADD_DEPENDENCY_COPY.reviewIntro;

    const sentenceLine = document.createElement('div');
    sentenceLine.className = 'review-summary-line';
    sentenceLine.appendChild(createIconSpan('check', 'review-check-icon'));

    const sentenceText = document.createElement('span');
    sentenceText.className = 'review-summary-text';
    sentenceText.textContent = buildReviewSentence(
      store.relationType,
      store.primaryCard?.title ?? '',
      store.relatedCard?.title ?? ''
    );
    sentenceLine.appendChild(sentenceText);

    summaryWrap.appendChild(intro);
    summaryWrap.appendChild(sentenceLine);
    stepEl.appendChild(summaryWrap);

    const alertEl = document.createElement('div');
    alertEl.className = 'dialog-alert';
    alertEl.setAttribute('role', 'alert');
    alertEl.hidden = !store.error;
    alertEl.textContent = store.error;
    stepEl.appendChild(alertEl);

    const actions = document.createElement('div');
    actions.className = 'dialog-footer-actions';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'dialog-secondary-btn';
    backBtn.textContent = ADD_DEPENDENCY_COPY.backLabel;
    backBtn.disabled = store.submitting;
    backBtn.addEventListener('click', () => {
      if (store.submitting) return;
      store.step = 1;
      store.error = '';
      renderStep('heading');
    });

    const submitBtn = document.createElement('button');
    submitBtn.type = 'button';
    submitBtn.className = 'dialog-primary-btn';
    submitBtn.textContent = store.submitting
      ? ADD_DEPENDENCY_COPY.submittingLabel
      : ADD_DEPENDENCY_COPY.submitLabel;
    submitBtn.disabled = store.submitting;
    if (store.submitting) {
      submitBtn.setAttribute('aria-disabled', 'true');
    }

    function setSubmittingUI(submitting) {
      store.submitting = submitting;
      backBtn.disabled = submitting;
      submitBtn.disabled = submitting;
      if (submitting) {
        backBtn.setAttribute('aria-disabled', 'true');
        submitBtn.setAttribute('aria-disabled', 'true');
        submitBtn.textContent = ADD_DEPENDENCY_COPY.submittingLabel;
      } else {
        backBtn.removeAttribute('aria-disabled');
        submitBtn.removeAttribute('aria-disabled');
        submitBtn.textContent = ADD_DEPENDENCY_COPY.submitLabel;
      }
    }

    submitBtn.addEventListener('click', async () => {
      if (store.submitting) return;
      store.error = '';
      alertEl.hidden = true;
      alertEl.textContent = '';
      setSubmittingUI(true);

      let result;
      try {
        result = await createDependency({
          primaryId: store.primaryCard.id,
          relatedId: store.relatedCard.id,
          relationType: store.relationType,
          requestId: store.requestId,
        });
      } catch (err) {
        if (isDisposed || store.step !== 2) return;
        setSubmittingUI(false);
        store.error =
          err instanceof Error && err.message
            ? err.message
            : ADD_DEPENDENCY_ERRORS.createFailed;
        alertEl.hidden = false;
        alertEl.textContent = store.error;
        return;
      }

      if (isDisposed || store.step !== 2) return;

      if (!result?.ok) {
        setSubmittingUI(false);
        store.error = result?.message || ADD_DEPENDENCY_ERRORS.createFailed;
        alertEl.hidden = false;
        alertEl.textContent = store.error;
        return;
      }

      store.submitting = false;
      bumpDataVersion();
      store.step = 3;
      renderStep();
    });

    actions.appendChild(backBtn);
    actions.appendChild(submitBtn);
    stepEl.appendChild(actions);

    contentSlot.appendChild(stepEl);
    announceStep(ADD_DEPENDENCY_COPY.stepAnnouncements[2]);
    dialogApi.headingEl.tabIndex = -1;
    dialogApi.headingEl.focus();
  }

  function renderStep3() {
    dialogApi.setHeaderTitleVisible(false);
    dialogApi.setTitle(ADD_DEPENDENCY_COPY.stepTitles[3]);
    dialogApi.setLabelledBy('add-dep-success-heading');

    const stepEl = document.createElement('div');
    stepEl.className = 'add-dep-success';

    const badge = document.createElement('div');
    badge.className = 'success-circle-badge';
    badge.appendChild(createIconSpan('check', 'success-circle-check'));
    stepEl.appendChild(badge);

    const heading = document.createElement('h2');
    heading.id = 'add-dep-success-heading';
    heading.className = 'success-heading';
    heading.tabIndex = -1;
    heading.textContent = ADD_DEPENDENCY_COPY.successTitle;
    stepEl.appendChild(heading);

    const desc = document.createElement('p');
    desc.className = 'success-description';
    desc.textContent = ADD_DEPENDENCY_COPY.successDescription;
    stepEl.appendChild(desc);

    const actions = document.createElement('div');
    actions.className = 'success-actions';

    const addAnotherBtn = document.createElement('button');
    addAnotherBtn.type = 'button';
    addAnotherBtn.className = 'dialog-primary-btn';
    addAnotherBtn.textContent = ADD_DEPENDENCY_COPY.addAnotherLabel;
    addAnotherBtn.addEventListener('click', () => {
      store.step = 1;
      store.primaryCard = null;
      store.relationType = 'depends_on';
      store.relatedCard = null;
      store.requestId = createRequestId();
      clearErrors();
      renderStep('control');
    });

    const doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.className = 'dialog-secondary-btn';
    doneBtn.textContent = ADD_DEPENDENCY_COPY.doneLabel;
    doneBtn.addEventListener('click', () => {
      dialogApi.close();
    });

    actions.appendChild(addAnotherBtn);
    actions.appendChild(doneBtn);
    stepEl.appendChild(actions);

    contentSlot.appendChild(stepEl);
    announceStep(ADD_DEPENDENCY_COPY.stepAnnouncements[3]);
    heading.focus();
  }

  function renderStep(focusTarget = 'control') {
    if (!contentSlot || isDisposed) return;
    destroyComboboxes();
    contentSlot.replaceChildren();

    if (store.step === 1) {
      renderStep1(focusTarget);
    } else if (store.step === 2) {
      renderStep2();
    } else {
      renderStep3();
    }
  }

  async function preloadPrimaryCard(cardId) {
    try {
      const cards = await searchCards({ query: '', limit: 1000 });
      if (isDisposed || !Array.isArray(cards)) return;
      const match = cards.find((card) => card.id === cardId);
      if (!match || store.step !== 1 || store.primaryCard) return;

      store.primaryCard = match;
      primaryCombobox?.setSelectedCard(match);
      relatedCombobox?.setExcludeId(match.id);
    } catch {
      // Preselection failure leaves field empty without logging.
    }
  }

  dialogApi = openDialog({
    title: ADD_DEPENDENCY_COPY.stepTitles[1],
    closeAriaLabel: ADD_DEPENDENCY_COPY.closeDialogLabel,
    showCloseX: true,
    panelClassName: 'dialog-panel-add-dep',
    onClose: () => {
      isDisposed = true;
      destroyComboboxes();
    },
    renderBody: (api) => {
      dialogApi = api;

      liveRegionEl = document.createElement('div');
      liveRegionEl.className = 'sr-only';
      liveRegionEl.setAttribute('aria-live', 'polite');

      contentSlot = document.createElement('div');
      contentSlot.className = 'add-dep-content';

      api.bodyEl.appendChild(liveRegionEl);
      api.bodyEl.appendChild(contentSlot);
      renderStep('control');

      if (primaryCardId) {
        preloadPrimaryCard(primaryCardId);
      }
    },
  });

  return dialogApi;
}
