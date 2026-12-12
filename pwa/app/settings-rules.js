  const siteRulesSearchInput = $('siteRulesSearchInput');
  const newSiteRuleBtn = $('newSiteRuleBtn');
  const siteRuleFormCard = $('siteRuleFormCard');
  const siteRuleFormTitle = $('siteRuleFormTitle');
  const closeSiteRuleFormBtn = $('closeSiteRuleFormBtn');
  const cancelSiteRuleBtn = $('cancelSiteRuleBtn');
  const siteRuleHostInput = $('siteRuleHostInput');
  const siteRuleTemplateInput = $('siteRuleTemplateInput');
  const siteRuleWorkTypeInput = $('siteRuleWorkTypeInput');
  const siteRuleRegexInput = $('siteRuleRegexInput');
  const siteRuleBasePatternInput = $('siteRuleBasePatternInput');
  const siteRuleSampleUrlInput = $('siteRuleSampleUrlInput');

  let editingRuleHost = null;

  const isValidRegex = (pattern) => {
    if (!pattern) return true;
    if (globalThis.SiteRules?.isSafeRegex) {
      return globalThis.SiteRules.isSafeRegex(pattern);
    }
    if (typeof pattern !== 'string' || pattern.length > 300) return false;
    try {
      new RegExp(pattern);
      return true;
    } catch {
      return false;
    }
  };

  const isValidOptionalUrl = (raw) => !raw || Boolean(getSafeHttpUrl(raw));

  const closeSiteRuleForm = () => {
    editingRuleHost = null;
    if (siteRuleFormCard) {
      siteRuleFormCard.reset();
      siteRuleFormCard.classList.add('hidden');
    }
  };

  const openSiteRuleForm = (host = '', rule = null) => {
    if (!siteRuleFormCard) return;
    editingRuleHost = host || null;
    const isEdit = Boolean(host && rule);
    if (siteRuleFormTitle) {
      siteRuleFormTitle.textContent = isEdit ? `Editar regra: ${host}` : 'Nova regra de URL';
    }
    const primary = rule?.patterns?.[0] || {};
    if (siteRuleHostInput) siteRuleHostInput.value = host || '';
    if (siteRuleTemplateInput) siteRuleTemplateInput.value = rule?.template || primary.template || '';
    if (siteRuleRegexInput) siteRuleRegexInput.value = rule?.regex || primary.regex || '';
    if (siteRuleBasePatternInput) siteRuleBasePatternInput.value = rule?.basePattern || '';
    if (siteRuleSampleUrlInput) siteRuleSampleUrlInput.value = rule?.sampleUrl || '';
    if (siteRuleWorkTypeInput) siteRuleWorkTypeInput.value = rule?.workType || '';

    siteRuleFormCard.classList.remove('hidden');
    if (siteRuleHostInput) siteRuleHostInput.focus();
  };

  const createMetaLine = (label, value) => {
    if (!value) return null;
    const p = document.createElement('div');
    p.className = 'site-rule-meta-line';
    const strong = document.createElement('strong');
    strong.textContent = `${label}: `;
    const code = document.createElement('code');
    code.textContent = value;
    p.append(strong, code);
    return p;
  };

  async function refreshSiteRulesUI() {
    if (!siteRulesList || !siteRulesCount || !globalThis.SiteRules) return;
    const rules = await globalThis.SiteRules.getAllRules();
    const allEntries = Object.entries(rules || {}).sort(([a], [b]) => a.localeCompare(b));
    siteRulesCount.textContent = String(allEntries.length);

    const query = String(siteRulesSearchInput?.value || '').trim().toLowerCase();
    const entries = query
      ? allEntries.filter(([host, rule]) => {
          const tpl = rule?.template || rule?.patterns?.[0]?.template || '';
          const rx = rule?.regex || rule?.patterns?.[0]?.regex || '';
          const base = rule?.basePattern || '';
          const sample = rule?.sampleUrl || '';
          const wtype = rule?.workType || '';
          return [host, tpl, rx, base, sample, wtype].some((v) =>
            String(v).toLowerCase().includes(query)
          );
        })
      : allEntries;

    siteRulesList.innerHTML = '';

    if (!entries.length) {
      const empty = document.createElement('p');
      empty.className = 'search-hint';
      empty.textContent = query
        ? 'Nenhuma regra encontrada para este filtro.'
        : 'Nenhuma regra de URL cadastrada ou aprendida ainda.';
      siteRulesList.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    for (const [host, rule] of entries) {
      const isLocked = globalThis.SiteRules.isRuleLocked
        ? globalThis.SiteRules.isRuleLocked(rule)
        : Boolean(rule?.manual || rule?.locked);

      const card = document.createElement('div');
      card.className = `site-rule-card${isLocked ? ' is-manual' : ''}`;

      const top = document.createElement('div');
      top.className = 'site-rule-card-top';

      const titleWrap = document.createElement('div');
      titleWrap.className = 'site-rule-title-wrap';

      const hostEl = document.createElement('span');
      hostEl.className = 'site-rule-host';
      hostEl.textContent = host;
      hostEl.title = host;
      titleWrap.appendChild(hostEl);

      const lockBadge = document.createElement('span');
      lockBadge.className = `site-rule-badge ${isLocked ? 'manual' : 'auto'}`;
      lockBadge.textContent = isLocked ? '🔒 Manual' : 'Auto';
      lockBadge.title = isLocked
        ? 'Regra manual protegida contra sobrescrita automática'
        : 'Regra aprendida automaticamente';
      titleWrap.appendChild(lockBadge);

      if (rule?.workType) {
        const typeBadge = document.createElement('span');
        typeBadge.className = 'site-rule-badge type';
        typeBadge.textContent = rule.workType;
        titleWrap.appendChild(typeBadge);
      }

      const actions = document.createElement('div');
      actions.className = 'site-rule-actions';

      if (isLocked) {
        const unlockBtn = document.createElement('button');
        unlockBtn.type = 'button';
        unlockBtn.className = 'mini-btn';
        unlockBtn.textContent = 'Desbloquear';
        unlockBtn.title = 'Permitir que o aprendizado automático atualize esta regra';
        unlockBtn.addEventListener('click', async () => {
          await globalThis.SiteRules.unlockRule(host);
          localStorage.setItem(RULES_TS_KEY, String(Date.now()));
          pushRulesIfEnabled();
          await refreshSiteRulesUI();
          showToast(`Regra de ${host} desbloqueada.`);
        });
        actions.appendChild(unlockBtn);
      }

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'mini-btn';
      editBtn.textContent = 'Editar';
      editBtn.addEventListener('click', () => openSiteRuleForm(host, rule));
      actions.appendChild(editBtn);

      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'small-icon-btn';
      rmBtn.innerHTML = heroIcon('close', 13);
      rmBtn.title = 'Remover regra';
      rmBtn.setAttribute('aria-label', `Remover regra de ${host}`);
      rmBtn.addEventListener('click', async () => {
        await globalThis.SiteRules.removeRule(host);
        if (editingRuleHost === host) closeSiteRuleForm();
        localStorage.setItem(RULES_TS_KEY, String(Date.now()));
        pushRulesIfEnabled();
        await refreshSiteRulesUI();
        showToast(`Regra de ${host} removida.`);
      });
      actions.appendChild(rmBtn);

      top.append(titleWrap, actions);
      card.appendChild(top);

      const tpl = rule?.template || rule?.patterns?.[0]?.template || '';
      const rx = rule?.regex || rule?.patterns?.[0]?.regex || '';
      const metaWrap = document.createElement('div');
      metaWrap.className = 'site-rule-meta';
      [
        createMetaLine('Padrão', tpl),
        createMetaLine('Regex', rx),
        createMetaLine('Base', rule?.basePattern),
        createMetaLine('Exemplo', rule?.sampleUrl)
      ]
        .filter(Boolean)
        .forEach((line) => metaWrap.appendChild(line));

      if (metaWrap.childNodes.length > 0) {
        card.appendChild(metaWrap);
      }

      frag.appendChild(card);
    }
    siteRulesList.appendChild(frag);
  }

  if (siteRulesSearchInput) {
    siteRulesSearchInput.addEventListener('input', () => {
      refreshSiteRulesUI();
    });
  }

  if (newSiteRuleBtn) {
    newSiteRuleBtn.addEventListener('click', () => openSiteRuleForm('', null));
  }

  if (closeSiteRuleFormBtn) {
    closeSiteRuleFormBtn.addEventListener('click', closeSiteRuleForm);
  }

  if (cancelSiteRuleBtn) {
    cancelSiteRuleBtn.addEventListener('click', closeSiteRuleForm);
  }

  if (siteRuleFormCard) {
    siteRuleFormCard.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!globalThis.SiteRules) return;

      const rawHost = siteRuleHostInput?.value || '';
      const cleanHost = globalThis.SiteRules.normalizeHost(rawHost);
      if (!cleanHost) {
        showToast('Informe um domínio válido (ex: mangadex.org).');
        siteRuleHostInput?.focus();
        return;
      }

      const template = String(siteRuleTemplateInput?.value || '').trim();
      const regex = String(siteRuleRegexInput?.value || '').trim();
      const basePattern = String(siteRuleBasePatternInput?.value || '').trim();
      const sampleUrl = String(siteRuleSampleUrlInput?.value || '').trim();
      const workType = String(siteRuleWorkTypeInput?.value || '').trim();

      if (!template && !regex) {
        showToast('Informe um padrão do capítulo ou uma regex.');
        siteRuleTemplateInput?.focus();
        return;
      }
      if (!isValidRegex(regex)) {
        showToast('Regex do capítulo inválida.');
        siteRuleRegexInput?.focus();
        return;
      }
      if (!isValidRegex(basePattern)) {
        showToast('Padrão/regex da URL base inválido.');
        siteRuleBasePatternInput?.focus();
        return;
      }
      if (!isValidOptionalUrl(sampleUrl)) {
        showToast('URL de exemplo inválida (use http:// ou https://).');
        siteRuleSampleUrlInput?.focus();
        return;
      }

      if (editingRuleHost && editingRuleHost !== cleanHost) {
        await globalThis.SiteRules.removeRule(editingRuleHost);
      }

      await globalThis.SiteRules.saveRule(cleanHost, {
        template,
        regex,
        basePattern,
        sampleUrl,
        workType,
        manual: true,
        locked: true
      });

      localStorage.setItem(RULES_TS_KEY, String(Date.now()));
      pushRulesIfEnabled();
      closeSiteRuleForm();
      await refreshSiteRulesUI();
      showToast(`Regra de ${cleanHost} salva (🔒 Manual).`);
    });
  }
