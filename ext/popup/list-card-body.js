const createReadingCardBody = (item, itemRule, cardHref) => {
  const bodyDiv = document.createElement('div');
  bodyDiv.className = 'card-body';
    const titleLink = document.createElement(isSafeHttpUrl(cardHref) ? 'a' : 'span');
    titleLink.className = 'card-title';
    if (isSafeHttpUrl(cardHref)) {
      titleLink.href = cardHref;
      titleLink.target = '_blank';
      titleLink.rel = 'noopener noreferrer';
      titleLink.title = `${item.title} (${cardHref})`;
    } else {
      titleLink.title = item.title;
    }
    titleLink.textContent = item.title;
    bodyDiv.appendChild(titleLink);

    const metaDiv = document.createElement('div');
    metaDiv.className = 'card-meta';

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

    const siteLabel = getReadingSiteLabel(item);
    if (siteLabel) {
      const pubPill = document.createElement('span');
      pubPill.className = 'pill pill-site';
      pubPill.textContent = siteLabel;
      makeFilterPill(pubPill, `Filtrar por site: ${siteLabel}`, () => {
        if (searchInput) {
          searchInput.value = searchInput.value.trim() === siteLabel ? '' : siteLabel;
          renderList();
        }
      });
      metaDiv.appendChild(pubPill);
    }

    const typeVal = item.type || 'Mangá';
    const typePill = document.createElement('span');
    typePill.className = 'pill pill-type';
    typePill.textContent = typeVal;
    makeFilterPill(typePill, `Filtrar por tipo: ${typeVal}`, () => {
      if (filterType) {
        filterType.value = filterType.value === typeVal ? '' : typeVal;
        renderList();
      }
    });
    metaDiv.appendChild(typePill);

    const statusVal = item.status || 'Lendo';
    const statusPill = document.createElement('span');
    statusPill.className = `pill pill-status-${statusVal}`;
    statusPill.textContent = statusVal;
    makeFilterPill(statusPill, `Filtrar por status: ${statusVal}`, () => {
      if (filterStatus) {
        filterStatus.value = filterStatus.value === statusVal ? '' : statusVal;
        renderList();
      }
    });
    metaDiv.appendChild(statusPill);

    if (item.siteStatus) {
      const siteStatusSlug = item.siteStatus
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      const wsCat = getWorkStatusCategorySafe(item.siteStatus);
      const siteStatusPill = document.createElement('span');
      siteStatusPill.className = `pill site-status-pill site-status-${siteStatusSlug}${wsCat ? ` site-status-cat-${wsCat}` : ''}`;
      siteStatusPill.textContent = item.siteStatus;
      makeFilterPill(siteStatusPill, `Filtrar por status no site: ${item.siteStatus}`, () => {
        if (filterSiteStatus) {
          filterSiteStatus.value =
            filterSiteStatus.value === item.siteStatus ? '' : item.siteStatus;
          renderList();
        }
      });
      metaDiv.appendChild(siteStatusPill);
    }

    for (const tag of parseTags(item.tags)) {
      const tagPill = document.createElement('span');
      tagPill.className = 'pill pill-tag';
      tagPill.textContent = tag;
      makeFilterPill(tagPill, `Filtrar por tag: ${tag}`, () => {
        if (filterTag) {
          filterTag.value = filterTag.value.toLowerCase() === tag.toLowerCase() ? '' : tag;
          renderList();
        }
      });
      metaDiv.appendChild(tagPill);
    }

    const itemGenresList = parseTags(item.genres);
    for (const genre of itemGenresList.slice(0, 3)) {
      const genrePill = document.createElement('span');
      genrePill.className = 'pill pill-genre';
      genrePill.textContent = genre;
      makeFilterPill(genrePill, `Filtrar por gênero: ${genre}`, () => {
        if (genreFilter) {
          const matchOpt = Array.from(genreFilter.options).find(
            (o) => o.value.toLowerCase() === genre.toLowerCase()
          );
          const targetVal = matchOpt ? matchOpt.value : genre;
          genreFilter.value = genreFilter.value.toLowerCase() === targetVal.toLowerCase() ? '' : targetVal;
          renderList();
        }
      });
      metaDiv.appendChild(genrePill);
    }

    const scheduleLabel = formatReleaseScheduleSafe(item);
    if (scheduleLabel) {
      const dayPill = document.createElement('span');
      dayPill.className = 'pill pill-day';
      dayPill.innerHTML = heroIcon('calendar', 11);
      dayPill.appendChild(document.createTextNode(` ${scheduleLabel}`));
      const isToday = isReleaseTodaySafe(item);
      makeFilterPill(
        dayPill,
        isToday ? `Lança hoje: ${scheduleLabel} (clique para filtrar Hoje)` : `Lançamento: ${scheduleLabel} (clique para abrir Agenda)`,
        () => {
          if (isToday && filterTodayBtn) {
            filterTodayOnly = !filterTodayOnly;
            filterTodayBtn.classList.toggle('active', filterTodayOnly);
            filterTodayBtn.setAttribute('aria-pressed', String(filterTodayOnly));
            renderList();
          } else if (typeof openScheduleModal === 'function') {
            openScheduleModal();
          }
        }
      );
      metaDiv.appendChild(dayPill);
    }

    if (Array.isArray(item.altUrls) && item.altUrls.length > 0) {
      for (const alt of item.altUrls) {
        if (!isSafeHttpUrl(alt?.url)) continue;
        const altLink = document.createElement('a');
        altLink.className = 'pill pill-alt-link';
        altLink.href = alt.url;
        altLink.target = '_blank';
        altLink.rel = 'noopener noreferrer';
        altLink.innerHTML = heroIcon('link', 11);
        altLink.appendChild(document.createTextNode(` ${alt.label || 'Fonte'}`));
        altLink.title = alt.url;
        metaDiv.appendChild(altLink);
      }
    }

    const isStalled = Boolean(globalThis.ReadingExtras?.isStalledReading?.(item, 30));
    if (isStalled) {
      const days = globalThis.ReadingExtras.getDaysSinceUpdate(item);
      const stalledPill = document.createElement('span');
      stalledPill.className = 'pill pill-stalled';
      stalledPill.innerHTML = heroIcon('clock', 11);
      stalledPill.appendChild(document.createTextNode(` ${days}d`));
      makeFilterPill(stalledPill, `Sem atualização há ${days} dias (clique para filtrar Paradas)`, () => {
        if (filterStalledBtn) {
          filterStalledOnly = !filterStalledOnly;
          filterStalledBtn.classList.toggle('active', filterStalledOnly);
          filterStalledBtn.setAttribute('aria-pressed', String(filterStalledOnly));
          renderList();
        }
      });
      metaDiv.appendChild(stalledPill);
    }

    const relatedList = globalThis.ReadingExtras?.getRelatedReadings
      ? globalThis.ReadingExtras.getRelatedReadings(readings, item)
      : [];
    for (const rel of relatedList) {
      const relChip = document.createElement('button');
      relChip.type = 'button';
      relChip.className = 'pill pill-related';
      relChip.innerHTML = heroIcon('book', 11);
      relChip.appendChild(document.createTextNode(` ${rel.title}`));
      relChip.title = `Ir para ${rel.title}`;
      relChip.addEventListener('click', (e) => {
        e.stopPropagation();
        focusReadingCard(rel.id);
      });
      metaDiv.appendChild(relChip);
    }

    const itemRelations = Array.isArray(item.relations) ? item.relations : [];
    for (const rel of itemRelations) {
      if (!rel || !rel.title) continue;
      const relType =
        String(rel.relation_type || rel.relationType || rel.type || '').toLowerCase() === 'prequel'
          ? 'prequel'
          : 'sequel';
      const prefix = relType === 'prequel' ? '⏮ Prequel' : '⏭ Sequência';
      const relPill = document.createElement('button');
      relPill.type = 'button';
      relPill.className = `pill pill-relation pill-relation-${relType}`;
      relPill.textContent = `${prefix}: ${rel.title}`;
      relPill.title = `${relType === 'prequel' ? 'Prequel' : 'Sequência'}: ${rel.title}`;
      relPill.addEventListener('click', async (e) => {
        e.stopPropagation();
        const targetNorm = normalizeText(rel.title);
        const match = targetNorm
          ? readings.find(
              (r) =>
                r.id !== item.id &&
                (normalizeText(r.title) === targetNorm ||
                  (Array.isArray(r.altTitles) &&
                    r.altTitles.some((a) => normalizeText(a?.title) === targetNorm)))
            ) ||
            readings.find(
              (r) =>
                normalizeText(r.title) === targetNorm ||
                (Array.isArray(r.altTitles) &&
                  r.altTitles.some((a) => normalizeText(a?.title) === targetNorm))
            )
          : null;
        if (match) {
          focusReadingCard(match.id);
          return;
        }
        if (isSafeHttpUrl(rel.url)) {
          chrome.tabs.create({ url: rel.url });
          return;
        }
        if (multiSearchInput) {
          multiSearchInput.value = rel.title;
        }
        switchTab('search');
        await saveSearchHistory(rel.title);
        await renderSearchResults(rel.title);
      });
      metaDiv.appendChild(relPill);
    }
    bodyDiv.appendChild(metaDiv);

    const siteRatingVal = Number(item.siteRating);
    const hasSiteRating = Number.isFinite(siteRatingVal) && siteRatingVal > 0;
    const hasPersonalRating = Number(item.rating) > 0;
    if (hasSiteRating || hasPersonalRating) {
      const ratingsRow = document.createElement('div');
      ratingsRow.className = 'card-ratings';
      if (hasSiteRating) {
        const siteRatingSpan = document.createElement('span');
        siteRatingSpan.className = 'card-site-rating';
        const formattedSiteRating = Number.isInteger(siteRatingVal)
          ? String(siteRatingVal)
          : siteRatingVal.toFixed(1).replace(/\.0$/, '');
        siteRatingSpan.textContent = `Avaliação do site: ${formattedSiteRating} ★`;
        ratingsRow.appendChild(siteRatingSpan);
      }
      if (hasPersonalRating) {
        const ratingPill = document.createElement('span');
        ratingPill.className = 'pill pill-rating';
        ratingPill.innerHTML = heroIcon('star', 11);
        ratingPill.appendChild(document.createTextNode(` ${item.rating}`));
        ratingsRow.appendChild(ratingPill);
      }
      bodyDiv.appendChild(ratingsRow);
    }

    const remainingGenresList = itemGenresList.slice(3);
    if (item.author || remainingGenresList.length > 0) {
      const subDiv = document.createElement('div');
      subDiv.className = 'card-sub';
      subDiv.title = [item.author, item.genres].filter(Boolean).join(' • ');

      if (item.author) {
        const authorBtn = document.createElement('button');
        authorBtn.type = 'button';
        authorBtn.className = `card-sub-link${normalizeText(filterAuthor) === normalizeText(item.author) ? ' is-active' : ''}`;
        authorBtn.textContent = item.author;
        authorBtn.title = `Filtrar por autor: ${item.author}`;
        authorBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          filterAuthor = normalizeText(filterAuthor) === normalizeText(item.author) ? '' : item.author;
          if (authorSearchInput) authorSearchInput.value = filterAuthor || '';
          renderList();
        });
        subDiv.appendChild(authorBtn);
      }

      if (item.author && remainingGenresList.length > 0) {
        subDiv.appendChild(document.createTextNode(' • '));
      }

      remainingGenresList.forEach((genre, idx) => {
        if (idx > 0) subDiv.appendChild(document.createTextNode(', '));
        const genreBtn = document.createElement('button');
        genreBtn.type = 'button';
        const isGenreActive = genreFilter && genreFilter.value.toLowerCase() === genre.toLowerCase();
        genreBtn.className = `card-sub-link${isGenreActive ? ' is-active' : ''}`;
        genreBtn.textContent = genre;
        genreBtn.title = `Filtrar por gênero: ${genre}`;
        genreBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (genreFilter) {
            const matchOpt = Array.from(genreFilter.options).find(
              (o) => o.value.toLowerCase() === genre.toLowerCase()
            );
            const targetVal = matchOpt ? matchOpt.value : genre;
            genreFilter.value = genreFilter.value.toLowerCase() === targetVal.toLowerCase() ? '' : targetVal;
            if (genreSearchInput) genreSearchInput.value = genreFilter.value || '';
            renderList();
          }
        });
        subDiv.appendChild(genreBtn);
      });

      bodyDiv.appendChild(subDiv);
    }

    if (isStalled) {
      const stalledRow = document.createElement('div');
      stalledRow.className = 'stalled-actions';

      const pauseBtn = document.createElement('button');
      pauseBtn.type = 'button';
      pauseBtn.className = 'stalled-action-btn';
      pauseBtn.textContent = 'Pausar';
      pauseBtn.title = 'Alterar status para Em Pausa';
      pauseBtn.addEventListener('click', async () => {
        item.status = 'Em Pausa';
        item.updatedAt = Date.now();
        await saveReadings();
        syncCloudAction(
          () => window.SupabaseSync.upsertReading(item),
          'popup:stalledPause',
          'readings',
          { type: 'upsert', id: item.id, item }
        );
        renderList();
        showToast(`"${item.title}" marcada como Em Pausa.`);
      });

      const dropBtn = document.createElement('button');
      dropBtn.type = 'button';
      dropBtn.className = 'stalled-action-btn drop';
      dropBtn.textContent = 'Dropar';
      dropBtn.title = 'Alterar status para Dropado';
      dropBtn.addEventListener('click', async () => {
        item.status = 'Dropado';
        item.updatedAt = Date.now();
        await saveReadings();
        syncCloudAction(
          () => window.SupabaseSync.upsertReading(item),
          'popup:stalledDrop',
          'readings',
          { type: 'upsert', id: item.id, item }
        );
        renderList();
        showToast(`"${item.title}" marcada como Dropada.`);
      });

      stalledRow.append(pauseBtn, dropBtn);
      bodyDiv.appendChild(stalledRow);
    }

  return bodyDiv;
};

