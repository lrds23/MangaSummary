// Learned URL Rules Tab UI & CRUD
(() => {
  const countEl = document.getElementById('siteRulesCount');
  const listEl = document.getElementById('siteRulesList');
  const searchInput = document.getElementById('siteRulesSearchInput');
  const addBtn = document.getElementById('addSiteRuleBtn');
  const formEl = document.getElementById('siteRuleForm');
  const formTitleEl = document.getElementById('siteRuleFormTitle');
  const closeFormBtn = document.getElementById('closeSiteRuleFormBtn');
  const cancelFormBtn = document.getElementById('cancelSiteRuleBtn');
  const hostInput = document.getElementById('siteRuleHostInput');
  const seriesPrefixInput = document.getElementById('siteRuleSeriesPrefixInput');
  const templateInput = document.getElementById('siteRuleTemplateInput');
  const regexInput = document.getElementById('siteRuleRegexInput');
  const patternsInput = document.getElementById('siteRulePatternsInput');
  const sampleUrlInput = document.getElementById('siteRuleSampleUrlInput');
  const workTypeInput = document.getElementById('siteRuleWorkTypeInput');
  const errorEl = document.getElementById('siteRuleFormError');

  let editingHost = '';

  const showFormError = (msg) => {
    if (!errorEl) return;
    errorEl.textContent = msg || '';
    errorEl.classList.toggle('hidden', !msg);
  };

  const closeRuleForm = () => {
    editingHost = '';
    if (formEl) {
      formEl.reset();
      formEl.classList.add('hidden');
    }
    showFormError('');
  };

  const openRuleForm = (host = '', rule = null) => {
    if (!formEl) return;
    editingHost = host || '';
    if (formTitleEl) {
      formTitleEl.textContent = host ? `Editar regra: ${host}` : 'Nova regra de URL';
    }
    if (hostInput) hostInput.value = host || '';
    if (seriesPrefixInput) seriesPrefixInput.value = rule?.seriesPrefix || '';
    if (templateInput) templateInput.value = rule?.template || '';
    if (regexInput) regexInput.value = rule?.regex || '';
    if (sampleUrlInput) sampleUrlInput.value = rule?.sampleUrl || '';
    if (workTypeInput) workTypeInput.value = rule?.workType || '';

    if (patternsInput) {
      const extra = Array.isArray(rule?.patterns)
        ? rule.patterns.filter(
            (p) => p && (p.template !== (rule?.template || '') || p.regex !== (rule?.regex || ''))
          )
        : [];
      patternsInput.value = extra
        .map((p) => (p.regex ? `${p.template || ''} | ${p.regex}` : p.template || ''))
        .filter(Boolean)
        .join('\n');
    }

    showFormError('');
    formEl.classList.remove('hidden');
    if (hostInput) hostInput.focus();
  };

  const parseExtraPatterns = (rawText) => {
    const lines = String(rawText || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const out = [];
    for (const line of lines) {
      const idx = line.indexOf('|');
      if (idx === -1) {
        out.push({ template: line, regex: '' });
      } else {
        out.push({
          template: line.slice(0, idx).trim(),
          regex: line.slice(idx + 1).trim()
        });
      }
    }
    return out;
  };

  const validateRegex = (pattern, label) => {
    if (!pattern) return true;
    const safeCheck = globalThis.SiteRules?.isSafeRegexPattern
      ? globalThis.SiteRules.isSafeRegexPattern(pattern)
      : pattern.length <= 300 && !/\([^)]*(?:[+*]|\{\d+,?\d*\})[^)]*\)[+*{]/.test(pattern);
    if (!safeCheck) {
      showFormError(`${label} inválido: padrão muito longo ou com quantificador aninhado.`);
      return false;
    }
    try {
      new RegExp(pattern, 'i');
      return true;
    } catch {
      showFormError(`${label} inválido: expressão regular malformada.`);
      return false;
    }
  };

  const buildRuleCard = (host, rule) => {
    const locked = globalThis.SiteRules?.isRuleLocked
      ? globalThis.SiteRules.isRuleLocked(rule)
      : Boolean(rule && (rule.manual === true || rule.locked === true));

    const card = document.createElement('div');
    card.className = `site-rule-card${locked ? ' is-manual' : ''}`;

    const top = document.createElement('div');
    top.className = 'site-rule-card-top';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'site-rule-host-wrap';

    const hostEl = document.createElement('strong');
    hostEl.className = 'site-rule-host';
    hostEl.textContent = host;
    titleWrap.appendChild(hostEl);

    if (locked) {
      const badge = document.createElement('span');
      badge.className = 'site-rule-badge-manual';
      badge.textContent = '🔒 Manual';
      badge.title = 'Protegida contra sobrescrita automática';
      titleWrap.appendChild(badge);
    }

    if (rule?.workType) {
      const typeBadge = document.createElement('span');
      typeBadge.className = 'site-rule-badge-type';
      typeBadge.textContent = rule.workType;
      titleWrap.appendChild(typeBadge);
    }

    const actions = document.createElement('div');
    actions.className = 'site-rule-actions';

    if (locked) {
      const unlockBtn = document.createElement('button');
      unlockBtn.type = 'button';
      unlockBtn.className = 'btn btn-secondary btn-xs';
      unlockBtn.textContent = 'Desbloquear';
      unlockBtn.title = 'Permitir aprendizado automático novamente';
      unlockBtn.addEventListener('click', async () => {
        await globalThis.SiteRules.unlockRule(host);
        siteRulesCache = await globalThis.SiteRules.getAllRules();
        await pushRulesIfEnabled();
        await refreshSiteRulesUI();
        showToast(`Regra de ${host} desbloqueada.`);
      });
      actions.appendChild(unlockBtn);
    }

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'btn btn-secondary btn-xs';
    editBtn.textContent = 'Editar';
    editBtn.addEventListener('click', () => openRuleForm(host, rule));
    actions.appendChild(editBtn);

    const rmBtn = document.createElement('button');
    rmBtn.type = 'button';
    rmBtn.className = 'small-icon-btn delete';
    rmBtn.innerHTML = heroIcon('close', 13);
    rmBtn.title = 'Remover regra';
    rmBtn.addEventListener('click', async () => {
      await globalThis.SiteRules.removeRule(host);
      siteRulesCache = await globalThis.SiteRules.getAllRules();
      await pushRulesIfEnabled();
      await refreshSiteRulesUI();
      showToast(`Regra de ${host} removida.`);
    });
    actions.appendChild(rmBtn);

    top.append(titleWrap, actions);
    card.appendChild(top);

    const meta = document.createElement('div');
    meta.className = 'site-rule-meta';
    const parts = [];
    if (rule?.seriesPrefix) parts.push(`Série: ${rule.seriesPrefix}`);
    if (rule?.template) parts.push(`Template: ${rule.template}`);
    if (rule?.regex) parts.push(`Regex: ${rule.regex}`);
    if (Array.isArray(rule?.patterns) && rule.patterns.length > 1) {
      parts.push(`+${rule.patterns.length - 1} padrão(ões)`);
    }
    if (rule?.sampleUrl) parts.push(`Exemplo: ${rule.sampleUrl}`);
    meta.textContent = parts.join(' • ') || 'Sem padrão definido';
    card.appendChild(meta);

    return card;
  };

  const refreshSiteRulesUI = async () => {
    if (!globalThis.SiteRules || !listEl || !countEl) return;
    const rules = await globalThis.SiteRules.getAllRules();
    siteRulesCache = rules;
    const allEntries = Object.entries(rules).sort(([a], [b]) => a.localeCompare(b));
    countEl.textContent = String(allEntries.length);

    const q = (searchInput?.value || '').trim().toLowerCase();
    const filtered = q
      ? allEntries.filter(([host, rule]) => {
          const hay = [
            host,
            rule?.template,
            rule?.regex,
            rule?.seriesPrefix,
            rule?.sampleUrl,
            rule?.workType
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          return hay.includes(q);
        })
      : allEntries;

    listEl.innerHTML = '';
    if (!filtered.length) {
      const empty = document.createElement('span');
      empty.className = 'sync-text';
      empty.textContent = allEntries.length
        ? 'Nenhuma regra encontrada para o filtro.'
        : 'Nenhuma regra aprendida ainda.';
      listEl.appendChild(empty);
      return;
    }

    for (const [host, rule] of filtered) {
      listEl.appendChild(buildRuleCard(host, rule));
    }
  };

  if (addBtn) addBtn.addEventListener('click', () => openRuleForm('', null));
  if (closeFormBtn) closeFormBtn.addEventListener('click', closeRuleForm);
  if (cancelFormBtn) cancelFormBtn.addEventListener('click', closeRuleForm);
  if (searchInput) searchInput.addEventListener('input', () => refreshSiteRulesUI());

  if (formEl) {
    formEl.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!globalThis.SiteRules) return;
      showFormError('');

      const host = globalThis.SiteRules.normalizeHost(hostInput?.value || '');
      if (!host) {
        showFormError('Informe um domínio válido (ex: asuracomic.net).');
        return;
      }

      const template = (templateInput?.value || '').trim();
      const regex = (regexInput?.value || '').trim();
      const seriesPrefix = (seriesPrefixInput?.value || '').trim();
      const sampleUrl = (sampleUrlInput?.value || '').trim();
      const workType = (workTypeInput?.value || '').trim();
      const extraPatterns = parseExtraPatterns(patternsInput?.value || '');

      if (!template && !regex && !seriesPrefix && !extraPatterns.length) {
        showFormError('Preencha ao menos um template, regex ou prefixo da série.');
        return;
      }
      if (!validateRegex(regex, 'Regex de capítulo')) return;
      for (const p of extraPatterns) {
        if (!validateRegex(p.regex, 'Regex adicional')) return;
      }
      if (sampleUrl) {
        try {
          new URL(sampleUrl);
        } catch {
          showFormError('URL de exemplo inválida.');
          return;
        }
      }

      try {
        const saved = await globalThis.SiteRules.saveRule(
          host,
          {
            template,
            regex,
            seriesPrefix,
            sampleUrl,
            workType,
            patterns: extraPatterns,
            manual: true,
            locked: true
          },
          editingHost
        );
        siteRulesCache = await globalThis.SiteRules.getAllRules();
        await pushRulesIfEnabled();
        closeRuleForm();
        await refreshSiteRulesUI();
        showToast(`Regra de ${saved.host} salva (protegida manualmente).`);
      } catch (err) {
        showFormError(err?.message || 'Erro ao salvar regra.');
      }
    });
  }

  globalThis.refreshSiteRulesUI = refreshSiteRulesUI;
})();
