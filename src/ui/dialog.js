const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

let activeDialogCleanup = null;

/**
 * Opens an accessible in-page modal dialog with focus trapping, Escape handling,
 * and focus restoration back to the triggering element.
 */
export function openDialog({ title, message, closeLabel = 'Close', triggerEl = null }) {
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
  dialog.className = 'dialog-panel';
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', 'cd-dialog-title');

  const heading = document.createElement('h2');
  heading.id = 'cd-dialog-title';
  heading.className = 'dialog-title';
  heading.textContent = title;

  const body = document.createElement('p');
  body.className = 'dialog-body';
  body.textContent = message;

  const actions = document.createElement('div');
  actions.className = 'dialog-actions';

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'dialog-close-btn';
  closeBtn.textContent = closeLabel;

  actions.appendChild(closeBtn);
  dialog.appendChild(heading);
  dialog.appendChild(body);
  dialog.appendChild(actions);
  backdrop.appendChild(dialog);
  document.body.appendChild(backdrop);

  function close() {
    document.removeEventListener('keydown', onKeyDown, true);
    backdrop.remove();
    activeDialogCleanup = null;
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
      const focusable = Array.from(dialog.querySelectorAll(FOCUSABLE_SELECTOR));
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

  closeBtn.addEventListener('click', close);
  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop) {
      close();
    }
  });
  document.addEventListener('keydown', onKeyDown, true);

  activeDialogCleanup = close;
  closeBtn.focus();

  return close;
}
