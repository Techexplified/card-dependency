import { createIconSpan } from './icons.js';

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

let activeDialogCleanup = null;

/**
 * Opens an accessible in-page modal dialog with focus trapping, Escape handling,
 * optional top-right close X button, and focus restoration back to the opener.
 */
export function openDialog({
  title = '',
  message = '',
  closeLabel = 'Close',
  closeAriaLabel = 'Close dialog',
  triggerEl = null,
  showCloseX = false,
  panelClassName = '',
  renderBody = null,
  onClose = null,
}) {
  if (activeDialogCleanup) {
    activeDialogCleanup();
  }

  const returnFocusEl =
    triggerEl instanceof HTMLElement
      ? triggerEl
      : document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

  const backdrop = document.createElement('div');
  backdrop.className = 'dialog-backdrop';

  const dialog = document.createElement('div');
  dialog.className = panelClassName ? `dialog-panel ${panelClassName}` : 'dialog-panel';
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', 'cd-dialog-title');

  const headerEl = document.createElement('div');
  headerEl.className = showCloseX ? 'dialog-header' : 'dialog-header dialog-header-plain';

  const heading = document.createElement('h2');
  heading.id = 'cd-dialog-title';
  heading.className = 'dialog-title';
  heading.textContent = title;
  headerEl.appendChild(heading);

  let closeXBtn = null;
  if (showCloseX) {
    closeXBtn = document.createElement('button');
    closeXBtn.type = 'button';
    closeXBtn.className = 'dialog-x-btn';
    closeXBtn.setAttribute('aria-label', closeAriaLabel);
    closeXBtn.appendChild(createIconSpan('close', 'dialog-x-icon'));
    headerEl.appendChild(closeXBtn);
  }

  dialog.appendChild(headerEl);

  const bodyEl = document.createElement('div');
  bodyEl.className = 'dialog-custom-body';
  dialog.appendChild(bodyEl);

  let isClosed = false;

  function close() {
    if (isClosed) return;
    isClosed = true;
    document.removeEventListener('keydown', onKeyDown, true);
    backdrop.remove();
    activeDialogCleanup = null;
    if (onClose) {
      onClose();
    }
    if (returnFocusEl && document.contains(returnFocusEl)) {
      returnFocusEl.focus();
    }
  }

  function onKeyDown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }

    if (event.key === 'Tab') {
      const focusable = Array.from(dialog.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
        (el) => el.offsetParent !== null || el === document.activeElement
      );
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  }

  if (closeXBtn) {
    closeXBtn.addEventListener('click', close);
  }

  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop) {
      close();
    }
  });
  document.addEventListener('keydown', onKeyDown, true);
  activeDialogCleanup = close;

  if (renderBody) {
    document.body.appendChild(backdrop);
    backdrop.appendChild(dialog);
    renderBody({
      bodyEl,
      dialogEl: dialog,
      headingEl: heading,
      close,
      setTitle(nextTitle) {
        heading.textContent = nextTitle;
      },
      setHeaderTitleVisible(visible) {
        heading.className = visible ? 'dialog-title' : 'dialog-title sr-only';
        headerEl.className = visible
          ? 'dialog-header'
          : 'dialog-header dialog-header-compact';
      },
      setLabelledBy(id) {
        dialog.setAttribute('aria-labelledby', id);
      },
    });
  } else {
    const body = document.createElement('p');
    body.className = 'dialog-body';
    body.textContent = message;

    const actions = document.createElement('div');
    actions.className = 'dialog-actions';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'dialog-close-btn';
    closeBtn.textContent = closeLabel;
    closeBtn.addEventListener('click', close);

    actions.appendChild(closeBtn);
    bodyEl.appendChild(body);
    bodyEl.appendChild(actions);

    backdrop.appendChild(dialog);
    document.body.appendChild(backdrop);
    closeBtn.focus();
  }

  return { close };
}
