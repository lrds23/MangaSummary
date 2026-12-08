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
  if (readings.length === 0) {
    showToast('Lista vazia.');
    return;
  }
  const date = new Date().toISOString().slice(0, 10);
  const payload = readings.map((r) => ({
    ...r,
    altTitles: normalizeAltTitles(r.altTitles),
    relations: normalizeRelations(r.relations)
  }));
  downloadFile(`chaptrack-${date}.json`, JSON.stringify(payload, null, 2), 'application/json');
  showToast('JSON exportado!');
});

exportCsvBtn.addEventListener('click', () => {
  if (readings.length === 0) {
    showToast('Lista vazia.');
    return;
  }
  const headers = ['Nome', 'Capítulo', 'Tipo', 'Status', 'Publicadora', 'Autor', 'Gêneros', 'Link', 'Notas'];
  const esc = (v) => `"${String(v || '').replace(/"/g, '""')}"`;
  const rows = readings.map((r) =>
    [r.title, r.chapter, r.type, r.status, r.publisher, r.author, r.genres, r.url, r.notes].map(esc).join(',')
  );
  const csv = '\uFEFF' + [headers.map(esc).join(','), ...rows].join('\r\n');
  const date = new Date().toISOString().slice(0, 10);
  downloadFile(`chaptrack-${date}.csv`, csv, 'text/csv;charset=utf-8');
  showToast('CSV exportado!');
});

if (exportMdBtn) {
  exportMdBtn.addEventListener('click', () => {
    if (readings.length === 0) {
      showToast('Lista vazia.');
      return;
    }
    if (!globalThis.ReadingExtras?.generateMarkdownExport) {
      showToast('Exportador Markdown indisponível.');
      return;
    }
    const md = globalThis.ReadingExtras.generateMarkdownExport(readings);
    const date = new Date().toISOString().slice(0, 10);
    downloadFile(`chaptrack-${date}.md`, md, 'text/markdown;charset=utf-8');
    showToast('Markdown exportado!');
  });
}

if (printPdfBtn) {
  printPdfBtn.addEventListener('click', () => {
    if (readings.length === 0) {
      showToast('Lista vazia.');
      return;
    }
    window.print();
  });
}

importJsonBtn.addEventListener('click', () => {
  importFileInput.click();
});

if (importMalBtn) {
  importMalBtn.addEventListener('click', () => {
    importFileInput.click();
  });
}

const mergeImportedReadings = async (imported) => {
  if (readings.length && globalThis.ReadingExtras?.saveAutoBackup) {
    await globalThis.ReadingExtras.saveAutoBackup(readings, 'Pré-importação');
  }
  let added = 0;
  let updated = 0;
  for (const item of imported) {
    if (!item || !item.title || !item.url) continue;
    const idx = readings.findIndex(
      (r) => r.id === item.id || normalizeText(r.title) === normalizeText(item.title)
    );
    const existing = idx >= 0 ? readings[idx] : null;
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
      coverUrl: String(item.coverUrl || ''),
      notes: String(item.notes || ''),
      releaseDay:
        item.releaseDay !== undefined && item.releaseDay !== null ? String(item.releaseDay) : '',
      releaseDays: Array.isArray(item.releaseDays) ? item.releaseDays.map((d) => String(d)) : [],
      releasePeriodicity: String(item.releasePeriodicity || ''),
      siteRating: Number(item.siteRating) > 0 ? Number(item.siteRating) : 0,
      altUrls: Array.isArray(item.altUrls) ? item.altUrls : [],
      altTitles: normalizeAltTitles(item.altTitles),
      relations: normalizeRelations(item.relations),
      rating: Math.max(0, Math.min(5, Number(item.rating) || 0)),
      isFavorite: existing ? Boolean(existing.isFavorite) : Boolean(item.isFavorite),
      history: Array.isArray(existing?.history) && existing.history.length
        ? existing.history
        : Array.isArray(item.history)
        ? item.history
        : [],
      createdAt: item.createdAt || Date.now(),
      updatedAt: item.updatedAt || Date.now()
    };
    if (idx >= 0) {
      readings[idx] = globalThis.ReadingExtras?.mergeImportedReading
        ? globalThis.ReadingExtras.mergeImportedReading(existing, cleanItem)
        : { ...existing, ...cleanItem, id: existing.id };
      updated++;
    } else {
      readings.push(cleanItem);
      added++;
    }
  }

  await saveReadings();
  await runCloudSync(true);
  renderList();
  return { added, updated };
};

importFileInput.addEventListener('change', async (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  try {
    const text = await file.text();
    const isXml = file.name.toLowerCase().endsWith('.xml') || text.trim().startsWith('<');
    let imported;
    if (isXml) {
      if (!globalThis.ReadingExtras?.parseMalXml) {
        showToast('Importador XML indisponível.');
        return;
      }
      imported = globalThis.ReadingExtras.parseMalXml(text);
    } else {
      imported = JSON.parse(text);
    }
    if (!Array.isArray(imported)) {
      showToast('Arquivo inválido.');
      return;
    }

    const { added, updated } = await mergeImportedReadings(imported);
    showToast(`Importado: ${added} novos, ${updated} atualizados.`);
  } catch {
    showToast('Erro ao ler arquivo de importação.');
  } finally {
    importFileInput.value = '';
  }
});

if (importAniListBtn) {
  importAniListBtn.addEventListener('click', async () => {
    const username = (aniListUserInput?.value || '').trim();
    if (!username) {
      showToast('Informe o nome de usuário do AniList.');
      return;
    }
    if (!globalThis.ReadingExtras?.fetchAniListMangaList) {
      showToast('Importador AniList indisponível.');
      return;
    }
    importAniListBtn.disabled = true;
    const origText = importAniListBtn.textContent;
    importAniListBtn.textContent = 'Importando...';
    try {
      const imported = await globalThis.ReadingExtras.fetchAniListMangaList(username);
      const { added, updated } = await mergeImportedReadings(imported);
      showToast(`AniList: ${added} novos, ${updated} atualizados.`);
    } catch (err) {
      if (globalThis.AppLogger) {
        globalThis.AppLogger.logError('popup:importAniList', err);
      }
      showToast(err?.message || 'Erro ao importar do AniList.');
    } finally {
      importAniListBtn.disabled = false;
      importAniListBtn.textContent = origText;
    }
  });
}

