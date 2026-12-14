const buildPwaCardBody = (item, { cardHref, makeFilterPill }) => {
      const bodyDiv = document.createElement('div');
      bodyDiv.className = 'card-body';

      const titleLink = document.createElement(cardHref ? 'a' : 'span');
      titleLink.className = 'card-title';
      if (cardHref) {
        titleLink.href = cardHref;
        titleLink.target = '_blank';
        titleLink.rel = 'noopener noreferrer';
      }
      titleLink.textContent = item.title;
      bodyDiv.appendChild(titleLink);

      const metaDiv = document.createElement('div');
      metaDiv.className = 'card-meta';

      if (item.publisher) {
        const pubPill = document.createElement('span');
        pubPill.className = 'pill pill-site';
        pubPill.textContent = item.publisher;
        makeFilterPill(pubPill, `Filtrar por site/publicadora: ${item.publisher}`, () => {
          if (siteFilter) {
            const matchOpt = Array.from(siteFilter.options).find(
              (o) => o.value.toLowerCase() === item.publisher.trim().toLowerCase()
            );
            const targetVal = matchOpt ? matchOpt.value : item.publisher.trim();
            siteFilter.value = siteFilter.value.toLowerCase() === targetVal.toLowerCase() ? '' : targetVal;
            renderList();
          } else if (searchInput) {
            searchInput.value = searchInput.value.trim() === item.publisher ? '' : item.publisher;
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

      const chaptersToRead = globalThis.ReadingExtras?.computeChaptersToRead
        ? globalThis.ReadingExtras.computeChaptersToRead(item)
        : 0;
      if (chaptersToRead > 0) {
        const newCountPill = document.createElement('span');
        newCountPill.className = 'pill pill-new-chap';
        const formattedCount = Number.isInteger(chaptersToRead)
          ? chaptersToRead
          : Number(chaptersToRead.toFixed(1));
        const countLabel = chaptersToRead === 1 ? '+1 cap' : `+${formattedCount} novos`;
        newCountPill.textContent = countLabel;
        makeFilterPill(newCountPill, `${countLabel} para ler (clique para filtrar Novos capítulos)`, () => {
          filterNewChaptersOnly = !filterNewChaptersOnly;
          syncNewChaptersFilterUI();
          renderList();
        });
        metaDiv.appendChild(newCountPill);
      }

      if (item.siteStatus) {
        const siteStatusPill = document.createElement('span');
        const slug = String(item.siteStatus)
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '');
        const wsCat = globalThis.ReadingExtras?.getWorkStatusCategory
          ? globalThis.ReadingExtras.getWorkStatusCategory(item.siteStatus)
          : '';
        const catClass = wsCat && wsCat !== slug ? ` site-status-${wsCat}` : '';
        siteStatusPill.className = `pill site-status-pill site-status-${slug}${catClass}`;
        siteStatusPill.textContent = item.siteStatus;
        makeFilterPill(siteStatusPill, `Filtrar por status no site: ${item.siteStatus}`, () => {
          if (filterSiteStatus) {
            filterSiteStatus.value =
              filterSiteStatus.value.toLowerCase() === item.siteStatus.toLowerCase() ? '' : item.siteStatus;
            renderList();
          }
        });
        metaDiv.appendChild(siteStatusPill);
      }

      if (Number(item.siteRating) > 0) {
        const siteRatingPill = document.createElement('span');
        siteRatingPill.className = 'pill pill-site-rating';
        const formattedSiteRating = Number(item.siteRating).toFixed(1).replace(/\.0$/, '');
        siteRatingPill.textContent = `Avaliação do site: ${formattedSiteRating} ★`;
        metaDiv.appendChild(siteRatingPill);
      }

      if (item.rating > 0) {
        const ratingPill = document.createElement('span');
        ratingPill.className = 'pill pill-rating';
        ratingPill.innerHTML = heroIcon('star', 12);
        ratingPill.appendChild(document.createTextNode(` ${Number(item.rating) || 0}`));
        metaDiv.appendChild(ratingPill);
      }

      const scheduleText = globalThis.ReadingExtras?.formatReleaseSchedule
        ? globalThis.ReadingExtras.formatReleaseSchedule(item.releaseDay, { short: true })
        : '';
      if (scheduleText) {
        const dayPill = document.createElement('span');
        dayPill.className = 'pill pill-day';
        dayPill.innerHTML = `${heroIcon('calendar', 12)} `;
        dayPill.appendChild(document.createTextNode(scheduleText));
        const isToday = globalThis.ReadingExtras?.isReleaseToday
          ? globalThis.ReadingExtras.isReleaseToday(item.releaseDay)
          : String(item.releaseDay ?? '') === String(new Date().getDay());
        const fullSchedule = globalThis.ReadingExtras?.formatReleaseSchedule
          ? globalThis.ReadingExtras.formatReleaseSchedule(item.releaseDay, { short: false })
          : scheduleText;
        makeFilterPill(
          dayPill,
          isToday ? `Lança: ${fullSchedule} (clique para filtrar Hoje)` : `Lança: ${fullSchedule} (clique para abrir Agenda)`,
          () => {
            if (isToday && filterTodayChip) {
              filterTodayOnly = !filterTodayOnly;
              filterTodayChip.classList.toggle('active', filterTodayOnly);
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
          const safeAltUrl = getSafeHttpUrl(alt?.url);
          if (!safeAltUrl) continue;
          const altLink = document.createElement('a');
          altLink.className = 'pill pill-alt-link';
          altLink.href = safeAltUrl;
          altLink.target = '_blank';
          altLink.rel = 'noopener noreferrer';
          altLink.innerHTML = `${heroIcon('link', 12)} `;
          altLink.appendChild(document.createTextNode(alt.label || 'Fonte'));
          metaDiv.appendChild(altLink);
        }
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

      const allGenres = parseTags(item.genres);
      for (const genre of allGenres) {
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

      const isStalled = globalThis.ReadingExtras?.isStalledReading
        ? globalThis.ReadingExtras.isStalledReading(item, 30)
        : false;
      if (isStalled) {
        const days = globalThis.ReadingExtras.getDaysSinceUpdate(item);
        const stalledPill = document.createElement('span');
        stalledPill.className = 'pill pill-stalled';
        stalledPill.innerHTML = `${heroIcon('clock', 12)} ${days}d`;
        makeFilterPill(stalledPill, `Sem atualização há ${days} dias (clique para filtrar Paradas)`, () => {
          if (filterStalledChip) {
            filterStalledOnly = !filterStalledOnly;
            filterStalledChip.classList.toggle('active', filterStalledOnly);
            renderList();
          }
        });
        metaDiv.appendChild(stalledPill);
      }
      bodyDiv.appendChild(metaDiv);

      if (item.author) {
        const subDiv = document.createElement('div');
        subDiv.className = 'card-sub';
        subDiv.title = [item.author, item.genres].filter(Boolean).join(' • ');

        const appendSubFilterBtn = (text, titleText, onClick) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'card-sub-link';
          btn.textContent = text;
          btn.title = titleText;
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            onClick();
          });
          subDiv.appendChild(btn);
        };

        appendSubFilterBtn(item.author, `Filtrar por autor: ${item.author}`, () => {
          filterAuthor = normalizeText(filterAuthor) === normalizeText(item.author) ? '' : item.author;
          renderList();
        });

        bodyDiv.appendChild(subDiv);
      }

      const relatedList = globalThis.ReadingExtras?.getRelatedReadings
        ? globalThis.ReadingExtras.getRelatedReadings(readings, item)
        : [];
      if (relatedList.length > 0) {
        const relRow = document.createElement('div');
        relRow.className = 'card-related';
        for (const rel of relatedList) {
          const relBtn = document.createElement('button');
          relBtn.type = 'button';
          relBtn.className = 'pill pill-related';
          relBtn.innerHTML = `${heroIcon('book', 12)} `;
          relBtn.appendChild(document.createTextNode(rel.title));
          relBtn.title = `Ir para ${rel.title}`;
          relBtn.addEventListener('click', () => jumpToReading(rel.id, rel.title));
          relRow.appendChild(relBtn);
        }
        bodyDiv.appendChild(relRow);
      }

      const itemRelations = normalizeRelationsList(item.relations);
      if (itemRelations.length > 0) {
        const relationsRow = document.createElement('div');
        relationsRow.className = 'card-relations';
        for (const rel of itemRelations) {
          const isPrequel = rel.relation_type === 'prequel';
          const relBtn = document.createElement('button');
          relBtn.type = 'button';
          relBtn.className = `pill pill-relation pill-relation-${isPrequel ? 'prequel' : 'sequel'}`;
          relBtn.textContent = isPrequel ? `⏮ Prequel: ${rel.title}` : `⏭ Sequência: ${rel.title}`;
          relBtn.title = relBtn.textContent;
          relBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const targetNorm = normalizeSearch(rel.title);
            const localMatch = readings.find((r) => {
              if (!r) return false;
              if (rel.url && r.url && r.url === rel.url) return true;
              if (targetNorm && normalizeSearch(r.title) === targetNorm) return true;
              return (
                targetNorm &&
                Array.isArray(r.altTitles) &&
                r.altTitles.some((a) => normalizeSearch(a?.title) === targetNorm)
              );
            });
            if (localMatch) {
              jumpToReading(localMatch.id, localMatch.title);
              return;
            }
            if (safeOpenUrl(rel.url)) {
              return;
            }
            if (multiSearchInput) {
              multiSearchInput.value = rel.title;
              switchTab('search');
              renderSearchResults(rel.title);
            }
          });
          relationsRow.appendChild(relBtn);
        }
        bodyDiv.appendChild(relationsRow);
      }

      if (isStalled) {
        const stalledActions = document.createElement('div');
        stalledActions.className = 'stalled-actions';

        const pauseBtn = document.createElement('button');
        pauseBtn.type = 'button';
        pauseBtn.className = 'stalled-action-btn';
        pauseBtn.textContent = 'Pausar';
        pauseBtn.addEventListener('click', () => {
          item.status = 'Em Pausa';
          item.updatedAt = Date.now();
          saveReadings();
          renderList();
          syncCloudAction(
            () => window.SupabaseSync.upsertReading(item),
            'pwa:stalledPauseSync',
            'readings',
            { type: 'upsert', id: item.id, item }
          );
          showToast(`"${item.title}" marcada como Em Pausa.`);
        });

        const dropBtn = document.createElement('button');
        dropBtn.type = 'button';
        dropBtn.className = 'stalled-action-btn stalled-action-btn--drop';
        dropBtn.textContent = 'Dropar';
        dropBtn.addEventListener('click', () => {
          item.status = 'Dropado';
          item.updatedAt = Date.now();
          saveReadings();
          renderList();
          syncCloudAction(
            () => window.SupabaseSync.upsertReading(item),
            'pwa:stalledDropSync',
            'readings',
            { type: 'upsert', id: item.id, item }
          );
          showToast(`"${item.title}" marcada como Dropado.`);
        });

        stalledActions.append(pauseBtn, dropBtn);
        bodyDiv.appendChild(stalledActions);
      }
  return bodyDiv;
};
