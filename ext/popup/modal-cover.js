// Cover Recovery Modal
let coverApiSearchSeq = 0;
let coverRecoveryPreviewSeq = 0;

const updateCoverRecoveryPreview = (rawUrl) => {
  if (!coverRecoveryPreviewImg || !coverRecoveryPreviewPlaceholder) return;
  const seq = ++coverRecoveryPreviewSeq;
  const clean = String(rawUrl || '').trim();
  if (!clean || !/^https?:\/\//i.test(clean)) {
    coverRecoveryPreviewImg.src = '';
    coverRecoveryPreviewImg.classList.add('hidden');
    coverRecoveryPreviewPlaceholder.classList.remove('hidden');
    return;
  }
  let triedWarmFallback = false;
  coverRecoveryPreviewImg.referrerPolicy = 'no-referrer';
  coverRecoveryPreviewImg.onload = () => {
    if (seq !== coverRecoveryPreviewSeq) return;
    coverRecoveryPreviewImg.classList.remove('hidden');
    coverRecoveryPreviewPlaceholder.classList.add('hidden');
  };
  coverRecoveryPreviewImg.onerror = async () => {
    if (seq !== coverRecoveryPreviewSeq) return;
    if (!triedWarmFallback) {
      triedWarmFallback = true;
      const fallbackUrl = await warmExtCoverCache(clean, false);
      if (seq !== coverRecoveryPreviewSeq) return;
      if (fallbackUrl) {
        coverRecoveryPreviewImg.src = fallbackUrl;
        return;
      }
    }
    coverRecoveryPreviewImg.classList.add('hidden');
    coverRecoveryPreviewPlaceholder.classList.remove('hidden');
  };
  resolveCachedExtCover(clean, false).then((resolved) => {
    if (seq !== coverRecoveryPreviewSeq) return;
    if (resolved && resolved.startsWith('blob:')) triedWarmFallback = true;
    coverRecoveryPreviewImg.src = resolved;
    coverRecoveryPreviewImg.classList.remove('hidden');
    coverRecoveryPreviewPlaceholder.classList.add('hidden');
  });
};

const runCoverApiSearch = async (title) => {
  const cleanTitle = String(title || '').trim();
  if (!cleanTitle || !globalThis.ReadingExtras?.fetchCoversByTitle) return;
  const seq = ++coverApiSearchSeq;
  if (coverRecoveryApiBtn) coverRecoveryApiBtn.disabled = true;
  if (coverRecoveryApiStatus) {
    coverRecoveryApiStatus.textContent = 'Buscando capas nas APIs...';
    coverRecoveryApiStatus.classList.remove('hidden');
  }
  if (coverRecoveryApiGrid) {
    coverRecoveryApiGrid.innerHTML = '';
    coverRecoveryApiGrid.classList.add('hidden');
  }
  try {
    const covers = await globalThis.ReadingExtras.fetchCoversByTitle(cleanTitle);
    if (seq !== coverApiSearchSeq) return;
    if (!covers.length) {
      if (coverRecoveryApiStatus) {
        coverRecoveryApiStatus.textContent = 'Nenhuma capa encontrada nas APIs para este título.';
      }
      return;
    }
    if (coverRecoveryApiStatus) {
      coverRecoveryApiStatus.textContent = `${covers.length} capa(s) encontrada(s) — clique para selecionar:`;
    }
    if (coverRecoveryApiGrid) {
      coverRecoveryApiGrid.innerHTML = '';
      for (const c of covers) {
        const optBtn = document.createElement('button');
        optBtn.type = 'button';
        optBtn.className = 'cover-api-option';
        optBtn.title = `${c.source}: ${c.title || cleanTitle}`;
        const imgEl = document.createElement('img');
        imgEl.src = c.coverUrl;
        imgEl.alt = c.source;
        imgEl.referrerPolicy = 'no-referrer';
        const badge = document.createElement('span');
        badge.className = 'cover-api-source';
        badge.textContent = c.source;
        optBtn.appendChild(imgEl);
        optBtn.appendChild(badge);
        optBtn.addEventListener('click', () => {
          coverRecoveryApiGrid
            .querySelectorAll('.cover-api-option.selected')
            .forEach((el) => el.classList.remove('selected'));
          optBtn.classList.add('selected');
          if (coverRecoveryUrlInput) coverRecoveryUrlInput.value = c.coverUrl;
          updateCoverRecoveryPreview(c.coverUrl);
        });
        coverRecoveryApiGrid.appendChild(optBtn);
      }
      coverRecoveryApiGrid.classList.remove('hidden');
    }
  } catch {
    if (coverRecoveryApiStatus) {
      coverRecoveryApiStatus.textContent = 'Erro ao consultar as APIs de capas.';
    }
  } finally {
    if (coverRecoveryApiBtn) coverRecoveryApiBtn.disabled = false;
  }
};

const openCoverRecoveryModal = (item, options = {}) => {
  if (!coverRecoveryModal || !item) return;
  activeCoverRecoveryFormMode = Boolean(options.formMode);
  activeCoverRecoveryId = activeCoverRecoveryFormMode ? null : item.id;
  if (coverRecoveryModalTitle) {
    coverRecoveryModalTitle.textContent = activeCoverRecoveryFormMode
      ? 'Editar Capa da Obra'
      : 'Recuperar Capa';
  }
  if (coverRecoveryTitle) coverRecoveryTitle.textContent = item.title || 'Obra sem título';
  if (coverRecoveryUrlInput) coverRecoveryUrlInput.value = item.coverUrl || '';
  updateCoverRecoveryPreview(item.coverUrl || '');
  if (coverRecoveryRetryBtn) {
    coverRecoveryRetryBtn.classList.toggle('hidden', activeCoverRecoveryFormMode);
  }
  if (coverRecoveryApiGrid) {
    coverRecoveryApiGrid.innerHTML = '';
    coverRecoveryApiGrid.classList.add('hidden');
  }
  if (coverRecoveryApiStatus) {
    coverRecoveryApiStatus.textContent = '';
    coverRecoveryApiStatus.classList.add('hidden');
  }
  coverRecoveryModal.classList.remove('hidden');
};

const closeCoverRecoveryModal = () => {
  coverApiSearchSeq++;
  coverRecoveryPreviewSeq++;
  if (coverRecoveryModal) coverRecoveryModal.classList.add('hidden');
  activeCoverRecoveryId = null;
  activeCoverRecoveryFormMode = false;
};

if (coverRecoveryUrlInput) {
  coverRecoveryUrlInput.addEventListener('input', () => {
    updateCoverRecoveryPreview(coverRecoveryUrlInput.value.trim());
  });
}

if (coverRecoveryApiBtn) {
  coverRecoveryApiBtn.addEventListener('click', () => {
    const modalTitle = coverRecoveryTitle ? coverRecoveryTitle.textContent.trim() : '';
    const fallbackTitle = activeCoverRecoveryFormMode && titleInput ? titleInput.value.trim() : '';
    const title = modalTitle && modalTitle !== 'Obra sem título' ? modalTitle : fallbackTitle;
    if (title) {
      if (coverRecoveryTitle && title !== modalTitle) coverRecoveryTitle.textContent = title;
      runCoverApiSearch(title);
    } else {
      showToast('Título da obra não informado.');
    }
  });
}

if (closeCoverRecoveryModalBtn) {
  closeCoverRecoveryModalBtn.addEventListener('click', closeCoverRecoveryModal);
}
if (coverRecoveryModal) {
  coverRecoveryModal.addEventListener('click', (e) => {
    if (e.target === coverRecoveryModal) closeCoverRecoveryModal();
  });
}
if (coverRecoveryRetryBtn) {
  coverRecoveryRetryBtn.addEventListener('click', async () => {
    const item = readings.find((r) => r.id === activeCoverRecoveryId);
    if (!item) {
      closeCoverRecoveryModal();
      return;
    }
    if (item.coverUrl) {
      await invalidateExtCoverCache(item.coverUrl);
    }
    coverRetryNonces.set(item.id, (coverRetryNonces.get(item.id) || 0) + 1);
    closeCoverRecoveryModal();
    renderList();
    showToast('Recarregando imagem da capa...');
  });
}
if (coverRecoverySaveBtn) {
  coverRecoverySaveBtn.addEventListener('click', async () => {
    const newUrl = coverRecoveryUrlInput ? coverRecoveryUrlInput.value.trim() : '';
    if (activeCoverRecoveryFormMode) {
      if (newUrl && !/^https?:\/\//i.test(newUrl)) {
        showToast('Informe uma URL de imagem válida (http/https).');
        return;
      }
      if (coverUrlInput) {
        coverUrlInput.value = newUrl;
        updateCoverPreview(newUrl);
      }
      closeCoverRecoveryModal();
      showToast(newUrl ? 'Capa selecionada no formulário!' : 'Capa removida do formulário.');
      return;
    }
    if (!newUrl || !/^https?:\/\//i.test(newUrl)) {
      showToast('Informe uma URL de imagem válida (http/https).');
      return;
    }
    const item = readings.find((r) => r.id === activeCoverRecoveryId);
    if (!item) {
      closeCoverRecoveryModal();
      return;
    }
    if (item.coverUrl) {
      await invalidateExtCoverCache(item.coverUrl);
    }
    await invalidateExtCoverCache(newUrl);
    item.coverUrl = newUrl;
    item.updatedAt = Date.now();
    coverRetryNonces.delete(item.id);
    await saveReadings();
    syncCloudAction(
      () => window.SupabaseSync.upsertReading(item),
      'popup:coverRecovery',
      'readings',
      { type: 'upsert', id: item.id, item }
    );
    if (entryIdInput && entryIdInput.value === item.id && coverUrlInput) {
      coverUrlInput.value = newUrl;
      updateCoverPreview(newUrl);
    }
    closeCoverRecoveryModal();
    renderList();
    showToast('Nova capa salva!');
  });
}
if (markAllNotifsReadBtn) {
  markAllNotifsReadBtn.addEventListener('click', async () => {
    const hasSelected = notifSelectMode && selectedNotifIds.size > 0;
    const visibleIds = new Set(getFilteredNotifications().map((n) => n.id));
    const now = Date.now();
    const changed = [];
    notifications = notifications.map((n) => {
      const inScope = hasSelected ? selectedNotifIds.has(n.id) : visibleIds.has(n.id);
      if (!n.isRead && inScope) {
        const updated = { ...n, isRead: true, updatedAt: now };
        changed.push(updated);
        return updated;
      }
      return n;
    });
    if (changed.length === 0) return;
    await saveNotifications();
    updateNotificationsBadge();
    renderNotifications();
    for (const item of changed) {
      await syncNotificationUpsert(item);
    }
  });
}
if (clearAllNotifsBtn) {
  clearAllNotifsBtn.addEventListener('click', async () => {
    const hasSelected = notifSelectMode && selectedNotifIds.size > 0;
    const visibleIds = new Set(getFilteredNotifications().map((n) => n.id));
    const targetIds = hasSelected ? selectedNotifIds : visibleIds;
    const targetList = notifications.filter((n) => targetIds.has(n.id));
    if (targetList.length === 0) return;
    const delIds = targetList.map((n) => n.id).filter(Boolean);
    notifications = notifications.filter((n) => !targetIds.has(n.id));
    selectedNotifIds.clear();
    await saveNotifications();
    updateNotificationsBadge();
    renderNotifications();
    for (const id of delIds) {
      await syncNotificationDelete(id);
    }
  });
}


