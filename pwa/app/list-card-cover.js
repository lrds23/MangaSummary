const buildPwaCardCover = (item, { card, cardHref, itemHost }) => {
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
        img.loading = 'lazy';
        const nonce = coverRetryNonces.get(item.id) || 0;
        let activeStrategy = getCoverStrategy(cleanCoverUrl) || 'direct';
        img.src = resolveCoverSrc(cleanCoverUrl, activeStrategy, nonce);
        img.onload = () => {
          spinner.remove();
          setCoverStrategy(cleanCoverUrl, activeStrategy);
        };
        img.onerror = () => {
          if (activeStrategy === 'direct') {
            activeStrategy = 'wsrv';
            img.src = resolveCoverSrc(cleanCoverUrl, 'wsrv', nonce);
            return;
          }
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
        };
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

      const seriesHref = globalThis.SiteRules ? globalThis.SiteRules.getSeriesUrl(item.url) : item.url;
      const seriesBtn = document.createElement('a');
      seriesBtn.className = 'card-link-btn';
      seriesBtn.href = seriesHref;
      seriesBtn.target = '_blank';
      seriesBtn.rel = 'noopener noreferrer';
      setCustomOrHeroIcon(seriesBtn, appIcons.series, '🏠', 'home', 13);
      seriesBtn.title = 'Abrir página inicial do mangá';
      seriesBtn.setAttribute('aria-label', 'Abrir página inicial do mangá');
      quickLinks.appendChild(seriesBtn);

      const chapLinkBtn = document.createElement('a');
      chapLinkBtn.className = 'card-link-btn';
      chapLinkBtn.href = cardHref;
      chapLinkBtn.target = '_blank';
      chapLinkBtn.rel = 'noopener noreferrer';
      setCustomOrHeroIcon(chapLinkBtn, appIcons.chapter, '📖', 'book', 13);
      chapLinkBtn.title = item.chapter ? `Abrir capítulo ${item.chapter}` : 'Abrir capítulo salvo';
      chapLinkBtn.setAttribute('aria-label', chapLinkBtn.title);
      quickLinks.appendChild(chapLinkBtn);

      coverDiv.appendChild(quickLinks);

      if (item.latestChapter) {
        const latestNum = parseFloat(String(item.latestChapter).replace(',', '.'));
        const curNum = parseFloat(String(item.chapter || '0').replace(',', '.'));
        if (!Number.isNaN(latestNum) && latestNum > (Number.isNaN(curNum) ? 0 : curNum)) {
          const nextNum = Number.isNaN(curNum) ? 1 : Math.floor(curNum) + 1;
          const nextChap = nextNum <= latestNum ? String(nextNum) : String(item.latestChapter);
          const newPill = document.createElement('a');
          newPill.className = 'new-chap-btn card-cover-new';
          newPill.href =
            nextChap === String(item.latestChapter) && item.latestChapterUrl
              ? item.latestChapterUrl
              : globalThis.SiteRules
                ? globalThis.SiteRules.ensureChapterUrl(
                    item.url,
                    nextChap,
                    null,
                    item.latestChapterUrl || item.history?.[0]?.url || ''
                  )
                : item.url;
          newPill.target = '_blank';
          newPill.rel = 'noopener noreferrer';
          newPill.innerHTML = `${heroIcon('sparkles', 11)} Cap. `;
          newPill.appendChild(document.createTextNode(nextChap));
          newPill.title = `Abrir próximo capítulo (${nextChap})`;
          coverDiv.appendChild(newPill);
        }
      }

  return { coverDiv, makeFilterPill };
};
