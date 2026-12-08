# TASK: UI/UX Overhaul, Relations (Sequel/Prequel), Cover Modal, Notifications & Settings Parity (ChapTrack)

## 1. CATEGORY & SCOPE
- **Categories:** Cross-Platform UI/UX / Feature Parity / Data Schema & Sync / Extension & Metadata Extraction
- **Platforms:**
  1. **Chrome Extension (MV3):** `manifest.json`, `popup.html`, `popup.js`, `background.js`, `extractor.js`, `reading-extras.js`
  2. **PWA:** `pwa/index.html`, `pwa/app.js`, `pwa/styles.css`, `pwa/sw.js`
  3. **Mobile & Desktop App:** React Native + Expo (`APP/App.tsx`, `APP/src/`) + Electron (`APP/electron/pc-launcher.js`)
  4. **Backend / Sync:** Supabase (`readings`, `search_engines`, `site_rules`, user settings)

---

## 2. ALL PLATFORMS REQUIREMENTS

### A. "Minha Lista" (My List) Tab — Status-Based Card Borders
- Apply distinct colored borders to work cards based on the work's publication status (`work_status`):
  - `Hiatus` (e.g., amber/yellow)
  - `Ongoing` / `On Going` (e.g., blue/cyan)
  - `Completed` (e.g., green)
  - `Dropped` (e.g., red/muted coral)
  - `Axed` / `Cancelled` (e.g., purple/dark crimson)
- Ensure compatibility across all view modes (list, compact, grid/vitrine) and clean fallback when status is unknown/unset.

### B. Sequel / Prequel Relations (API Enrichment, Storage & UI)
- **Data Model:** Add structured `relations` (or `sequels_prequels`) JSONB field to `readings` and sync payloads:
  `[{ "relation_type": "sequel" | "prequel", "title": string, "source"?: string, "external_id"?: string, "url"?: string }]`
- **Extraction & API Lookup:** Fetch sequel/prequel relations from metadata APIs (AniList `relations`, MangaDex `relationships`, Jikan/MAL `relations`, MangaUpdates `related_series`, Kitsu, Metron) during creation, editing, "Buscar dados" (Fetch data), and "Re-extrair aba atual" (Re-extract current tab). Deduplicate entries.
- **UI:** Display structured sequel/prequel items in both the work view/details and the add/edit work form (allowing manual add/remove as well).

### C. Save Current / Edit Work Form Overhaul
1. **Work Title Searchable Combobox + Alternative Titles:**
   - Replace the standalone "Títulos alternativos" field and plain title input with a searchable combobox for **"Nome da obra"**.
   - **Dropdown List:** Show all stored `alt_titles` (with source/language tags), **excluding** the currently active primary `title`. Support real-time text filtering.
   - **Selection Behavior:** Selecting an item promotes it to the primary `title` and moves the previous `title` into `alt_titles`.
   - **Sticky Footer in Dropdown:** Pin an **"Adicionar título alternativo"** action at the bottom of the combobox dropdown to add a new alternative title directly.
2. **Cover Field & Footer Cover Thumbnail Controls:**
   - Remove the standalone **"URL da capa"** text input from the form.
   - Inside the cover image preview element in the form footer, add/update two action buttons:
     1. **"Recarregar Capa"** (renamed from "Atualizar a capa"): reloads/refreshes the current cover preview (including `wsrv.nl` / cache fallback).
     2. **Edit Cover URL Button** (pencil icon, tooltip: `"Editar a URL da capa"`): opens a dedicated modal.
3. **Cover URL & API Cover Picker Modal:**
   - Allows typing/pasting a custom cover URL manually and saving it.
   - Includes a **"Buscar capas alternativas"** button that queries the metadata APIs **only when clicked** (do not auto-fetch on modal open) and displays selectable cover thumbnails from the APIs.

### D. Search Tab / Sites — Auto-Capture `ld+json` Search URL
- During page extraction (`extractor.js` / `background.js`), inspect `application/ld+json` blocks for `SearchAction` / `potentialAction` search URL templates (e.g., `urlTemplate` / `target`).
- Automatically save discovered search URLs into `search_engines` (and sync with Supabase), deduplicating by domain/URL template so existing search engines are not duplicated.

### E. Notifications Modal Overhaul
- **Header Layout:** Place the modal title on its own line and action buttons on a separate line below it.
- **Multi-Select Mode:**
  - Add a **"Selecionar"** toggle button to enable checkbox selection on individual notifications.
  - Update **"Marcar como lidas"** and **"Apagar"** buttons:
    - When 1 or more notifications are selected, apply the action **only** to the selected items.
    - When none are selected, apply the action to **all** notifications.
    - Add dynamic tooltips on both buttons explaining this behavior (`"Marcar selecionadas como lidas (ou todas se nenhuma estiver selecionada)"` / `"Apagar selecionadas (ou todas se nenhuma estiver selecionada)"`).
- **Full-Width Notification Text:** Expand notification message text to occupy the full width of its container block, keeping only minimal inline padding/margin.

### F. Settings Page Standardization & Feature Parity
- **PIN Field Styling:** Update the **"Segurança (PIN)"** input field styling to match all standard text inputs across each platform.
- **Cross-Platform Feature Parity:** Port and enable the following Extension settings features across PWA and Expo/Electron App (synced via Supabase where applicable):
  - **Domínios com gravação automática** (Auto-save domains)
  - **Regras de URL aprendidas** (Learned `site_rules`)
  - **Importar MAL / AniList** (MAL XML & AniList import)
  - **Backups automáticos** (Automatic backups)
  - **Mesclar duplicatas** (Merge duplicates)
- **Remove Icon Customization:** Remove icon customization options/UI from the Settings page across all platforms.

---

## 3. CHROME EXTENSION SPECIFIC REQUIREMENTS

### Save Current / Edit Work Tab Footer Bar
- Pin the **"Limpar"** and **"Salvar leitura"** buttons inside a fixed/sticky footer bar so they remain visible while scrolling.
- Move the **"Buscar dados"** button from the header into this sticky footer bar, positioned immediately to the **left** of the **"Limpar"** button (`[Buscar dados] [Limpar] [Salvar leitura]`).

---

## 4. CONSTRAINTS & ACCEPTANCE CRITERIA
- **Sync & Backward Compatibility:** Default `relations` to `[]` for legacy items; ensure `relations`, `alt_titles`, `search_engines`, and synced settings propagate cleanly across Supabase, PWA offline queue, and local caches.
- **Zero Regression:** Keep existing `wsrv.nl` image fallback, Electron disk cover cache (`APP/.image-cache/`), PIN lock security, and export formats intact.
- **Verification Checklist:**
  1. Cards in "Minha Lista" display distinct border colors per work status (`hiatus`, `ongoing`, `completed`, `dropped`, `axed`).
  2. API lookup & re-extract populate `relations` (sequel/prequel) and render them in view/edit screens.
  3. "Nome da obra" combobox filters `alt_titles` (excluding active `title`), swaps primary title on select, and has a sticky "Adicionar título alternativo" footer option.
  4. Cover URL input is removed; cover preview has "Recarregar Capa" and pencil icon ("Editar a URL da capa") opening a modal with manual URL input + on-click "Buscar capas alternativas".
  5. Visiting a site with `SearchAction` in `ld+json` auto-registers its search URL in `search_engines` without duplicates.
  6. Notifications modal stacks title/buttons on separate lines, supports "Selecionar" partial vs. full mark-read/delete with tooltips, and uses full-width text blocks.
  7. Settings page has standardized PIN input, no icon customization, and full parity for auto-save domains, learned URL rules, MAL/AniList import, auto-backups, and merge duplicates across Extension, PWA, and Mobile/PC App.
  8. Extension Save/Edit tab has `[Buscar dados] [Limpar] [Salvar leitura]` pinned in the footer.