---
name: Sync arquivo nuvem
overview: Sincronizar a biblioteca do ChapTrack como um único arquivo compactado na nuvem da própria conta (Google Drive appDataFolder, OneDrive approot, Dropbox App folder e WebDAV), com o mesmo merge por updatedAt e tombstones que o Supabase já usa. O Supabase continua como uma das opções, nunca em paralelo.
todos:
  - id: pack-merge
    content: Criar cloud/pack.js, merge.js e sync.js (gzip, cifra opcional com PIN, merge e escrita condicional por etag)
    status: completed
  - id: providers
    content: Implementar provedores Google Drive appData, OneDrive approot, Dropbox App folder e WebDAV, mais PKCE
    status: completed
  - id: wire-ext-pwa
    content: Seletor de destino, Conectar e Enviar/Receber/Sync na extensão e no PWA; cache do service worker v65
    status: completed
  - id: wire-app
    content: Mesmo fluxo no app Expo/Electron, com cloudFetch no processo principal para WebDAV
    status: completed
  - id: verify-docs
    content: Testes Node do pacote e do merge, typecheck do app, e atualizar implementation_plan.md e walkthrough.md
    status: completed
isProject: false
---

# Sincronização por arquivo na nuvem do usuário

Um destino por vez: `supabase` | `google` | `onedrive` | `dropbox` | `webdav`. Trocar de destino não apaga o outro; só deixa de usá-lo. A migração é Receber no destino antigo e Enviar no novo.

O merge existente em [`supabase-client.js`](supabase-client.js) (`syncReadings`, por `id` + `updatedAt`, exclusão em `deletedAt`) passa a valer para o arquivo inteiro. Enviar não substitui o arquivo pelo snapshot local: baixa, faz merge (local vence o conflito, itens só remotos ficam) e grava. Receber faz o inverso (remoto vence o conflito, itens só locais ficam) e regrava se o local tinha algo que a nuvem não tinha. Gravação com `If-Match` no `etag`; em HTTP 412, baixar de novo e repetir até 3 vezes.

```mermaid
flowchart LR
  ui[Extensao_PWA_App]
  facade[CloudSync]
  pack[Pacote_gzip]
  google[Drive_appData]
  one[OneDrive_approot]
  drop[Dropbox_AppFolder]
  dav[WebDAV]
  sb[Supabase]
  ui --> facade
  facade --> pack
  facade --> sb
  pack --> google
  pack --> one
  pack --> drop
  pack --> dav
```

## Pacote

Novo módulo em [`cloud/`](cloud/) (JS puro, sem build), carregado pela extensão e pelo PWA e importado pelo app:

- `pack.js` — envelope `{ format: 1, writtenAt, deviceId, readings, searchEngines, appearance, rules, notifications }`. `readings` e `notifications` guardam `deletedAt`. Gzip via `CompressionStream` / `DecompressionStream`. Cifra opcional AES-GCM: a chave sai do PIN já existente no `SecuritySync` com PBKDF2 (salt no envelope). Sem PIN, o arquivo só vai compactado. Ligar a cifra sem PIN definido pede para criar o PIN antes.
- `merge.js` — listas por `id`; aparência e regras são um objeto só e ganha o `updatedAt` maior. Mesma regra de capítulo mais alto já usada em `mergeLatestChapter`.
- `sync.js` — `sync` / `push` / `pull` em cima de `stat` + `read` + `write(ifMatch)`.
- `oauth.js` — PKCE. Na extensão, `chrome.identity.launchWebAuthFlow` (`https://<id>.chromiumapp.org/`). Na PWA, popup na origem do app. No app, `expo-auth-session` / `WebBrowser`, com redirect `chaptrack://`.
- Provedores:
  - `google.js` — escopo `drive.appdata`, arquivo `library.ctpack` na pasta oculta. Client ID colado nas configurações (tipo Chrome Extension / Web / Desktop conforme a superfície). Sem ID, o botão explica o que falta.
  - `onedrive.js` — escopo `Files.ReadWrite.AppFolder` + `offline_access`. `PUT /me/drive/special/approot:/library.ctpack:/content`. A pasta aparece em `Apps/ChapTrack`.
  - `dropbox.js` — App folder, `files/upload` com `mode: update` no `rev` atual. Escopos `files.content.read` e `files.content.write`.
  - `webdav.js` — URL, usuário e senha de aplicativo, `MKCOL ChapTrack/`, `GET`/`PUT` de `library.ctpack` com `If-Match`. Credenciais só no armazenamento local do aparelho.

Capas continuam como URL. O arquivo não leva bytes de imagem.

Sync automático ao editar, no destino de arquivo, regrava o pacote com debounce de cerca de 2 segundos. Offline não usa a fila por linha do Supabase: o aparelho guarda local e envia o snapshot na próxima vez online.

## Onde entra na UI

Seletor de destino na subaba Sincronização, ao lado dos campos do Supabase que já existem em [`popup.html`](popup.html) (por volta da linha 632), no equivalente do PWA e no modal de nuvem em [`APP/src/components/Modals.tsx`](APP/src/components/Modals.tsx).

- Google, OneDrive e Dropbox: botão Conectar, campo do Client ID (e segredo só se o console daquele app exigir; PKCE evita segredo no cliente).
- WebDAV: URL, usuário, senha de aplicativo.
- Barra de status (`syncStatusText`) mostra o destino conectado. Entrar com Google do Supabase permanece para o destino Supabase.
- [`popup.js`](popup.js) `runCloudSync` e os botões Enviar/Receber passam por um facade: destino `supabase` chama `SupabaseSync`; os outros chamam `cloud/sync.js` com as coleções que hoje já sobem (leituras, sites de busca, aparência, regras, notificações). O mesmo desvio em [`pwa/app.js`](pwa/app.js) e em [`APP/src/supabase.ts`](APP/src/supabase.ts) / [`APP/App.tsx`](APP/App.tsx).

Scripts novos em [`popup.html`](popup.html) e [`pwa/index.html`](pwa/index.html). O PWA referencia `../cloud/*.js`. [`pwa/sw.js`](pwa/sw.js) inclui esses arquivos e sobe o cache para `chaptrack-pwa-v65`.

No app, `metro.config.js` observa a pasta `cloud/` para importar o mesmo JS. No Electron, [`APP/electron/preload.js`](APP/electron/preload.js) expõe um `cloudFetch` via o processo principal, porque WebDAV de Nextcloud em geral não manda CORS. A extensão já ignora CORS por `host_permissions`. Na PWA, falha de CORS no WebDAV vira uma mensagem clara na tela, sem proxy.

Client IDs não vão para o Git. Exemplo em `cloud-oauth.example.json`; os valores ficam no storage de cada aparelho.

## Fora deste corte

iCloud e MEGA. Cifra sem o PIN do `SecuritySync`. Espelhar dois destinos ao mesmo tempo.

## Verificação

Teste Node do pacote (roundtrip gzip e cifra) e do merge (tombstone, `updatedAt`, item só local, item só remoto). `node --check` nos JS novos da extensão e do PWA. No `APP/`: `npm run typecheck`. OAuth real depende dos Client IDs criados nos consoles Google, Azure e Dropbox; WebDAV pode ser exercitado com um servidor local. Atualizar o histórico em [`implementation_plan.md`](implementation_plan.md) e [`walkthrough.md`](walkthrough.md).