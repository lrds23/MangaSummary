const FEMININE_READING_TYPES = new Set([
  'hq', 'webtoon', 'novel', 'light novel', 'visual novel', 'revista', 'série', 'serie', 'obra'
]);

const MASCULINE_READING_TYPES = new Set([
  'mangá', 'manga', 'manhwa', 'manhua', 'quadrinho', 'doujinshi', 'one-shot', 'oneshot', 'livro'
]);

const getPwaReadingProgress = (item) => {
  const cur = parseFloat(String(item?.chapter ?? '').replace(',', '.'));
  const total = parseFloat(String(item?.latestChapter ?? '').replace(',', '.'));
  if (!Number.isFinite(total) || total <= 0) {
    return {
      state: 'missing',
      pct: 100,
      color: '#64748b',
      centerText: '?',
      tooltip: 'Total de capítulos não cadastrado'
    };
  }
  if (Number.isFinite(cur) && cur > total) {
    return {
      state: 'invalid',
      pct: 100,
      color: '#ef4444',
      centerText: '!',
      tooltip: 'valor total de capítulos ou total incorreto'
    };
  }
  const safeCur = Number.isFinite(cur) && cur > 0 ? cur : 0;
  const pct = Math.max(0, Math.min(100, Math.round((safeCur / total) * 100)));
  const rawType = String(item?.type || 'obra').trim() || 'obra';
  const typeKey = rawType.toLowerCase();
  let agreement = `da(o) ${rawType} lida(o)`;
  if (FEMININE_READING_TYPES.has(typeKey)) agreement = `da ${rawType} lida`;
  else if (MASCULINE_READING_TYPES.has(typeKey)) agreement = `do ${rawType} lido`;

  return {
    state: 'valid',
    pct,
    color: pct >= 100 ? '#22c55e' : 'var(--accent, #7c5cff)',
    centerText: `${pct}%`,
    tooltip: `${pct}% ${agreement}`
  };
};

const buildCoverProgressOverlay = (item, hostEl) => {
  const progress = getPwaReadingProgress(item);
  const radius = 18;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = progress.state === 'valid'
    ? circumference * (1 - progress.pct / 100)
    : 0;
  const showStroke = progress.state !== 'valid' || progress.pct > 0;
  const lineCap = progress.state === 'valid' && progress.pct > 0 && progress.pct < 100 ? 'round' : 'butt';

  const overlay = document.createElement('div');
  overlay.className = 'cover-progress-overlay';

  const pieWrap = document.createElement('div');
  pieWrap.className = 'cover-pie-wrap';
  pieWrap.tabIndex = 0;
  pieWrap.title = progress.tooltip;
  pieWrap.setAttribute('role', 'img');
  pieWrap.setAttribute('aria-label', progress.tooltip);
  pieWrap.innerHTML = `
    <svg class="cover-pie-svg" viewBox="0 0 44 44" aria-hidden="true">
      <circle cx="22" cy="22" r="${radius}" fill="none" stroke="rgba(255, 255, 255, 0.16)" stroke-width="5"></circle>
      <circle cx="22" cy="22" r="${radius}" fill="none" stroke="${escapeHtml(progress.color)}" stroke-width="5"
        stroke-linecap="${lineCap}"
        stroke-dasharray="${circumference.toFixed(2)}"
        stroke-dashoffset="${dashOffset.toFixed(2)}"
        stroke-opacity="${showStroke ? '1' : '0'}"
        transform="rotate(-90 22 22)"></circle>
    </svg>
    <span class="cover-pie-label">${escapeHtml(progress.centerText)}</span>
  `;

  const tooltipEl = document.createElement('span');
  tooltipEl.className = 'cover-pie-tooltip';
  tooltipEl.textContent = progress.tooltip;
  pieWrap.appendChild(tooltipEl);

  pieWrap.addEventListener('click', (e) => {
    e.stopPropagation();
    hostEl.classList.toggle('is-progress-open');
  });
  pieWrap.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      hostEl.classList.remove('is-progress-open');
      pieWrap.blur();
    }
  });
  hostEl.addEventListener('mouseleave', () => {
    hostEl.classList.remove('is-progress-open');
  });

  overlay.appendChild(pieWrap);
  return overlay;
};

const EAGER_COVER_COUNT = 8;

const buildPwaCardCover = (item, { card, cardHref, itemHost, index = 0 }) => {
      const coverDiv = document.createElement('div');
      coverDiv.className = 'card-cover card-cover-wrap';
      if (selectMode) {
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.className = 'card-select-cb';
        cb.checked = selectedIds.has(item.id);
        cb.setAttribute('aria-label', `Selecionar ${item.title}`);
        cb.addEventListener('click', (e) => e.stopPropagation());
        cb.addEventListener('change', () => {
          if (cb.checked) selectedIds.add(item.id);
          else selectedIds.delete(item.id);
          card.classList.toggle('selected', cb.checked);
          updateBulkBar();
        });
        coverDiv.appendChild(cb);
      }

      const cleanCoverUrl = normalizeCoverUrl(item.coverUrl);
      if (cleanCoverUrl) {
        const spinner = document.createElement('div');
        spinner.className = 'cover-loading-spinner';
        spinner.setAttribute('aria-hidden', 'true');
        coverDiv.appendChild(spinner);

        const img = document.createElement('img');
        img.referrerPolicy = 'no-referrer';
        img.alt = '';
        img.loading = index < EAGER_COVER_COUNT ? 'eager' : 'lazy';
        img.decoding = 'async';
        const nonce = coverRetryNonces.get(item.id) || 0;
        attachCoverWithFallback(img, cleanCoverUrl, {
          nonce,
          onSuccess: () => {
            spinner.remove();
          },
          onExhausted: () => {
            spinner.remove();
            img.remove();
            const fallbackIcon = document.createElement('span');
            fallbackIcon.innerHTML = heroIcon('book', 28);
            coverDiv.appendChild(fallbackIcon);
            const recoverBtn = document.createElement('button');
            recoverBtn.type = 'button';
            recoverBtn.className = 'cover-recover-btn';
            recoverBtn.title = 'Recuperar capa';
            recoverBtn.setAttribute('aria-label', 'Recuperar capa');
            recoverBtn.innerHTML = `${heroIcon('refresh', 14)}<span>Recuperar</span>`;
            recoverBtn.addEventListener('click', (e) => {
              e.preventDefault();
              e.stopPropagation();
              openCoverRecoveryModal(item);
            });
            coverDiv.appendChild(recoverBtn);
          }
        });
        coverDiv.appendChild(img);
      } else {
        const fallbackIcon = document.createElement('span');
        fallbackIcon.innerHTML = heroIcon('book', 28);
        coverDiv.appendChild(fallbackIcon);
      }

      const makeFilterPill = (el, filterTitle, handler) => {
        el.classList.add('pill-filterable');
        el.title = filterTitle;
        el.setAttribute('role', 'button');
        el.tabIndex = 0;
        const trigger = (e) => {
          e.stopPropagation();
          handler();
        };
        el.addEventListener('click', trigger);
        el.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            trigger(e);
          }
        });
      };

      const statusVal = item.status || 'Lendo';
      const statusPill = document.createElement('span');
      statusPill.className = `pill pill-status-${statusVal} card-cover-status`;
      statusPill.textContent = statusVal;
      makeFilterPill(statusPill, `Filtrar por status: ${statusVal}`, () => {
        if (filterStatus) {
          filterStatus.value = filterStatus.value === statusVal ? '' : statusVal;
          statusChips.forEach((c) => c.classList.toggle('active', c.dataset.status === filterStatus.value));
          renderList();
        }
      });
      coverDiv.appendChild(statusPill);

      const favBtn = document.createElement('button');
      favBtn.type = 'button';
      favBtn.className = `fav-btn card-cover-fav${item.isFavorite ? ' active' : ''}`;
      favBtn.innerHTML = heroIcon(item.isFavorite ? 'star' : 'starOutline', 14);
      favBtn.title = item.isFavorite ? 'Remover dos favoritos' : 'Favoritar';
      favBtn.setAttribute('aria-label', favBtn.title);
      favBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        item.isFavorite = !item.isFavorite;
        item.updatedAt = Date.now();
        saveReadings();
        renderList();
        syncCloudAction(
          () => window.SupabaseSync.upsertReading(item),
          'pwa:favSync',
          'readings',
          { type: 'upsert', id: item.id, item }
        );
      });
      coverDiv.appendChild(favBtn);

      const quickLinks = document.createElement('div');
      quickLinks.className = 'card-quick-links card-cover-links';

      const seriesHref = getSafeHttpUrl(globalThis.SiteRules ? globalThis.SiteRules.getSeriesUrl(item.url) : item.url);
      if (seriesHref) {
        const seriesBtn = document.createElement('a');
        seriesBtn.className = 'card-link-btn';
        seriesBtn.href = seriesHref;
        seriesBtn.target = '_blank';
        seriesBtn.rel = 'noopener noreferrer';
        setCustomOrHeroIcon(seriesBtn, appIcons.series, '🏠', 'home', 13);
        seriesBtn.title = 'Abrir página inicial do mangá';
        seriesBtn.setAttribute('aria-label', 'Abrir página inicial do mangá');
        quickLinks.appendChild(seriesBtn);
      }

      if (cardHref) {
        const chapLinkBtn = document.createElement('a');
        chapLinkBtn.className = 'card-link-btn';
        chapLinkBtn.href = cardHref;
        chapLinkBtn.target = '_blank';
        chapLinkBtn.rel = 'noopener noreferrer';
        setCustomOrHeroIcon(chapLinkBtn, appIcons.chapter, '📖', 'book', 13);
        chapLinkBtn.title = item.chapter ? `Abrir capítulo ${item.chapter}` : 'Abrir capítulo salvo';
        chapLinkBtn.setAttribute('aria-label', chapLinkBtn.title);
        quickLinks.appendChild(chapLinkBtn);
      }

      coverDiv.appendChild(quickLinks);

      if (item.latestChapter) {
        const latestNum = parseFloat(String(item.latestChapter).replace(',', '.'));
        const curNum = parseFloat(String(item.chapter || '0').replace(',', '.'));
        if (!Number.isNaN(latestNum) && latestNum > (Number.isNaN(curNum) ? 0 : curNum)) {
          const nextNum = Number.isNaN(curNum) ? 1 : Math.floor(curNum) + 1;
          const nextChap = nextNum <= latestNum ? String(nextNum) : String(item.latestChapter);
          const newPillHref = getSafeHttpUrl(
            nextChap === String(item.latestChapter) && item.latestChapterUrl
              ? item.latestChapterUrl
              : globalThis.SiteRules
                ? globalThis.SiteRules.ensureChapterUrl(
                    item.url,
                    nextChap,
                    null,
                    item.latestChapterUrl || item.history?.[0]?.url || ''
                  )
                : item.url
          );
          if (newPillHref) {
            const newPill = document.createElement('a');
            newPill.className = 'new-chap-btn card-cover-new';
            newPill.href = newPillHref;
            newPill.target = '_blank';
            newPill.rel = 'noopener noreferrer';
            newPill.innerHTML = `${heroIcon('sparkles', 11)} Cap. `;
            newPill.appendChild(document.createTextNode(nextChap));
            newPill.title = `Abrir próximo capítulo (${nextChap})`;
            coverDiv.appendChild(newPill);
          }
        }
      }

      coverDiv.appendChild(buildCoverProgressOverlay(item, coverDiv));

  return { coverDiv, makeFilterPill };
};
