# Plano de Implementação — ChapTrack (`v1.6.0`)

Documento vivo com as funcionalidades definidas e implementadas para a **Extensão Chrome (MV3)**, **PWA (`pwa/`)**, **App Mobile/PC (`APP/`, Expo + Electron)** e **Supabase**. Antes do rename, o app se chamava *Leituras HQ*.

> Atualizado em 07/12/2026. Itens `[ ]` são pendências; itens `[x]` já estão no código e no GitHub (branch `main`, último commit `fe8f165`).

---

## 1. Funcionalidades Implementadas

### Pacote 1 — Automação & Produtividade
- [x] **Menu de Contexto do Botão Direito (`chrome.contextMenus`)** — *Extensão*
  - Salvar/atualizar página (`page`, `selection`) ou link (`link`) sem abrir o popup, com toast via Shadow DOM e fallback para `chrome.notifications`.
  - Títulos dos menus: `Salvar / Atualizar página no ChapTrack` e `Salvar / Atualizar link no ChapTrack`.
- [x] **Radar de Obras Paradas (`⏳`)** — *Extensão + PWA + App*: filtro `⏳ Paradas` (status `Lendo` sem atualização há 30+ dias), badge `⏳ Xd` e ações rápidas `Pausar` / `Dropar`.
- [x] **Capturar Abas Abertas em Lote (`📑`)** — *Extensão*: modal com `Novo`, `Atualizar Cap. X → Y`, `Já salvo`.
- [x] **Vínculo de Sequências / Spin-offs (`📚`)** — *Extensão + PWA + App + Supabase* (`related_ids`).
- [x] **Avanço Rápido `+1 Cap.`** — *Extensão + PWA + App*.
- [x] **Card Resumo da Biblioteca em PNG** — *Extensão + PWA*: canvas `1080×600`, download `chaptrack-resumo.png`.

### Pacote 2 — Segurança, Confiabilidade & UX
- [x] **`SecuritySync`** (`security-sync.js` e `pwa/security-sync.js`): PIN (hash SHA-256), fila offline com badge, verificador de integridade (`🩺`).
- [x] **Menu Sanduíche no Cabeçalho (`☰`)** — *Extensão + PWA*.

### Pacote 3 — App Mobile/PC (Expo + Electron)
- [x] Botões `abrir página inicial` / `abrir capítulo` dentro do bloco da capa (canto inferior esquerdo) e botão de próximo capítulo (canto inferior direito), com mesma lógica do PWA.
- [x] **Hover e tooltips no App PC** (`APP/App.tsx`): efeito `box` (sombra + borda + elevação) para botões/chips e efeito `text` (apenas opacidade) para elementos só de texto; tooltip flutuante `#app-hover-tooltip` a partir de `aria-label`/`data-tooltip`. Sem `brightness` no hover.
- [x] **Cache de capas no App PC**: `ReadingCard.tsx` prioriza `pcProxy` (`/img-proxy`) quando disponível; `pc-launcher.js` grava em `APP/.image-cache/`, responde com cache `immutable` de 1 ano e usa `wsrv.nl` como fallback.
- [x] **Efeito da capa** (PWA, Extensão e App PC): `filter: blur(1px)` sem hover → `blur(0)` no hover. `backdrop-filter` dos selos sobre a capa foi mantido.

### Pacote 4 — Sincronização
- [x] **Tombstones** (`deleted_at` em `public.readings`): exclusões deixam de ser "ressuscitadas" por outra plataforma.
- [x] **Enviar e Receber separados** (Extensão, PWA e App).

### Pacote 5 — Extração, Limpeza & Enriquecimento
- [x] **Extração com JSON-LD como 1ª fonte** (`extractor.js`, `background.js`): lê todos os blocos `ld+json` (`@graph`, `@id`, `ImageObject`, `BreadcrumbList`, `potentialAction`) e só então cai no HTML.
- [x] **Capas lazy-load**: `data-lazy-src`, `data-src`, `data-original`, `data-cfsrc`, `srcset` e seletores Madara (`.summary_image`, etc.).
- [x] **Limpeza de títulos**: remove sufixos do site (`- ManhuaPlus`, `og:site_name`, domínio), `[Manga]:`, prefixo/sufixo `Read`, `Chapter N`.
- [x] **Autor inválido**: ignora autor igual ao nome do site/publicadora/domínio e nomes genéricos (`admin`, `staff`, `scan`…), buscando em outro `ld+json`, no HTML e depois nas APIs.
- [x] **"Re-extrair aba atual"** prefere o título limpo recém-extraído.
- [x] **Fallback de capa na Extensão**: se a URL direta falhar, tenta `warmExtCoverCache` (fetch pela extensão + `wsrv.nl`) antes de mostrar "Recuperar".
- [x] **APIs de metadados**: AniList, MangaDex, MyAnimeList (Jikan v4), MangaUpdates e Kitsu. *Metron* só é consultada se existir `metron_creds` salvo (sem credenciais, nenhuma requisição é feita).
- [x] **Regra de sobrescrita**: ao haver match, API sobrescreve `coverUrl`, `author`, `genres`, `siteStatus`, `siteRating`, `type`, `latestChapter` somente com valores não vazios; nunca altera dados do usuário (`chapter`, `rating`, `isFavorite`, `notes`, `tags`, `url`, `altUrls`, `relatedIds`, `status`, `history`).
- [x] **Títulos alternativos (`alt_titles`)** — *Extensão + PWA + App + Supabase*
  - Modelo `altTitles: [{ title, source, lang? }]` (coluna `alt_titles jsonb`), deduplicado por título normalizado.
  - Busca global considera título principal e títulos alternativos (sem acento, sem diferenciar maiúsculas).

### Pacote 6 — Avaliações & Notificações
- [x] **Avaliação pessoal de 1 a 10 estrelas** e **avaliação do site de 0 a 10** em todas as plataformas (APIs normalizadas para 0–10).
- [x] **Notificações**: layout diferenciado por tipo — **Erro** (vermelho), **Aviso** (âmbar), **Novo Cap.** (verde).

### Pacote 7 — Identidade
- [x] **Rename para ChapTrack** em manifest, PWA, App (`slug`/`scheme`: `chaptrack`, `com.chaptrack.app`), Electron, caches e nomes de arquivos exportados (`chaptrack-*`).

### Pacote 8 — Sincronização por Arquivo na Nuvem (`cloud/`)
- [x] **Pacote, Merge & Sync Condicional (`cloud/pack.js`, `cloud/merge.js`, `cloud/sync.js`)**: envelope `library.ctpack` compactado em gzip com cifra opcional AES-GCM derivada do PIN (`SecuritySync`, PBKDF2-SHA256), merge por `id` + `updatedAt` + `deletedAt` + `mergeLatestChapter` + `altTitles` + `relations`, escrita condicional com `If-Match` / retry até 3x em HTTP 412.
- [x] **OAuth PKCE & Provedores (`cloud/defaults.js`, `cloud/oauth.js`, `cloud/google.js`, `cloud/onedrive.js`, `cloud/dropbox.js`, `cloud/webdav.js`, `cloud/index.js`)**: suporte a `supabase` | `google` Drive `appDataFolder` | `onedrive` `approot` | `dropbox` App folder | `webdav`, Client IDs padrão em `cloud/defaults.js`, callback PC em `http://localhost:48723/auth/callback` e armazenamento separado de sessão por driver.
- [x] **Facade & UI**: seletor de destino, Conectar/Trocar conta/Desconectar, Client Secret em *Configuração avançada*, toggle de cifra com PIN, Enviar/Receber/Sync e auto-sync com debounce.

### Pacote 9 — Configuração JSON do Supabase & Modal de Login Multi-Nuvem (`ffd1e09`)
- [x] **`cloud/supabase-config.json`**: centraliza `SUPABASE_URL` e `SUPABASE_ANON_KEY`, lido automaticamente por Extensão (`supabase-client.js`, `background.js`), PWA (`pwa/supabase-client.js`, em cache no `sw.js`) e App (`APP/src/config.ts`, `APP/src/supabase.ts`).
- [x] **Limpeza das Configurações**: removidos o formulário manual do Supabase e o campo público de Client ID OAuth das telas de Configurações.
- [x] **Modal de Login Multi-Nuvem**: botão **Entrar** no cabeçalho abre modal de seleção (**Google Drive**, **OneDrive**, **Dropbox** + atalhos para **Supabase** e **Configurações**) em todas as plataformas, mantendo também os controles dentro de Configurações.

### Pacote 10 — Overhaul UI/UX, Relações (`sequel`/`prequel`), Modal de Capa, Auto-Captura `ld+json`, Notificações & Paridade de Configurações (`fe8f165`)
- [x] **A. Bordas por status da obra ("Minha Lista")**: suporte a `Axed` e bordas coloridas para `hiatus` (âmbar), `ongoing` (azul/ciano), `completed` (verde), `dropped` (vermelho/coral) e `axed` (roxo) em Extensão, PWA e App (`modern`, `compact`, `showcase`).
- [x] **B. Relações `Sequel` / `Prequel` (`relations`)**: coluna `relations jsonb` aplicada no Supabase (`public.readings`, `schema.sql`), sincronizada nas 3 plataformas + `cloud/merge.js`; extração e deduplicação via AniList, MangaDex, Jikan/MAL, MangaUpdates, Kitsu e Metron (criação, edição, *Buscar dados*, *Re-extrair aba atual*); pills clicáveis nos cards e edição manual nos formulários.
- [x] **C. Overhaul do Formulário Salvar / Editar**:
  - Combobox pesquisável em **Nome da obra** filtrando `alt_titles` (exclui título ativo, promove/troca ao selecionar e rodapé fixo **Adicionar título alternativo**), substituindo a seção standalone de títulos alternativos.
  - Input standalone **URL da capa** e card separado removidos; botões somente ícone integrados dentro da prévia `coverPreviewBox` no topo do formulário (**Recarregar Capa** com tooltip + fallback `wsrv.nl`/cache e botão lápis **Editar a URL da capa**) abrindo modal dedicado com URL manual + **Buscar capas alternativas** (consultado só ao clicar).
  - Na Extensão, barra fixa `.sticky-save-footer` com `[Buscar dados] [Limpar] [Salvar leitura]`.
- [x] **D. Auto-captura `ld+json` (`SearchAction`)**: `extractor.js` + `background.js` + `SearchEngines.registerDiscoveredTemplate` detectam e salvam templates `%termo-da-busca%` em `search_engines` (sincronizado com Supabase) sem duplicar domínio ou URL.
- [x] **E. Modal de Notificações**: título e ações em 2 linhas, modo **Selecionar** com checkboxes individuais, aplicação parcial vs. total em **Marcar como lidas** e **Apagar** com tooltips dinâmicos, e texto em 100% da largura nas 3 plataformas.
- [x] **F. Padronização & Paridade de Configurações**: input de **Segurança (PIN)** padronizado, personalização de ícones removida das Configurações nas 3 plataformas e paridade total no PWA (`chaptrack-pwa-v71`) e App Mobile/PC para **Domínios com gravação automática**, **Regras de URL aprendidas**, **Importar MAL / AniList**, **Backups automáticos** e **Mesclar duplicatas**.

### Pacote 11 — Modularização (Economia de Tokens & Manutenção)
- [x] **Extensão Chrome (`ext/bg/` + `ext/popup/`)**:
  - `background.js` dividido em `ext/bg/supabase.js`, `ext/bg/scraper.js`, `ext/bg/metadata.js` e `ext/bg/chapters.js` (`importScripts`).
  - `popup.js` dividido em `ext/popup/state.js`, `ext/popup/helpers.js`, `ext/popup/sync-settings.js`, `ext/popup/form.js`, `ext/popup/list.js`, `ext/popup/modals.js`, `ext/popup/notifications.js` e `ext/popup/search-export-security.js` (carregados em `popup.html`).
- [ ] **PWA (`pwa/app.js` → módulos em `pwa/modules/`)**.
- [ ] **App Mobile/PC (`APP/src/components/Modals.tsx` e `APP/App.tsx` → módulos)**.
- [ ] **Gerar `CONTEXT_MAP.md` + `.antigravityignore` após finalizar as modularizações**.

---

## 2. Pendências / Próximos Passos

- [ ] **Botão "Voltar ao topo" na lista do PWA** — solicitado; ainda não implementado.
- [ ] **Supabase Auth**: se usar o app nativo com login Google, confirmar `chaptrack://*` nas Redirect URLs.
- [ ] **Metron**: sem chave disponível; mantida apenas a integração protegida por `metron_creds`.
- [ ] **QA manual no navegador / dispositivo** (combobox de título, modal de capa, relações, auto-captura `SearchAction`, seleção múltipla em notificações e paridade no PWA/App).
- [ ] *(Opcional)* Bump de versão e novidades no [README.md](file:///i:/Projetos%20Pessoais/Manga%20Summary/README.md).

---

## 3. Publicação

- Repositório: `https://github.com/lrds23/MangaSummary.git` — branch `main`.
- Commits recentes desta fase: `902a52d` .. `5bfe7d2` (`alt_titles`), `ffd1e09` (`cloud/` multi-cloud sync + modal login + JSON Supabase config), `fe8f165` (overhaul UI/UX, relações `sequel`/`prequel`, modal de capa, auto-captura `ld+json`, notificações e paridade).
- Service Worker do PWA: `chaptrack-pwa-v71`.
- Fluxo padrão (lembrando de deixar arquivos locais de planejamento fora do commit, se preferir):
  ```powershell
  git status
  git commit -m "<mensagem>"
  git push
  ```
- Verificações usadas: `node --check <arquivo>.js`, smoke tests em Node e, em `APP/`: `npm run typecheck` e `npm run build:web`.

### 2.13 Modularização estrita (`<= 400` linhas) — Status
- **Extensão (`<= 400` linhas)**: **Concluída** (78 arquivos `.js`, máximo 393 linhas em `ext/bg/scraper.js`; `ext/bg/*`, `ext/popup/*`, `ext/shared/*`, `ext/extractor/*`, `cloud/*`).
- **Próximos passos**: modularizar PWA (`pwa/app.js` e compartilhados), App Mobile/PC (`APP/App.tsx` / `APP/src/`) e gerar `CONTEXT_MAP.md`.
