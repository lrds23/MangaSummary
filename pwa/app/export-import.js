  // Export & Import
  const downloadFile = (filename, content, mimeType) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  exportJsonBtn.addEventListener('click', () => {
    if (!readings.length) return showToast('Lista vazia.');
    const date = new Date().toISOString().slice(0, 10);
    downloadFile(`chaptrack-${date}.json`, JSON.stringify(readings, null, 2), 'application/json');
    showToast('JSON exportado!');
  });

  exportCsvBtn.addEventListener('click', () => {
    if (!readings.length) return showToast('Lista vazia.');
    const headers = ['Nome', 'Capítulo', 'Tipo', 'Status', 'Publicadora', 'Autor', 'Gêneros', 'Link', 'Notas', 'Títulos alternativos'];
    const esc = (v) => `"${String(v || '').replace(/"/g, '""')}"`;
    const rows = readings.map((r) =>
      [
        r.title,
        r.chapter,
        r.type,
        r.status,
        r.publisher,
        r.author,
        r.genres,
        r.url,
        r.notes,
        Array.isArray(r.altTitles) ? r.altTitles.map((a) => a?.title).filter(Boolean).join(' | ') : ''
      ].map(esc).join(',')
    );
    const csv = '\uFEFF' + [headers.map(esc).join(','), ...rows].join('\r\n');
    const date = new Date().toISOString().slice(0, 10);
    downloadFile(`chaptrack-${date}.csv`, csv, 'text/csv;charset=utf-8');
    showToast('CSV exportado!');
  });

  if (exportMdBtn) {
    exportMdBtn.addEventListener('click', () => {
      if (!readings.length) return showToast('Lista vazia.');
      if (!globalThis.ReadingExtras?.generateMarkdownExport) return;
      const md = globalThis.ReadingExtras.generateMarkdownExport(readings);
      const date = new Date().toISOString().slice(0, 10);
      downloadFile(`chaptrack-${date}.md`, md, 'text/markdown;charset=utf-8');
      showToast('Markdown exportado!');
    });
  }

  if (printPdfBtn) {
    printPdfBtn.addEventListener('click', () => {
      window.print();
    });
  }

  const mergeImportedReadings = async (imported) => {
    if (globalThis.ReadingExtras?.saveAutoBackup) {
      await globalThis.ReadingExtras.saveAutoBackup(readings, 'Pré-importação');
    }
    let added = 0;
    let updated = 0;
    for (const item of imported) {
      if (!item || !item.title || !item.url) continue;
      const itemTitleNorm = normalizeSearch(item.title);
      const idx = readings.findIndex((r) => {
        if (item.id && r.id === item.id) return true;
        if (itemTitleNorm && normalizeSearch(r.title) === itemTitleNorm) return true;
        return (
          itemTitleNorm &&
          Array.isArray(r.altTitles) &&
          r.altTitles.some((a) => normalizeSearch(a?.title) === itemTitleNorm)
        );
      });
      const cleanItem = {
        id: item.id || generateId(),
        title: String(item.title),
        chapter: String(item.chapter || ''),
        type: String(item.type || 'Mangá'),
        url: String(item.url),
        publisher: String(item.publisher || ''),
        status: String(item.status || 'Lendo'),
        siteStatus: String(item.siteStatus || ''),
        author: String(item.author || ''),
        genres: String(item.genres || ''),
        tags: String(item.tags || ''),
        releaseDay: item.releaseDay != null ? String(item.releaseDay) : '',
        altUrls: Array.isArray(item.altUrls)
          ? item.altUrls.filter((a) => a && a.url).map((a) => ({ label: String(a.label || ''), url: String(a.url) }))
          : [],
        altTitles: normalizeAltTitlesList(item.altTitles),
        relations: normalizeRelationsList(item.relations),
        coverUrl: String(item.coverUrl || ''),
        rating: Math.max(0, Math.min(5, Number(item.rating) || 0)),
        siteRating: Math.max(0, Math.min(10, Math.round((Number(item.siteRating) || 0) * 10) / 10)),
        notes: String(item.notes || ''),
        isFavorite: Boolean(item.isFavorite),
        relatedIds: Array.isArray(item.relatedIds) ? item.relatedIds : [],
        history: Array.isArray(item.history) ? item.history : [],
        createdAt: item.createdAt || Date.now(),
        updatedAt: item.updatedAt || Date.now()
      };
      if (idx >= 0) {
        const existing = readings[idx];
        const mergedAltMap = new Map();
        for (const a of Array.isArray(existing.altUrls) ? existing.altUrls : []) {
          if (a?.url) mergedAltMap.set(a.url, a);
        }
        for (const a of cleanItem.altUrls) {
          if (a?.url && !mergedAltMap.has(a.url)) mergedAltMap.set(a.url, a);
        }
        const baseMerged = globalThis.ReadingExtras?.mergeImportedReading
          ? globalThis.ReadingExtras.mergeImportedReading(existing, cleanItem)
          : { ...existing, ...cleanItem, id: existing.id };
        readings[idx] = {
          ...baseMerged,
          id: existing.id,
          tags: existing.tags || cleanItem.tags || '',
          releaseDay:
            existing.releaseDay != null && existing.releaseDay !== ''
              ? existing.releaseDay
              : (cleanItem.releaseDay ?? ''),
          altUrls: Array.from(mergedAltMap.values()),
          altTitles: mergeAltTitlesList(existing.altTitles, cleanItem.altTitles),
          relations: mergeRelationsList(existing.relations, cleanItem.relations),
          isFavorite: Boolean(existing.isFavorite || cleanItem.isFavorite),
          relatedIds:
            Array.isArray(existing.relatedIds) && existing.relatedIds.length
              ? existing.relatedIds
              : cleanItem.relatedIds
        };
        updated++;
      } else {
        readings.push(cleanItem);
        added++;
      }
    }
    saveReadings();
    renderList();
    await renderAutoBackups();
    await runCloudSync(true);
    showToast(`Importado: ${added} novos, ${updated} atualizados.`);
    addSystemNotification({
      type: 'import',
      title: 'Importação concluída',
      message: `${added} obra(s) adicionada(s) e ${updated} atualizada(s).`
    });
  };

  importJsonBtn.addEventListener('click', () => importFileInput.click());
  if (importMalBtn) importMalBtn.addEventListener('click', () => importFileInput.click());

  importFileInput.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const isXml = file.name.toLowerCase().endsWith('.xml') || file.type.includes('xml');
      const imported = isXml && globalThis.ReadingExtras
        ? globalThis.ReadingExtras.parseMalXml(text)
        : JSON.parse(text);
      if (!Array.isArray(imported)) {
        addSystemNotification({
          type: 'error',
          title: 'Erro na importação',
          message: `O arquivo "${file.name}" não contém uma lista válida de obras.`
        });
        return showToast('Arquivo inválido.');
      }
      await mergeImportedReadings(imported);
    } catch (err) {
      showToast('Erro ao importar arquivo.');
      addSystemNotification({
        type: 'error',
        title: 'Erro na importação',
        message: err?.message || `Falha ao ler ou importar o arquivo "${file.name}".`
      });
    } finally {
      importFileInput.value = '';
    }
  });

  if (importAniListBtn && aniListUserInput) {
    importAniListBtn.addEventListener('click', async () => {
      if (!globalThis.ReadingExtras) return;
      const username = aniListUserInput.value.trim();
      if (!username) return showToast('Informe o usuário do AniList.');
      importAniListBtn.disabled = true;
      const prevText = importAniListBtn.textContent;
      importAniListBtn.textContent = '...';
      try {
        const imported = await globalThis.ReadingExtras.fetchAniListMangaList(username);
        await mergeImportedReadings(imported);
      } catch (err) {
        const msg = err.message || 'Erro ao importar do AniList.';
        showToast(msg);
        addSystemNotification({
          type: 'error',
          title: 'Erro ao importar do AniList',
          message: msg
        });
      } finally {
        importAniListBtn.disabled = false;
        importAniListBtn.textContent = prevText;
      }
    });
  }

  // Tabs
