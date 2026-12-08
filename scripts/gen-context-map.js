#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const IGNORE_DIRS = new Set([
  'node_modules', '.git', 'dist', 'build', '.expo', '.image-cache',
  '.desktop-profile', 'android', 'ios', 'icons', 'assets', 'scripts',
]);

function walkFiles(dir, exts, out = []) {
  if (!fs.existsSync(dir)) return out;
  if (fs.statSync(dir).isFile()) {
    if (exts.test(dir)) out.push(dir);
    return out;
  }
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(ent.name)) continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walkFiles(full, exts, out);
    else if (exts.test(ent.name)) out.push(full);
  }
  return out.sort();
}

function extractSymbols(filePath) {
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  const syms = [];
  const re = /^(?:export\s+(?:default\s+)?(?:async\s+)?(?:function|const|class|type|interface)|(?:async\s+)?function|const\s+[A-Za-z0-9_]+\s*=\s*(?:async\s*)?\(|  (?:async\s+)?function\s+|  const\s+[A-Za-z0-9_]+\s*=\s*(?:async\s*)?\()/;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (!re.test(l)) continue;
    const m = l.match(/(?:function|const|class|type|interface)\s+([A-Za-z0-9_]+)/);
    if (m && !syms.some((s) => s.name === m[1])) {
      syms.push({ name: m[1], line: i + 1 });
      if (syms.length >= 4) break;
    }
  }
  return { lines: lines.length, syms };
}

function formatEntry(rel, info) {
  const symStr = info.syms.length
    ? ' — ' + info.syms.map((s) => `${s.name}:L${s.line}`).join(', ')
    : '';
  return `- \`${rel}\` (${info.lines}L)${symStr}`;
}

function collectGroup(label, dirs, exts = /\.(js|jsx|ts|tsx)$/) {
  const entries = [];
  for (const d of dirs) {
    const target = d === '.' ? ROOT : path.join(ROOT, d);
    const files = d === '.'
      ? fs.readdirSync(ROOT)
          .filter((f) => exts.test(f))
          .map((f) => path.join(ROOT, f))
          .sort()
      : walkFiles(target, exts);
    for (const f of files) {
      const rel = path.relative(ROOT, f).replace(/\\/g, '/');
      entries.push({ rel, info: extractSymbols(f) });
    }
  }
  return { label, entries };
}

const groups = [
  collectGroup('Extensão — Raiz & Extrator', ['.', 'ext/extractor']),
  collectGroup('Extensão — Background (`ext/bg`)', ['ext/bg']),
  collectGroup('Extensão — Popup (`ext/popup`)', ['ext/popup']),
  collectGroup('Extensão — Shared (`ext/shared`)', ['ext/shared']),
  collectGroup('Cloud Sync Compartilhado (`cloud/`)', ['cloud']),
  collectGroup('PWA (`pwa/`)', ['pwa']),
  collectGroup('App Mobile/PC (`APP/`)', ['APP/electron', 'APP/src', 'APP/App.tsx']),
];

// Include APP/App.tsx explicitly if missed because it is a file, not a dir
const appGroup = groups.find((g) => g.label.startsWith('App'));
if (appGroup) {
  const appTsx = path.join(ROOT, 'APP/App.tsx');
  appGroup.entries = appGroup.entries.filter((e) => !e.rel.endsWith('App.tsx'));
  if (fs.existsSync(appTsx)) {
    appGroup.entries.unshift({ rel: 'APP/App.tsx', info: extractSymbols(appTsx) });
  }
}

const now = new Date().toISOString().slice(0, 16).replace('T', ' ') + 'Z';
const out = [
  '# CONTEXT_MAP — ChapTrack',
  `> Gerado por \`node scripts/gen-context-map.js\` em ${now}. Leia este mapa antes de explorar diretórios.`,
  '',
  '## Arquitetura & Chaves Principais',
  '- **Plataformas**: Extensão Chrome MV3 (`manifest.json`, `background.js`, `popup.html`), PWA (`pwa/index.html`, `pwa/sw.js`), Mobile/PC (`APP/App.tsx`, `APP/electron/pc-launcher.js`).',
  '- **Supabase (`readings`, `notifications`, `search_engines`, `user_settings`)**: sync bidirecional com `updated_at`, `deleted_at`, `alt_titles` (JSONB), `relations` (JSONB `sequel`/`prequel`).',
  '- **Storage Keys**: `readings`, `app_notifications`, `search_engines`, `auto_track_domains`, `site_url_rules`, `auto_backups`, `app_pin_config`, `offline_sync_queue`, `supabase_config`, `supabase_session`, `chaptrack_cloud_sync_config_v1`.',
  '- **Verificação**: `node --check <file>.js` | `cd APP && npm run typecheck && npm run build:web` | `node scripts/gen-context-map.js`.',
  '',
];

for (const g of groups) {
  if (!g.entries.length) continue;
  out.push(`## ${g.label} (${g.entries.length} arquivos)`);
  for (const e of g.entries) {
    out.push(formatEntry(e.rel, e.info));
  }
  out.push('');
}

const content = out.join('\n');
fs.writeFileSync(path.join(ROOT, 'CONTEXT_MAP.md'), content, 'utf8');
console.log(`CONTEXT_MAP.md gerado (${out.length} linhas, ${Buffer.byteLength(content)} bytes).`);
