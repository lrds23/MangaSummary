(() => {
  const X = (globalThis.__CT_Extras = globalThis.__CT_Extras || {});
  const { DAY_MS } = X;
  const BACKUPS_KEY = 'auto_backups';
  const MAX_BACKUPS = 5;
  const isExt =
    typeof chrome !== 'undefined' &&
    typeof chrome.storage !== 'undefined' &&
    typeof chrome.storage.local !== 'undefined';

  const getAutoBackups = async () => {
    if (isExt) {
      const res = await chrome.storage.local.get(BACKUPS_KEY);
      return Array.isArray(res[BACKUPS_KEY]) ? res[BACKUPS_KEY] : [];
    }
    try {
      const raw = localStorage.getItem(BACKUPS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const saveAutoBackup = async (readings, reason = 'Automático') => {
    if (!Array.isArray(readings) || !readings.length) return;
    const list = await getAutoBackups();
    list.unshift({
      id: 'bkp_' + Date.now(),
      createdAt: Date.now(),
      reason,
      count: readings.length,
      readings
    });
    const trimmed = list.slice(0, MAX_BACKUPS);
    if (isExt) {
      await chrome.storage.local.set({ [BACKUPS_KEY]: trimmed });
    } else {
      try {
        localStorage.setItem(BACKUPS_KEY, JSON.stringify(trimmed));
      } catch {
        // Ignore quota errors
      }
    }
  };

  const maybeDailyBackup = async (readings) => {
    if (!Array.isArray(readings) || !readings.length) return;
    const list = await getAutoBackups();
    const latest = list[0];
    const oneDayMs = 24 * 60 * 60 * 1000;
    if (!latest || Date.now() - Number(latest.createdAt || 0) >= oneDayMs) {
      await saveAutoBackup(readings, 'Diário');
    }
  };

  const generateMarkdownExport = (readings) => {
    const list = Array.isArray(readings) ? readings : [];
    const date = new Date().toLocaleDateString('pt-BR');
    const lines = [`# Minhas Leituras — Manga Summary (${date})`, ''];
    const groups = {};
    for (const r of list) {
      const st = r.status || 'Lendo';
      if (!groups[st]) groups[st] = [];
      groups[st].push(r);
    }
    for (const [status, items] of Object.entries(groups)) {
      lines.push(`## ${status} (${items.length})`, '');
      for (const it of items) {
        const fav = it.isFavorite ? '⭐ ' : '';
        const ratingNum = Math.max(0, Math.min(5, Math.floor(Number(it.rating) || 0)));
        const stars = ratingNum > 0 ? ` — ${'★'.repeat(ratingNum)}` : '';
        const chap = it.chapter ? `Cap. ${it.chapter}` : 'Sem cap.';
        const meta = [it.type, it.publisher, it.tags].filter(Boolean).join(' • ');
        lines.push(`- ${fav}[**${it.title}**](${it.url}) — ${chap}${stars}${meta ? ` _(${meta})_` : ''}`);
      }
      lines.push('');
    }
    return lines.join('\n');
  };

  const RELEASE_DAYS = [
    { value: '0', label: 'Domingo', short: 'Dom' },
    { value: '1', label: 'Segunda-feira', short: 'Seg' },
    { value: '2', label: 'Terça-feira', short: 'Ter' },
    { value: '3', label: 'Quarta-feira', short: 'Qua' },
    { value: '4', label: 'Quinta-feira', short: 'Qui' },
    { value: '5', label: 'Sexta-feira', short: 'Sex' },
    { value: '6', label: 'Sábado', short: 'Sáb' }
  ];

  const parseReleaseSchedule = (raw) => {
    const empty = { mode: 'none', days: [], intervalDays: null, dayOfMonth: null, raw: '' };
    if (raw === null || raw === undefined || raw === '') return empty;

    if (typeof raw === 'object' && !Array.isArray(raw)) {
      const mode = String(raw.mode || 'none');
      const days = Array.isArray(raw.days)
        ? raw.days.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
        : [];
      const intervalDays = Number(raw.intervalDays) > 0 ? Math.floor(Number(raw.intervalDays)) : null;
      const dayOfMonth =
        Number(raw.dayOfMonth) >= 1 && Number(raw.dayOfMonth) <= 31 ? Math.floor(Number(raw.dayOfMonth)) : null;
      return { mode, days, intervalDays, dayOfMonth, raw: JSON.stringify(raw) };
    }

    const str = String(raw).trim();
    if (!str) return empty;

    if (str.startsWith('{') || str.startsWith('[')) {
      try {
        const parsed = JSON.parse(str);
        if (Array.isArray(parsed)) {
          const days = Array.from(
            new Set(parsed.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))
          ).sort((a, b) => a - b);
          return days.length ? { mode: 'weekly', days, intervalDays: null, dayOfMonth: null, raw: str } : empty;
        }
        if (parsed && typeof parsed === 'object') {
          return parseReleaseSchedule(parsed);
        }
      } catch {
        // Fall through to string parsing
      }
    }

    const lower = str.toLowerCase();
    if (/^(?:daily|di[áa]rio|every_day|1d)$/.test(lower)) {
      return { mode: 'daily', days: [0, 1, 2, 3, 4, 5, 6], intervalDays: 1, dayOfMonth: null, raw: str };
    }
    if (/^(?:biweekly|quinzenal)$/.test(lower)) {
      return { mode: 'interval', days: [], intervalDays: 14, dayOfMonth: null, raw: str };
    }
    if (/^(?:bimonthly|bimestral)$/.test(lower)) {
      return { mode: 'bimonthly', days: [], intervalDays: 60, dayOfMonth: null, raw: str };
    }

    const intervalMatch = lower.match(/^(?:interval:|every:|a cada )?(\d+)\s*d(?:ays?|ias?)?$/);
    if (intervalMatch || lower.startsWith('interval:') || lower.startsWith('every:')) {
      const numMatch = lower.match(/(\d+)/);
      const intervalDays = numMatch ? Math.max(1, parseInt(numMatch[1], 10)) : 7;
      if (intervalDays === 1) {
        return { mode: 'daily', days: [0, 1, 2, 3, 4, 5, 6], intervalDays: 1, dayOfMonth: null, raw: str };
      }
      return { mode: 'interval', days: [], intervalDays, dayOfMonth: null, raw: str };
    }

    if (lower.startsWith('monthly') || lower.startsWith('mensal') || lower.startsWith('day:')) {
      const domMatch = lower.match(/(\d+)/);
      const dayOfMonth = domMatch ? Math.min(31, Math.max(1, parseInt(domMatch[1], 10))) : 1;
      return { mode: 'monthly', days: [], intervalDays: null, dayOfMonth, raw: str };
    }

    const dayTokens = str
      .split(/[,;\s]+/)
      .map((s) => s.trim())
      .filter((s) => s !== '' && /^[0-6]$/.test(s))
      .map((s) => Number(s));
    if (dayTokens.length > 0) {
      const days = Array.from(new Set(dayTokens)).sort((a, b) => a - b);
      if (days.length === 7) {
        return { mode: 'daily', days, intervalDays: 1, dayOfMonth: null, raw: str };
      }
      return { mode: 'weekly', days, intervalDays: null, dayOfMonth: null, raw: str };
    }

    return empty;
  };

  const formatReleaseSchedule = (raw, options = {}) => {
    const sched = parseReleaseSchedule(raw);
    if (sched.mode === 'none') return '';
    if (sched.mode === 'daily') return 'Diário';
    if (sched.mode === 'weekly') {
      if (sched.days.length === 1 && !options.short) {
        const found = RELEASE_DAYS.find((d) => Number(d.value) === sched.days[0]);
        return found ? found.label : '';
      }
      return sched.days
        .map((dayIdx) => {
          const found = RELEASE_DAYS.find((d) => Number(d.value) === dayIdx);
          return found ? (options.long ? found.label : found.short) : '';
        })
        .filter(Boolean)
        .join(', ');
    }
    if (sched.mode === 'interval') {
      if (sched.intervalDays === 14 && !options.exact) return 'Quinzenal (14d)';
      if (sched.intervalDays === 60 && !options.exact) return 'Bimestral (60d)';
      return `A cada ${sched.intervalDays} dias`;
    }
    if (sched.mode === 'bimonthly') {
      return sched.dayOfMonth ? `Bimestral (dia ${sched.dayOfMonth})` : 'Bimestral';
    }
    if (sched.mode === 'monthly') {
      return sched.dayOfMonth ? `Mensal (dia ${sched.dayOfMonth})` : 'Mensal';
    }
    return '';
  };

  const isReleaseToday = (raw, refDateOrItem = new Date(), maybeItem = null) => {
    const sched = parseReleaseSchedule(raw);
    if (sched.mode === 'none') return false;

    const date = refDateOrItem instanceof Date ? refDateOrItem : new Date();
    const item = refDateOrItem instanceof Date ? maybeItem : refDateOrItem;

    if (sched.mode === 'daily') return true;
    if (sched.mode === 'weekly') {
      return sched.days.includes(date.getDay());
    }
    if (sched.mode === 'monthly') {
      const targetDom = sched.dayOfMonth || 1;
      return date.getDate() === targetDom;
    }
    if (sched.mode === 'bimonthly') {
      const targetDom = sched.dayOfMonth || 1;
      if (date.getDate() !== targetDom) return false;
      const anchorTs = Number(item?.updatedAt || item?.createdAt || 0);
      if (!anchorTs) return true;
      const anchor = new Date(anchorTs);
      const monthDiff = (date.getFullYear() - anchor.getFullYear()) * 12 + (date.getMonth() - anchor.getMonth());
      return monthDiff >= 0 && monthDiff % 2 === 0;
    }
    if (sched.mode === 'interval' && sched.intervalDays) {
      const anchorTs = Number(item?.updatedAt || item?.createdAt || 0);
      if (!anchorTs) return false;
      const anchor = new Date(anchorTs);
      const anchorMidnight = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate()).getTime();
      const todayMidnight = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
      const diffDays = Math.round((todayMidnight - anchorMidnight) / DAY_MS);
      return diffDays >= 0 && diffDays % sched.intervalDays === 0;
    }
    return false;
  };

  Object.assign(X, {
    getAutoBackups, saveAutoBackup, maybeDailyBackup, generateMarkdownExport,
    RELEASE_DAYS, parseReleaseSchedule, formatReleaseSchedule, isReleaseToday
  });
})();
