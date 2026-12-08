// Render List
const renderList = () => {
  populateTagFilter();
  populateGenreFilter();
  populateAuthorFilter();
  updateActiveFiltersBadge();
  const completed100Count = readings.filter(isCompletedAndFullyRead).length;
  if (completed100CountBadge) {
    completed100CountBadge.textContent = String(completed100Count);
    completed100CountBadge.classList.toggle('hidden', completed100Count === 0);
  }
  const query = normalizeSearch(searchInput.value);
  const fType = filterType.value;
  const fStatus = filterStatus.value;
  const fSiteStatus = filterSiteStatus ? filterSiteStatus.value : '';
  const fTag = filterTag ? filterTag.value : '';
  const fGenre = genreFilter ? genreFilter.value : '';
  const sortMode = sortBy.value;

  let filtered = readings.filter((item) => {
    const isComp100 = isCompletedAndFullyRead(item);
    if (showCompleted100Only ? !isComp100 : isComp100) return false;
    if (filterFavoritesOnly && !item.isFavorite) return false;
    if (filterTodayOnly && !isReleaseTodaySafe(item)) return false;
    if (filterStalledOnly && !globalThis.ReadingExtras?.isStalledReading?.(item, 30)) return false;
    if (filterAuthor && normalizeText(item.author) !== normalizeText(filterAuthor)) return false;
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
    if (filterLetter) {
      const normFirst = String(item.title || '')
        .trim()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .charAt(0);
      if (filterLetter === '#') {
        if (normFirst && /[A-Z]/.test(normFirst)) return false;
      } else if (normFirst !== filterLetter) {
        return false;
      }
    }
    if (query) {
      const altStr = Array.isArray(item.altTitles)
        ? item.altTitles.map((a) => a?.title || '').filter(Boolean).join(' ')
        : '';
      const hay = normalizeSearch(
        `${item.title || ''} ${altStr} ${item.author || ''} ${item.publisher || ''} ${item.genres || ''} ${item.tags || ''} ${item.notes || ''} ${item.siteStatus || ''}`
      );
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  const dirMult = sortDirection === 'asc' ? -1 : 1;
  filtered.sort((a, b) => {
    const favDiff = (b.isFavorite ? 1 : 0) - (a.isFavorite ? 1 : 0);
    if (favDiff !== 0) return favDiff;
    if (sortMode === 'title') {
      return (a.title || '').localeCompare(b.title || '', 'pt-BR') * dirMult;
    }
    if (sortMode === 'chapter') {
      const ca = parseFloat(a.chapter) || 0;
      const cb = parseFloat(b.chapter) || 0;
      return (cb - ca) * dirMult;
    }
    if (sortMode === 'rating') {
      return ((b.rating || 0) - (a.rating || 0)) * dirMult;
    }
    return ((b.updatedAt || 0) - (a.updatedAt || 0)) * dirMult;
  });

  updateBulkBar();

  if (statsVisible) {
    renderStatsPanel();
  }

  listContainer.innerHTML = '';
  if (filtered.length === 0) {
    emptyState.classList.remove('hidden');
    return;
  }
  emptyState.classList.add('hidden');

  const frag = document.createDocumentFragment();
  for (const item of filtered) {
    const card = document.createElement('article');
    card.className = 'card';
    card.dataset.readingId = item.id || '';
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
    coverDiv.appendChild(buildExtCoverProgressOverlay(item));
    card.appendChild(coverDiv);

    const itemHost = getUrlHost(item.url);
    const itemRule = itemHost ? siteRulesCache[itemHost] : null;
    const cardHref =
      globalThis.SiteRules && item.chapter
        ? globalThis.SiteRules.ensureChapterUrl(item.url, item.chapter, itemRule)
        : item.url;
    card.appendChild(createReadingCardBody(item, itemRule, cardHref));
    card.appendChild(createReadingCardActions(item, itemRule, cardHref));
    frag.appendChild(card);
  }

  listContainer.appendChild(frag);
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

