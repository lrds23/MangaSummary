const EXT_FEMININE_TYPES = new Set([
  'hq',
  'webtoon',
  'novel',
  'light novel',
  'visual novel',
  'revista',
  'série',
  'serie',
  'obra'
]);

const EXT_MASCULINE_TYPES = new Set([
  'mangá',
  'manga',
  'manhwa',
  'manhua',
  'quadrinho',
  'doujinshi',
  'one-shot',
  'oneshot',
  'livro'
]);

const buildExtCoverProgressOverlay = (item) => {
  const cur = parseFloat(String(item?.chapter || '').replace(',', '.'));
  const total = parseFloat(String(item?.latestChapter || '').replace(',', '.'));

  let centerText = '?';
  let strokeColor = '#64748b';
  let pct = 100;
  let tooltip = 'Total de capítulos não cadastrado';

  if (Number.isFinite(total) && total > 0) {
    if (Number.isFinite(cur) && cur > total) {
      centerText = '!';
      strokeColor = '#ef4444';
      pct = 100;
      tooltip = 'valor total de capítulos ou total incorreto';
    } else {
      const safeCur = Number.isFinite(cur) && cur > 0 ? cur : 0;
      pct = Math.max(0, Math.min(100, Math.round((safeCur / total) * 100)));
      centerText = `${pct}%`;
      strokeColor = pct >= 100 ? '#22c55e' : '#7c5cff';

      const typeLabel = String(item?.type || 'obra').trim().toLowerCase() || 'obra';
      if (EXT_FEMININE_TYPES.has(typeLabel)) {
        tooltip = `${pct}% da ${typeLabel} lida`;
      } else if (EXT_MASCULINE_TYPES.has(typeLabel)) {
        tooltip = `${pct}% do ${typeLabel} lido`;
      } else {
        tooltip = `${pct}% da(o) ${typeLabel} lida(o)`;
      }
    }
  }

  const radius = 17;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - pct / 100);

  const overlay = document.createElement('div');
  overlay.className = 'cover-progress-overlay';

  const pieWrap = document.createElement('div');
  pieWrap.className = 'cover-pie-wrap';
  pieWrap.tabIndex = 0;
  pieWrap.setAttribute('aria-label', tooltip);

  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('class', 'cover-pie-svg');
  svg.setAttribute('viewBox', '0 0 44 44');
  svg.setAttribute('aria-hidden', 'true');

  const track = document.createElementNS(svgNS, 'circle');
  track.setAttribute('cx', '22');
  track.setAttribute('cy', '22');
  track.setAttribute('r', String(radius));
  track.setAttribute('fill', 'rgba(15, 23, 42, 0.72)');
  track.setAttribute('stroke', 'rgba(255, 255, 255, 0.16)');
  track.setAttribute('stroke-width', '4.5');

  const ring = document.createElementNS(svgNS, 'circle');
  ring.setAttribute('cx', '22');
  ring.setAttribute('cy', '22');
  ring.setAttribute('r', String(radius));
  ring.setAttribute('fill', 'none');
  ring.setAttribute('stroke', strokeColor);
  ring.setAttribute('stroke-width', '4.5');
  ring.setAttribute('stroke-linecap', pct > 0 && pct < 100 ? 'round' : 'butt');
  ring.setAttribute('stroke-dasharray', circumference.toFixed(2));
  ring.setAttribute('stroke-dashoffset', dashOffset.toFixed(2));
  ring.setAttribute('transform', 'rotate(-90 22 22)');

  svg.appendChild(track);
  svg.appendChild(ring);

  const label = document.createElement('span');
  label.className = 'cover-pie-label';
  label.textContent = centerText;

  const tooltipEl = document.createElement('span');
  tooltipEl.className = 'cover-pie-tooltip';
  tooltipEl.setAttribute('role', 'tooltip');
  tooltipEl.textContent = tooltip;

  pieWrap.appendChild(svg);
  pieWrap.appendChild(label);
  pieWrap.appendChild(tooltipEl);
  overlay.appendChild(pieWrap);

  return overlay;
};

const createReadingCardActions = (item, itemRule, cardHref) => {
    // Actions
    const actionsDiv = document.createElement('div');
    actionsDiv.className = 'card-actions';

    const chapGroup = document.createElement('div');
    chapGroup.className = 'chap-group';

    const stepCardChapter = async (delta) => {
      const raw = String(item.chapter || '0').trim().replace(',', '.');
      const cur = parseFloat(raw);
      const base = Number.isFinite(cur) ? cur : 0;
      const next = Math.max(0, Math.round((base + delta) * 100) / 100);
      const nextStr = String(next);
      item.chapter = nextStr;
      if (delta > 0 && globalThis.ReadingExtras?.recordHistory) {
        item.history = globalThis.ReadingExtras.recordHistory(item.history, nextStr, item.url);
      }
      if (item.latestChapter) {
        const latNum = parseFloat(String(item.latestChapter).replace(',', '.'));
        if (!Number.isNaN(latNum) && next > latNum) {
          item.latestChapter = nextStr;
        }
      }
      globalThis.ReadingExtras?.applyAutoCompleteReadingStatus?.(item, item.previousStatus || item.status);
      item.updatedAt = Date.now();
      await saveReadings();
      syncCloudAction(
        () => window.SupabaseSync.upsertReading(item),
        'popup:chapStepSync',
        'readings',
        { type: 'upsert', id: item.id, item }
      );
      renderList();
    };

    const decBtn = document.createElement('button');
    decBtn.type = 'button';
    decBtn.className = 'plus-one-btn chap-step-btn';
    decBtn.textContent = '−1';
    decBtn.title = 'Capítulo -1';
    decBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      void stepCardChapter(-1);
    });

    const chapBadge = document.createElement('span');
    chapBadge.className = 'chap-badge';
    chapBadge.textContent = `Cap. ${item.chapter || '0'} / ${item.latestChapter || '???'}`;

    const incBtn = document.createElement('button');
    incBtn.type = 'button';
    incBtn.className = 'plus-one-btn chap-step-btn';
    incBtn.textContent = '+1';
    incBtn.title = 'Capítulo +1';
    incBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      void stepCardChapter(1);
    });

    chapGroup.append(decBtn, chapBadge, incBtn);
    actionsDiv.appendChild(chapGroup);

    if (item.latestChapter) {
      const curNum = parseFloat(String(item.chapter || '0').replace(',', '.'));
      const latNum = parseFloat(String(item.latestChapter).replace(',', '.'));
      if (!Number.isNaN(latNum) && (Number.isNaN(curNum) || latNum > curNum)) {
        const nextNum = Number.isNaN(curNum) ? 1 : Math.floor(curNum) + 1;
        const nextChap = nextNum <= latNum ? String(nextNum) : String(item.latestChapter);
        const nextHref =
          nextChap === String(item.latestChapter) && item.latestChapterUrl
            ? item.latestChapterUrl
            : globalThis.SiteRules
              ? globalThis.SiteRules.ensureChapterUrl(
                  item.url,
                  nextChap,
                  itemRule,
                  item.latestChapterUrl || item.history?.[0]?.url || ''
                )
              : cardHref;
        const newChapLink = document.createElement('a');
        newChapLink.className = 'pill pill-new-chap';
        newChapLink.href = nextHref;
        newChapLink.target = '_blank';
        newChapLink.rel = 'noopener noreferrer';
        newChapLink.innerHTML = heroIcon('sparkles', 11);
        newChapLink.appendChild(document.createTextNode(` Cap. ${nextChap}`));
        newChapLink.title = `Abrir novo capítulo (${nextChap})`;
        actionsDiv.appendChild(newChapLink);
      }
    }

    const btnsDiv = document.createElement('div');
    btnsDiv.className = 'card-btns';

    const favBtn = document.createElement('button');
    favBtn.type = 'button';
    favBtn.className = `fav-btn${item.isFavorite ? ' active' : ''}`;
    favBtn.title = item.isFavorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos';
    favBtn.innerHTML = heroIcon(item.isFavorite ? 'star' : 'starOutline', 15);
    favBtn.addEventListener('click', async () => {
      item.isFavorite = !item.isFavorite;
      item.updatedAt = Date.now();
      await saveReadings();
      syncCloudAction(
        () => window.SupabaseSync.upsertReading(item),
        'popup:favSync',
        'readings',
        { type: 'upsert', id: item.id, item }
      );
      renderList();
    });

    const historyBtn = document.createElement('button');
    historyBtn.type = 'button';
    historyBtn.className = 'small-icon-btn';
    historyBtn.title = 'Histórico desta obra';
    historyBtn.innerHTML = heroIcon('clock', 14);
    historyBtn.addEventListener('click', () => {
      openGlobalHistoryModal(item.title || '');
    });

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'small-icon-btn';
    editBtn.title = 'Editar';
    setAppIconContent(editBtn, 'edit', 'pencil', 14);
    editBtn.addEventListener('click', () => {
      populateForm(item);
      setBanner('update', 'Editando registro salvo.');
      switchTab('save');
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'small-icon-btn delete';
    delBtn.title = 'Excluir';
    setAppIconContent(delBtn, 'delete', 'trash', 14);
    delBtn.addEventListener('click', async () => {
      const deletedItem = item;
      const prevReadings = readings;
      readings = readings.filter((r) => r.id !== item.id);
      if (globalThis.SecuritySync?.removeRelatedReference) {
        readings = globalThis.SecuritySync.removeRelatedReference(readings, item.id);
      }
      selectedReadingIds.delete(item.id);
      await saveReadings();
      renderList();

      if (pendingUndoDelete) {
        clearTimeout(pendingUndoDelete.timer);
        const prevId = pendingUndoDelete.id;
        await recordCloudTombstone('readings', prevId);
        syncCloudAction(
          () => window.SupabaseSync.deleteReading(prevId),
          'popup:deleteSync',
          'readings',
          { type: 'delete', id: prevId }
        );
      }

      const timer = setTimeout(async () => {
        pendingUndoDelete = null;
        await recordCloudTombstone('readings', deletedItem.id);
        syncCloudAction(
          () => window.SupabaseSync.deleteReading(deletedItem.id),
          'popup:deleteSync',
          'readings',
          { type: 'delete', id: deletedItem.id }
        );
      }, 4500);

      pendingUndoDelete = { id: deletedItem.id, timer };

      showToast(`"${deletedItem.title}" removida.`, async () => {
        clearTimeout(timer);
        pendingUndoDelete = null;
        readings = prevReadings;
        await saveReadings();
        renderList();
        showToast('Exclusão desfeita!');
      });
    });

    btnsDiv.appendChild(favBtn);
    btnsDiv.appendChild(historyBtn);
    btnsDiv.appendChild(editBtn);
    btnsDiv.appendChild(delBtn);
    actionsDiv.appendChild(btnsDiv);

  return actionsDiv;
};
