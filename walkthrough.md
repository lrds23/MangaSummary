# Walkthrough — ChapTrack (Extensão + PWA + App Mobile/PC + Supabase)

Resumo técnico do que foi construído no workspace `i:\Projetos Pessoais\Manga Summary`. Documento vivo: novas demandas são adicionadas no fim da seção de histórico.

---

## 1. Arquitetura

| Plataforma | Stack | Arquivos principais |
| :--- | :--- | :--- |
| Extensão Chrome | Manifest V3 | `manifest.json`, `popup.html/css/js`, `ext/popup/*`, `background.js`, `ext/bg/*`, `extractor.js`, `reading-extras.js`, `search-engines.js`, `supabase-client.js`, `security-sync.js` |
| PWA | HTML/CSS/JS + Service Worker | `pwa/index.html`, `pwa/app.js`, `pwa/styles.css`, `pwa/sw.js`, `pwa/reading-extras.js`, `pwa/search-engines.js`, `pwa/supabase-client.js` |
| App Mobile & PC | React Native + Expo; Electron no PC | `APP/App.tsx`, `APP/src/*`, `APP/electron/pc-launcher.js` |
| Nuvem & Config | Supabase (Auth + Postgres/REST) + Provedores de Arquivo | `supabase/schema.sql` (`public.readings`, `public.search_engines`, `public.notifications`), `cloud/*`, `cloud/supabase-config.json` |

---

## 2. APIs e serviços usados

- **Supabase**: login e sincronização de `readings`, notificações, regras de site e motores de busca.
- **AniList (GraphQL)**: capa, autores, gêneros, tipo, status, nota (0–10), capítulos, `synonyms` e `relations` (`SEQUEL` / `PREQUEL`).
- **MangaDex**: capa, autor/artista, tags, status, títulos alternativos, `relationships` (`sequel` / `prequel`) e feed de capítulos.
- **MyAnimeList via Jikan v4**: capa, autores, gêneros/temas, tipo, status, nota, capítulos, títulos e `/manga/{id}/relations`.
- **MangaUpdates**: busca + detalhes (autores, gêneros, status, capa, títulos associados, `related_series`).
- **Kitsu**: capa, tipo, status, nota, títulos e `mediaRelationships.destination`.
- **Metron**: só consultada quando existir `metron_creds` salvo; sem credenciais não faz requisição.
- **wsrv.nl**: proxy/otimizador de capas usado como fallback.

---

## 3. Histórico de mudanças

### 3.1 Base (sessão anterior)
- **Menu de contexto** (`chrome.contextMenus`) e `upsertReadingFromData` em `background.js`.
- **`ReadingExtras`**: radar de obras paradas, `+1 Cap.`, vínculo `relatedIds`, card resumo PNG.
- **`SecuritySync`**: PIN (SHA-256), fila offline, verificador de integridade.
- **Menu sanduíche (`☰`)** no cabeçalho da Extensão e do PWA.

### 3.2 App Mobile/PC
- **Cartão**: botões de abrir página inicial/capítulo no bloco da capa e botão de próximo capítulo no canto inferior direito (`ReadingCard.tsx`).
- **Hover/tooltip no PC** (`APP/App.tsx`): CSS injetado classifica cada clicável via `getComputedStyle` em `data-hover-kind="box"` (sombra, borda, elevação) ou `"text"` (só opacidade); tooltip `#app-hover-tooltip` usa `aria-label`/`data-tooltip`. O `brightness` do hover foi removido.
- **Cache de capas**: `pcProxy` é a estratégia preferida no PC; `pc-launcher.js` salva em `APP/.image-cache/`, responde com cache `immutable` de 1 ano e cai para `wsrv.nl` quando o host bloqueia.

### 3.3 Sincronização
- Coluna `deleted_at` (tombstones) em `public.readings`, para que exclusões não voltem ao sincronizar outra plataforma.
- Botões **Enviar** e **Receber** separados (`Modals.tsx`, `App.tsx`, `pwa/app.js`, `popup.js`).

### 3.4 Extração e limpeza de dados
- **`extractor.js`**
  - `parseJsonLd` lê todos os blocos `ld+json` (achata `@graph`, resolve `@id`, usa `mainEntity`, `BreadcrumbList`, `ImageObject`, `potentialAction`) e é a 1ª fonte de título, autor, publicadora, gêneros, capa, status e nota; o HTML é fallback.
  - `pickImgUrl` cobre lazy-load (`data-lazy-src`, `data-src`, `data-original`, `data-cfsrc`, `srcset`, `currentSrc`).
  - `cleanSeriesTitle` remove sufixos de site (`og:site_name`, domínio, nomes conhecidos), `[Manga]:`, `Read`/`Ler` e `Chapter N`.
  - `isSiteOrInvalidAuthor` descarta autor igual ao site/domínio/publicadora ou genérico.
- **`background.js`**: mesma lógica para a extração em segundo plano (`extractSeriesMetadataFromHtml`) e `enrichReadingFromSeriesPage` com cadeia AniList → MangaDex → Jikan → MangaUpdates → Kitsu quando faltarem dados ou o autor for inválido.
- **`popup.js`**: "Re-extrair aba atual" usa `preferExtractedTitle`; se a capa falhar, `warmExtCoverCache` tenta fetch pela extensão + `wsrv.nl` antes de exibir "Recuperar".

### 3.5 Capas, avaliações e notificações
- **Seletor de capas das APIs** (Extensão): `ReadingExtras.fetchCoversByTitle` consulta as APIs em paralelo; grade de miniaturas no modal de recuperação/edição; sequência de busca (`coverApiSearchSeq`) evita resultados duplicados.
- **Efeito de capa**: `blur(1px)` → `blur(0)` no hover em `popup.css`, `pwa/styles.css` e App PC.
- **Avaliações**: pessoal de 1 a 10 estrelas; avaliação do site de 0 a 10 (AniList `/10`, Kitsu `/10`, MangaUpdates direto, Jikan direto).
- **Notificações**: `Marcar como Lidas`, `Apagar` e classes `notif-kind-error|warn|chapter` com badge, ícone e cor próprios (`popup.css`, `pwa/styles.css`, `Modals.tsx`, ícones `alert`/`info`/`sparkles`).

### 3.6 Rename para ChapTrack
Aplicado em `manifest.json`, títulos/PIN do popup e do PWA, `manifest.webmanifest`, `auth-bridge.html`, `APP/app.json` (`slug`/`scheme` `chaptrack`, `com.chaptrack.app`), `APP/package.json`, Electron, caches (`chaptrack-*`) e arquivos exportados.

### 3.7 Títulos alternativos e enriquecimento unificado
- **Dados**: `altTitles: [{ title, source, lang? }]` ↔ coluna `alt_titles jsonb not null default '[]'` (migração aplicada no projeto Supabase e registrada em `schema.sql`).
- **Coleta**: cada API devolve seus títulos (AniList romaji/english/native + synonyms; MangaDex `title` + `altTitles`; Jikan títulos e sinônimos; MangaUpdates `associated`; Kitsu `titles`/abreviados); o título extraído do site entra como `source: "site"`; tudo é deduplicado por título normalizado.
- **Enriquecimento**: `fetchMetadataByTitle` consulta os provedores em paralelo (`Promise.allSettled`) e agrega `altTitles`; descritivos são sobrescritos só com valores não vazios; dados do usuário nunca são alterados.
- **UI**: gerenciamento integrado no combobox pesquisável de título (Extensão, PWA e App) com badges de origem/idioma, promoção a título principal, remoção e adição manual.
- **Busca**: `normalizeSearchText` (sem acento, minúsculas, preserva CJK) sobre título, títulos alternativos, autor, publicadora, gêneros e tags.
- **Sync/compatibilidade**: `alt_titles` em `toDbRow`/`fromDbRow` dos 3 clientes, merge em conflitos, padrão `[]` para registros antigos.

### 3.8 Sincronização por arquivo na nuvem (`cloud/`)
- **Núcleo compartilhado (`cloud/`)**: `pack.js` (envelope `library.ctpack` com header `CTPK`, gzip via `CompressionStream`/`DecompressionStream` e cifra opcional AES-GCM derivada do PIN via PBKDF2-SHA256), `merge.js` (merge por `id` + `updatedAt` + `deletedAt` + `mergeLatestChapter` + `altTitles` + `relations` + objetos `appearance`/`rules` por `updatedAt`), `sync.js` (leitura + merge + escrita condicional com `If-Match` e retry até 3x em HTTP 412).
- **OAuth PKCE & Provedores**: `defaults.js` (Client IDs padrão por provedor/superfície para login sem Secret), `oauth.js` (PKCE S256 para `chrome.identity.launchWebAuthFlow`, popup no PWA via `auth-bridge.html` e `expo-auth-session`/Electron no App com callback PC `http://localhost:48723/auth/callback`), `google.js` (Drive `appDataFolder`), `onedrive.js` (Graph `approot`), `dropbox.js` (App folder), `webdav.js` e `index.js` (`CloudSync`).
- **Integração nas 3 plataformas**: seletor de destino (`supabase | google | onedrive | dropbox | webdav`), Conectar/Trocar conta/Desconectar, Client Secret recolhido em `<details> Configuração avançada`, toggle AES-GCM, tombstones locais e auto-sync com debounce.

### 3.9 Configuração JSON do Supabase & Modal de Login Multi-Nuvem (`ffd1e09`)
- **Configuração centralizada**: criado `cloud/supabase-config.json` (`SUPABASE_URL` e `SUPABASE_ANON_KEY`), carregado automaticamente por `supabase-client.js`, `background.js`, `pwa/supabase-client.js` (em cache no `pwa/sw.js`) e `APP/src/config.ts` + `APP/src/supabase.ts`.
- **Simplificação das Configurações**: removidos os campos manuais do Supabase e o campo público de Client ID OAuth das telas de Configurações nas 3 plataformas (mantendo apenas Client Secret opcional em configuração avançada).
- **Botão Entrar e Modal de Login**: o botão **Entrar** da barra de sincronização na Extensão (`#cloudLoginModal`), no PWA (`#cloudLoginModal`) e no App (`CloudLoginModal`) abre um modal para escolher **Google Drive**, **OneDrive** ou **Dropbox**, com atalhos secundários para **Entrar com Supabase** e **Configurações**, mantendo os controles de login também dentro de Configurações.

### 3.10 Overhaul de UI/UX, Relações (Sequel/Prequel), Modal de Capa, Auto-Captura `ld+json`, Notificações & Paridade de Configurações (`fe8f165`)
- **Bordas por status da obra ("Minha Lista")**: `getWorkStatusCategory(siteStatus)` e suporte a `Axed` aplicados nos cards das 3 plataformas (`popup.css`/`popup.js`, `pwa/styles.css`/`pwa/app.js`, `ReadingCard.tsx` nos modos `modern`, `compact` e `showcase`), colorindo bordas para `hiatus` (âmbar), `ongoing` (azul/ciano), `completed` (verde), `dropped` (vermelho/coral) e `axed` (roxo), com fallback limpo quando sem status.
- **Relações `relations` (`sequel` / `prequel`)**:
  - Coluna `relations jsonb not null default '[]'::jsonb` aplicada no Supabase (`public.readings` e `supabase/schema.sql`) e sincronizada via `supabase-client.js`, `pwa/supabase-client.js`, `APP/src/supabase.ts` e `cloud/merge.js`.
  - Coleta e deduplicação em **AniList**, **MangaDex**, **Jikan/MAL**, **MangaUpdates**, **Kitsu** e **Metron** (`reading-extras.js`, `background.js`, `pwa/reading-extras.js`, `APP/src/helpers.ts`) na criação, edição, *Buscar dados* e *Re-extrair aba atual*.
  - Pills clicáveis nos cards (navegação direta para obra local correspondente, abertura de `url` ou busca) e seção de visualização/edição manual nos formulários.
- **Formulário Salvar / Editar Obra**:
  - **Combobox pesquisável em "Nome da obra"**: substituiu o campo standalone de títulos alternativos; lista `alt_titles` excluindo o título principal ativo, filtra em tempo real ao digitar, promove/troca ao selecionar e fixa **Adicionar título alternativo** no rodapé do dropdown.
  - **Capa integrada em `#coverPreviewBox` & Modal dedicado**: removidos o input visível de "URL da capa" e o card separado do rodapé; os botões **somente ícone** com tooltip de **Recarregar Capa** (mantendo cache + fallback `wsrv.nl`) e lápis (**Editar a URL da capa**) foram integrados diretamente dentro da prévia `coverPreviewBox` no topo do formulário nas 3 plataformas, abrindo o modal de URL manual + **Buscar capas alternativas** (executado só sob clique).
  - **Barra fixa na Extensão**: rodapé fixo (`.sticky-save-footer`) mantendo `[Buscar dados] [Limpar] [Salvar leitura]` sempre visíveis durante a rolagem.
- **Auto-captura `SearchAction` (`application/ld+json`)**: `extractor.js` e `background.js` extraem templates `SearchAction` / `potentialAction`, normalizam variáveis `{...}` para `%termo-da-busca%` via `SearchEngines.registerDiscoveredTemplate` (`search-engines.js`, `pwa/search-engines.js`) e salvam em `search_engines` (sincronizado no Supabase) sem duplicar domínio ou URL template.
- **Modal de Notificações**: cabeçalho em 2 linhas (título em cima; **Selecionar**, **Marcar como lidas** e **Apagar** abaixo), checkboxes individuais no modo **Selecionar**, ação parcial ou total conforme seleção (com tooltips dinâmicos) e texto expandido em 100% da largura do bloco nas 3 plataformas.
- **Padronização e Paridade de Configurações**:
  - Campo **Segurança (PIN)** padronizado com os inputs de texto comuns e remoção completa da UI de personalização de ícones nas 3 plataformas.
  - Paridade habilitada no PWA (`pwa/sw.js` em `chaptrack-pwa-v71`) e no App Mobile/PC (`APP/src/helpers.ts`, `APP/src/supabase.ts`, `APP/src/components/Modals.tsx`, `APP/App.tsx`) para **Domínios com gravação automática**, **Regras de URL aprendidas** (`site_url_rules` + `user_metadata.manga_summary_rules`), **Importar MAL / AniList**, **Backups automáticos** e **Mesclar duplicatas**.

---

## 4. Verificação

- **Testes Node (`cloud/`)**: roundtrip gzip, cifra AES-GCM com PIN (`PIN_REQUIRED`/`INVALID_PIN`), merge (`updatedAt`, tombstones `deletedAt`, `latestChapter`, `altTitles`, `relations`, `appearance`/`rules`) e retry HTTP 412 (`sync.js`).
- **Verificação pós-overhaul**:
  - `node --check` passou em todos os 12 scripts JS alterados (`cloud/merge.js`, `reading-extras.js`, `extractor.js`, `search-engines.js`, `supabase-client.js`, `background.js`, `popup.js`, `pwa/reading-extras.js`, `pwa/search-engines.js`, `pwa/supabase-client.js`, `pwa/app.js`, `pwa/sw.js`).
  - Smoke test em Node (`ALL_SMOKE_TESTS_PASSED`) validou `getWorkStatusCategory`, `normalizeRelations` / `mergeRelations`, `cloud/merge.js` (`relations`) e `SearchEngines.registerDiscoveredTemplate`.
  - Em `APP/`: `npm run typecheck` (`tsc --noEmit`) e `npm run build:web` (`expo export --platform web`) concluídos com `exit code 0`.
- **Pendente**: testes manuais de UI no navegador/dispositivo, botão "Voltar ao topo" no PWA e modularização do PWA e do App Mobile/PC.

### 3.11 Modularização da Extensão (`ext/bg/` e `ext/popup/`)
- **`background.js` (3.529 → 1.044 linhas)**: extraído via `importScripts` em `ext/bg/supabase.js` (contexto/sync Supabase e helpers), `ext/bg/scraper.js` (HTML/JSON-LD), `ext/bg/metadata.js` (APIs e enriquecimento) e `ext/bg/chapters.js` (verificação de novos capítulos e alarme).
- **`popup.js` (7.633 → 150 linhas)**: extraído em 8 scripts carregados antes de `popup.js` em `popup.html`: `ext/popup/state.js`, `ext/popup/helpers.js`, `ext/popup/sync-settings.js`, `ext/popup/form.js`, `ext/popup/list.js`, `ext/popup/modals.js`, `ext/popup/notifications.js` e `ext/popup/search-export-security.js`.
- **Verificação**: `node --check` e boot completo em `vm` Node (`BG_VM_BOOT_OK`, `POPUP_VM_BOOT_OK`) passaram sem erros.

### 3.12 Modularização estrita da Extensão (`<= 400` linhas/arquivo)
- **Background (`ext/bg/*` + `background.js`)**: 13 arquivos entre 92 e 393 linhas (`background.js`: 314 linhas via `importScripts`).
- **Popup (`ext/popup/*` + `popup.js`)**: 29 arquivos entre 123 e 392 linhas (`popup.js`: 150 linhas; corrigidos listeners antecipados em `list-combobox.js` e `modal-batch.js`).
- **Compartilhados (`ext/shared/*`)**:
  - `reading-extras.js` (2.110 → 37 linhas) extraído em `extras-core.js`, `extras-import.js`, `extras-meta-a.js`, `extras-meta-b.js`, `extras-backups.js`, `extras-dup.js` e `extras-summary.js` via `globalThis.__CT_Extras`.
  - `security-sync.js` (569 → 297 linhas) extraído com `sec-pin-queue.js` (283 linhas) via `globalThis.__CT_Security`.
  - `supabase-client.js` (1.109 → 30 linhas) extraído em `sb-auth.js`, `sb-readings-crud.js`, `sb-readings-sync.js`, `sb-engines.js` e `sb-notifs-prefs.js` via `globalThis.__CT_Supabase`.
- **Extrator (`ext/extractor/*` + `extractor.js`)**: `extractor.js` (1.225 → 129 linhas) extraído em `ld.js`, `title.js`, `meta.js` e `status.js` via `globalThis.__CT_EX` (removido antes do retorno); chamadas `chrome.scripting.executeScript` atualizadas em `background.js`, `ext/bg/autotrack.js`, `ext/popup/form-extract.js` e `ext/popup/modal-batch.js`.
- **Verificação**: todos os **78 arquivos `.js`** da Extensão têm `<= 400` linhas (máximo: `ext/bg/scraper.js` com 393), passaram em `node --check` e nos testes de boot em `vm` Node (`BG_VM_BOOT_OK`, `POPUP_VM_BOOT_OK`, `EXTRACTOR_VM_OK`).
