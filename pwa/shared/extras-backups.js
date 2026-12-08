(() => {
  const X = (globalThis.__CT_PwaExtras = globalThis.__CT_PwaExtras || {});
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
        const altStr = Array.isArray(it.altTitles)
          ? it.altTitles.map((a) => a?.title).filter(Boolean).join(' | ')
          : '';
        lines.push(
          `- ${fav}[**${it.title}**](${it.url}) — ${chap}${stars}${meta ? ` _(${meta})_` : ''}${altStr ? ` — Títulos alternativos: ${altStr}` : ''}`
        );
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

  const RELEASE_PERIODICITIES = {
    quinzenal: 'Quinzenal',
    mensal: 'Mensal',
    bimonthly: 'Bimestral',
    hiato: 'Hiato',
    sem_periodicidade: 'Sem periodicidade'
  };

  const normalizePeriodicity = (val) => {
    const s = String(val || '').trim().toLowerCase();
    if (!s) return '';
    if (s === 'quinzenal') return 'quinzenal';
    if (s === 'mensal') return 'mensal';
    if (s === 'bimonthly' || s === 'bimestral') return 'bimonthly';
    if (s === 'hiato') return 'hiato';
    if (s === 'sem_periodicidade' || s === 'sem periodicidade' || s === 'irregular') return 'sem_periodicidade';
    return '';
  };

  const parseReleaseSchedule = (raw) => {
    if (raw === null || raw === undefined || raw === '') {
      return { days: [], periodicity: '' };
    }
    if (typeof raw === 'object' && !Array.isArray(raw)) {
      const days = Array.from(
        new Set(
          (Array.isArray(raw.days) ? raw.days : [])
            .map((d) => String(d).trim())
            .filter((d) => /^[0-6]$/.test(d))
        )
      ).sort((a, b) => Number(a) - Number(b));
      return { days, periodicity: normalizePeriodicity(raw.periodicity) };
    }
    const str = String(raw).trim();
    if (!str) return { days: [], periodicity: '' };
    if (str.startsWith('{')) {
      try {
        return parseReleaseSchedule(JSON.parse(str));
      } catch {}
    }
    if (str.includes('|')) {
      const [daysPart, periodPart] = str.split('|');
      const days = Array.from(
        new Set(
          String(daysPart || '')
            .split(/[\s,;]+/)
            .map((d) => d.trim())
            .filter((d) => /^[0-6]$/.test(d))
        )
      ).sort((a, b) => Number(a) - Number(b));
      return { days, periodicity: normalizePeriodicity(periodPart) };
    }
    const directPeriod = normalizePeriodicity(str);
    if (directPeriod) {
      return { days: [], periodicity: directPeriod };
    }
    const days = Array.from(
      new Set(
        str
          .split(/[\s,;]+/)
          .map((d) => d.trim())
          .filter((d) => /^[0-6]$/.test(d))
      )
    ).sort((a, b) => Number(a) - Number(b));
    return { days, periodicity: '' };
  };

  const serializeReleaseSchedule = (days, periodicity = '') => {
    const cleanDays = Array.from(
      new Set(
        (Array.isArray(days) ? days : [])
          .map((d) => String(d).trim())
          .filter((d) => /^[0-6]$/.test(d))
      )
    ).sort((a, b) => Number(a) - Number(b));
    const cleanPeriod = normalizePeriodicity(periodicity);
    if (!cleanDays.length && !cleanPeriod) return '';
    if (!cleanPeriod) return cleanDays.join(',');
    return `${cleanDays.join(',')}|${cleanPeriod}`;
  };

  const formatReleaseSchedule = (raw, { short = false } = {}) => {
    const { days, periodicity } = parseReleaseSchedule(raw);
    const dayLabels = days
      .map((d) => {
        const found = RELEASE_DAYS.find((x) => x.value === d);
        if (!found) return '';
        return short || days.length > 1 ? found.short : found.label;
      })
      .filter(Boolean);
    const periodLabel = periodicity ? RELEASE_PERIODICITIES[periodicity] || '' : '';
    const parts = [];
    if (dayLabels.length) parts.push(dayLabels.join(', '));
    if (periodLabel) parts.push(periodLabel);
    return parts.join(' • ');
  };

  const isReleaseToday = (raw, date = new Date()) => {
    const { days, periodicity } = parseReleaseSchedule(raw);
    if (periodicity === 'hiato') return false;
    const todayStr = String(date.getDay());
    return days.includes(todayStr);
  };

  Object.assign(X, {
    getAutoBackups, saveAutoBackup, maybeDailyBackup, generateMarkdownExport,
    RELEASE_DAYS, RELEASE_PERIODICITIES, normalizePeriodicity,
    parseReleaseSchedule, serializeReleaseSchedule, formatReleaseSchedule, isReleaseToday
  });
})();
