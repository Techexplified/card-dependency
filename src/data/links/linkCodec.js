import { RECORD_LENGTH } from '../../config/trelloData.js';

const V2_PREFIX = 'v2:';
const DAY_MS = 86400000;
const DAY_SECONDS = 86400;
const HEX_24_LOWER_RE = /^[0-9a-f]{24}$/;
const HEX_24_ANY_RE = /^[0-9a-f]{24}$/i;
const V2_RECORD_RE = /^([0-9a-f]{24})([0-9a-f]{24})(\d{5})([db])$/;

function toDayIso(dayNumber) {
  return new Date(dayNumber * DAY_MS).toISOString();
}

/**
 * Encodes normalized link objects into the compact v2 fixed-width string:
 * "v2:" + N * 54-char records (blockerId + blockedId + 5-digit UTC day + 'd'|'b').
 */
export function encodeLinks(links) {
  if (!Array.isArray(links) || links.length === 0) {
    return V2_PREFIX;
  }

  let out = V2_PREFIX;
  for (const link of links) {
    if (!link) continue;
    const blockerId = String(link.blockerId ?? '').toLowerCase();
    const blockedId = String(link.blockedId ?? '').toLowerCase();
    if (!HEX_24_LOWER_RE.test(blockerId) || !HEX_24_LOWER_RE.test(blockedId)) {
      continue;
    }

    const epochMs = Date.parse(link.createdAt);
    const day = Number.isNaN(epochMs)
      ? 0
      : Math.max(0, Math.min(99999, Math.floor(epochMs / DAY_MS)));
    const dayStr = String(day).padStart(5, '0');
    const viewChar = link.view === 'blocks' ? 'b' : 'd';

    out += `${blockerId}${blockedId}${dayStr}${viewChar}`;
  }

  return out;
}

function decodeOldTuples(value) {
  let parsed = value;
  if (typeof value === 'string') {
    try {
      parsed = JSON.parse(value);
    } catch {
      return [];
    }
  }

  if (!Array.isArray(parsed)) {
    return [];
  }

  const links = [];
  for (const tuple of parsed) {
    if (!Array.isArray(tuple) || tuple.length !== 4) continue;
    const [rawBlockerId, rawBlockedId, epochSec, viewCode] = tuple;
    if (typeof rawBlockerId !== 'string' || !HEX_24_ANY_RE.test(rawBlockerId)) continue;
    if (typeof rawBlockedId !== 'string' || !HEX_24_ANY_RE.test(rawBlockedId)) continue;
    if (typeof epochSec !== 'number' || !Number.isFinite(epochSec) || epochSec < 0) continue;
    if (viewCode !== 'd' && viewCode !== 'b') continue;

    const blockerId = rawBlockerId.toLowerCase();
    const blockedId = rawBlockedId.toLowerCase();
    const day = Math.floor(epochSec / DAY_SECONDS);

    links.push({
      id: `${blockerId}:${blockedId}`,
      blockerId,
      blockedId,
      createdAt: toDayIso(day),
      view: viewCode === 'b' ? 'blocks' : 'depends_on',
    });
  }

  return links;
}

/**
 * Decodes either v2 fixed-width storage strings or legacy JSON tuple arrays
 * into the in-memory link shape, silently dropping malformed or partial records.
 */
export function decodeLinks(value) {
  try {
    if (value == null || value === '') {
      return [];
    }

    if (typeof value === 'string' && value.startsWith(V2_PREFIX)) {
      const body = value.slice(V2_PREFIX.length);
      const recordCount = Math.floor(body.length / RECORD_LENGTH);
      const links = [];

      for (let i = 0; i < recordCount; i += 1) {
        const start = i * RECORD_LENGTH;
        const rec = body.slice(start, start + RECORD_LENGTH);
        const match = V2_RECORD_RE.exec(rec);
        if (!match) continue;

        const [, blockerId, blockedId, dayStr, viewChar] = match;
        const day = Number(dayStr);
        if (!Number.isFinite(day)) continue;

        links.push({
          id: `${blockerId}:${blockedId}`,
          blockerId,
          blockedId,
          createdAt: toDayIso(day),
          view: viewChar === 'b' ? 'blocks' : 'depends_on',
        });
      }

      return links;
    }

    return decodeOldTuples(value);
  } catch {
    return [];
  }
}
