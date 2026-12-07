(() => {
  const isExtension =
    typeof chrome !== 'undefined' &&
    typeof chrome.storage !== 'undefined' &&
    typeof chrome.storage.local !== 'undefined';

  const PIN_STORAGE_KEY = 'app_pin_config';
  const PIN_SESSION_KEY = 'app_pin_unlocked';
  const PIN_SESSION_VALUE_KEY = 'app_pin_session_value';
  const QUEUE_STORAGE_KEY = 'offline_sync_queue';
  const VALID_STATUSES = ['Lendo', 'Completo', 'Planejando', 'Em Pausa', 'Dropado'];

  // --- Storage Abstraction ---

  const readStorage = async (key, fallback = null) => {
    if (isExtension) {
      const res = await chrome.storage.local.get(key);
      return res[key] !== undefined ? res[key] : fallback;
    }
    try {
      const raw = localStorage.getItem(key);
      return raw !== null ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  };

  const writeStorage = async (key, value) => {
    if (isExtension) {
      await chrome.storage.local.set({ [key]: value });
      return;
    }
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore quota errors
    }
  };

  const removeStorage = async (key) => {
    if (isExtension) {
      await chrome.storage.local.remove(key);
      return;
    }
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore storage errors
    }
  };

  // --- 1. PIN Lock ---

  const hashPin = async (pin) => {
    const data = new TextEncoder().encode(String(pin));
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  };

  const isValidPinFormat = (pin) => /^\d{4,6}$/.test(String(pin || '').trim());

  const isSessionUnlocked = () => {
    try {
      return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(PIN_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  };

  const getSessionPin = () => {
    try {
      return typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(PIN_SESSION_VALUE_KEY) || '' : '';
    } catch {
      return '';
    }
  };

  const setSessionPin = (pin) => {
    try {
      if (typeof sessionStorage !== 'undefined') {
        const clean = String(pin || '').trim();
        if (clean) {
          sessionStorage.setItem(PIN_SESSION_VALUE_KEY, clean);
        } else {
          sessionStorage.removeItem(PIN_SESSION_VALUE_KEY);
        }
      }
    } catch {
      // Ignore sessionStorage errors
    }
  };

  const lockSession = () => {
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem(PIN_SESSION_KEY);
        sessionStorage.removeItem(PIN_SESSION_VALUE_KEY);
      }
    } catch {
      // Ignore sessionStorage errors
    }
  };

  const unlockSession = (pin = '') => {
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(PIN_SESSION_KEY, '1');
        const clean = String(pin || '').trim();
        if (clean) {
          sessionStorage.setItem(PIN_SESSION_VALUE_KEY, clean);
        }
      }
    } catch {
      // Ignore sessionStorage errors
    }
  };

  const getPinConfig = async () => {
    const stored = await readStorage(PIN_STORAGE_KEY, null);
    if (!stored || typeof stored !== 'object') {
      return { enabled: false, hash: '' };
    }
    const hash = typeof stored.hash === 'string' ? stored.hash : '';
    const enabled = Boolean(stored.enabled && hash);
    return {
      enabled,
      hash,
      ...(stored.updatedAt ? { updatedAt: stored.updatedAt } : {})
    };
  };

  const setPin = async (pin) => {
    const clean = String(pin || '').trim();
    if (!isValidPinFormat(clean)) {
      throw new Error('PIN inválido. Use de 4 a 6 dígitos numéricos.');
    }
    const hash = await hashPin(clean);
    const config = {
      enabled: true,
      hash,
      updatedAt: Date.now()
    };
    await writeStorage(PIN_STORAGE_KEY, config);
    unlockSession(clean);
    return config;
  };

  const removePin = async () => {
    await removeStorage(PIN_STORAGE_KEY);
    lockSession();
  };

  const verifyPin = async (pin) => {
    const config = await getPinConfig();
    if (!config.enabled || !config.hash) {
      return false;
    }
    const clean = String(pin || '').trim();
    if (!isValidPinFormat(clean)) {
      return false;
    }
    const candidateHash = await hashPin(clean);
    if (candidateHash === config.hash) {
      unlockSession(clean);
      return true;
    }
    return false;
  };

  // --- 2. Offline Sync Queue ---

  const getQueue = async () => {
    const stored = await readStorage(QUEUE_STORAGE_KEY, []);
    return Array.isArray(stored) ? stored : [];
  };

  const enqueueSyncOp = async (op) => {
    if (!op || !op.id || (op.type !== 'upsert' && op.type !== 'delete')) {
      throw new Error('Operação de sincronização inválida.');
    }
    const queue = await getQueue();
    const targetId = String(op.id);
    const filtered = queue.filter((entry) => entry && String(entry.id) !== targetId);
    const nextOp = {
      type: op.type,
      id: op.id,
      ...(op.item !== undefined ? { item: op.item } : {}),
      enqueuedAt: Date.now()
    };
    filtered.push(nextOp);
    await writeStorage(QUEUE_STORAGE_KEY, filtered);
    return filtered;
  };

  const isNetworkError = (err) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return true;
    }
    if (!err) return false;

    const status = Number(err.status ?? err.statusCode ?? err.code);
    if (Number.isFinite(status) && (status === 0 || (status >= 500 && status < 600))) {
      return true;
    }

    const name = String(err.name || '').toLowerCase();
    if (name === 'aborterror' || name === 'timeouterror' || name === 'networkerror') {
      return true;
    }

    const msg = String(err.message || err).toLowerCase();
    return (
      msg.includes('failed to fetch') ||
      msg.includes('networkerror') ||
      msg.includes('network error') ||
      msg.includes('load failed') ||
      msg.includes('aborterror') ||
      msg.includes('timeout') ||
      msg.includes('timed out') ||
      msg.includes('err_internet_disconnected') ||
      msg.includes('net::err_') ||
      /\b5\d{2}\b/.test(msg)
    );
  };

  const flushQueue = async (supabaseSync) => {
    const queue = await getQueue();
    if (!supabaseSync || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      return {
        processed: 0,
        remaining: queue.length,
        skippedOffline: true,
        errors: 0
      };
    }

    if (queue.length === 0) {
      return { processed: 0, remaining: 0, errors: 0 };
    }

    let processed = 0;
    let errors = 0;
    const remaining = [];

    for (let i = 0; i < queue.length; i++) {
      const op = queue[i];
      try {
        if (op.type === 'upsert') {
          await supabaseSync.upsertReading(op.item);
        } else if (op.type === 'delete') {
          await supabaseSync.deleteReading(op.id);
        }
        processed++;
      } catch (err) {
        if (isNetworkError(err)) {
          remaining.push(...queue.slice(i));
          break;
        }
        // Non-network error (e.g. 4xx): drop op so it does not block the queue permanently
        errors++;
      }
    }

    await writeStorage(QUEUE_STORAGE_KEY, remaining);
    return {
      processed,
      remaining: remaining.length,
      errors
    };
  };

  // --- 3. Integrity Checker & Repair ---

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
    PIN_STORAGE_KEY,
    PIN_SESSION_KEY,
    QUEUE_STORAGE_KEY,
    hashPin,
    isValidPinFormat,
    getPinConfig,
    setPin,
    removePin,
    verifyPin,
    isSessionUnlocked,
    getSessionPin,
    setSessionPin,
    lockSession,
    unlockSession,
    getQueue,
    enqueueSyncOp,
    isNetworkError,
    flushQueue,
    auditAndRepairReadings,
    removeRelatedReference
  };
})();
