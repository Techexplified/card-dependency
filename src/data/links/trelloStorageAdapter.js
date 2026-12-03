/**
 * INTERIM ONLY: Board-level shared pluginData link storage adapter.
 *
 * Limitations:
 * - Capacity is limited (~100 links under the 7500-character guard).
 * - Shared storage is visible to all board members (and to anyone if the board is public).
 * - Board admins can clear stored links by disabling the Power-Up.
 * - Concurrent writes from multiple users can race (re-read before write only reduces races).
 *
 * TODO: Replace with the Neon-backed API adapter, which must verify the user's Trello token
 * against the board and repeat validation server-side. linkStore.js keeps that swap isolated
 * to this adapter layer.
 */

import { ADD_DEPENDENCY_ERRORS } from '../../config/addDependency.js';
import {
  getNowMs,
  LINK_STORAGE_CONFIG,
  TRELLO_DATA_COPY,
} from '../../config/trelloData.js';

const HEX_24_RE = /^[0-9a-f]{24}$/i;

function createTypedError(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

function isValidTuple(entry) {
  if (!Array.isArray(entry) || entry.length !== 4) return false;
  const [blockerId, blockedId, epochSec, viewCode] = entry;
  if (typeof blockerId !== 'string' || !HEX_24_RE.test(blockerId)) return false;
  if (typeof blockedId !== 'string' || !HEX_24_RE.test(blockedId)) return false;
  if (typeof epochSec !== 'number' || !Number.isFinite(epochSec) || epochSec < 0) return false;
  if (viewCode !== 'd' && viewCode !== 'b') return false;
  return true;
}

function tupleToLink(tuple) {
  const [blockerId, blockedId, epochSec, viewCode] = tuple;
  return {
    id: `${blockerId}:${blockedId}`,
    blockerId,
    blockedId,
    createdAt: new Date(epochSec * 1000).toISOString(),
    view: viewCode === 'b' ? 'blocks' : 'depends_on',
  };
}

function linkToTuple(link) {
  const parsedMs = Date.parse(link.createdAt);
  const epochSec = Number.isNaN(parsedMs)
    ? Math.floor(getNowMs() / 1000)
    : Math.max(0, Math.floor(parsedMs / 1000));
  const viewCode = link.view === 'blocks' ? 'b' : 'd';
  return [link.blockerId, link.blockedId, epochSec, viewCode];
}

function parseRawTuples(raw) {
  if (raw == null || raw === '') return [];
  let parsed = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(isValidTuple);
}

export function createTrelloStorageAdapter(getTrelloClient) {
  async function readTuples() {
    const t = getTrelloClient();
    if (!t || typeof t.get !== 'function') {
      throw createTypedError('not_initialized', TRELLO_DATA_COPY.notInitializedError);
    }

    let raw;
    try {
      raw = await t.get(
        LINK_STORAGE_CONFIG.scope,
        LINK_STORAGE_CONFIG.visibility,
        LINK_STORAGE_CONFIG.key
      );
    } catch {
      throw createTypedError('storage_read_failed', TRELLO_DATA_COPY.linkReadError);
    }

    return parseRawTuples(raw);
  }

  async function writeTuples(tuples) {
    const t = getTrelloClient();
    if (!t || typeof t.set !== 'function') {
      throw createTypedError('not_initialized', TRELLO_DATA_COPY.notInitializedError);
    }

    const serialized = JSON.stringify(tuples);
    if (serialized.length > LINK_STORAGE_CONFIG.maxSerializedChars) {
      throw createTypedError('storage_full', TRELLO_DATA_COPY.storageFullError);
    }

    try {
      await t.set(
        LINK_STORAGE_CONFIG.scope,
        LINK_STORAGE_CONFIG.visibility,
        LINK_STORAGE_CONFIG.key,
        serialized
      );
    } catch {
      throw createTypedError('storage_write_failed', TRELLO_DATA_COPY.linkWriteError);
    }
  }

  return {
    async listLinks() {
      const tuples = await readTuples();
      return tuples.map(tupleToLink);
    },

    async addLink(link) {
      // Re-read right before writing to reduce races between concurrent board users.
      const currentTuples = await readTuples();
      const duplicate = currentTuples.some(
        ([blockerId, blockedId]) =>
          blockerId === link.blockerId && blockedId === link.blockedId
      );
      if (duplicate) {
        throw createTypedError('duplicate', ADD_DEPENDENCY_ERRORS.duplicate);
      }

      const nextTuples = [...currentTuples, linkToTuple(link)];
      await writeTuples(nextTuples);

      const savedTuple = nextTuples[nextTuples.length - 1];
      return tupleToLink(savedTuple);
    },

    async removeLink(id) {
      const currentTuples = await readTuples();
      const nextTuples = currentTuples.filter(
        ([blockerId, blockedId]) => `${blockerId}:${blockedId}` !== id
      );
      if (nextTuples.length === currentTuples.length) {
        return false;
      }
      await writeTuples(nextTuples);
      return true;
    },
  };
}
