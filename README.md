# Leituras HQ — Manga Summary

Extensão para navegadores Chromium (**Chrome, Edge, Brave, Opera** e navegadores mobile compatíveis como **Kiwi / Lemur / Edge Android**) + **Web App / PWA** para salvar, organizar e sincronizar suas leituras de **mangás, manhwas, manhuas, webtoons, novels e HQs**.

## Principais Recursos

### Extensão (Manifest V3)
- **Extração Automática:** Ao abrir o popup em uma obra ou capítulo, extrai automaticamente **nome, capítulo, tipo, publicadora/site, autor/artista, gêneros e capa** (JSON-LD, OpenGraph, meta tags, breadcrumbs, seletores Madara/MangaStream/Next.js/Tailwind e API do MangaDex).
- **Auto-Track por Domínio:** Pergunta se deseja gravar capítulos automaticamente nos sites de leitura que você escolher, acompanhando inclusive navegação SPA (*Próximo Capítulo*) sem recarregar a página e protegendo contra regressão de capítulo ao reler capítulos anteriores.
- **Aprendizado de URL por Site:** Aprende o padrão de URL de capítulo de cada site (ex.: `/chapter/{chapter}`, `/capitulo/{chapter}`) para extrair com mais precisão e montar links dinâmicos nos cards.
- **Enriquecimento em Segundo Plano:** Ao salvar a partir de um capítulo, busca automaticamente autor, gêneros, tipo e capa na página principal da obra (ou via API pública do MangaDex).
- **Verificador de Novos Capítulos:** Checa periodicamente (a cada 6 horas ou sob demanda) obras em *Lendo*, destacando **`🆕 Cap. X`** no card e enviando notificação opcional.
- **Busca Personalizada Multi-Site:** Cadastre ou capture automaticamente a URL de busca dos sites usando `%termo-da-busca%`, gere cards estilo Google e verifique em segundo plano quais sites têm o título.

### Organização, PWA & Sincronização
- **PWA Instalável (`pwa/`):** Interface responsiva com barra de navegação inferior no mobile, **Web Share Target** (compartilhe links direto do Chrome Android para salvar no app) e funcionamento offline via Service Worker.
- **Sincronização com Supabase + Login Google:** Sincronize **Leituras**, **Sites de Busca**, **Aparência** e **Regras de URL / Domínios / Histórico de Busca** seletivamente entre PC e celular.
- **Favoritos (`⭐`), Avaliação (`★ 1–5`), Tags e Estatísticas (`📊`):** Fixe obras no topo, dê notas de 1 a 5 estrelas (com ordenação por nota), organize por tags personalizadas e visualize o resumo da sua biblioteca.
- **Histórico Geral (`🕒`) & Histórico de Buscas:** Histórico unificado (até 500 registros por obra) com busca por mangá, capítulo ou data, além dos últimos 15 termos pesquisados na aba `Buscar`.
- **Temas & Ícones Customizáveis:** 4 paletas (**Padrão Roxo**, **Oceano Azul**, **Sépia Leitura**, **Sakura Rosa**) com modos **Claro e Escuro** independentes e ícones personalizáveis.
- **Exportação, Importação & Backups Automáticos:** Exporte/importe em **JSON**, **CSV**, **Markdown (`.md`)**, **PDF / Imprimir**, **XML do MyAnimeList** ou direto pelo **usuário do AniList**, além de snapshots automáticos locais com restauração em 1 clique.

---

## Como Instalar a Extensão
1. Baixe ou clone este repositório.
2. Abra `chrome://extensions` (ou `edge://extensions` / `brave://extensions`).
3. Ative o **Modo do desenvolvedor** (Developer mode).
4. Clique em **Carregar sem compactação** (Load unpacked) e selecione a pasta raiz do projeto (`Manga Summary`).

## Como Configurar a Sincronização (Supabase + PWA)
Siga o guia completo em [SETUP_SUPABASE.md](SETUP_SUPABASE.md) para criar seu projeto gratuito no Supabase, rodar o [supabase/schema.sql](supabase/schema.sql) e ativar o login com Google.
