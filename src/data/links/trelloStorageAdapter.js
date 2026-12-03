/**
 * INTERIM format: Board-level shared pluginData link storage adapter.
 *
 * Limitations:
 * - Capacity is limited (~138 links under the 7500-character v2 string limit).
 * - Board-shared storage is visible to all board members and to anyone if the board is public.
 * - Board admins can clear stored links by disabling the Power-Up.
 * - Concurrent writes from multiple users can race (re-read before write only reduces races).
 * - Waiting time counts from the UTC day the link was created in this app.
 *
 * TODO: A future server-backed adapter would replace this adapter only (via linkStore.js),
 * verifying the user's Trello token against the board and repeating validation server-side.
 */

import { ADD_DEPENDENCY_ERRORS } from '../../config/addDependency.js';
import {
  LINK_CAPACITY,
  LINK_STORAGE_CONFIG,
  MAX_STORAGE_CHARS,
  TRELLO_DATA_COPY,
} from '../../config/trelloData.js';
import { decodeLinks, encodeLinks } from './linkCodec.js';

function createTypedError(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

export function createTrelloStorageAdapter(getTrelloClient) {
  async function readLinks() {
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

    // Reading never writes (legacy v1 values stay untouched until next write).
    return decodeLinks(raw);
  }

  async function writeLinks(links) {
    const t = getTrelloClient();
    if (!t || typeof t.set !== 'function') {
      throw createTypedError('not_initialized', TRELLO_DATA_COPY.notInitializedError);
    }

    const encoded = encodeLinks(links);
    if (encoded.length > MAX_STORAGE_CHARS) {
      throw createTypedError('storage_full', TRELLO_DATA_COPY.storageFullError);
    }

    try {
      await t.set(
        LINK_STORAGE_CONFIG.scope,
        LINK_STORAGE_CONFIG.visibility,
        LINK_STORAGE_CONFIG.key,
        encoded
      );
    } catch {
      throw createTypedError('storage_write_failed', TRELLO_DATA_COPY.linkWriteError);
    }
  }

  return {
    async listLinks() {
      return readLinks();
    },

    async addLink(link) {
      // Re-read right before writing to reduce races between concurrent board users.
      const currentLinks = await readLinks();
      const targetBlocker = String(link.blockerId ?? '').toLowerCase();
      const targetBlocked = String(link.blockedId ?? '').toLowerCase();

      const duplicate = currentLinks.some(
        (existing) =>
          existing.blockerId === targetBlocker && existing.blockedId === targetBlocked
      );
      if (duplicate) {
        throw createTypedError('duplicate', ADD_DEPENDENCY_ERRORS.duplicate);
      }

      const nextLinks = [
        ...currentLinks,
        {
          id: `${targetBlocker}:${targetBlocked}`,
          blockerId: targetBlocker,
          blockedId: targetBlocked,
          createdAt: link.createdAt,
          view: link.view === 'blocks' ? 'blocks' : 'depends_on',
        },
      ];
      await writeLinks(nextLinks);

      // Re-decode the normalized record to return canonical 00:00:00 UTC createdAt.
      const decodedSaved = decodeLinks(encodeLinks([nextLinks[nextLinks.length - 1]]));
      return decodedSaved[0];
    },

    async removeLink(id) {
      const currentLinks = await readLinks();
      const targetId = String(id ?? '').toLowerCase();
      const nextLinks = currentLinks.filter((link) => link.id !== targetId);
      if (nextLinks.length === currentLinks.length) {
        return false;
      }
      await writeLinks(nextLinks);
      return true;
    },

    async getUsage() {
      const currentLinks = await readLinks();
      const count = currentLinks.length;
      const capacity = LINK_CAPACITY;
      return {
        count,
        capacity,
        ratio: capacity > 0 ? count / capacity : 0,
      };
    },
  };
}
