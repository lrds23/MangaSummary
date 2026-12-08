(() => {
  const S = (globalThis.__CT_Security = globalThis.__CT_Security || {});
  const { VALID_STATUSES } = S;

  const generateUniqueId = (usedIds) => {
    let candidate = '';
    do {
      candidate = `rd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    } while (usedIds.has(candidate));
    return candidate;
  };

  const isValidTimestamp = (val) => {
    const num = Number(val);
    return Number.isFinite(num) && num > 0;
  };

  const auditAndRepairReadings = (readings) => {
    const list = Array.isArray(readings) ? readings : [];
    const issues = [];
    const fixedIndices = new Set();
    const seenIds = new Set();
    const repaired = [];

    let invalidEntriesCount = 0;
    let missingIdCount = 0;
    let duplicateIdCount = 0;
    let invalidTimestampCount = 0;
    let missingTitleCount = 0;
    let invalidStatusCount = 0;
    let invalidRatingCount = 0;
    let invalidArraysCount = 0;
    let selfLinksRemoved = 0;
    let danglingLinksRemoved = 0;
    let asymmetricLinksFixed = 0;

    for (const rawItem of list) {
      if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
        invalidEntriesCount++;
        continue;
      }

      const item = { ...rawItem };
      const idx = repaired.length;
      let touched = false;

      // ID validation & deduplication
      const rawId = typeof item.id === 'string' || typeof item.id === 'number' ? String(item.id).trim() : '';
      if (!rawId) {
        item.id = generateUniqueId(seenIds);
        missingIdCount++;
        touched = true;
      } else if (seenIds.has(rawId)) {
        item.id = generateUniqueId(seenIds);
        duplicateIdCount++;
        touched = true;
      } else {
        item.id = rawId;
      }
      seenIds.add(item.id);

      // Timestamps
      const now = Date.now();
      const hasValidCreated = isValidTimestamp(item.createdAt);
      const hasValidUpdated = isValidTimestamp(item.updatedAt);

      if (!hasValidCreated && !hasValidUpdated) {
        item.createdAt = now;
        item.updatedAt = now;
        invalidTimestampCount++;
        touched = true;
      } else if (!hasValidCreated) {
        item.createdAt = Number(item.updatedAt);
        invalidTimestampCount++;
        touched = true;
      } else if (!hasValidUpdated) {
        item.updatedAt = Number(item.createdAt);
        invalidTimestampCount++;
        touched = true;
      } else {
        item.createdAt = Number(item.createdAt);
        item.updatedAt = Number(item.updatedAt);
      }

      // Title
      const rawTitle = typeof item.title === 'string' ? item.title.trim() : '';
      if (!rawTitle) {
        item.title = 'Sem título';
        missingTitleCount++;
        touched = true;
      } else if (item.title !== rawTitle) {
        item.title = rawTitle;
        touched = true;
      }

      // Status
      if (!VALID_STATUSES.includes(item.status)) {
        item.status = 'Lendo';
        invalidStatusCount++;
        touched = true;
      }

      // Rating clamped 0..5
      const rawRating = item.rating;
      const numRating = Number(rawRating);
      if (rawRating === undefined || rawRating === null || rawRating === '') {
        if (rawRating !== 0) {
          item.rating = 0;
        }
      } else if (!Number.isFinite(numRating) || numRating < 0 || numRating > 5) {
        item.rating = Number.isFinite(numRating) ? Math.max(0, Math.min(5, numRating)) : 0;
        invalidRatingCount++;
        touched = true;
      }

      // Array normalizations: history, altUrls, relatedIds
      if (!Array.isArray(item.history)) {
        item.history = [];
        invalidArraysCount++;
        touched = true;
      } else {
        const cleanHistory = item.history.filter(
          (h) => h && typeof h === 'object' && !Array.isArray(h) && String(h.chapter || '').trim() !== ''
        );
        if (cleanHistory.length !== item.history.length) {
          item.history = cleanHistory;
          invalidArraysCount++;
          touched = true;
        }
      }

      if (!Array.isArray(item.altUrls)) {
        item.altUrls = [];
        invalidArraysCount++;
        touched = true;
      } else {
        const cleanAltUrls = item.altUrls.filter((u) => {
          if (typeof u === 'string') return u.trim().length > 0;
          if (u && typeof u === 'object' && !Array.isArray(u)) {
            return typeof u.url === 'string' && u.url.trim().length > 0;
          }
          return false;
        });
        if (cleanAltUrls.length !== item.altUrls.length) {
          item.altUrls = cleanAltUrls;
          invalidArraysCount++;
          touched = true;
        }
      }

      if (!Array.isArray(item.relatedIds)) {
        item.relatedIds = [];
        invalidArraysCount++;
        touched = true;
      } else {
        const cleanRel = [];
        const relSet = new Set();
        for (const r of item.relatedIds) {
          const rid = typeof r === 'string' || typeof r === 'number' ? String(r).trim() : '';
          if (rid && !relSet.has(rid)) {
            relSet.add(rid);
            cleanRel.push(rid);
          }
        }
        if (cleanRel.length !== item.relatedIds.length) {
          item.relatedIds = cleanRel;
          invalidArraysCount++;
          touched = true;
        }
      }

      if (touched) fixedIndices.add(idx);
      repaired.push(item);
    }

    // Second pass: repair relatedIds (self-links, dangling IDs, bidirectional symmetry)
    const byId = new Map(repaired.map((item, idx) => [item.id, { item, idx }]));

    for (let idx = 0; idx < repaired.length; idx++) {
      const item = repaired[idx];
      const filtered = [];
      for (const rid of item.relatedIds) {
        if (rid === item.id) {
          selfLinksRemoved++;
          fixedIndices.add(idx);
          continue;
        }
        if (!byId.has(rid)) {
          danglingLinksRemoved++;
          fixedIndices.add(idx);
          continue;
        }
        filtered.push(rid);
      }
      item.relatedIds = filtered;
    }

    for (let idx = 0; idx < repaired.length; idx++) {
      const item = repaired[idx];
      for (const rid of item.relatedIds) {
        const targetEntry = byId.get(rid);
        if (targetEntry && !targetEntry.item.relatedIds.includes(item.id)) {
          targetEntry.item.relatedIds = [...targetEntry.item.relatedIds, item.id];
          asymmetricLinksFixed++;
          fixedIndices.add(targetEntry.idx);
        }
      }
    }

    // Build concise Portuguese report
    if (invalidEntriesCount > 0) {
      issues.push(`${invalidEntriesCount} registro(s) inválido(s) removido(s)`);
    }
    if (missingIdCount > 0) {
      issues.push(`${missingIdCount} leitura(s) sem ID corrigida(s)`);
    }
    if (duplicateIdCount > 0) {
      issues.push(`${duplicateIdCount} ID(s) duplicado(s) regenerado(s)`);
    }
    if (invalidTimestampCount > 0) {
      issues.push(`${invalidTimestampCount} data(s) inválida(s) reparada(s)`);
    }
    if (missingTitleCount > 0) {
      issues.push(`${missingTitleCount} título(s) vazio(s) preenchido(s)`);
    }
    if (invalidStatusCount > 0) {
      issues.push(`${invalidStatusCount} status inválido(s) corrigido(s)`);
    }
    if (invalidRatingCount > 0) {
      issues.push(`${invalidRatingCount} avaliação(ões) ajustada(s) para 0–5`);
    }
    if (invalidArraysCount > 0) {
      issues.push(`${invalidArraysCount} lista(s) interna(s) normalizada(s)`);
    }
    if (selfLinksRemoved > 0) {
      issues.push(`${selfLinksRemoved} auto-link(s) removido(s)`);
    }
    if (danglingLinksRemoved > 0) {
      issues.push(`${danglingLinksRemoved} link(s) relacionado(s) órfão(s) removido(s)`);
    }
    if (asymmetricLinksFixed > 0) {
      issues.push(`${asymmetricLinksFixed} link(s) relacionado(s) simetrizado(s)`);
    }

    return {
      readings: repaired,
      report: {
        total: repaired.length,
        fixedCount: fixedIndices.size + invalidEntriesCount,
        issues
      }
    };
  };

  /**
   * Remove `deletedId` from every other reading's `relatedIds` array.
   */
  const removeRelatedReference = (readings, deletedId) => {
    if (!Array.isArray(readings)) return [];
    if (!deletedId) return readings;
    return readings.map((item) => {
      if (!item || typeof item !== 'object' || !Array.isArray(item.relatedIds)) {
        return item;
      }
      if (!item.relatedIds.includes(deletedId)) {
        return item;
      }
      return {
        ...item,
        relatedIds: item.relatedIds.filter((id) => id !== deletedId)
      };
    });
  };
  globalThis.SecuritySync = {
    PIN_STORAGE_KEY: S.PIN_STORAGE_KEY,
    PIN_SESSION_KEY: S.PIN_SESSION_KEY,
    QUEUE_STORAGE_KEY: S.QUEUE_STORAGE_KEY,
    hashPin: S.hashPin,
    isValidPinFormat: S.isValidPinFormat,
    getPinConfig: S.getPinConfig,
    setPin: S.setPin,
    removePin: S.removePin,
    verifyPin: S.verifyPin,
    isSessionUnlocked: S.isSessionUnlocked,
    getSessionPin: S.getSessionPin,
    setSessionPin: S.setSessionPin,
    lockSession: S.lockSession,
    unlockSession: S.unlockSession,
    getQueue: S.getQueue,
    enqueueSyncOp: S.enqueueSyncOp,
    isNetworkError: S.isNetworkError,
    flushQueue: S.flushQueue,
    auditAndRepairReadings,
    removeRelatedReference
  };
})();
