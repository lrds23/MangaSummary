// Render List
let lastRenderedListSig = '';

const getListRenderSignature = () => {
  let maxUpd = 0;
  for (let i = 0; i < readings.length; i++) {
    const u = Number(readings[i]?.updatedAt || 0);
    if (u > maxUpd) maxUpd = u;
  }
  return [
    readings.length,
    maxUpd,
    searchInput ? searchInput.value : '',
    filterType ? filterType.value : '',
    filterStatus ? filterStatus.value : '',
    filterSiteStatus ? filterSiteStatus.value : '',
    filterTag ? filterTag.value : '',
    genreFilter ? genreFilter.value : '',
    filterAuthor || '',
    filterFavoritesOnly ? 1 : 0,
    filterTodayOnly ? 1 : 0,
    filterStalledOnly ? 1 : 0,
    filterUnreadChaptersOnly ? 1 : 0,
    showCompleted100Only ? 1 : 0,
    filterLetter || '',
    sortBy ? sortBy.value : '',
    sortDirection || '',
    bulkSelectMode ? 1 : 0,
    bulkSelectMode ? selectedReadingIds.size : 0
  ].join('|');
};

const buildReadingCard = (item) => {
  const card = document.createElement('article');
  card.className = 'card';
  card.dataset.readingId = item.id || '';
  card.dataset.chaptersToRead = String(getReadingSearchMeta(item, readings.length).chaptersToRead);
  const wsCat = globalThis.ReadingExtras?.getWorkStatusCategory
    ? globalThis.ReadingExtras.getWorkStatusCategory(item.siteStatus)
    : getWorkStatusCategoryFallback(item.siteStatus);
  if (wsCat) {
    card.classList.add('card-work-status-' + wsCat);
  }

  if (bulkSelectMode) {
    const bulkCb = document.createElement('input');
    bulkCb.type = 'checkbox';
    bulkCb.className = 'card-bulk-cb';
    bulkCb.checked = selectedReadingIds.has(item.id);
    bulkCb.setAttribute('aria-label', `Selecionar ${item.title || 'obra'}`);
    bulkCb.addEventListener('change', () => {
      if (bulkCb.checked) {
        selectedReadingIds.add(item.id);
      } else {
        selectedReadingIds.delete(item.id);
      }
      updateBulkBar();
    });
    card.appendChild(bulkCb);
  }

  // Cover
  const coverDiv = document.createElement('div');
  coverDiv.className = 'card-cover card-cover-wrap';
  if (item.coverUrl && /^https?:\/\//i.test(item.coverUrl)) {
    const spinner = document.createElement('div');
    spinner.className = 'cover-loading-spinner';
    spinner.setAttribute('aria-hidden', 'true');
    coverDiv.appendChild(spinner);

    const img = document.createElement('img');
    img.referrerPolicy = 'no-referrer';
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    const removeSpinner = () => {
      if (spinner.parentNode) spinner.remove();
    };
    const showCoverRecoverFallback = () => {
      removeSpinner();
      coverDiv.innerHTML = heroIcon('book', 24);
      const recoverBtn = document.createElement('button');
      recoverBtn.type = 'button';
      recoverBtn.className = 'cover-recover-btn';
      recoverBtn.title = 'Recuperar capa';
      recoverBtn.setAttribute('aria-label', `Recuperar capa de ${item.title || 'obra'}`);
      recoverBtn.innerHTML = `${heroIcon('refresh', 13)}<span>Recuperar</span>`;
      recoverBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openCoverRecoveryModal(item);
      });
      coverDiv.appendChild(recoverBtn);
    };
    let triedWarmFallback = false;
    const retryNonce = coverRetryNonces.get(item.id) || 0;
    img.onerror = async () => {
      if (!triedWarmFallback) {
        triedWarmFallback = true;
        const fallbackUrl = await warmExtCoverCache(item.coverUrl, retryNonce > 0);
        if (!coverDiv.contains(img)) return;
        if (fallbackUrl) {
          img.src = fallbackUrl;
          return;
        }
      }
      showCoverRecoverFallback();
    };
    img.onload = () => {
      removeSpinner();
      if (img.src && !img.src.startsWith('blob:')) {
        warmExtCoverCache(item.coverUrl, false);
      }
    };
    if (!retryNonce && coverBlobUrlMap.has(item.coverUrl)) {
      triedWarmFallback = true;
      img.src = coverBlobUrlMap.get(item.coverUrl);
    } else {
      resolveCachedExtCover(item.coverUrl, retryNonce > 0).then((resolved) => {
        if (!coverDiv.contains(img)) return;
        const isBlob = Boolean(resolved && resolved.startsWith('blob:'));
        if (isBlob) triedWarmFallback = true;
        const finalSrc = isBlob
          ? resolved
          : appendCoverRetryNonce(item.coverUrl, retryNonce);
        img.src = finalSrc;
      });
    }
    coverDiv.appendChild(img);
  } else {
    coverDiv.innerHTML = heroIcon('book', 24);
  }
  const itemHost = getUrlHost(item.url);
  const itemRule = itemHost ? siteRulesCache[itemHost] : null;
  const cardHref =
    globalThis.SiteRules && item.chapter
      ? globalThis.SiteRules.ensureChapterUrl(item.url, item.chapter, itemRule)
      : item.url;
  const seriesHref = globalThis.SiteRules ? globalThis.SiteRules.getSeriesUrl(item.url) : item.url;

  coverDiv.appendChild(buildExtCoverProgressOverlay(item));

  const safeSeriesUrl = isSafeHttpUrl(seriesHref || item.url) ? (seriesHref || item.url) : '';
  const safeChapterUrl = isSafeHttpUrl(cardHref || item.url) ? (cardHref || item.url) : '';

  if (safeSeriesUrl || safeChapterUrl) {
    const coverLinks = document.createElement('div');
    coverLinks.className = 'card-cover-links';

    if (safeSeriesUrl) {
      const seriesLink = document.createElement('a');
      seriesLink.className = 'card-cover-link-btn';
      seriesLink.href = safeSeriesUrl;
      seriesLink.target = '_blank';
      seriesLink.rel = 'noopener noreferrer';
      seriesLink.title = 'Abrir página inicial da obra';
      seriesLink.setAttribute('aria-label', `Abrir página inicial de ${item.title || 'obra'}`);
      setAppIconContent(seriesLink, 'series', 'home', 12);
      seriesLink.addEventListener('click', (e) => e.stopPropagation());
      coverLinks.appendChild(seriesLink);
    }

    if (safeChapterUrl) {
      const chapterLink = document.createElement('a');
      chapterLink.className = 'card-cover-link-btn';
      chapterLink.href = safeChapterUrl;
      chapterLink.target = '_blank';
      chapterLink.rel = 'noopener noreferrer';
      chapterLink.title = item.chapter ? `Abrir capítulo salvo (Cap. ${item.chapter})` : 'Abrir link salvo';
      chapterLink.setAttribute('aria-label', `Abrir capítulo salvo de ${item.title || 'obra'}`);
      setAppIconContent(chapterLink, 'chapter', 'book', 12);
      chapterLink.addEventListener('click', (e) => e.stopPropagation());
      coverLinks.appendChild(chapterLink);
    }

    coverDiv.appendChild(coverLinks);
  }

  card.appendChild(coverDiv);
  card.appendChild(createReadingCardBody(item, itemRule, cardHref));
  card.appendChild(createReadingCardActions(item, itemRule, cardHref));
  return card;
};

const renderList = (options = {}) => {
  const nextSig = getListRenderSignature();
  if (
    options?.skipIfUnchanged &&
    lastRenderedListSig &&
    lastRenderedListSig === nextSig &&
    (listContainer.children.length > 0 || !emptyState.classList.contains('hidden'))
  ) {
    return;
  }

  populateTagFilter();
  populateGenreFilter();
  populateAuthorFilter();
  updateActiveFiltersBadge();
  const completed100Count = readings.filter(isCompletedAndFullyRead).length;
  if (completed100CountBadge) {
    completed100CountBadge.textContent = String(completed100Count);
    completed100CountBadge.classList.toggle('hidden', completed100Count === 0);
  }
  const unreadChaptersCount = readings.filter((r) => {
    if (isCompletedAndFullyRead(r)) return false;
    const n = globalThis.ReadingExtras?.computeChaptersToRead
      ? globalThis.ReadingExtras.computeChaptersToRead(r)
      : getReadingSearchMeta(r, readings.length).chaptersToRead;
    return n > 0;
  }).length;
  if (quickNewChaptersBtn) {
    quickNewChaptersBtn.textContent = `Novos capítulos (${unreadChaptersCount})`;
    quickNewChaptersBtn.classList.toggle('active', filterUnreadChaptersOnly);
    quickNewChaptersBtn.setAttribute('aria-pressed', String(filterUnreadChaptersOnly));
  }
  if (filterUnreadChaptersBtn) {
    filterUnreadChaptersBtn.classList.toggle('active', filterUnreadChaptersOnly);
    filterUnreadChaptersBtn.setAttribute('aria-pressed', String(filterUnreadChaptersOnly));
  }
  const query = normalizeSearch(searchInput.value);
  const fType = filterType.value;
  const fStatus = filterStatus.value;
  const fSiteStatus = filterSiteStatus ? filterSiteStatus.value : '';
  const fTag = filterTag ? filterTag.value : '';
  const fGenre = genreFilter ? genreFilter.value : '';
  const sortMode = sortBy.value;
  const normFilterAuthor = filterAuthor ? normalizeText(filterAuthor) : '';
  const totalCount = readings.length;

  let filtered = readings.filter((item) => {
    const isComp100 = isCompletedAndFullyRead(item);
    if (showCompleted100Only ? !isComp100 : isComp100) return false;
    if (filterFavoritesOnly && !item.isFavorite) return false;
    if (filterTodayOnly && !isReleaseTodaySafe(item)) return false;
    if (filterStalledOnly && !globalThis.ReadingExtras?.isStalledReading?.(item, 30)) return false;
    if (filterUnreadChaptersOnly && getReadingSearchMeta(item, totalCount).chaptersToRead <= 0) return false;
    if (fType && item.type !== fType) return false;
    if (fStatus && item.status !== fStatus) return false;
    if (fSiteStatus && (item.siteStatus || '') !== fSiteStatus) return false;
    if (fTag) {
      const itemTags = parseTags(item.tags).map((t) => t.toLowerCase());
      if (!itemTags.includes(fTag.toLowerCase())) return false;
    }
    if (fGenre) {
      const itemGenres = parseTags(item.genres).map((g) => g.toLowerCase());
      if (!itemGenres.includes(fGenre.toLowerCase())) return false;
    }
    if (normFilterAuthor || filterLetter || query) {
      const meta = getReadingSearchMeta(item, totalCount);
      if (normFilterAuthor && meta.normAuthor !== normFilterAuthor) return false;
      if (filterLetter) {
        if (filterLetter === '#') {
          if (meta.firstLetter && /[A-Z]/.test(meta.firstLetter)) return false;
        } else if (meta.firstLetter !== filterLetter) {
          return false;
        }
      }
      if (query && !meta.hay.includes(query)) return false;
    }
    return true;
  });

  const dirMult = sortDirection === 'asc' ? -1 : 1;
  filtered.sort((a, b) => compareReadingsForSort(a, b, sortMode, dirMult, totalCount));

  updateBulkBar();

  if (statsVisible) {
    renderStatsPanel();
  }

  lastRenderedListSig = nextSig;

  if (filtered.length === 0) {
    resetChunkedList();
    listContainer.innerHTML = '';
    emptyState.classList.remove('hidden');
    return;
  }
  emptyState.classList.add('hidden');
  startChunkedReadingList(listContainer, filtered, buildReadingCard);
};

if (bulkSelectBtn) {
  bulkSelectBtn.addEventListener('click', () => {
    bulkSelectMode = !bulkSelectMode;
    bulkSelectBtn.classList.toggle('active', bulkSelectMode);
    bulkSelectBtn.setAttribute('aria-pressed', String(bulkSelectMode));
    if (!bulkSelectMode) {
      selectedReadingIds.clear();
    }
    renderList();
  });
}

if (bulkStatusBtn) {
  bulkStatusBtn.addEventListener('click', async () => {
    if (!selectedReadingIds.size) {
      showToast('Selecione ao menos uma obra.');
      return;
    }
    const nextStatus = bulkStatusSelect ? bulkStatusSelect.value : 'Lendo';
    const now = Date.now();
    const updatedItems = [];
    readings = readings.map((item) => {
      if (!selectedReadingIds.has(item.id)) return item;
      const updated = { ...item, status: nextStatus, updatedAt: now };
      updatedItems.push(updated);
      return updated;
    });
    await saveReadings();
    syncCloudAction(
      async () => {
        for (const it of updatedItems) {
          await window.SupabaseSync.upsertReading(it);
        }
      },
      'popup:bulkStatusSync',
      'readings',
      updatedItems.map((it) => ({ type: 'upsert', id: it.id, item: it }))
    );
    renderList();
    showToast(`${updatedItems.length} obra(s) atualizada(s) para "${nextStatus}".`);
  });
}

if (bulkTagBtn) {
  bulkTagBtn.addEventListener('click', async () => {
    if (!selectedReadingIds.size) {
      showToast('Selecione ao menos uma obra.');
      return;
    }
    const rawTag = prompt('Digite a tag para adicionar às obras selecionadas:');
    const cleanTag = String(rawTag || '').trim();
    if (!cleanTag) return;

    const now = Date.now();
    const updatedItems = [];
    readings = readings.map((item) => {
      if (!selectedReadingIds.has(item.id)) return item;
      const existingTags = parseTags(item.tags);
      if (!existingTags.some((t) => t.toLowerCase() === cleanTag.toLowerCase())) {
        existingTags.push(cleanTag);
      }
      const updated = { ...item, tags: existingTags.join(', '), updatedAt: now };
      updatedItems.push(updated);
      return updated;
    });
    await saveReadings();
    syncCloudAction(
      async () => {
        for (const it of updatedItems) {
          await window.SupabaseSync.upsertReading(it);
        }
      },
      'popup:bulkTagSync',
      'readings',
      updatedItems.map((it) => ({ type: 'upsert', id: it.id, item: it }))
    );
    renderList();
    showToast(`Tag "${cleanTag}" adicionada a ${updatedItems.length} obra(s).`);
  });
}

if (bulkDeleteBtn) {
  bulkDeleteBtn.addEventListener('click', async () => {
    if (!selectedReadingIds.size) {
      showToast('Selecione ao menos uma obra.');
      return;
    }
    const idsToDelete = Array.from(selectedReadingIds);
    if (!confirm(`Excluir ${idsToDelete.length} obra(s) selecionada(s)?`)) return;

    readings = readings.filter((r) => !selectedReadingIds.has(r.id));
    if (globalThis.SecuritySync?.removeRelatedReference) {
      for (const id of idsToDelete) {
        readings = globalThis.SecuritySync.removeRelatedReference(readings, id);
      }
    }
    selectedReadingIds.clear();
    for (const id of idsToDelete) {
      await recordCloudTombstone('readings', id);
    }
    await saveReadings();
    syncCloudAction(
      async () => {
        for (const id of idsToDelete) {
          await window.SupabaseSync.deleteReading(id);
        }
      },
      'popup:bulkDeleteSync',
      'readings',
      idsToDelete.map((id) => ({ type: 'delete', id }))
    );
    renderList();
    showToast(`${idsToDelete.length} obra(s) excluída(s).`);
  });
}

