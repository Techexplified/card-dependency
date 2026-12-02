/**
 * Pure normalization and graph-validation selectors for card dependency links.
 * No Trello calls so the same rules work on stub data and real backend data.
 */

/**
 * Normalizes a directional UI selection into a canonical { blockerId, blockedId } link.
 * - depends_on: related card blocks primary card ({ blockerId: relatedId, blockedId: primaryId })
 * - blocks: primary card blocks related card ({ blockerId: primaryId, blockedId: relatedId })
 */
export function toLink(primaryId, relatedId, relationType) {
  if (relationType === 'blocks') {
    return { blockerId: primaryId, blockedId: relatedId };
  }
  return { blockerId: relatedId, blockedId: primaryId };
}

export function isSameCard(primaryId, relatedId) {
  return Boolean(primaryId && relatedId && primaryId === relatedId);
}

/**
 * Returns true if the normalized { blockerId, blockedId } link already exists.
 * Because "A depends on B" and "B blocks A" normalize to the same { blockerId, blockedId },
 * inverse-direction entries of the same dependency match here too.
 */
export function isDuplicate(links, candidateLink) {
  if (!candidateLink) return false;
  return links.some(
    (existing) =>
      existing.blockerId === candidateLink.blockerId &&
      existing.blockedId === candidateLink.blockedId
  );
}

/**
 * Graph search checking whether adding blockerId -> blockedId creates a cycle.
 * Returns true if blockedId can already reach blockerId through existing links.
 * Uses a visited set so it always terminates even if existing links contain a cycle.
 */
export function wouldCreateCycle(links, candidateLink) {
  if (!candidateLink) return false;
  if (candidateLink.blockerId === candidateLink.blockedId) return true;

  const adjacency = new Map();
  for (const link of links) {
    if (!adjacency.has(link.blockerId)) {
      adjacency.set(link.blockerId, new Set());
    }
    adjacency.get(link.blockerId).add(link.blockedId);
  }

  const visited = new Set([candidateLink.blockedId]);
  const queue = [candidateLink.blockedId];

  while (queue.length > 0) {
    const current = queue.shift();
    if (current === candidateLink.blockerId) {
      return true;
    }

    const nextIds = adjacency.get(current);
    if (!nextIds) continue;

    for (const nextId of nextIds) {
      if (!visited.has(nextId)) {
        visited.add(nextId);
        queue.push(nextId);
      }
    }
  }

  return false;
}

/**
 * Validates a candidate dependency against an existing list of normalized links.
 */
export function validateDependencyLink(links, { primaryId, relatedId, relationType }, messages) {
  if (isSameCard(primaryId, relatedId)) {
    return { ok: false, code: 'same_card', message: messages.same_card };
  }

  const candidateLink = toLink(primaryId, relatedId, relationType);

  if (isDuplicate(links, candidateLink)) {
    return { ok: false, code: 'duplicate', message: messages.duplicate };
  }

  if (wouldCreateCycle(links, candidateLink)) {
    return { ok: false, code: 'cycle', message: messages.cycle };
  }

  return { ok: true };
}
