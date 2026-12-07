// Settings are per person across boards, stored in Trello member-private storage, not on our servers.

import {
  DEFAULT_SETTINGS,
  SETTINGS_COPY,
  SETTINGS_STORAGE_CONFIG,
  SETTINGS_VERSION,
} from '../../config/settings.js';
import { TRELLO_DATA_COPY } from '../../config/trelloData.js';
import { validateSettings } from '../../selectors/settings.js';

function createTypedError(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

/**
 * Tolerantly parses raw member-private storage into validated Settings.
 * Returns defaults if missing or invalid; never throws.
 */
export function parseStoredSettings(raw) {
  try {
    if (raw == null) {
      return { ...DEFAULT_SETTINGS };
    }
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ...DEFAULT_SETTINGS };
    }
    return validateSettings(parsed);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function createTrelloMemberStorageAdapter(getTrelloClient) {
  async function loadSettings() {
    const t = getTrelloClient();
    if (!t || typeof t.get !== 'function') {
      throw createTypedError('not_initialized', TRELLO_DATA_COPY.notInitializedError);
    }

    let raw;
    try {
      raw = await t.get(
        SETTINGS_STORAGE_CONFIG.scope,
        SETTINGS_STORAGE_CONFIG.visibility,
        SETTINGS_STORAGE_CONFIG.key
      );
    } catch {
      throw createTypedError('settings_read_failed', SETTINGS_COPY.readError);
    }

    return parseStoredSettings(raw);
  }

  async function saveSettings(settings) {
    const t = getTrelloClient();
    if (!t || typeof t.set !== 'function') {
      throw createTypedError('not_initialized', TRELLO_DATA_COPY.notInitializedError);
    }

    const clean = validateSettings(settings);
    const payload = JSON.stringify({
      v: SETTINGS_VERSION,
      ...clean,
    });

    try {
      await t.set(
        SETTINGS_STORAGE_CONFIG.scope,
        SETTINGS_STORAGE_CONFIG.visibility,
        SETTINGS_STORAGE_CONFIG.key,
        payload
      );
    } catch {
      throw createTypedError('settings_write_failed', SETTINGS_COPY.writeError);
    }
  }

  return {
    loadSettings,
    saveSettings,
  };
}
