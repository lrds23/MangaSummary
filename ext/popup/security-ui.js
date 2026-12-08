// PIN Lock & Integrity Checker
const showPinOverlay = () => {
  if (!pinLockOverlay) return;
  if (pinUnlockInput) pinUnlockInput.value = '';
  if (pinUnlockError) {
    pinUnlockError.textContent = '';
    pinUnlockError.classList.add('hidden');
  }
  pinLockOverlay.classList.remove('hidden');
  if (pinUnlockInput) pinUnlockInput.focus();
};

const hidePinOverlay = () => {
  if (!pinLockOverlay) return;
  pinLockOverlay.classList.add('hidden');
  if (pinUnlockInput) pinUnlockInput.value = '';
  if (pinUnlockError) {
    pinUnlockError.textContent = '';
    pinUnlockError.classList.add('hidden');
  }
};

const handlePinUnlock = async () => {
  if (!globalThis.SecuritySync?.verifyPin || !pinUnlockInput) return;
  const pin = pinUnlockInput.value.trim();
  const ok = await globalThis.SecuritySync.verifyPin(pin);
  if (ok) {
    globalThis.SecuritySync.unlockSession(pin);
    hidePinOverlay();
    if (await isFileCloudDestination()) {
      if (syncPrefs.syncOnStartup) runCloudSync(true);
    } else {
      flushOfflineQueue(false);
    }
  } else {
    if (pinUnlockError) {
      pinUnlockError.textContent = 'PIN incorreto. Tente novamente.';
      pinUnlockError.classList.remove('hidden');
    }
    pinUnlockInput.select();
  }
};

if (pinUnlockBtn) {
  pinUnlockBtn.addEventListener('click', handlePinUnlock);
}
if (pinUnlockInput) {
  pinUnlockInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handlePinUnlock();
    }
  });
}
if (lockNowBtn) {
  lockNowBtn.addEventListener('click', () => {
    if (!globalThis.SecuritySync?.lockSession) return;
    globalThis.SecuritySync.lockSession();
    showPinOverlay();
  });
}
if (pinForgotBtn) {
  pinForgotBtn.addEventListener('click', async () => {
    if (
      !confirm(
        'Redefinir o PIN irá apagar todas as leituras salvas localmente neste navegador. Deseja continuar?'
      )
    ) {
      return;
    }
    if (!confirm('Confirmação final: todos os dados locais serão removidos. Continuar?')) {
      return;
    }
    if (globalThis.SecuritySync?.removePin) {
      await globalThis.SecuritySync.removePin();
    }
    readings = [];
    await saveReadings();
    clearForm();
    renderList();
    hidePinOverlay();
    await refreshPinSettingsUI();
    showToast('PIN redefinido e dados locais limpos.');
  });
}
if (savePinBtn) {
  savePinBtn.addEventListener('click', async () => {
    if (!globalThis.SecuritySync?.setPin || !pinSetupInput) return;
    try {
      await globalThis.SecuritySync.setPin(pinSetupInput.value);
      pinSetupInput.value = '';
      await refreshPinSettingsUI();
      showToast('PIN configurado com sucesso!');
    } catch (err) {
      showToast(err?.message || 'PIN inválido. Use 4 a 6 dígitos numéricos.');
    }
  });
}
if (removePinBtn) {
  removePinBtn.addEventListener('click', async () => {
    if (!globalThis.SecuritySync?.removePin) return;
    await globalThis.SecuritySync.removePin();
    if (cloudSyncClient) {
      await cloudSyncClient.saveConfig({ encryptWithPin: false });
      await renderCloudDestinationUI();
    }
    await refreshPinSettingsUI();
    showToast('PIN removido.');
  });
}

if (runIntegrityCheckBtn) {
  runIntegrityCheckBtn.addEventListener('click', async () => {
    if (!globalThis.SecuritySync?.auditAndRepairReadings || !integrityReportBox) return;
    const { readings: repaired, report } = globalThis.SecuritySync.auditAndRepairReadings(readings);
    if (report.fixedCount > 0) {
      readings = repaired;
      await saveReadings();
      renderList();
    }
    integrityReportBox.innerHTML = '';
    const summary = document.createElement('p');
    if (report.fixedCount > 0) {
      summary.innerHTML = heroIcon('shieldCheck', 15);
      summary.appendChild(
        document.createTextNode(
          ` ${report.total} obra(s) verificada(s). ${report.fixedCount} reparo(s) aplicado(s):`
        )
      );
    } else {
      summary.innerHTML = heroIcon('checkCircle', 15);
      summary.appendChild(
        document.createTextNode(
          ` Biblioteca íntegra (${report.total} obra(s) verificada(s), nenhum problema encontrado).`
        )
      );
    }
    integrityReportBox.appendChild(summary);

    if (Array.isArray(report.issues) && report.issues.length > 0) {
      const ul = document.createElement('ul');
      for (const issue of report.issues) {
        const li = document.createElement('li');
        li.textContent = issue;
        ul.appendChild(li);
      }
      integrityReportBox.appendChild(ul);
    }
    integrityReportBox.classList.remove('hidden');
    showToast(
      report.fixedCount > 0
        ? `Integridade: ${report.fixedCount} reparo(s) aplicado(s).`
        : 'Biblioteca íntegra!'
    );
  });
}


