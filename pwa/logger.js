(() => {
  const LOGS_KEY = 'error_logs';
  const MAX_LOGS = 50;

  const isExtension =
    typeof chrome !== 'undefined' &&
    typeof chrome.storage !== 'undefined' &&
    typeof chrome.storage.local !== 'undefined';

  const readLogs = async () => {
    if (isExtension) {
      const res = await chrome.storage.local.get(LOGS_KEY);
      return Array.isArray(res[LOGS_KEY]) ? res[LOGS_KEY] : [];
    }
    try {
      const raw = localStorage.getItem(LOGS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const writeLogs = async (logs) => {
    const trimmed = logs.slice(0, MAX_LOGS);
    if (isExtension) {
      await chrome.storage.local.set({ [LOGS_KEY]: trimmed });
      return;
    }
    try {
      localStorage.setItem(LOGS_KEY, JSON.stringify(trimmed));
    } catch {
      // Ignore quota errors
    }
  };

  const redactSecrets = (text) =>
    String(text || '')
      .replace(/((?:access_token|refresh_token|client_secret|password|apikey)\s*[=:]\s*)([^\s&"']+)/gi, '$1[REDACTED]')
      .replace(/(Bearer|Basic)\s+[A-Za-z0-9\-._~+/]+=*/gi, '$1 [REDACTED]');

  const logError = async (source, err, extra = '') => {
    const rawMessage =
      err instanceof Error
        ? err.message
        : typeof err === 'string'
        ? err
        : JSON.stringify(err || 'Erro desconhecido');

    const stack = err instanceof Error && err.stack ? redactSecrets(err.stack) : '';
    const entry = {
      time: new Date().toISOString(),
      source: String(source || 'app'),
      message: redactSecrets(rawMessage),
      detail: [redactSecrets(extra), stack].filter(Boolean).join('\n').slice(0, 600)
    };

    try {
      const logs = await readLogs();
      logs.unshift(entry);
      await writeLogs(logs);
    } catch {
      // Never throw from logger
    }
    return entry;
  };

  const getLogs = () => readLogs();
  const clearLogs = () => writeLogs([]);

  const formatLogs = async () => {
    const logs = await readLogs();
    if (!logs.length) return 'Nenhum erro registrado.';
    return logs
      .map(
        (l) =>
          `[${l.time}] (${l.source}) ${l.message}${l.detail ? '\n' + l.detail : ''}`
      )
      .join('\n\n---\n\n');
  };

  globalThis.AppLogger = {
    logError,
    getLogs,
    clearLogs,
    formatLogs
  };
})();
