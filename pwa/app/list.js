  const searchKeyCache = new Map();
  let lastTaxonomySig = '';
  let lastListRenderSig = '';
  let hasRenderedList = false;
  let searchDebounceTimer = null;

  const getSearchHaystack = (item) => {
    const key = item.id || item;
    const altTitleText = Array.isArray(item.altTitles)
      ? item.altTitles.map((a) => a?.title).filter(Boolean).join(' ')
      : '';
    const sig = `${item.id || ''}|${item.updatedAt || 0}|${item.title || ''}|${altTitleText}|${item.author || ''}|${item.tags || ''}|${item.publisher || ''}|${item.genres || ''}|${item.siteStatus || ''}|${item.notes || ''}`;
    const cached = searchKeyCache.get(key);
    if (cached && cached.sig === sig) return cached.hay;
    const hay = normalizeSearch(
      `${item.title || ''} ${altTitleText} ${item.publisher || ''} ${item.author || ''} ${item.genres || ''} ${item.tags || ''} ${item.siteStatus || ''} ${item.notes || ''}`
    );
    searchKeyCache.set(key, { sig, hay });
    return hay;
  };

  const getReadingsDataSig = () => readings.map((r) => `${r.id || ''}:${r.updatedAt || 0}:${r.title || ''}:${r.chapter || ''}:${r.latestChapter || ''}:${r.status || ''}:${r.siteStatus || ''}:${r.isFavorite ? 1 : 0}:${r.rating || 0}:${r.coverUrl || ''}:${r.tags || ''}:${r.genres || ''}:${r.publisher || ''}:${r.author || ''}:${r.releaseDay ?? ''}:${r.notes || ''}`).join('|');

  const renderList = () => {
    if (searchDebounceTimer) { clearTimeout(searchDebounceTimer); searchDebounceTimer = null; }
    const dataSig = getReadingsDataSig();
    if (dataSig !== lastTaxonomySig) {
      lastTaxonomySig = dataSig;
      if (navListCount) navListCount.textContent = String(readings.length);
      if (completedOnlyCount) {
        const doneCount = readings.filter(isCompletedAndFullyRead).length;
        completedOnlyCount.textContent = String(doneCount);
        completedOnlyCount.classList.toggle('hidden', doneCount === 0);
      }
      if (quickNewChaptersCount) {
        quickNewChaptersCount.textContent = String(readings.filter((r) => (globalThis.ReadingExtras?.computeChaptersToRead?.(r) || 0) > 0).length);
      }
      populateTagFilter();
      populateGenreFilter();
      populateAuthorFilter();
      populateSiteFilter();
      populateSiteStatusFilter();
    }
    updateClearFiltersBtn();
    updateBulkBar();
    const query = normalizeSearch(searchInput.value);
    const fType = filterType.value;
    const fStatus = filterStatus.value;
    const fSiteStatus = filterSiteStatus ? filterSiteStatus.value : '';
    const fTag = filterTag ? filterTag.value : '';
    const fGenre = genreFilter ? genreFilter.value : '';
    const fSite = siteFilter ? siteFilter.value : '';
    const sortMode = sortBy.value;
    const dirMul = sortDir === 'asc' ? -1 : 1;

    const retrySig = coverRetryNonces.size
      ? Array.from(coverRetryNonces.entries()).map(([k, v]) => `${k}:${v}`).join(',')
      : '';
    const selectedSig = selectMode ? `1:${Array.from(selectedIds).join(',')}` : '0';
    const renderSig = `${dataSig}::${query}::${fType}::${fStatus}::${fSiteStatus}::${fTag}::${fGenre}::${fSite}::${sortMode}::${dirMul}::${showCompletedOnly}::${filterFavOnly}::${filterTodayOnly}::${filterStalledOnly}::${filterNewChaptersOnly}::${filterAuthor}::${filterLetter}::${selectedSig}::${retrySig}`;
    if (hasRenderedList && renderSig === lastListRenderSig) return;
    lastListRenderSig = renderSig;
    hasRenderedList = true;

    if (statsPanel && !statsPanel.classList.contains('hidden')) {
      renderStats();
    }

    const filtered = readings
      .filter((item) => {
        const isDone = isCompletedAndFullyRead(item);
        if (showCompletedOnly ? !isDone : isDone) return false;
        if (filterFavOnly && !item.isFavorite) return false;
        if (filterNewChaptersOnly && !(globalThis.ReadingExtras?.computeChaptersToRead?.(item) > 0)) return false;
        if (filterTodayOnly) {
          const isToday = globalThis.ReadingExtras?.isReleaseToday
            ? globalThis.ReadingExtras.isReleaseToday(item.releaseDay)
            : String(item.releaseDay ?? '') === String(new Date().getDay());
          if (!isToday) return false;
        }
        if (
          filterStalledOnly &&
          (!globalThis.ReadingExtras?.isStalledReading || !globalThis.ReadingExtras.isStalledReading(item, 30))
        ) {
          return false;
        }
        if (fType && item.type !== fType) return false;
        if (fStatus && item.status !== fStatus) return false;
        if (fSiteStatus && (item.siteStatus || '').toLowerCase() !== fSiteStatus.toLowerCase()) return false;
        if (fTag) {
          const itemTags = parseTags(item.tags).map((t) => t.toLowerCase());
          if (!itemTags.includes(fTag.toLowerCase())) return false;
        }
        if (fGenre) {
          const itemGenres = parseTags(item.genres).map((g) => g.toLowerCase());
          if (!itemGenres.includes(fGenre.toLowerCase())) return false;
        }
        if (fSite) {
          const normItemSite = normalizeText(item.publisher);
          const normFilterSite = normalizeText(fSite);
          if (
            normFilterSite
              ? normItemSite !== normFilterSite
              : String(item.publisher || '').trim().toLowerCase() !== fSite.trim().toLowerCase()
          ) {
            return false;
          }
        }
        if (filterAuthor) {
          const normItemAuthor = normalizeText(item.author);
          const normFilterAuthor = normalizeText(filterAuthor);
          if (
            normFilterAuthor
              ? normItemAuthor !== normFilterAuthor
              : String(item.author || '').trim().toLowerCase() !== filterAuthor.trim().toLowerCase()
          ) {
            return false;
          }
        }
        if (filterLetter) {
          const firstChar = String(item.title || '')
            .trim()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toUpperCase()
            .charAt(0);
          if (filterLetter === '#') {
            if (/^[A-Z]$/.test(firstChar)) return false;
          } else if (firstChar !== filterLetter) {
            return false;
          }
        }
        if (query && !getSearchHaystack(item).includes(query)) return false;
        return true;
      })
      .sort((a, b) =>
        globalThis.ReadingExtras?.compareReadings
          ? globalThis.ReadingExtras.compareReadings(a, b, sortMode, dirMul)
          : dirMul * ((b.updatedAt || 0) - (a.updatedAt || 0))
      );

    listContainer.innerHTML = '';
    if (filtered.length === 0) {
      emptyState.classList.remove('hidden');
      return;
    }
    emptyState.classList.add('hidden');

    const frag = document.createDocumentFragment();
    let cardIndex = 0;
    for (const item of filtered) {
      const itemHost = (() => {
        try {
          return new URL(item.url).hostname.replace(/^www\./i, '').toLowerCase();
        } catch {
          return '';
        }
      })();
      const rawCardHref =
        globalThis.SiteRules && item.chapter
          ? globalThis.SiteRules.ensureChapterUrl(item.url, item.chapter, null)
          : item.url;
      const cardHref = getSafeHttpUrl(rawCardHref);

      const card = document.createElement('article');
      card.className = `card${selectMode ? ' is-select-mode' : ''}${selectMode && selectedIds.has(item.id) ? ' selected' : ''}`;
      const wsCat = globalThis.ReadingExtras?.getWorkStatusCategory
        ? globalThis.ReadingExtras.getWorkStatusCategory(item.siteStatus)
        : '';
      if (wsCat) card.classList.add('card-work-status-' + wsCat);
      if (item.id) card.dataset.readingId = item.id;
      card.dataset.chaptersToRead = String(
        globalThis.ReadingExtras?.computeChaptersToRead ? globalThis.ReadingExtras.computeChaptersToRead(item) : 0
      );
      card.addEventListener('click', (e) => {
        if (selectMode) {
          if (e.target.closest('a, button')) return;
          if (selectedIds.has(item.id)) {
            selectedIds.delete(item.id);
          } else {
            selectedIds.add(item.id);
          }
          const cb = card.querySelector('.card-select-cb');
          if (cb) cb.checked = selectedIds.has(item.id);
          card.classList.toggle('selected', selectedIds.has(item.id));
          updateBulkBar();
          return;
        }
        if (e.target.closest('a, button, input, .card-actions')) return;
        if (cardHref) safeOpenUrl(cardHref);
      });

      const { coverDiv, makeFilterPill } = buildPwaCardCover(item, { card, cardHref, itemHost, index: cardIndex });
      cardIndex += 1;
      card.appendChild(coverDiv);
      const bodyDiv = buildPwaCardBody(item, { cardHref, makeFilterPill });
      card.appendChild(bodyDiv);
      const actionsDiv = buildPwaCardActions(item);
      card.appendChild(actionsDiv);
      frag.appendChild(card);
    }

    listContainer.appendChild(frag);
  };

  searchInput.addEventListener('input', () => {
    if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(() => {
      searchDebounceTimer = null;
      renderList();
    }, 130);
  });
  filterType.addEventListener('change', renderList);
  filterStatus.addEventListener('change', () => {
    statusChips.forEach((chip) => {
      chip.classList.toggle('active', chip.dataset.status === filterStatus.value);
    });
    renderList();
  });
  if (filterSiteStatus) filterSiteStatus.addEventListener('change', renderList);
  if (filterTag) filterTag.addEventListener('change', renderList);
  if (genreFilter) genreFilter.addEventListener('change', renderList);
  if (siteFilter) siteFilter.addEventListener('change', renderList);
  if (filterAuthorSelect) {
    filterAuthorSelect.addEventListener('change', () => {
      filterAuthor = filterAuthorSelect.value;
      renderList();
    });
  }
  sortBy.addEventListener('change', renderList);

  if (sortDirBtn) {
    sortDirBtn.addEventListener('click', () => {
      sortDir = sortDir === 'desc' ? 'asc' : 'desc';
      sortDirBtn.textContent = sortDir === 'desc' ? '↓' : '↑';
      renderList();
    });
  }

  if (clearFiltersBtn) {
    clearFiltersBtn.addEventListener('click', () => {
      searchInput.value = '';
      filterType.value = '';
      filterStatus.value = '';
      if (filterSiteStatus) filterSiteStatus.value = '';
      if (filterTag) filterTag.value = '';
      if (genreFilter) genreFilter.value = '';
      if (siteFilter) siteFilter.value = '';
      filterFavOnly = filterTodayOnly = filterStalledOnly = filterNewChaptersOnly = false;
      filterLetter = '';
      filterAuthor = '';
      if (filterAuthorSelect) filterAuthorSelect.value = '';
      sortBy.value = 'updated';
      sortDir = 'desc';
      if (sortDirBtn) sortDirBtn.textContent = '↓';
      statusChips.forEach((c) => c.classList.toggle('active', c.dataset.status === ''));
      if (filterFavChip) filterFavChip.classList.remove('active');
      if (filterTodayChip) filterTodayChip.classList.remove('active');
      if (filterStalledChip) filterStalledChip.classList.remove('active');
      syncNewChaptersFilterUI();
      if (letterFilterBar) {
        letterFilterBar.querySelectorAll('.letter-btn').forEach((btn) => {
          btn.classList.toggle('active', btn.dataset.letter === '');
        });
      }
      renderList();
    });
  }

  if (letterFilterBar) {
    const letters = [
      { label: 'Todos', value: '' },
      { label: '#', value: '#' },
      ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((ch) => ({ label: ch, value: ch }))
    ];
    const frag = document.createDocumentFragment();
    for (const entry of letters) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `letter-btn${entry.value === filterLetter ? ' active' : ''}`;
      btn.dataset.letter = entry.value;
      btn.textContent = entry.label;
      btn.addEventListener('click', () => {
        filterLetter = entry.value;
        letterFilterBar.querySelectorAll('.letter-btn').forEach((b) => {
          b.classList.toggle('active', b.dataset.letter === filterLetter);
        });
        renderList();
      });
      frag.appendChild(btn);
    }
    letterFilterBar.innerHTML = '';
    letterFilterBar.appendChild(frag);
    enableHorizontalDragScroll(letterFilterBar);
  }

  if (letterScrollRightBtn && letterFilterBar) {
    letterScrollRightBtn.addEventListener('click', () => {
      letterFilterBar.scrollBy({ left: 140, behavior: 'smooth' });
    });
  }

  if (checkMangaDexBtn) {
    checkMangaDexBtn.addEventListener('click', async () => {
      if (checkMangaDexBtn.disabled) return;
      if (!globalThis.ReadingExtras?.checkMangaDexChapter) return;
      const targets = readings.filter((item) => {
        if ((item.status || 'Lendo') !== 'Lendo') return false;
        const urls = [item.url, ...(Array.isArray(item.altUrls) ? item.altUrls.map((a) => a?.url) : [])];
        return urls.some((u) => /mangadex\.org/i.test(String(u || '')));
      });
      if (!targets.length) {
        showToast('Nenhuma obra "Lendo" com link do MangaDex.');
        return;
      }
      const prevHtml = checkMangaDexBtn.innerHTML;
      const total = targets.length;
      checkMangaDexBtn.disabled = true;
      checkMangaDexBtn.innerHTML = `${heroIcon('refresh', 13)} Verificando... (0/${total})`;
      try {
        let updatedCount = 0;
        const updatedItems = [];
        const globalRule = typeof getGlobalMarinateRule === 'function' ? getGlobalMarinateRule() : null;
        for (let i = 0; i < total; i++) {
          const item = targets[i];
          try {
            const res = await globalThis.ReadingExtras.checkMangaDexChapter(item);
            if (res?.latestChapter) {
              const latestNum = parseFloat(String(res.latestChapter).replace(',', '.'));
              const curNum = parseFloat(String(item.chapter || '0').replace(',', '.'));
              const isNewer =
                Number.isNaN(latestNum) || Number.isNaN(curNum) ? true : latestNum > curNum;
              const isSame = !Number.isNaN(latestNum) && !Number.isNaN(curNum) && latestNum === curNum;

              if (isNewer || isSame) {
                item.latestChapter = res.latestChapter;
                if (res.latestChapterUrl) item.latestChapterUrl = res.latestChapterUrl;
                if (globalThis.ReadingExtras?.applyAutoCompleteReadingStatus) {
                  globalThis.ReadingExtras.applyAutoCompleteReadingStatus(item);
                }
                item.updatedAt = Date.now();
                updatedItems.push(item);
              }
              if (isNewer) {
                const nowTs = Date.now();
                const canNotify = !globalThis.ReadingExtras?.shouldNotifyReadingChapter ||
                  globalThis.ReadingExtras.shouldNotifyReadingChapter(item, res.latestChapter, nowTs, globalRule);
                if (canNotify) {
                  if ((Number(item.marinateUntil) || 0) > 0 && Number(item.marinateUntil) <= nowTs) {
                    item.marinateUntil = 0;
                    item.marinateDays = 0;
                    item.hasCustomMarinate =
                      item.notificationsEnabled === false || (Number(item.marinateMinChapters) || 0) > 0;
                    if (!updatedItems.includes(item)) updatedItems.push(item);
                  }
                  updatedCount++;
                  const notif = globalThis.ReadingExtras?.upsertGroupedChapterNotification
                    ? globalThis.ReadingExtras.upsertGroupedChapterNotification(
                        notifications, { ...item, latestChapterUrl: res.latestChapterUrl || item.latestChapterUrl }, res.latestChapter, nowTs
                      )
                    : null;
                  if (notif) {
                    if (typeof removeCloudTombstone === 'function') removeCloudTombstone(notif.id, 'notifications');
                    saveNotifications();
                    if (notificationsModal && !notificationsModal.classList.contains('hidden')) renderNotificationsModal();
                    syncSingleNotification(notif);
                  }
                }
              }
            }
          } finally {
            checkMangaDexBtn.innerHTML = `${heroIcon('refresh', 13)} Verificando... (${i + 1}/${total})`;
          }
        }
        if (updatedItems.length > 0) {
          saveReadings();
          renderList();
          for (const item of updatedItems) {
            syncCloudAction(() => window.SupabaseSync.upsertReading(item), 'pwa:mangadexCheck', 'readings', { type: 'upsert', id: item.id, item });
          }
        }
        if (updatedCount > 0) {
          showToast(`${updatedCount} obra(s) com novo capítulo no MangaDex!`);
          addSystemNotification({ type: 'info', title: 'Verificação do MangaDex', message: `${updatedCount} obra(s) com novo capítulo encontrado.` });
        } else {
          showToast('Nenhum capítulo novo encontrado no MangaDex.');
          addSystemNotification({ type: 'info', title: 'Verificação do MangaDex', message: 'Nenhum capítulo novo encontrado nas obras em leitura.' });
        }
      } catch (err) {
        showToast('Erro ao verificar MangaDex.');
        addSystemNotification({ type: 'error', title: 'Erro no MangaDex', message: err?.message || 'Não foi possível verificar novos capítulos no MangaDex.' });
      } finally {
        checkMangaDexBtn.disabled = false;
        checkMangaDexBtn.innerHTML = prevHtml;
      }
    });
  }

