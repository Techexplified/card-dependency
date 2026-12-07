import { DEFAULT_SETTINGS, SETTINGS_COPY } from '../config/settings.js';
import { validateSettings } from '../selectors/settings.js';

let stubSettings = { ...DEFAULT_SETTINGS };

function getStubMode() {
  if (typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get('stub');
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createTypedError(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

export async function loadSettings() {
  const mode = getStubMode();
  if (mode === 'slow') {
    await wait(450);
  }
  if (mode === 'error' || mode === 'settingsError') {
    throw createTypedError('settings_read_failed', SETTINGS_COPY.readError);
  }
  return { ...stubSettings };
}

export async function saveSettings(settings) {
  const mode = getStubMode();
  if (mode === 'slow') {
    await wait(450);
  }
  if (mode === 'error' || mode === 'saveError' || mode === 'settingsError') {
    throw createTypedError('settings_write_failed', SETTINGS_COPY.writeError);
  }
  stubSettings = validateSettings(settings);
}
