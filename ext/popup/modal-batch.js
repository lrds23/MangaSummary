// Batch Capture Open Tabs
const closeBatchCaptureModal = () => {
  if (batchCaptureModal) batchCaptureModal.classList.add('hidden');
  batchCandidates = [];
};

const updateBatchToggleBtn = () => {
  if (!batchToggleAllBtn) return;
  if (!batchCandidates.length) {
    batchToggleAllBtn.classList.add('hidden');
    return;
  }
  batchToggleAllBtn.classList.remove('hidden');
  const allChecked = batchCandidates.every((c) => c.checked);
  batchToggleAllBtn.textContent = allChecked ? 'Desmarcar todos' : 'Selecionar todos';
};

const renderBatchCaptureList = () => {
  if (!batchCaptureList || !batchCaptureSummary) return;
  batchCaptureList.innerHTML = '';

  if (!batchCandidates.length) {
    batchCaptureSummary.textContent = 'Nenhuma obra de mangá/HQ detectada nas abas abertas.';
    if (confirmBatchCaptureBtn) confirmBatchCaptureBtn.disabled = true;
    updateBatchToggleBtn();
    return;
  }

  batchCaptureSummary.textContent = `${batchCandidates.length} aba(s) detectada(s). Selecione o que deseja salvar/atualizar:`;
  if (confirmBatchCaptureBtn) confirmBatchCaptureBtn.disabled = false;
  updateBatchToggleBtn();

  const frag = document.createDocumentFragment();
  batchCandidates.forEach((cand, idx) => {
    const row = document.createElement('label');
    row.className = 'batch-item';

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = Boolean(cand.checked);
    cb.addEventListener('change', () => {
      batchCandidates[idx].checked = cb.checked;
      updateBatchToggleBtn();
    });

    const info = document.createElement('div');
    info.className = 'batch-item-info';

    const titleEl = document.createElement('span');
    titleEl.className = 'batch-item-title';
    titleEl.textContent = cand.data.title;
    titleEl.title = cand.data.title;

    const metaEl = document.createElement('span');
    metaEl.className = 'batch-item-meta';
    const chapLabel = cand.data.chapter ? `Cap. ${cand.data.chapter}` : 'Sem capítulo';
    metaEl.textContent = [chapLabel, cand.data.publisher || cand.host].filter(Boolean).join(' • ');

    info.append(titleEl, metaEl);

    const badge = document.createElement('span');
    badge.className = `batch-badge ${cand.badgeClass}`;
    badge.textContent = cand.badgeText;

    row.append(cb, info, badge);
    frag.appendChild(row);
  });
  batchCaptureList.appendChild(frag);
};

const openBatchCaptureModal = async () => {
  if (!batchCaptureModal || !batchCaptureBtn) return;
  const batchIco = batchCaptureBtn.querySelector('.menu-ico') || batchCaptureBtn;
  const origHtml = batchIco.innerHTML;
  batchCaptureBtn.disabled = true;
  batchIco.innerHTML = heroIcon('clock', 15);

  try {
    const tabs = await chrome.tabs.query({ currentWindow: true });
    const stored = await chrome.storage.local.get(AUTO_DOMAINS_KEY);
    const autoDomains = Array.isArray(stored[AUTO_DOMAINS_KEY]) ? stored[AUTO_DOMAINS_KEY] : [];

    const knownHosts = new Set(autoDomains.map((d) => String(d).toLowerCase()));
    for (const r of readings) {
      try {
        if (r?.url) {
          knownHosts.add(new URL(r.url).hostname.replace(/^www\./i, '').toLowerCase());
        }
      } catch {
        // ignore invalid URLs
      }
    }

    const readerRegex = /\/(?:chapter|capitulo|cap|chap|ch|manga|manhwa|manhua|webtoon|comic|hq|leitor|read)\b/i;
    const candidateTabs = tabs.filter((tab) => {
      if (!tab?.id || !tab.url || !/^https?:\/\//i.test(tab.url)) return false;
      let host = '';
      try {
        host = new URL(tab.url).hostname.replace(/^www\./i, '').toLowerCase();
      } catch {
        return false;
      }
      return (host && knownHosts.has(host)) || readerRegex.test(tab.url);
    });

    const detected = [];
    const failedTabs = [];
    for (const tab of candidateTabs) {
      try {
        if (globalThis.SiteRules) {
          const rule = await globalThis.SiteRules.getRuleForUrl(tab.url);
          if (rule && rule.regex) {
            await chrome.scripting.executeScript({
              target: { tabId: tab.id },
              func: (r) => {
                globalThis.__MANGA_SITE_RULE__ = r;
              },
              args: [rule.regex]
            });
          }
        }

        const results = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ['ext/extractor/ld.js', 'ext/extractor/title.js', 'ext/extractor/meta.js', 'ext/extractor/status.js', 'extractor.js']
        });
        const data = results && results.length && results[results.length - 1].result;
        if (!data || !data.title || !String(data.title).trim()) {
          failedTabs.push({
            url: tab.url,
            reason: !data ? 'Falha na extração' : 'Título não identificado'
          });
          continue;
        }

        let host = '';
        try {
          host = new URL(data.url || tab.url).hostname.replace(/^www\./i, '').toLowerCase();
        } catch {
          host = '';
        }

        const existing = findExistingMatch(data);
        const extChap = String(data.chapter || '').trim();
        const savChap = String(existing?.chapter || '').trim();
        const extNum = parseFloat(extChap.replace(',', '.'));
        const savNum = parseFloat(savChap.replace(',', '.'));
        const isNew = !existing;
        const isNewer = Boolean(
          existing && !Number.isNaN(extNum) && (Number.isNaN(savNum) || extNum > savNum)
        );

        let badgeText = 'Já salvo';
        let badgeClass = 'batch-badge-same';
        if (isNew) {
          badgeText = 'Novo';
          badgeClass = 'batch-badge-new';
        } else if (isNewer) {
          badgeText = `Atualizar Cap. ${savChap || '—'} → ${extChap}`;
          badgeClass = 'batch-badge-update';
        } else if (extChap && extChap !== savChap) {
          badgeText = `Atualizar Cap. ${savChap || '—'} → ${extChap}`;
          badgeClass = 'batch-badge-update';
        }

        detected.push({
          tab,
          host,
          data: {
            ...data,
            title: String(data.title).trim(),
            chapter: extChap,
            url: data.url || tab.url
          },
          existingId: existing?.id || '',
          checked: isNew || isNewer,
          badgeText,
          badgeClass
        });
      } catch (tabErr) {
        failedTabs.push({
          url: tab.url,
          reason: tabErr?.message || 'Erro ao injetar script ou extrair dados'
        });
      }
    }

    if (failedTabs.length > 0) {
      const preview = failedTabs
        .slice(0, 3)
        .map((f) => `${f.url} (${f.reason})`)
        .join('; ');
      const extra = failedTabs.length > 3 ? ` e mais ${failedTabs.length - 3}` : '';
      await addSystemNotification({
        type: 'error',
        title: 'Erro ao capturar aba(s)',
        message: `${failedTabs.length} aba(s) falharam na extração/injeção: ${preview}${extra}.`,
        url: failedTabs[0]?.url || ''
      });
    }

    batchCandidates = detected;
    renderBatchCaptureList();
    batchCaptureModal.classList.remove('hidden');
  } catch (err) {
    if (globalThis.AppLogger) {
      globalThis.AppLogger.logError('popup:openBatchCaptureModal', err);
    }
    showToast('Erro ao escanear abas abertas.');
    await addSystemNotification({
      type: 'error',
      title: 'Erro ao capturar aba(s)',
      message: err?.message || 'Não foi possível escanear as abas abertas.'
    });
  } finally {
    batchCaptureBtn.disabled = false;
    batchIco.innerHTML = origHtml;
  }
};


if (batchToggleAllBtn) {
  batchToggleAllBtn.addEventListener('click', () => {
    if (!batchCandidates.length) return;
    const allChecked = batchCandidates.every((c) => c.checked);
    batchCandidates.forEach((c) => {
      c.checked = !allChecked;
    });
    renderBatchCaptureList();
  });
}

if (batchCaptureBtn) {
  batchCaptureBtn.addEventListener('click', openBatchCaptureModal);
}
if (closeBatchCaptureModalBtn) {
  closeBatchCaptureModalBtn.addEventListener('click', closeBatchCaptureModal);
}
if (cancelBatchCaptureBtn) {
  cancelBatchCaptureBtn.addEventListener('click', closeBatchCaptureModal);
}
if (confirmBatchCaptureBtn) {
  confirmBatchCaptureBtn.addEventListener('click', () => confirmBatchCapture());
}
if (batchCaptureModal) {
  batchCaptureModal.addEventListener('click', (e) => {
    if (e.target === batchCaptureModal) closeBatchCaptureModal();
  });
}

