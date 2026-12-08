(() => {
  const S = (globalThis.__CT_Security = globalThis.__CT_Security || {});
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
  Object.assign(S, {
    PIN_STORAGE_KEY, PIN_SESSION_KEY, QUEUE_STORAGE_KEY, VALID_STATUSES,
    hashPin, isValidPinFormat, getPinConfig, setPin, removePin, verifyPin,
    isSessionUnlocked, getSessionPin, setSessionPin, lockSession, unlockSession,
    getQueue, enqueueSyncOp, isNetworkError, flushQueue
  });
})();
