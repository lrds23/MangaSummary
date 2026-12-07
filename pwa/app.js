(() => {
  const STORAGE_KEY = 'readings';
  const NOTIFS_STORAGE_KEY = 'app_notifications';
  let readings = [];
  let notifications = [];
  let appIcons = { series: '🏠', chapter: '📖', edit: '✏️', delete: '🗑️', search: '🔍' };
  let syncPrefs = {
    syncReadings: true,
    syncSearchEngines: true,
    syncAppearance: true,
    syncRules: true,
    autoSyncOnChange: true,
    syncOnStartup: true
  };
  let lastActiveTab = 'list';
  let filterFavOnly = false;
  let filterTodayOnly = false;
  let filterStalledOnly = false;
  let filterLetter = '';
  let filterAuthor = '';
  const statsFilterState = { site: '', type: '', genre: '' };
  let sortDir = 'desc';
  let selectMode = false;
  const selectedIds = new Set();
  let toastTimer = null;

  const HEROICON_SVGS = {
    bell: '<path fill-rule="evenodd" d="M5.25 9a6.75 6.75 0 0 1 13.5 0v.75c0 2.123.8 4.057 2.118 5.52a.75.75 0 0 1-.297 1.206c-1.544.57-3.16.99-4.831 1.243a3.75 3.75 0 1 1-7.48 0 24.585 24.585 0 0 1-4.831-1.244.75.75 0 0 1-.298-1.205A8.217 8.217 0 0 0 5.25 9.75V9Zm4.502 8.9a2.25 2.25 0 1 0 4.496 0 25.057 25.057 0 0 1-4.496 0Z" clip-rule="evenodd"/>',
    sun: '<path d="M12 2.25a.75.75 0 0 1 .75.75v2.25a.75.75 0 0 1-1.5 0V3a.75.75 0 0 1 .75-.75ZM7.5 12a4.5 4.5 0 1 1 9 0 4.5 4.5 0 0 1-9 0ZM18.894 6.166a.75.75 0 0 0-1.06-1.06l-1.591 1.59a.75.75 0 1 0 1.06 1.061l1.591-1.59ZM21.75 12a.75.75 0 0 1-.75.75h-2.25a.75.75 0 0 1 0-1.5H21a.75.75 0 0 1 .75.75ZM17.834 18.894a.75.75 0 0 0 1.06-1.06l-1.59-1.591a.75.75 0 1 0-1.061 1.06l1.59 1.591ZM12 18a.75.75 0 0 1 .75.75V21a.75.75 0 0 1-1.5 0v-2.25A.75.75 0 0 1 12 18ZM7.758 17.303a.75.75 0 0 0-1.061-1.06l-1.591 1.59a.75.75 0 0 0 1.06 1.061l1.591-1.59ZM6 12a.75.75 0 0 1-.75.75H3a.75.75 0 0 1 0-1.5h2.25A.75.75 0 0 1 6 12ZM6.697 7.757a.75.75 0 0 0 1.06-1.06l-1.59-1.591a.75.75 0 0 0-1.061 1.06l1.59 1.591Z"/>',
    moon: '<path fill-rule="evenodd" d="M9.528 1.718a.75.75 0 0 1 .162.819A8.97 8.97 0 0 0 9 6a9 9 0 0 0 9 9 8.97 8.97 0 0 0 3.463-.69.75.75 0 0 1 .981.98 10.503 10.503 0 0 1-9.694 6.46c-5.799 0-10.5-4.7-10.5-10.5 0-4.368 2.667-8.112 6.46-9.694a.75.75 0 0 1 .818.162Z" clip-rule="evenodd"/>',
    settings: '<path fill-rule="evenodd" d="M11.078 2.25c-.917 0-1.699.663-1.85 1.567L9.05 4.889c-.02.12-.115.26-.297.348a7.493 7.493 0 0 0-.986.57c-.166.115-.334.126-.45.083L6.3 5.508a1.875 1.875 0 0 0-2.282.819l-.922 1.597a1.875 1.875 0 0 0 .432 2.385l.84.692c.095.078.17.229.154.43a7.598 7.598 0 0 0 0 1.139c.015.2-.059.352-.153.43l-.841.692a1.875 1.875 0 0 0-.432 2.385l.922 1.597a1.875 1.875 0 0 0 2.282.818l1.019-.382c.115-.043.283-.031.45.082.312.214.641.405.985.57.182.088.277.228.297.35l.178 1.071c.151.904.933 1.567 1.85 1.567h1.844c.916 0 1.699-.663 1.85-1.567l.178-1.072c.02-.12.114-.26.297-.349.344-.165.673-.356.985-.57.167-.114.335-.125.45-.082l1.02.382a1.875 1.875 0 0 0 2.28-.819l.923-1.597a1.875 1.875 0 0 0-.432-2.385l-.84-.692c-.095-.078-.17-.229-.154-.43a7.614 7.614 0 0 0 0-1.139c-.016-.2.059-.352.153-.43l.84-.692c.708-.582.891-1.59.433-2.385l-.922-1.597a1.875 1.875 0 0 0-2.282-.818l-1.02.382c-.114.043-.282.031-.449-.083a7.49 7.49 0 0 0-.985-.57c-.183-.087-.277-.227-.297-.348l-.179-1.072a1.875 1.875 0 0 0-1.85-1.567h-1.843ZM12 15.75a3.75 3.75 0 1 0 0-7.5 3.75 3.75 0 0 0 0 7.5Z" clip-rule="evenodd"/>',
    refresh: '<path fill-rule="evenodd" d="M4.755 10.059a7.5 7.5 0 0 1 12.548-3.364l1.903 1.903h-3.183a.75.75 0 1 0 0 1.5h4.992a.75.75 0 0 0 .75-.75V4.356a.75.75 0 0 0-1.5 0v3.18l-1.9-1.9A9 9 0 0 0 3.306 9.67a.75.75 0 1 0 1.45.388Zm15.408 3.352a.75.75 0 0 0-.919.53 7.5 7.5 0 0 1-12.548 3.364l-1.902-1.903h3.183a.75.75 0 0 0 0-1.5H2.984a.75.75 0 0 0-.75.75v4.992a.75.75 0 0 0 1.5 0v-3.18l1.9 1.9a9 9 0 0 0 15.059-4.035.75.75 0 0 0-.53-.918Z" clip-rule="evenodd"/>',
    trash: '<path fill-rule="evenodd" d="M16.5 4.478v.227a48.816 48.816 0 0 1 3.878.512.75.75 0 1 1-.256 1.478l-.209-.035-1.005 13.07a3 3 0 0 1-2.991 2.77H8.084a3 3 0 0 1-2.991-2.77L4.087 6.66l-.209.035a.75.75 0 0 1-.256-1.478A48.567 48.567 0 0 1 7.5 4.705v-.227c0-1.564 1.213-2.9 2.816-2.951a52.662 52.662 0 0 1 3.369 0c1.603.051 2.815 1.387 2.815 2.951Zm-6.136-1.452a51.196 51.196 0 0 1 3.273 0C14.39 3.05 15 3.684 15 4.478v.113a49.488 49.488 0 0 0-6 0v-.113c0-.794.609-1.428 1.364-1.452Zm-.355 5.945a.75.75 0 1 0-1.5.058l.347 9a.75.75 0 1 0 1.499-.058l-.346-9Zm5.48.058a.75.75 0 1 0-1.498-.058l-.347 9a.75.75 0 0 0 1.5.058l.345-9Z" clip-rule="evenodd"/>',
    star: '<path fill-rule="evenodd" d="M10.788 3.21c.448-1.077 1.976-1.077 2.424 0l2.082 5.006 5.404.434c1.164.093 1.636 1.545.749 2.305l-4.117 3.527 1.257 5.273c.271 1.136-.964 2.033-1.96 1.425L12 18.354 7.373 21.18c-.996.608-2.231-.29-1.96-1.425l1.257-5.273-4.117-3.527c-.887-.76-.415-2.212.749-2.305l5.404-.434 2.082-5.005Z" clip-rule="evenodd"/>',
    starOutline: '<path fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" d="M11.48 3.499a.562.562 0 0 1 1.04 0l2.125 5.111a.563.563 0 0 0 .475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 0 0-.182.557l1.285 5.385a.562.562 0 0 1-.84.61l-4.725-2.885a.562.562 0 0 0-.586 0L6.982 20.54a.562.562 0 0 1-.84-.61l1.285-5.386a.562.562 0 0 0-.182-.557l-4.204-3.602a.562.562 0 0 1 .321-.988l5.518-.442a.563.563 0 0 0 .475-.345L11.48 3.5Z"/>',
    pencil: '<path d="M21.731 2.269a2.625 2.625 0 0 0-3.712 0l-1.157 1.157 3.712 3.712 1.157-1.157a2.625 2.625 0 0 0 0-3.712ZM19.513 8.199l-3.712-3.712-12.15 12.15a5.25 5.25 0 0 0-1.32 2.214l-.8 2.685a.75.75 0 0 0 .933.933l2.685-.8a5.25 5.25 0 0 0 2.214-1.32L19.513 8.2Z"/>',
    clock: '<path fill-rule="evenodd" d="M12 2.25c-5.385 0-9.75 4.365-9.75 9.75s4.365 9.75 9.75 9.75 9.75-4.365 9.75-9.75S17.385 2.25 12 2.25ZM12.75 6a.75.75 0 0 0-1.5 0v6c0 .414.336.75.75.75h4.5a.75.75 0 0 0 0-1.5h-3.75V6Z" clip-rule="evenodd"/>',
    clipboard: '<path fill-rule="evenodd" d="M10.5 3A1.501 1.501 0 0 0 9 4.5h6A1.5 1.5 0 0 0 13.5 3h-3Zm-2.693.178A3 3 0 0 1 10.5 1.5h3a3 3 0 0 1 2.694 1.678c.497.042.992.092 1.486.15 1.497.173 2.57 1.46 2.57 2.929V19.5a3 3 0 0 1-3 3H6.75a3 3 0 0 1-3-3V6.257c0-1.47 1.073-2.756 2.57-2.93.493-.057.989-.107 1.487-.15Z" clip-rule="evenodd"/>',
    book: '<path d="M11.25 4.533A9.707 9.707 0 0 0 6 3a9.735 9.735 0 0 0-3.25.555.75.75 0 0 0-.5.707v14.25a.75.75 0 0 0 1 .707A8.237 8.237 0 0 1 6 18.75c1.995 0 3.823.707 5.25 1.886V4.533ZM12.75 20.636A8.214 8.214 0 0 1 18 18.75c.966 0 1.89.166 2.75.47a.75.75 0 0 0 1-.708V4.262a.75.75 0 0 0-.5-.707A9.735 9.735 0 0 0 18 3a9.707 9.707 0 0 0-5.25 1.533v16.103Z"/>',
    search: '<path fill-rule="evenodd" d="M10.5 3.75a6.75 6.75 0 1 0 0 13.5 6.75 6.75 0 0 0 0-13.5ZM2.25 10.5a8.25 8.25 0 1 1 14.59 5.28l4.69 4.69a.75.75 0 1 1-1.06 1.06l-4.69-4.69A8.25 8.25 0 0 1 2.25 10.5Z" clip-rule="evenodd"/>',
    calendar: '<path fill-rule="evenodd" d="M6.75 2.25A.75.75 0 0 1 7.5 3v1.5h9V3A.75.75 0 0 1 18 3v1.5h.75a3 3 0 0 1 3 3v11.25a3 3 0 0 1-3 3H5.25a3 3 0 0 1-3-3V7.5a3 3 0 0 1 3-3H6V3a.75.75 0 0 1 .75-.75Zm13.5 9a1.5 1.5 0 0 0-1.5-1.5H5.25a1.5 1.5 0 0 0-1.5 1.5v7.5a1.5 1.5 0 0 0 1.5 1.5h13.5a1.5 1.5 0 0 0 1.5-1.5v-7.5Z" clip-rule="evenodd"/>',
    chart: '<path d="M18.375 2.25c-1.035 0-1.875.84-1.875 1.875v15.75c0 1.035.84 1.875 1.875 1.875h.75c1.035 0 1.875-.84 1.875-1.875V4.125c0-1.036-.84-1.875-1.875-1.875h-.75ZM9.75 8.625c0-1.036.84-1.875 1.875-1.875h.75c1.036 0 1.875.84 1.875 1.875v11.25c0 1.035-.84 1.875-1.875 1.875h-.75a1.875 1.875 0 0 1-1.875-1.875V8.625ZM3 13.125c0-1.036.84-1.875 1.875-1.875h.75c1.036 0 1.875.84 1.875 1.875v6.75c0 1.035-.84 1.875-1.875 1.875h-.75A1.875 1.875 0 0 1 3 19.875v-6.75Z"/>',
    plus: '<path fill-rule="evenodd" d="M12 3.75a.75.75 0 0 1 .75.75v6.75h6.75a.75.75 0 0 1 0 1.5h-6.75v6.75a.75.75 0 0 1-1.5 0v-6.75H4.5a.75.75 0 0 1 0-1.5h6.75V4.5a.75.75 0 0 1 .75-.75Z" clip-rule="evenodd"/>',
    check: '<path fill-rule="evenodd" d="M19.916 4.626a.75.75 0 0 1 .208 1.04l-9 13.5a.75.75 0 0 1-1.154.114l-6-6a.75.75 0 0 1 1.06-1.06l5.353 5.353 8.493-12.74a.75.75 0 0 1 1.04-.207Z" clip-rule="evenodd"/>',
    close: '<path fill-rule="evenodd" d="M5.47 5.47a.75.75 0 0 1 1.06 0L12 10.94l5.47-5.47a.75.75 0 1 1 1.06 1.06L13.06 12l5.47 5.47a.75.75 0 1 1-1.06 1.06L12 13.06l-5.47 5.47a.75.75 0 0 1-1.06-1.06L10.94 12 5.47 6.53a.75.75 0 0 1 0-1.06Z" clip-rule="evenodd"/>',
    sparkles: '<path fill-rule="evenodd" d="M9 4.5a.75.75 0 0 1 .721.544l.813 2.846a3.75 3.75 0 0 0 2.576 2.576l2.846.813a.75.75 0 0 1 0 1.442l-2.846.813a3.75 3.75 0 0 0-2.576 2.576l-.813 2.846a.75.75 0 0 1-1.442 0l-.813-2.846a3.75 3.75 0 0 0-2.576-2.576l-2.846-.813a.75.75 0 0 1 0-1.442l2.846-.813A3.75 3.75 0 0 0 7.466 7.89l.813-2.846A.75.75 0 0 1 9 4.5ZM18 1.5a.75.75 0 0 1 .728.568l.258 1.036c.236.94.97 1.674 1.91 1.91l1.036.258a.75.75 0 0 1 0 1.456l-1.036.258c-.94.236-1.674.97-1.91 1.91l-.258 1.036a.75.75 0 0 1-1.456 0l-.258-1.036a2.625 2.625 0 0 0-1.91-1.91l-1.036-.258a.75.75 0 0 1 0-1.456l1.036-.258a2.625 2.625 0 0 0 1.91-1.91l.258-1.036A.75.75 0 0 1 18 1.5ZM16.5 15a.75.75 0 0 1 .712.513l.394 1.183c.15.447.5.799.948.948l1.183.395a.75.75 0 0 1 0 1.422l-1.183.395c-.447.15-.799.5-.948.948l-.395 1.183a.75.75 0 0 1-1.422 0l-.395-1.183a1.5 1.5 0 0 0-.948-.948l-1.183-.395a.75.75 0 0 1 0-1.422l1.183-.395c.447-.15.799-.5.948-.948l.395-1.183A.75.75 0 0 1 16.5 15Z" clip-rule="evenodd"/>',
    alert: '<path fill-rule="evenodd" d="M9.401 3.003c1.155-2 4.043-2 5.197 0l7.355 12.748c1.154 2-.29 4.5-2.599 4.5H4.645c-2.309 0-3.752-2.5-2.598-4.5L9.4 3.003ZM12 8.25a.75.75 0 0 1 .75.75v3.75a.75.75 0 0 1-1.5 0V9a.75.75 0 0 1 .75-.75Zm0 8.25a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Z" clip-rule="evenodd"/>',
    info: '<path fill-rule="evenodd" d="M2.25 12c0-5.385 4.365-9.75 9.75-9.75s9.75 4.365 9.75 9.75-4.365 9.75-9.75 9.75S2.25 17.385 2.25 12Zm8.706-1.442c1.146-.573 2.437.463 2.126 1.706l-.709 2.836.042-.02a.75.75 0 0 1 .67 1.34l-.04.022c-1.147.573-2.438-.463-2.127-1.706l.71-2.836-.042.02a.75.75 0 1 1-.671-1.34l.041-.022ZM12 9a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Z" clip-rule="evenodd"/>',
    external: '<path fill-rule="evenodd" d="M15.75 2.25H21a.75.75 0 0 1 .75.75v5.25a.75.75 0 0 1-1.5 0V4.81L8.03 17.03a.75.75 0 0 1-1.06-1.06L19.19 3.75h-3.44a.75.75 0 0 1 0-1.5Zm-10.5 4.5a1.5 1.5 0 0 0-1.5 1.5v10.5a1.5 1.5 0 0 0 1.5 1.5h10.5a1.5 1.5 0 0 0 1.5-1.5V10.5a.75.75 0 0 1 1.5 0v8.25a3 3 0 0 1-3 3H5.25a3 3 0 0 1-3-3V8.25a3 3 0 0 1 3-3h8.25a.75.75 0 0 1 0 1.5H5.25Z" clip-rule="evenodd"/>',
    home: '<path d="M11.47 3.841a.75.75 0 0 1 1.06 0l8.69 8.69a.75.75 0 1 0 1.06-1.061l-8.689-8.69a2.25 2.25 0 0 0-3.182 0l-8.69 8.69a.75.75 0 1 0 1.061 1.06l8.69-8.689Z"/><path d="m12 5.432 8.159 8.159c.03.03.06.058.091.086v6.198c0 1.035-.84 1.875-1.875 1.875H15a.75.75 0 0 1-.75-.75v-4.5a.75.75 0 0 0-.75-.75h-3a.75.75 0 0 0-.75.75V21a.75.75 0 0 1-.75.75H5.625a1.875 1.875 0 0 1-1.875-1.875v-6.198a2.29 2.29 0 0 0 .091-.086L12 5.432Z"/>',
    link: '<path fill-rule="evenodd" d="M19.902 4.098a3.75 3.75 0 0 0-5.304 0l-4.5 4.5a3.75 3.75 0 0 0 1.035 6.037.75.75 0 0 1-.646 1.353 5.25 5.25 0 0 1-1.449-8.45l4.5-4.5a5.25 5.25 0 1 1 7.424 7.424l-1.757 1.757a.75.75 0 1 1-1.06-1.06l1.757-1.757a3.75 3.75 0 0 0 0-5.304Zm-7.389 4.267a.75.75 0 0 1 1-.353 5.25 5.25 0 0 1 1.449 8.45l-4.5 4.5a5.25 5.25 0 1 1-7.424-7.424l1.757-1.757a.75.75 0 1 1 1.06 1.06l-1.757 1.757a3.75 3.75 0 1 0 5.304 5.304l4.5-4.5a3.75 3.75 0 0 0-1.035-6.037.75.75 0 0 1-.354-1Z" clip-rule="evenodd"/>',
    download: '<path fill-rule="evenodd" d="M12 2.25a.75.75 0 0 1 .75.75v11.69l3.22-3.22a.75.75 0 1 1 1.06 1.06l-4.5 4.5a.75.75 0 0 1-1.06 0l-4.5-4.5a.75.75 0 1 1 1.06-1.06l3.22 3.22V3a.75.75 0 0 1 .75-.75Zm-9 13.5a.75.75 0 0 1 .75.75v2.25a1.5 1.5 0 0 0 1.5 1.5h13.5a1.5 1.5 0 0 0 1.5-1.5V16.5a.75.75 0 0 1 1.5 0v2.25a3 3 0 0 1-3 3H5.25a3 3 0 0 1-3-3V16.5a.75.75 0 0 1 .75-.75Z" clip-rule="evenodd"/>',
    lock: '<path fill-rule="evenodd" d="M12 1.5a5.25 5.25 0 0 0-5.25 5.25v3a3 3 0 0 0-3 3v6.75a3 3 0 0 0 3 3h10.5a3 3 0 0 0 3-3v-6.75a3 3 0 0 0-3-3v-3c0-2.9-2.35-5.25-5.25-5.25Zm3.75 8.25v-3a3.75 3.75 0 1 0-7.5 0v3h7.5Z" clip-rule="evenodd"/>'
  };

  const heroIcon = (name, size = 16) => {
    const inner = HEROICON_SVGS[name];
    if (!inner) return '';
    const fill = name === 'starOutline' ? 'none' : 'currentColor';
    return `<svg class="heroicon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill}" aria-hidden="true" style="display:inline-block;vertical-align:middle;flex-shrink:0;">${inner}</svg>`;
  };

  const setCustomOrHeroIcon = (el, customVal, defaultEmoji, heroName, size = 15) => {
    if (!customVal || customVal === defaultEmoji) {
      el.innerHTML = heroIcon(heroName, size);
    } else {
      el.textContent = customVal;
    }
  };

  const $ = (id) => document.getElementById(id);

  const totalCount = $('totalCount');
  const navListCount = $('navListCount');
  const installPwaBtn = $('installPwaBtn');
  const offlineQueueBtn = $('offlineQueueBtn');
  const lockNowBtn = $('lockNowBtn');
  const addNewBtn = $('addNewBtn');
  const globalHistoryBtn = $('globalHistoryBtn');
  const themeToggleBtn = $('themeToggleBtn');
  const refreshAllCoversBtn = $('refreshAllCoversBtn');
  const settingsBtn = $('settingsBtn');
  const headerMenuBtn = $('headerMenuBtn');
  const headerMenuDropdown = $('headerMenuDropdown');
  const statusChips = document.querySelectorAll('#statusChips .chip[data-status]');
  const filterFavChip = $('filterFavChip');
  const filterTodayChip = $('filterTodayChip');
  const filterStalledChip = $('filterStalledChip');
  const openScheduleBtn = $('openScheduleBtn');
  const checkMangaDexBtn = $('checkMangaDexBtn');
  const selectModeBtn = $('selectModeBtn');
  const toggleStatsBtn = $('toggleStatsBtn');
  const statsPanel = $('statsPanel');

  const syncDot = $('syncDot');
  const syncStatusText = $('syncStatusText');
  const googleLoginBtn = $('googleLoginBtn');
  const syncNowBtn = $('syncNowBtn');
  const logoutBtn = $('logoutBtn');

  const cloudLoginModal = $('cloudLoginModal');
  const closeCloudLoginModalBtn = $('closeCloudLoginModal');
  const cloudLoginSupabaseBtn = $('cloudLoginSupabaseBtn');
  const cloudLoginSettingsBtn = $('cloudLoginSettingsBtn');

  const searchInput = $('searchInput');
  const filterType = $('filterType');
  const filterStatus = $('filterStatus');
  const filterSiteStatus = $('filterSiteStatus');
  const filterTag = $('filterTag');
  const genreFilter = $('genreFilter');
  const filterAuthorSelect = $('filterAuthor');
  const siteFilter = $('siteFilter');
  const sortBy = $('sortBy');
  const sortDirBtn = $('sortDirBtn');
  const clearFiltersBtn = $('clearFiltersBtn');
  const letterFilterBar = $('letterFilterBar');
  const letterScrollRightBtn = $('letterScrollRightBtn');
  const bulkActionsBar = $('bulkActionsBar');
  const bulkSelectedCount = $('bulkSelectedCount');
  const bulkStatusSelect = $('bulkStatusSelect');
  const bulkAddTagBtn = $('bulkAddTagBtn');
  const bulkDeleteBtn = $('bulkDeleteBtn');
  const listContainer = $('listContainer');
  const emptyState = $('emptyState');

  const exportJsonBtn = $('exportJsonBtn');
  const exportCsvBtn = $('exportCsvBtn');
  const exportMdBtn = $('exportMdBtn');
  const printPdfBtn = $('printPdfBtn');
  const importJsonBtn = $('importJsonBtn');
  const importFileInput = $('importFileInput');
  const importMalBtn = $('importMalBtn');
  const aniListUserInput = $('aniListUserInput');
  const importAniListBtn = $('importAniListBtn');

  // History & Schedule Modal Elements
  const historyModal = $('historyModal');
  const historyModalTitle = $('historyModalTitle');
  const closeHistoryModalBtn = $('closeHistoryModalBtn');
  const historyList = $('historyList');
  const scheduleModal = $('scheduleModal');
  const closeScheduleModalBtn = $('closeScheduleModalBtn');
  const scheduleList = $('scheduleList');
  const notificationsBtn = $('notificationsBtn');
  const notificationsBadge = $('notificationsBadge');
  const notificationsModal = $('notificationsModal');
  const closeNotificationsBtn = $('closeNotificationsBtn');
  const selectNotifsBtn = $('selectNotifsBtn');
  const markAllNotifsReadBtn = $('markAllNotifsReadBtn');
  const clearAllNotifsBtn = $('clearAllNotifsBtn');
  const notificationsList = $('notificationsList');
  let notifSelectMode = false;
  const selectedNotifIds = new Set();

  // Tabs & Search Engines Elements
  const tabBtns = document.querySelectorAll('.tab-btn');
  const tabPanels = document.querySelectorAll('.tab-panel');
  const enginesCountBadge = $('enginesCountBadge');
  const multiSearchForm = $('multiSearchForm');
  const multiSearchInput = $('multiSearchInput');
  const searchHistoryBar = $('searchHistoryBar');
  const searchHistoryChips = $('searchHistoryChips');
  const clearSearchHistoryBtn = $('clearSearchHistoryBtn');
  const searchResultsHeader = $('searchResultsHeader');
  const searchResultsCount = $('searchResultsCount');
  const openAllResultsBtn = $('openAllResultsBtn');
  const searchResultsList = $('searchResultsList');
  const searchPromptEmpty = $('searchPromptEmpty');
  const addEngineBtn = $('addEngineBtn');
  const enginesList = $('enginesList');
  const enginesEmptyState = $('enginesEmptyState');
  const engineModal = $('engineModal');
  const engineModalTitle = $('engineModalTitle');
  const closeEngineModalBtn = $('closeEngineModalBtn');
  const engineForm = $('engineForm');
  const engineIdInput = $('engineIdInput');
  const engineNameInput = $('engineNameInput');
  const engineTemplateInput = $('engineTemplateInput');
  const insertPlaceholderBtn = $('insertPlaceholderBtn');
  const cancelEngineBtn = $('cancelEngineBtn');
  const saveEngineBtn = $('saveEngineBtn');
  let lastGeneratedUrls = [];

  // Edit Modal Elements
  const editModal = $('editModal');
  const editModalTitle = $('editModalTitle');
  const closeEditModalBtn = $('closeEditModalBtn');
  const cancelEditBtn = $('cancelEditBtn');
  const readingForm = $('readingForm');
  const entryIdInput = $('entryId');
  const titleInput = $('titleInput');
  const titleCombobox = $('titleCombobox');
  const titleComboboxToggleBtn = $('titleComboboxToggleBtn');
  const titleComboboxDropdown = $('titleComboboxDropdown');
  const titleComboboxAddTrigger = $('titleComboboxAddTrigger');
  const titleComboboxAddRow = $('titleComboboxAddRow');
  const editEnrichBtn = $('editEnrichBtn');
  const editAltTitlesList = $('editAltTitlesList');
  const editAltTitleInput = $('editAltTitleInput');
  const addEditAltTitleBtn = $('addEditAltTitleBtn');
  const chapterInput = $('chapterInput');
  const editLatestChapter = $('editLatestChapter');
  const typeInput = $('typeInput');
  const urlInput = $('urlInput');
  const publisherInput = $('publisherInput');
  const statusInput = $('statusInput');
  const editSiteStatusInput = $('editSiteStatus');
  const authorInput = $('authorInput');
  const genresInput = $('genresInput');
  const tagsInput = $('tagsInput');
  const releaseDaysChips = $('releaseDaysChips');
  const releasePeriodicityInput = $('releasePeriodicityInput');
  const altUrlsList = $('altUrlsList');
  const addAltUrlBtn = $('addAltUrlBtn');
  const editRelationsList = $('editRelationsList');
  const editRelationType = $('editRelationType');
  const editRelationTitle = $('editRelationTitle');
  const editRelationUrl = $('editRelationUrl');
  const addEditRelationBtn = $('addEditRelationBtn');
  const relatedSection = $('relatedSection');
  const relatedChipsList = $('relatedChipsList');
  const relatedSelect = $('relatedSelect');
  const linkRelatedBtn = $('linkRelatedBtn');
  const coverUrlInput = $('coverUrlInput');
  const editCoverPreview = $('editCoverPreview');
  const editCoverPlaceholder = $('editCoverPlaceholder');
  const refreshEditCoverBtn = $('refreshEditCoverBtn');
  const pickEditCoverBtn = $('pickEditCoverBtn');
  const coverRecoveryModal = $('coverRecoveryModal');
  const coverRecoveryModalTitle = $('coverRecoveryModalTitle');
  const closeCoverRecoveryModalBtn = $('closeCoverRecoveryModalBtn');
  const coverRecoveryTitle = $('coverRecoveryTitle');
  const coverRecoveryPreview = $('coverRecoveryPreview');
  const coverRecoveryPreviewEmpty = $('coverRecoveryPreviewEmpty');
  const coverRecoveryRetryBtn = $('coverRecoveryRetryBtn');
  const coverRecoveryApiBtn = $('coverRecoveryApiBtn');
  const coverRecoveryResults = $('coverRecoveryResults');
  const coverRecoveryUrlInput = $('coverRecoveryUrlInput');
  const cancelCoverRecoveryBtn = $('cancelCoverRecoveryBtn');
  const coverRecoverySaveBtn = $('coverRecoverySaveBtn');
  const ratingPicker = $('ratingPicker');
  const editSiteRatingInput = $('editSiteRating');
  const notesInput = $('notesInput');
  let currentEditRating = 0;
  let currentEditAltTitles = [];
  let currentEditRelations = [];
  let committedPrimaryTitle = '';

  // Settings Page Elements
  const closeSettingsBtn = $('closeSettingsBtn');
  const settingsForm = $('settingsForm');
  const supabaseUrlInput = $('supabaseUrlInput');
  const supabaseKeyInput = $('supabaseKeyInput');
  const redirectUrlInput = $('redirectUrlInput');
  const copyRedirectBtn = $('copyRedirectBtn');
  const subtabBtns = document.querySelectorAll('.subtab-btn');
  const subtabPanels = document.querySelectorAll('.subtab-panel');
  const themesGrid = $('themesGrid');
  const autoDomainsCount = $('autoDomainsCount');
  const autoDomainsList = $('autoDomainsList');
  const newAutoDomainInput = $('newAutoDomainInput');
  const addAutoDomainBtn = $('addAutoDomainBtn');
  const siteRulesCount = $('siteRulesCount');
  const siteRulesList = $('siteRulesList');
  const prefSyncReadings = $('prefSyncReadings');
  const prefSyncSearchEngines = $('prefSyncSearchEngines');
  const prefSyncAppearance = $('prefSyncAppearance');
  const prefSyncRules = $('prefSyncRules');
  const prefAutoSyncChange = $('prefAutoSyncChange');
  const prefSyncStartup = $('prefSyncStartup');
  const syncAllNowBtn = $('syncAllNowBtn');
  const syncPushBtn = $('syncPushBtn');
  const syncPullBtn = $('syncPullBtn');
  const cloudDestSelect = $('cloudDestSelect');
  const cloudProviderConfig = $('cloudProviderConfig');
  const cloudProviderStatus = $('cloudProviderStatus');
  const cloudOAuthFields = $('cloudOAuthFields');
  const cloudOAuthClientId = $('cloudOAuthClientId');
  const cloudOAuthClientSecret = $('cloudOAuthClientSecret');
  const cloudOAuthRedirectUri = $('cloudOAuthRedirectUri');
  const copyCloudRedirectBtn = $('copyCloudRedirectBtn');
  const cloudWebDavFields = $('cloudWebDavFields');
  const cloudWebDavUrl = $('cloudWebDavUrl');
  const cloudWebDavUser = $('cloudWebDavUser');
  const cloudWebDavPass = $('cloudWebDavPass');
  const cloudEncryptPinCheck = $('cloudEncryptPinCheck');
  const cloudConnectBtn = $('cloudConnectBtn');
  const cloudSwitchAccountBtn = $('cloudSwitchAccountBtn');
  const cloudDisconnectBtn = $('cloudDisconnectBtn');
  let cachedCloudPin = null;
  let cloudSyncInstance = null;
  const backupsCount = $('backupsCount');
  const autoBackupsList = $('autoBackupsList');
  const scanDuplicatesBtn = $('scanDuplicatesBtn');
  const duplicatesList = $('duplicatesList');

  // Security (PIN) & Integrity Elements
  const pinLockOverlay = $('pinLockOverlay');
  const pinUnlockInput = $('pinUnlockInput');
  const pinUnlockBtn = $('pinUnlockBtn');
  const pinUnlockError = $('pinUnlockError');
  const pinForgotBtn = $('pinForgotBtn');
  const pinStatusLabel = $('pinStatusLabel');
  const pinSetupInput = $('pinSetupInput');
  const savePinBtn = $('savePinBtn');
  const removePinBtn = $('removePinBtn');
  const runIntegrityCheckBtn = $('runIntegrityCheckBtn');
  const integrityReportBox = $('integrityReportBox');
  const copyLogsBtn = $('copyLogsBtn');
  const downloadLogsBtn = $('downloadLogsBtn');
  const clearLogsBtn = $('clearLogsBtn');
  const logsViewerPre = $('logsViewerPre');

  const toastEl = $('toast');
  const toastText = $('toastText');
  const toastUndoBtn = $('toastUndoBtn');
  let pendingUndoDelete = null;
  let deferredInstallPrompt = null;

  const applyModeIcon = (mode) => {
    if (!themeToggleBtn) return;
    const iconEl = themeToggleBtn.querySelector('.menu-ico');
    (iconEl || themeToggleBtn).innerHTML = heroIcon(mode === 'light' ? 'moon' : 'sun', 16);
  };

  const closeHeaderMenu = () => {
    if (!headerMenuDropdown || !headerMenuBtn) return;
    headerMenuDropdown.classList.add('hidden');
    headerMenuBtn.setAttribute('aria-expanded', 'false');
  };

  if (headerMenuBtn && headerMenuDropdown) {
    headerMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = headerMenuDropdown.classList.contains('hidden');
      headerMenuDropdown.classList.toggle('hidden', !willOpen);
      headerMenuBtn.setAttribute('aria-expanded', String(willOpen));
    });

    headerMenuDropdown.addEventListener('click', (e) => {
      if (e.target.closest('.header-menu-item')) {
        closeHeaderMenu();
      }
    });

    document.addEventListener('click', (e) => {
      if (!headerMenuDropdown.classList.contains('hidden') && !e.target.closest('.header-menu-wrap')) {
        closeHeaderMenu();
      }
    });
  }

  const initTheme = async () => {
    if (globalThis.AppPreferences) {
      const palette = await globalThis.AppPreferences.getPalette();
      const mode = await globalThis.AppPreferences.getMode();
      globalThis.AppPreferences.applyToDom(palette, mode);
      applyModeIcon(mode);
      appIcons = await globalThis.AppPreferences.getIcons();
      syncPrefs = await globalThis.AppPreferences.getSyncPrefs();
    }
  };

  const pushAppearanceIfEnabled = () => {
    if (!globalThis.AppPreferences || !window.SupabaseSync?.pushAppearance) return;
    syncCloudAction(async () => {
      const snap = await globalThis.AppPreferences.getAppearanceSnapshot();
      await window.SupabaseSync.pushAppearance(snap);
    }, 'pwa:pushAppearance', 'appearance');
  };

  if (themeToggleBtn) {
    themeToggleBtn.addEventListener('click', async () => {
      const currentMode = document.documentElement.getAttribute('data-mode') === 'light' ? 'light' : 'dark';
      const nextMode = currentMode === 'light' ? 'dark' : 'light';
      if (globalThis.AppPreferences) {
        await globalThis.AppPreferences.setMode(nextMode);
      } else {
        document.documentElement.setAttribute('data-mode', nextMode);
      }
      applyModeIcon(nextMode);
      pushAppearanceIfEnabled();
    });
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    if (installPwaBtn) installPwaBtn.classList.remove('hidden');
  });

  if (installPwaBtn) {
    installPwaBtn.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      installPwaBtn.classList.add('hidden');
    });
  }

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    if (installPwaBtn) installPwaBtn.classList.add('hidden');
    showToast('App instalado com sucesso!');
  });

  const showToast = (msg, undoCallback = null) => {
    toastText.textContent = msg;
    if (undoCallback) {
      toastUndoBtn.classList.remove('hidden');
      toastUndoBtn.onclick = () => {
        clearTimeout(toastTimer);
        toastEl.classList.add('hidden');
        undoCallback();
      };
    } else {
      toastUndoBtn.classList.add('hidden');
      toastUndoBtn.onclick = null;
    }
    toastEl.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.add('hidden');
      toastUndoBtn.classList.add('hidden');
      toastUndoBtn.onclick = null;
    }, undoCallback ? 4500 : 2400);
  };

  const normalizeText = (str) =>
    (str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();

  const normalizeSearch = (str) => {
    if (globalThis.ReadingExtras?.normalizeSearchText) {
      return globalThis.ReadingExtras.normalizeSearchText(str);
    }
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  };

  const ALLOWED_ALT_TITLE_SOURCES = new Set([
    'site',
    'anilist',
    'mangadex',
    'jikan',
    'mangaupdates',
    'kitsu',
    'metron',
    'manual'
  ]);

  const normalizeAltTitlesList = (list, fallbackSource = 'manual') => {
    if (globalThis.ReadingExtras?.normalizeAltTitles) {
      return globalThis.ReadingExtras.normalizeAltTitles(list, fallbackSource);
    }
    if (!Array.isArray(list)) return [];
    const safeFallback = ALLOWED_ALT_TITLE_SOURCES.has(fallbackSource) ? fallbackSource : 'manual';
    const seen = new Map();
    const result = [];
    for (const item of list) {
      if (!item) continue;
      const title = String(typeof item === 'string' ? item : item.title || '').trim();
      if (!title) continue;
      const rawSource = typeof item === 'object' ? String(item.source || '').trim().toLowerCase() : '';
      const source = ALLOWED_ALT_TITLE_SOURCES.has(rawSource) ? rawSource : safeFallback;
      const lang = typeof item === 'object' && item.lang != null ? String(item.lang).trim() : '';
      const key = title.toLowerCase();
      if (!seen.has(key)) {
        seen.set(key, result.length);
        result.push(lang ? { title, source, lang } : { title, source });
      } else if (lang) {
        const existing = result[seen.get(key)];
        if (existing && !existing.lang) existing.lang = lang;
      }
    }
    return result;
  };

  const mergeAltTitlesList = (...lists) => {
    if (globalThis.ReadingExtras?.mergeAltTitles) {
      return globalThis.ReadingExtras.mergeAltTitles(...lists);
    }
    const combined = [];
    for (const list of lists) {
      if (Array.isArray(list)) combined.push(...list);
    }
    return normalizeAltTitlesList(combined);
  };

  const normalizeRelationsList = (raw) => {
    if (globalThis.ReadingExtras?.normalizeRelations) {
      return globalThis.ReadingExtras.normalizeRelations(raw);
    }
    if (!Array.isArray(raw)) return [];
    const seen = new Map();
    for (const entry of raw) {
      if (!entry || typeof entry !== 'object') continue;
      const rt = String(entry.relation_type || entry.relationType || entry.type || '').trim().toLowerCase();
      if (rt !== 'sequel' && rt !== 'prequel') continue;
      const title = String(entry.title || '').trim();
      if (!title) continue;
      const key = `${rt}|${normalizeText(title) || title.toLowerCase()}`;
      if (!seen.has(key)) {
        const clean = { relation_type: rt, title };
        if (entry.source) clean.source = String(entry.source).trim().toLowerCase();
        if (entry.external_id) clean.external_id = String(entry.external_id).trim();
        if (entry.url) clean.url = String(entry.url).trim();
        seen.set(key, clean);
      }
    }
    return Array.from(seen.values());
  };

  const mergeRelationsList = (...lists) => {
    if (globalThis.ReadingExtras?.mergeRelations) {
      return globalThis.ReadingExtras.mergeRelations(...lists);
    }
    const combined = [];
    for (const list of lists) {
      if (Array.isArray(list)) combined.push(...list);
    }
    return normalizeRelationsList(combined);
  };

  const enableHorizontalDragScroll = (el) => {
    if (!el) return;
    el.addEventListener(
      'wheel',
      (e) => {
        const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        if (delta !== 0) {
          e.preventDefault();
          el.scrollLeft += delta;
        }
      },
      { passive: false }
    );

    let isDragging = false;
    let dragStartX = 0;
    let dragStartScrollLeft = 0;
    let didDrag = false;

    const onMouseMove = (e) => {
      if (!isDragging) return;
      const dx = e.clientX - dragStartX;
      if (Math.abs(dx) > 4) didDrag = true;
      el.scrollLeft = dragStartScrollLeft - dx;
    };

    const onMouseUp = () => {
      if (!isDragging) return;
      isDragging = false;
      el.classList.remove('dragging');
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    el.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      isDragging = true;
      didDrag = false;
      dragStartX = e.clientX;
      dragStartScrollLeft = el.scrollLeft;
      el.classList.add('dragging');
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
    });

    el.addEventListener(
      'click',
      (e) => {
        if (didDrag) {
          e.preventDefault();
          e.stopPropagation();
          didDrag = false;
        }
      },
      true
    );
  };

  const generateId = () =>
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : 'id_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);

  const loadReadings = () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      readings = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(readings)) readings = [];
      readings = readings.map((r) =>
        r && typeof r === 'object'
          ? {
              ...r,
              altTitles: normalizeAltTitlesList(r.altTitles),
              relations: normalizeRelationsList(r.relations)
            }
          : r
      );
    } catch {
      readings = [];
    }
    totalCount.textContent = String(readings.length);
    if (navListCount) navListCount.textContent = String(readings.length);
  };

  const saveReadings = () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(readings));
    totalCount.textContent = String(readings.length);
    if (navListCount) navListCount.textContent = String(readings.length);
  };

  // Cover Cache & Strategy Helpers
  const COVER_STRATEGY_KEY = 'pwa_cover_strategy_v1';
  const IMAGE_CACHE_NAME = 'chaptrack-pwa-images-v1';
  const coverRetryNonces = new Map();

  const normalizeCoverUrl = (rawUrl) => {
    const trimmed = String(rawUrl || '').trim();
    return /^https?:\/\//i.test(trimmed) ? trimmed : '';
  };

  const buildWsrvCoverUrl = (rawUrl) =>
    `https://wsrv.nl/?url=${encodeURIComponent(rawUrl)}&output=webp`;

  const appendCacheBust = (url, nonce) => {
    if (!nonce) return url;
    return `${url}${url.includes('?') ? '&' : '?'}_r=${nonce}`;
  };

  const resolveCoverSrc = (rawUrl, strategy = 'direct', nonce = 0) => {
    const base = strategy === 'wsrv' ? buildWsrvCoverUrl(rawUrl) : rawUrl;
    return appendCacheBust(base, nonce);
  };

  const readCoverStrategyMap = () => {
    try {
      const raw = localStorage.getItem(COVER_STRATEGY_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  };

  const getCoverStrategy = (rawUrl) => {
    const clean = normalizeCoverUrl(rawUrl);
    if (!clean) return null;
    const map = readCoverStrategyMap();
    const val = map[clean];
    return val === 'direct' || val === 'wsrv' ? val : null;
  };

  const setCoverStrategy = (rawUrl, strategy) => {
    const clean = normalizeCoverUrl(rawUrl);
    if (!clean || (strategy !== 'direct' && strategy !== 'wsrv')) return;
    const map = readCoverStrategyMap();
    if (map[clean] === strategy) return;
    map[clean] = strategy;
    try {
      localStorage.setItem(COVER_STRATEGY_KEY, JSON.stringify(map));
    } catch {}
  };

  const invalidatePwaCoverCache = async (rawUrl) => {
    const clean = normalizeCoverUrl(rawUrl);
    if (!clean) return;
    const map = readCoverStrategyMap();
    if (clean in map) {
      delete map[clean];
      try {
        localStorage.setItem(COVER_STRATEGY_KEY, JSON.stringify(map));
      } catch {}
    }
    if ('caches' in window) {
      try {
        const cache = await caches.open(IMAGE_CACHE_NAME);
        await Promise.all([
          cache.delete(clean),
          cache.delete(buildWsrvCoverUrl(clean))
        ]);
      } catch {}
    }
  };

  const updateEditCoverPreview = (rawUrl, { bust = false } = {}) => {
    if (!editCoverPreview) return;
    const clean = normalizeCoverUrl(rawUrl);
    if (!clean) {
      editCoverPreview.classList.add('hidden');
      editCoverPreview.removeAttribute('src');
      if (editCoverPlaceholder) editCoverPlaceholder.classList.remove('hidden');
      return;
    }
    const nonce = bust ? Date.now() : 0;
    let activeStrategy = getCoverStrategy(clean) || 'direct';
    editCoverPreview.classList.remove('hidden');
    if (editCoverPlaceholder) editCoverPlaceholder.classList.add('hidden');
    editCoverPreview.onload = () => {
      setCoverStrategy(clean, activeStrategy);
      if (editCoverPlaceholder) editCoverPlaceholder.classList.add('hidden');
    };
    editCoverPreview.onerror = () => {
      if (activeStrategy === 'direct') {
        activeStrategy = 'wsrv';
        editCoverPreview.src = resolveCoverSrc(clean, 'wsrv', nonce);
        return;
      }
      editCoverPreview.classList.add('hidden');
      if (editCoverPlaceholder) editCoverPlaceholder.classList.remove('hidden');
    };
    editCoverPreview.src = resolveCoverSrc(clean, activeStrategy, nonce);
  };

  // Cloud File-Sync Facade Helpers
  const getCloudSync = () => {
    if (cloudSyncInstance) return cloudSyncInstance;
    if (window.ChapTrackCloud?.createCloudSync) {
      cloudSyncInstance = window.ChapTrackCloud.createCloudSync({
        getPin: () => cachedCloudPin
      });
      return cloudSyncInstance;
    }
    return window.ChapTrackCloud?.CloudSync || null;
  };

  const getActiveCloudDestination = async () => {
    const cs = getCloudSync();
    if (!cs) return 'supabase';
    try {
      const cfg = await cs.getConfig();
      return cfg?.destination || 'supabase';
    } catch {
      return 'supabase';
    }
  };

  const obtainCloudPin = async (allowPrompt = true) => {
    if (cachedCloudPin) return cachedCloudPin;
    if (!allowPrompt) return null;
    const entered = window.prompt(
      'Digite seu PIN (4 a 6 dígitos) para criptografar/descriptografar o arquivo na nuvem:'
    );
    if (entered === null) return null;
    const clean = String(entered).trim();
    if (!clean) return null;
    if (globalThis.SecuritySync) {
      const pinCfg = await globalThis.SecuritySync.getPinConfig();
      if (pinCfg.enabled) {
        const ok = await globalThis.SecuritySync.verifyPin(clean);
        if (!ok) {
          showToast('PIN incorreto.');
          return null;
        }
      }
    }
    cachedCloudPin = clean;
    return clean;
  };

  const collectLocalCloudData = async () => {
    const searchEngines = globalThis.SearchEngines
      ? await globalThis.SearchEngines.getEngines()
      : [];
    const appearance = globalThis.AppPreferences
      ? await globalThis.AppPreferences.getAppearanceSnapshot()
      : null;
    const rules = getRulesSnapshot();
    return {
      readings,
      searchEngines,
      appearance,
      rules,
      notifications
    };
  };

  const applyMergedCloudData = async (merged) => {
    if (!merged || typeof merged !== 'object') return;
    if (syncPrefs.syncReadings && Array.isArray(merged.readings)) {
      readings = merged.readings.map((r) =>
        r && typeof r === 'object'
          ? {
              ...r,
              altTitles: normalizeAltTitlesList(r.altTitles),
              relations: normalizeRelationsList(r.relations)
            }
          : r
      );
      saveReadings();
      renderList();
    }
    if (syncPrefs.syncSearchEngines && globalThis.SearchEngines && Array.isArray(merged.searchEngines)) {
      await globalThis.SearchEngines.saveEngines(merged.searchEngines);
      await renderEngines();
    }
    if (syncPrefs.syncAppearance && globalThis.AppPreferences && merged.appearance) {
      await globalThis.AppPreferences.applyAppearanceSnapshot(merged.appearance);
      applyModeIcon(merged.appearance.mode);
      appIcons = await globalThis.AppPreferences.getIcons();
      renderList();
      renderEngines();
      if ($('tab-settings')?.classList.contains('active')) {
        renderThemesGrid();
      }
    }
    if (syncPrefs.syncRules && merged.rules) {
      applyRulesSnapshot(merged.rules);
      renderSearchHistory();
      await refreshAutoDomainsUI();
      await refreshSiteRulesUI();
    }
    if (Array.isArray(merged.notifications)) {
      notifications = merged.notifications;
      saveNotifications();
      if (notificationsModal && !notificationsModal.classList.contains('hidden')) {
        renderNotificationsModal();
      }
    }
  };

  const executeFileCloudSync = async (mode = 'sync', silent = false) => {
    const cs = getCloudSync();
    if (!cs) {
      if (!silent) showToast('Módulo de sincronização em nuvem indisponível.');
      return { synced: false };
    }
    const cfg = await cs.getConfig();
    const label = cs.PROVIDER_LABELS?.[cfg.destination] || cfg.destination;
    const connected = await cs.isConnected(cfg.destination);
    if (!connected) {
      await updateSyncUI();
      if (!silent) {
        showToast(`Conecte sua conta ${label} em Configurações → Sincronização.`);
      }
      return { synced: false, reason: 'not_connected' };
    }

    let pin = cachedCloudPin;
    if (cfg.encryptWithPin && !pin) {
      pin = await obtainCloudPin(!silent);
      if (!pin) {
        if (!silent) showToast('PIN obrigatório para sincronizar com criptografia.');
        return { synced: false, reason: 'pin_cancelled' };
      }
    }

    await updateSyncUI('syncing');
    try {
      const localData = await collectLocalCloudData();
      let res;
      try {
        res = await cs.runSync({ localData, mode, pin });
      } catch (err) {
        if ((err?.code === 'PIN_REQUIRED' || err?.code === 'INVALID_PIN') && !silent) {
          cachedCloudPin = null;
          if (err.code === 'INVALID_PIN') {
            showToast('PIN incorreto para o arquivo na nuvem. Tente novamente.');
          }
          const retryPin = await obtainCloudPin(true);
          if (!retryPin) throw err;
          res = await cs.runSync({ localData, mode, pin: retryPin });
        } else {
          throw err;
        }
      }

      if (res?.synced && res.merged && (mode !== 'push' || res.localChanged)) {
        await applyMergedCloudData(res.merged);
      }

      if (res?.synced && !silent) {
        if (mode === 'push') {
          showToast(`Enviado para ${label} (${readings.length} leituras)!`);
        } else if (mode === 'pull') {
          showToast(`Recebido de ${label} (${readings.length} leituras)!`);
        } else {
          showToast(`Sincronizado com ${label}!`);
        }
      }
      return res || { synced: false };
    } catch (err) {
      if (globalThis.AppLogger) {
        await globalThis.AppLogger.logError(`cloud:${mode}`, err);
      }
      if (!silent) {
        const msg = err?.message || `Erro ao sincronizar com ${label}.`;
        showToast(msg);
        addSystemNotification({
          type: 'error',
          title: `Erro de sincronização (${label})`,
          message: msg
        });
      }
      return { synced: false, error: err };
    } finally {
      await updateSyncUI();
    }
  };

  // Sync UI
  const updateSyncUI = async (stateOverride = null) => {
    if (stateOverride === 'syncing') {
      syncDot.className = 'sync-dot syncing';
      syncStatusText.textContent = 'Sincronizando...';
      return;
    }

    const dest = await getActiveCloudDestination();
    if (dest !== 'supabase') {
      const cs = getCloudSync();
      const label = cs?.PROVIDER_LABELS?.[dest] || dest;
      const connected = cs ? await cs.isConnected(dest) : false;
      if (connected) {
        const account = cs?.getAccountLabel ? await cs.getAccountLabel(dest) : '';
        syncDot.className = 'sync-dot online';
        syncStatusText.textContent = account ? `${label} • ${account}` : `${label} conectado`;
        googleLoginBtn.classList.add('hidden');
        syncNowBtn.classList.remove('hidden');
        logoutBtn.classList.remove('hidden');
      } else {
        syncDot.className = 'sync-dot offline';
        syncStatusText.textContent = `${label} (desconectado)`;
        googleLoginBtn.classList.remove('hidden');
        syncNowBtn.classList.add('hidden');
        logoutBtn.classList.add('hidden');
      }
      return;
    }

    const cfg = await window.SupabaseSync.getConfig();
    const session = await window.SupabaseSync.getSession();

    if (session && session.user) {
      syncDot.className = 'sync-dot online';
      syncStatusText.textContent = session.user.email || 'Conectado';
      googleLoginBtn.classList.add('hidden');
      syncNowBtn.classList.remove('hidden');
      logoutBtn.classList.remove('hidden');
    } else {
      syncDot.className = 'sync-dot offline';
      syncStatusText.textContent = cfg.isConfigured ? 'Desconectado' : 'Modo local (configure ⚙)';
      googleLoginBtn.classList.remove('hidden');
      syncNowBtn.classList.add('hidden');
      logoutBtn.classList.add('hidden');
    }
  };

  const runCloudSync = async (silent = false) => {
    const dest = await getActiveCloudDestination();
    if (dest !== 'supabase') {
      await executeFileCloudSync('sync', silent);
      return;
    }
    try {
      const ctx = await window.SupabaseSync.ensureValidSession();
      if (!ctx) {
        await updateSyncUI();
        return;
      }
      await updateSyncUI('syncing');
      let anySynced = false;
      if (syncPrefs.syncReadings) {
        const result = await window.SupabaseSync.syncReadings(readings);
        if (result.synced) {
          readings = result.readings.map((r) =>
            r && typeof r === 'object'
              ? {
                  ...r,
                  altTitles: normalizeAltTitlesList(r.altTitles),
                  relations: normalizeRelationsList(r.relations)
                }
              : r
          );
          saveReadings();
          renderList();
          anySynced = true;
        }
      }
      if (syncPrefs.syncSearchEngines && globalThis.SearchEngines && window.SupabaseSync.syncSearchEngines) {
        const localEngines = await globalThis.SearchEngines.getEngines();
        const engRes = await window.SupabaseSync.syncSearchEngines(localEngines);
        if (engRes.synced) {
          await globalThis.SearchEngines.saveEngines(engRes.engines);
          await renderEngines();
          anySynced = true;
        }
      }
      if (syncPrefs.syncAppearance && globalThis.AppPreferences && window.SupabaseSync.syncAppearance) {
        const localSnap = await globalThis.AppPreferences.getAppearanceSnapshot();
        const appRes = await window.SupabaseSync.syncAppearance(localSnap);
        if (appRes.synced && appRes.appearance) {
          await globalThis.AppPreferences.applyAppearanceSnapshot(appRes.appearance);
          applyModeIcon(appRes.appearance.mode);
          appIcons = await globalThis.AppPreferences.getIcons();
          renderList();
          renderEngines();
          if ($('tab-settings').classList.contains('active')) {
            renderThemesGrid();
          }
          anySynced = true;
        }
      }
      if (syncPrefs.syncRules && window.SupabaseSync.syncRulesMetadata) {
        const localRules = getRulesSnapshot();
        const rulesRes = await window.SupabaseSync.syncRulesMetadata(localRules);
        if (rulesRes.synced && rulesRes.rules) {
          if (rulesRes.source === 'remote') {
            applyRulesSnapshot(rulesRes.rules);
            renderSearchHistory();
            await refreshAutoDomainsUI();
            await refreshSiteRulesUI();
          } else if (rulesRes.source === 'local' && rulesRes.rules.updatedAt) {
            localStorage.setItem('rules_updated_at', String(rulesRes.rules.updatedAt));
          }
          anySynced = true;
        }
      }
      if (typeof window.SupabaseSync.syncNotifications === 'function') {
        const notifRes = await window.SupabaseSync.syncNotifications(notifications);
        if (notifRes?.synced && Array.isArray(notifRes.notifications)) {
          notifications = notifRes.notifications;
          saveNotifications();
          if (notificationsModal && !notificationsModal.classList.contains('hidden')) {
            renderNotificationsModal();
          }
          anySynced = true;
        }
      }
      if (anySynced && !silent) showToast('Sincronizado com a nuvem!');
    } catch (err) {
      if (!silent) {
        const msg = err.message || 'Erro ao sincronizar.';
        showToast(msg);
        addSystemNotification({
          type: 'error',
          title: 'Erro de sincronização',
          message: msg
        });
      }
    } finally {
      await updateSyncUI();
    }
  };

  const refreshOfflineQueueBadge = async () => {
    if (!offlineQueueBtn || !globalThis.SecuritySync) return;
    const queue = await globalThis.SecuritySync.getQueue();
    if (queue.length > 0) {
      offlineQueueBtn.innerHTML = `${heroIcon('refresh', 14)} ${queue.length} pendentes`;
      offlineQueueBtn.classList.remove('hidden');
    } else {
      offlineQueueBtn.innerHTML = `${heroIcon('refresh', 14)} 0`;
      offlineQueueBtn.classList.add('hidden');
    }
  };

  const flushOfflineQueue = async () => {
    if (!globalThis.SecuritySync || !window.SupabaseSync) return;
    const queue = await globalThis.SecuritySync.getQueue();
    if (!queue.length) {
      await refreshOfflineQueueBadge();
      return;
    }
    const ctx = await window.SupabaseSync.ensureValidSession();
    if (!ctx) return;
    const res = await globalThis.SecuritySync.flushQueue(window.SupabaseSync);
    await refreshOfflineQueueBadge();
    if (res.processed > 0) {
      showToast(`Fila offline sincronizada (${res.processed} alteração(ões)).`);
      addSystemNotification({
        type: 'sync',
        title: 'Fila offline sincronizada',
        message: `${res.processed} alteração(ões) pendente(s) enviada(s) para a nuvem.`
      });
    }
  };

  if (offlineQueueBtn) {
    offlineQueueBtn.addEventListener('click', async () => {
      if (!navigator.onLine) {
        showToast('Você está offline. Conecte-se para sincronizar.');
        return;
      }
      await flushOfflineQueue();
    });
  }

  window.addEventListener('online', async () => {
    const dest = await getActiveCloudDestination();
    if (dest !== 'supabase') {
      const cs = getCloudSync();
      if (cs && (await cs.isConnected(dest))) {
        const cfg = await cs.getConfig();
        if (!cfg.encryptWithPin || cachedCloudPin) {
          await executeFileCloudSync('sync', true);
        }
      }
      return;
    }
    flushOfflineQueue();
  });

  const enqueueOfflineOps = async (queueOp) => {
    if (!queueOp || !globalThis.SecuritySync) return;
    const ops = Array.isArray(queueOp) ? queueOp : [queueOp];
    for (const op of ops) {
      if (op) await globalThis.SecuritySync.enqueueSyncOp(op);
    }
    await refreshOfflineQueueBadge();
  };

  const syncCloudAction = async (fn, source, category = 'readings', queueOp = null) => {
    if (!syncPrefs.autoSyncOnChange) return;
    if (category === 'readings' && !syncPrefs.syncReadings) return;
    if (category === 'engines' && !syncPrefs.syncSearchEngines) return;
    if (category === 'appearance' && !syncPrefs.syncAppearance) return;
    if (category === 'rules' && !syncPrefs.syncRules) return;

    const dest = await getActiveCloudDestination();
    if (dest !== 'supabase') {
      const cs = getCloudSync();
      if (!cs) return;
      if (!(await cs.isConnected(dest))) return;
      const cfg = await cs.getConfig();
      if (cfg.encryptWithPin && !cachedCloudPin) return;
      cs.scheduleAutoSync(
        collectLocalCloudData,
        (err) => {
          if (err) {
            if (globalThis.AppLogger) globalThis.AppLogger.logError(source, err);
            const errMsg = err.message || 'Erro ao sincronizar alteração na nuvem.';
            showToast(errMsg);
            addSystemNotification({
              type: 'error',
              title: 'Erro ao sincronizar alteração',
              message: errMsg
            });
          }
          updateSyncUI();
        },
        2000
      );
      return;
    }

    try {
      const session = await window.SupabaseSync.getSession();
      if (!session || !session.user) return;
      if (queueOp && globalThis.SecuritySync && !navigator.onLine) {
        await enqueueOfflineOps(queueOp);
        showToast('Sem conexão — alteração salva na fila offline.');
        return;
      }
      await updateSyncUI('syncing');
      await fn();
    } catch (err) {
      if (
        queueOp &&
        globalThis.SecuritySync &&
        (globalThis.SecuritySync.isNetworkError(err) || !navigator.onLine)
      ) {
        await enqueueOfflineOps(queueOp);
        showToast('Sem conexão — alteração salva na fila offline.');
        return;
      }
      if (globalThis.AppLogger) {
        globalThis.AppLogger.logError(source, err);
      }
      const errMsg = err.message || 'Erro ao sincronizar alteração.';
      showToast(errMsg);
      addSystemNotification({
        type: 'error',
        title: 'Erro ao sincronizar alteração',
        message: errMsg
      });
    } finally {
      await updateSyncUI();
    }
  };

  const setRatingPicker = (val) => {
    currentEditRating = Math.max(0, Math.min(10, Number(val) || 0));
    if (!ratingPicker) return;
    ratingPicker.querySelectorAll('.star-btn').forEach((btn) => {
      const starVal = Number(btn.dataset.value);
      btn.classList.toggle('active', starVal <= currentEditRating);
    });
  };

  if (ratingPicker) {
    ratingPicker.querySelectorAll('.star-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = Number(btn.dataset.value);
        setRatingPicker(val === currentEditRating ? 0 : val);
      });
    });
  }

  const renderAltUrlRow = (label = '', url = '') => {
    if (!altUrlsList) return;
    const row = document.createElement('div');
    row.className = 'alt-url-row';

    const labelInp = document.createElement('input');
    labelInp.type = 'text';
    labelInp.className = 'alt-url-label';
    labelInp.placeholder = 'Site (ex: MangaDex)';
    labelInp.value = label || '';

    const urlInp = document.createElement('input');
    urlInp.type = 'url';
    urlInp.className = 'alt-url-href';
    urlInp.placeholder = 'https://...';
    urlInp.value = url || '';

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'small-icon-btn alt-url-remove';
    removeBtn.innerHTML = heroIcon('close', 14);
    removeBtn.title = 'Remover fonte';
    removeBtn.setAttribute('aria-label', 'Remover fonte');
    removeBtn.addEventListener('click', () => row.remove());

    row.append(labelInp, urlInp, removeBtn);
    altUrlsList.appendChild(row);
  };

  const getAltUrlsFromForm = () => {
    if (!altUrlsList) return [];
    const rows = altUrlsList.querySelectorAll('.alt-url-row');
    const result = [];
    rows.forEach((row) => {
      const label = row.querySelector('.alt-url-label')?.value.trim() || '';
      const url = row.querySelector('.alt-url-href')?.value.trim() || '';
      if (!url) return;
      let resolvedLabel = label;
      if (!resolvedLabel) {
        try {
          resolvedLabel = new URL(url).hostname.replace(/^www\./i, '');
        } catch {
          resolvedLabel = 'Alternativo';
        }
      }
      result.push({ label: resolvedLabel, url });
    });
    return result;
  };

  if (addAltUrlBtn) {
    addAltUrlBtn.addEventListener('click', () => renderAltUrlRow('', ''));
  }

  const isTitleComboboxOpen = () =>
    Boolean(titleComboboxDropdown && !titleComboboxDropdown.classList.contains('hidden'));

  const openTitleCombobox = () => {
    if (!titleComboboxDropdown) return;
    titleComboboxDropdown.classList.remove('hidden');
    if (titleCombobox) titleCombobox.classList.add('open');
    if (titleInput) titleInput.setAttribute('aria-expanded', 'true');
    if (titleComboboxToggleBtn) titleComboboxToggleBtn.setAttribute('aria-expanded', 'true');
    renderEditAltTitles();
  };

  const closeTitleCombobox = () => {
    if (!titleComboboxDropdown) return;
    titleComboboxDropdown.classList.add('hidden');
    if (titleCombobox) titleCombobox.classList.remove('open');
    if (titleInput) titleInput.setAttribute('aria-expanded', 'false');
    if (titleComboboxToggleBtn) titleComboboxToggleBtn.setAttribute('aria-expanded', 'false');
    if (titleComboboxAddRow) titleComboboxAddRow.classList.add('hidden');
    if (titleComboboxAddTrigger) titleComboboxAddTrigger.classList.remove('hidden');
  };

  const renderEditAltTitles = () => {
    if (!editAltTitlesList) return;
    editAltTitlesList.innerHTML = '';

    const activePrimary = String(titleInput?.value || '').trim();
    const activePrimaryKey = activePrimary.toLowerCase();
    const typedNorm = normalizeSearch(activePrimary);
    const committedNorm = normalizeSearch(committedPrimaryTitle);
    const shouldFilter = Boolean(typedNorm && typedNorm !== committedNorm);

    const available = currentEditAltTitles.filter((entry) => {
      const key = String(entry?.title || '').trim().toLowerCase();
      if (!key || key === activePrimaryKey) return false;
      if (!shouldFilter) return true;
      return normalizeSearch(entry.title).includes(typedNorm);
    });

    if (!available.length) {
      const empty = document.createElement('span');
      empty.className = 'alt-titles-empty';
      empty.textContent = shouldFilter
        ? 'Nenhum título alternativo correspondente.'
        : 'Nenhum título alternativo cadastrado.';
      editAltTitlesList.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    for (const entry of available) {
      const row = document.createElement('div');
      row.className = 'title-combobox-item';
      row.setAttribute('role', 'option');
      row.tabIndex = 0;
      row.title = `Selecionar "${entry.title}" como título principal`;

      const main = document.createElement('div');
      main.className = 'title-combobox-item-main';

      const textSpan = document.createElement('span');
      textSpan.className = 'alt-title-text';
      textSpan.textContent = entry.title;
      main.appendChild(textSpan);

      if (entry.source) {
        const srcBadge = document.createElement('span');
        srcBadge.className = 'alt-title-source';
        srcBadge.textContent = entry.source;
        main.appendChild(srcBadge);
      }

      if (entry.lang) {
        const langBadge = document.createElement('span');
        langBadge.className = 'alt-title-lang';
        langBadge.textContent = entry.lang;
        main.appendChild(langBadge);
      }

      const promoteThisAlt = () => {
        const oldPrimary = (committedPrimaryTitle || '').trim() || activePrimary;
        const promotedKey = String(entry.title || '').trim().toLowerCase();
        currentEditAltTitles = currentEditAltTitles.filter(
          (t) => String(t.title || '').trim().toLowerCase() !== promotedKey
        );
        if (oldPrimary && oldPrimary.toLowerCase() !== promotedKey) {
          currentEditAltTitles = mergeAltTitlesList(currentEditAltTitles, [
            { title: oldPrimary, source: 'site' }
          ]);
        }
        titleInput.value = entry.title;
        committedPrimaryTitle = entry.title.trim();
        closeTitleCombobox();
        renderEditAltTitles();
      };

      row.addEventListener('click', promoteThisAlt);
      row.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          promoteThisAlt();
        }
      });

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'alt-title-remove-btn';
      removeBtn.textContent = '×';
      removeBtn.title = 'Remover título alternativo';
      removeBtn.setAttribute('aria-label', `Remover ${entry.title}`);
      removeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const key = String(entry.title || '').trim().toLowerCase();
        currentEditAltTitles = currentEditAltTitles.filter(
          (t) => String(t.title || '').trim().toLowerCase() !== key
        );
        renderEditAltTitles();
      });

      row.append(main, removeBtn);
      frag.appendChild(row);
    }
    editAltTitlesList.appendChild(frag);
  };

  const addEditAltTitle = () => {
    if (!editAltTitleInput) return;
    const raw = editAltTitleInput.value.trim();
    if (!raw) return;
    const activeKey = String(titleInput?.value || '').trim().toLowerCase();
    if (raw.toLowerCase() === activeKey) {
      editAltTitleInput.value = '';
      return;
    }
    currentEditAltTitles = mergeAltTitlesList(currentEditAltTitles, [{ title: raw, source: 'manual' }]);
    editAltTitleInput.value = '';
    renderEditAltTitles();
    editAltTitleInput.focus();
  };

  if (titleComboboxToggleBtn) {
    titleComboboxToggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (isTitleComboboxOpen()) closeTitleCombobox();
      else openTitleCombobox();
    });
  }

  if (titleInput) {
    titleInput.addEventListener('input', () => {
      if (!isTitleComboboxOpen()) {
        openTitleCombobox();
      } else {
        renderEditAltTitles();
      }
    });
    titleInput.addEventListener('change', () => {
      committedPrimaryTitle = titleInput.value.trim();
    });
  }

  if (titleComboboxAddTrigger && titleComboboxAddRow) {
    titleComboboxAddTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      titleComboboxAddTrigger.classList.add('hidden');
      titleComboboxAddRow.classList.remove('hidden');
      if (editAltTitleInput) editAltTitleInput.focus();
    });
  }

  if (addEditAltTitleBtn) {
    addEditAltTitleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      addEditAltTitle();
    });
  }
  if (editAltTitleInput) {
    editAltTitleInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addEditAltTitle();
      }
    });
  }

  document.addEventListener('click', (e) => {
    if (isTitleComboboxOpen() && titleCombobox && !titleCombobox.contains(e.target)) {
      closeTitleCombobox();
    }
  });

  const renderEditRelations = () => {
    if (!editRelationsList) return;
    editRelationsList.innerHTML = '';
    if (!currentEditRelations.length) {
      const empty = document.createElement('span');
      empty.className = 'alt-titles-empty';
      empty.textContent = 'Nenhuma sequência ou prequel cadastrada.';
      editRelationsList.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    currentEditRelations.forEach((rel, index) => {
      const row = document.createElement('div');
      row.className = 'edit-relation-item';

      const main = document.createElement('div');
      main.className = 'edit-relation-main';

      const badge = document.createElement('span');
      badge.className = `edit-relation-badge ${rel.relation_type === 'prequel' ? 'prequel' : 'sequel'}`;
      badge.textContent = rel.relation_type === 'prequel' ? '⏮ Prequel' : '⏭ Sequência';
      main.appendChild(badge);

      const titleEl = document.createElement('span');
      titleEl.className = 'edit-relation-title';
      titleEl.textContent = rel.title;
      titleEl.title = rel.title;
      main.appendChild(titleEl);

      if (rel.url) {
        const urlEl = document.createElement('span');
        urlEl.className = 'edit-relation-url';
        urlEl.textContent = rel.url;
        urlEl.title = rel.url;
        main.appendChild(urlEl);
      }

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'alt-title-remove-btn';
      removeBtn.textContent = '×';
      removeBtn.title = 'Remover relação';
      removeBtn.setAttribute('aria-label', `Remover ${rel.title}`);
      removeBtn.addEventListener('click', () => {
        currentEditRelations = currentEditRelations.filter((_, idx) => idx !== index);
        renderEditRelations();
      });

      row.append(main, removeBtn);
      frag.appendChild(row);
    });
    editRelationsList.appendChild(frag);
  };

  const addEditRelation = () => {
    if (!editRelationTitle) return;
    const title = editRelationTitle.value.trim();
    if (!title) {
      showToast('Informe o título da sequência ou prequel.');
      editRelationTitle.focus();
      return;
    }
    const relationType = editRelationType?.value === 'prequel' ? 'prequel' : 'sequel';
    const rawUrl = editRelationUrl ? editRelationUrl.value.trim() : '';
    const cleanUrl = rawUrl && /^https?:\/\//i.test(rawUrl) ? rawUrl : '';
    if (rawUrl && !cleanUrl) {
      showToast('URL da relação deve começar com http:// ou https://');
      editRelationUrl.focus();
      return;
    }
    currentEditRelations = mergeRelationsList(currentEditRelations, [
      {
        relation_type: relationType,
        title,
        source: 'manual',
        ...(cleanUrl ? { url: cleanUrl } : {})
      }
    ]);
    editRelationTitle.value = '';
    if (editRelationUrl) editRelationUrl.value = '';
    renderEditRelations();
  };

  if (addEditRelationBtn) {
    addEditRelationBtn.addEventListener('click', addEditRelation);
  }
  [editRelationTitle, editRelationUrl].filter(Boolean).forEach((inp) => {
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addEditRelation();
      }
    });
  });

  const syncRelatedPair = (idA, idB) => {
    const itemA = readings.find((r) => r.id === idA);
    const itemB = readings.find((r) => r.id === idB);
    const queueOps = [];
    if (itemA) queueOps.push({ type: 'upsert', id: itemA.id, item: itemA });
    if (itemB) queueOps.push({ type: 'upsert', id: itemB.id, item: itemB });
    syncCloudAction(
      async () => {
        if (itemA) await window.SupabaseSync.upsertReading(itemA);
        if (itemB) await window.SupabaseSync.upsertReading(itemB);
      },
      'pwa:relatedSync',
      'readings',
      queueOps
    );
  };

  const renderRelatedModalSection = (currentId) => {
    if (!relatedSection || !relatedChipsList || !relatedSelect || !linkRelatedBtn) return;
    const currentItem = readings.find((r) => r.id === currentId);
    if (!currentId || !currentItem || !globalThis.ReadingExtras) {
      relatedSection.classList.add('hidden');
      return;
    }

    relatedSection.classList.remove('hidden');
    relatedChipsList.innerHTML = '';

    const linked = globalThis.ReadingExtras.getRelatedReadings(readings, currentItem);
    const linkedIds = new Set(linked.map((r) => r.id));

    for (const rel of linked) {
      const chip = document.createElement('span');
      chip.className = 'related-chip';
      const label = document.createElement('span');
      label.innerHTML = `${heroIcon('book', 13)} `;
      label.appendChild(document.createTextNode(rel.title));
      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'related-chip-remove';
      removeBtn.innerHTML = heroIcon('close', 12);
      removeBtn.title = `Desvincular ${rel.title}`;
      removeBtn.setAttribute('aria-label', `Desvincular ${rel.title}`);
      removeBtn.addEventListener('click', () => {
        readings = globalThis.ReadingExtras.unlinkRelatedReadings(readings, currentId, rel.id);
        saveReadings();
        renderList();
        renderRelatedModalSection(currentId);
        syncRelatedPair(currentId, rel.id);
        showToast(`"${rel.title}" desvinculada.`);
      });
      chip.append(label, removeBtn);
      relatedChipsList.appendChild(chip);
    }

    const candidates = readings
      .filter((r) => r.id && r.id !== currentId && !linkedIds.has(r.id))
      .sort((a, b) => (a.title || '').localeCompare(b.title || '', 'pt-BR'));

    relatedSelect.innerHTML = '';
    if (!candidates.length) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'Nenhuma outra obra disponível';
      relatedSelect.appendChild(opt);
      relatedSelect.disabled = true;
      linkRelatedBtn.disabled = true;
    } else {
      relatedSelect.disabled = false;
      linkRelatedBtn.disabled = false;
      const placeholder = document.createElement('option');
      placeholder.value = '';
      placeholder.textContent = 'Selecionar obra...';
      relatedSelect.appendChild(placeholder);
      for (const c of candidates) {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = c.title || 'Sem título';
        relatedSelect.appendChild(opt);
      }
    }
  };

  if (linkRelatedBtn) {
    linkRelatedBtn.addEventListener('click', () => {
      const currentId = entryIdInput.value.trim();
      const targetId = relatedSelect?.value || '';
      if (!currentId || !targetId || !globalThis.ReadingExtras) return;
      readings = globalThis.ReadingExtras.linkRelatedReadings(readings, currentId, targetId);
      saveReadings();
      renderList();
      renderRelatedModalSection(currentId);
      syncRelatedPair(currentId, targetId);
      showToast('Obra vinculada!');
    });
  }

  // Release Schedule Picker Helpers
  const setReleaseSchedulePicker = (raw) => {
    const parsed = globalThis.ReadingExtras?.parseReleaseSchedule
      ? globalThis.ReadingExtras.parseReleaseSchedule(raw)
      : { days: raw ? [String(raw)] : [], periodicity: '' };
    if (releaseDaysChips) {
      releaseDaysChips.querySelectorAll('.release-day-chip').forEach((btn) => {
        btn.classList.toggle('active', parsed.days.includes(btn.dataset.day));
      });
    }
    if (releasePeriodicityInput) {
      releasePeriodicityInput.value = parsed.periodicity || '';
    }
  };

  const getReleaseScheduleFromPicker = () => {
    const days = [];
    if (releaseDaysChips) {
      releaseDaysChips.querySelectorAll('.release-day-chip.active').forEach((btn) => {
        if (btn.dataset.day) days.push(btn.dataset.day);
      });
    }
    const periodicity = releasePeriodicityInput ? releasePeriodicityInput.value : '';
    if (globalThis.ReadingExtras?.serializeReleaseSchedule) {
      return globalThis.ReadingExtras.serializeReleaseSchedule(days, periodicity);
    }
    return days.join(',');
  };

  if (releaseDaysChips) {
    releaseDaysChips.querySelectorAll('.release-day-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        btn.classList.toggle('active');
      });
    });
  }

  const applyAutoHiatusIfNeeded = () => {
    if (!editSiteStatusInput) return;
    const val = editSiteStatusInput.value.trim().toLowerCase();
    if (val === 'hiatus' || val === 'hiato') {
      if (releasePeriodicityInput) releasePeriodicityInput.value = 'hiato';
      if (releaseDaysChips) {
        releaseDaysChips.querySelectorAll('.release-day-chip.active').forEach((btn) => {
          btn.classList.remove('active');
        });
      }
    }
  };

  if (editSiteStatusInput) {
    editSiteStatusInput.addEventListener('input', applyAutoHiatusIfNeeded);
    editSiteStatusInput.addEventListener('change', applyAutoHiatusIfNeeded);
  }

  // Edit Modal
  const openEditModal = (item = null) => {
    if (altUrlsList) altUrlsList.innerHTML = '';
    if (editAltTitleInput) editAltTitleInput.value = '';
    if (editRelationTitle) editRelationTitle.value = '';
    if (editRelationUrl) editRelationUrl.value = '';
    if (editRelationType) editRelationType.value = 'sequel';
    closeTitleCombobox();
    if (item) {
      editModalTitle.textContent = 'Editar Leitura';
      entryIdInput.value = item.id || '';
      titleInput.value = item.title || '';
      committedPrimaryTitle = String(item.title || '').trim();
      currentEditAltTitles = normalizeAltTitlesList(item.altTitles);
      currentEditRelations = normalizeRelationsList(item.relations);
      chapterInput.value = item.chapter || '';
      if (editLatestChapter) editLatestChapter.value = item?.latestChapter || '';
      typeInput.value = item.type || 'Mangá';
      urlInput.value = item.url || '';
      publisherInput.value = item.publisher || '';
      statusInput.value = item.status || 'Lendo';
      if (editSiteStatusInput) editSiteStatusInput.value = item.siteStatus || '';
      authorInput.value = item.author || '';
      genresInput.value = item.genres || '';
      if (tagsInput) tagsInput.value = item.tags || '';
      setReleaseSchedulePicker(item.releaseDay != null ? String(item.releaseDay) : '');
      if (Array.isArray(item.altUrls)) {
        for (const alt of item.altUrls) {
          if (alt?.url) renderAltUrlRow(alt.label || '', alt.url);
        }
      }
      coverUrlInput.value = item.coverUrl || '';
      updateEditCoverPreview(item.coverUrl || '');
      setRatingPicker(item.rating || 0);
      if (editSiteRatingInput) {
        editSiteRatingInput.value = Number(item.siteRating) > 0 ? String(item.siteRating) : '';
      }
      notesInput.value = item.notes || '';
      renderRelatedModalSection(item.id);
    } else {
      editModalTitle.textContent = 'Nova Leitura';
      readingForm.reset();
      entryIdInput.value = '';
      committedPrimaryTitle = '';
      currentEditAltTitles = [];
      currentEditRelations = [];
      if (editLatestChapter) editLatestChapter.value = '';
      typeInput.value = 'Mangá';
      statusInput.value = 'Lendo';
      if (editSiteStatusInput) editSiteStatusInput.value = '';
      setReleaseSchedulePicker('');
      coverUrlInput.value = '';
      updateEditCoverPreview('');
      setRatingPicker(0);
      if (editSiteRatingInput) editSiteRatingInput.value = '';
      if (relatedSection) relatedSection.classList.add('hidden');
    }
    renderEditAltTitles();
    renderEditRelations();
    editModal.classList.remove('hidden');
  };

  const closeEditModal = () => {
    closeTitleCombobox();
    committedPrimaryTitle = '';
    currentEditAltTitles = [];
    currentEditRelations = [];
    if (editAltTitleInput) editAltTitleInput.value = '';
    if (editAltTitlesList) editAltTitlesList.innerHTML = '';
    if (editRelationTitle) editRelationTitle.value = '';
    if (editRelationUrl) editRelationUrl.value = '';
    if (editRelationsList) editRelationsList.innerHTML = '';
    editModal.classList.add('hidden');
  };

  addNewBtn.addEventListener('click', () => openEditModal(null));
  closeEditModalBtn.addEventListener('click', closeEditModal);
  cancelEditBtn.addEventListener('click', closeEditModal);

  if (refreshAllCoversBtn) {
    refreshAllCoversBtn.addEventListener('click', async () => {
      closeHeaderMenu();
      const now = Date.now();
      const tasks = [];
      for (const item of readings) {
        if (item.coverUrl) {
          tasks.push(invalidatePwaCoverCache(item.coverUrl));
          coverRetryNonces.set(item.id, now);
        }
      }
      await Promise.all(tasks);
      renderList();
      showToast('Capas atualizadas!');
    });
  }

  if (refreshEditCoverBtn) {
    refreshEditCoverBtn.addEventListener('click', async () => {
      const url = normalizeCoverUrl(coverUrlInput.value);
      if (!url) {
        showToast('Nenhuma URL de capa informada.');
        return;
      }
      await invalidatePwaCoverCache(url);
      if (entryIdInput.value.trim()) {
        coverRetryNonces.set(entryIdInput.value.trim(), Date.now());
      }
      updateEditCoverPreview(url, { bust: true });
      showToast('Capa atualizada!');
    });
  }

  // Cover Recovery & Picker Modal
  let coverRecoveryTargetId = null;
  let coverRecoveryFormMode = false;
  let coverRecoverySearchTitle = '';

  const updateCoverRecoveryPreview = (rawUrl) => {
    if (!coverRecoveryPreview) return;
    const clean = normalizeCoverUrl(rawUrl);
    if (!clean) {
      coverRecoveryPreview.classList.add('hidden');
      coverRecoveryPreview.removeAttribute('src');
      if (coverRecoveryPreviewEmpty) coverRecoveryPreviewEmpty.classList.remove('hidden');
      return;
    }
    let strategy = getCoverStrategy(clean) || 'direct';
    coverRecoveryPreview.classList.remove('hidden');
    if (coverRecoveryPreviewEmpty) coverRecoveryPreviewEmpty.classList.add('hidden');
    coverRecoveryPreview.onload = () => {
      setCoverStrategy(clean, strategy);
      if (coverRecoveryPreviewEmpty) coverRecoveryPreviewEmpty.classList.add('hidden');
    };
    coverRecoveryPreview.onerror = () => {
      if (strategy === 'direct') {
        strategy = 'wsrv';
        coverRecoveryPreview.src = resolveCoverSrc(clean, 'wsrv', 0);
        return;
      }
      coverRecoveryPreview.classList.add('hidden');
      if (coverRecoveryPreviewEmpty) coverRecoveryPreviewEmpty.classList.remove('hidden');
    };
    coverRecoveryPreview.src = resolveCoverSrc(clean, strategy, 0);
  };

  const openCoverRecoveryModal = (item, { formMode = false } = {}) => {
    if (!coverRecoveryModal) return;
    coverRecoveryFormMode = Boolean(formMode);
    coverRecoveryTargetId = coverRecoveryFormMode ? null : (item?.id || null);
    coverRecoverySearchTitle = String(item?.title || '').trim();

    if (coverRecoveryModalTitle) {
      coverRecoveryModalTitle.textContent = coverRecoveryFormMode ? 'Editar Capa da Obra' : 'Recuperar Capa';
    }
    if (coverRecoveryTitle) {
      coverRecoveryTitle.textContent = coverRecoverySearchTitle || 'Obra sem título';
    }
    if (coverRecoveryRetryBtn) {
      coverRecoveryRetryBtn.classList.toggle('hidden', coverRecoveryFormMode);
    }
    if (coverRecoverySaveBtn) {
      coverRecoverySaveBtn.textContent = coverRecoveryFormMode ? 'Aplicar capa' : 'Salvar nova capa';
    }
    if (coverRecoveryResults) {
      coverRecoveryResults.innerHTML = '';
      coverRecoveryResults.classList.add('hidden');
    }
    if (coverRecoveryUrlInput) {
      coverRecoveryUrlInput.value = item?.coverUrl || '';
    }
    updateCoverRecoveryPreview(item?.coverUrl || '');
    coverRecoveryModal.classList.remove('hidden');
  };

  const closeCoverRecoveryModal = () => {
    coverRecoveryTargetId = null;
    coverRecoveryFormMode = false;
    coverRecoverySearchTitle = '';
    if (coverRecoveryResults) {
      coverRecoveryResults.innerHTML = '';
      coverRecoveryResults.classList.add('hidden');
    }
    if (coverRecoveryModal) coverRecoveryModal.classList.add('hidden');
  };

  if (pickEditCoverBtn) {
    pickEditCoverBtn.addEventListener('click', () => {
      openCoverRecoveryModal(
        {
          title: titleInput.value.trim(),
          coverUrl: coverUrlInput.value.trim()
        },
        { formMode: true }
      );
    });
  }

  if (coverRecoveryUrlInput) {
    coverRecoveryUrlInput.addEventListener('input', () => {
      updateCoverRecoveryPreview(coverRecoveryUrlInput.value);
    });
  }

  if (coverRecoveryApiBtn) {
    coverRecoveryApiBtn.addEventListener('click', async () => {
      const searchTitle = coverRecoverySearchTitle || coverRecoveryTitle?.textContent?.trim() || '';
      if (!searchTitle || searchTitle === 'Obra sem título') {
        showToast('Informe o nome da obra para buscar capas.');
        return;
      }
      if (!globalThis.ReadingExtras?.fetchCoversByTitle) return;
      const prevHtml = coverRecoveryApiBtn.innerHTML;
      coverRecoveryApiBtn.disabled = true;
      coverRecoveryApiBtn.innerHTML = `${heroIcon('clock', 14)} Buscando...`;
      try {
        const covers = await globalThis.ReadingExtras.fetchCoversByTitle(searchTitle);
        if (!coverRecoveryResults) return;
        coverRecoveryResults.innerHTML = '';
        if (!covers.length) {
          coverRecoveryResults.classList.remove('hidden');
          const empty = document.createElement('p');
          empty.className = 'search-hint';
          empty.textContent = 'Nenhuma capa alternativa encontrada.';
          coverRecoveryResults.appendChild(empty);
          return;
        }
        const frag = document.createDocumentFragment();
        const currentUrl = normalizeCoverUrl(coverRecoveryUrlInput?.value || '');
        for (const c of covers) {
          const optBtn = document.createElement('button');
          optBtn.type = 'button';
          optBtn.className = `cover-recovery-option${c.coverUrl === currentUrl ? ' active' : ''}`;
          optBtn.title = `${c.source}: ${c.title || searchTitle}`;

          const thumb = document.createElement('img');
          thumb.referrerPolicy = 'no-referrer';
          thumb.alt = c.source;
          let thumbStrategy = getCoverStrategy(c.coverUrl) || 'direct';
          thumb.src = resolveCoverSrc(c.coverUrl, thumbStrategy, 0);
          thumb.onerror = () => {
            if (thumbStrategy === 'direct') {
              thumbStrategy = 'wsrv';
              thumb.src = resolveCoverSrc(c.coverUrl, 'wsrv', 0);
            }
          };

          const badge = document.createElement('span');
          badge.className = 'cover-recovery-source';
          badge.textContent = c.source;

          optBtn.append(thumb, badge);
          optBtn.addEventListener('click', () => {
            if (coverRecoveryUrlInput) coverRecoveryUrlInput.value = c.coverUrl;
            coverRecoveryResults.querySelectorAll('.cover-recovery-option.active').forEach((el) => {
              el.classList.remove('active');
            });
            optBtn.classList.add('active');
            updateCoverRecoveryPreview(c.coverUrl);
          });
          frag.appendChild(optBtn);
        }
        coverRecoveryResults.appendChild(frag);
        coverRecoveryResults.classList.remove('hidden');
      } catch {
        showToast('Erro ao buscar capas alternativas.');
      } finally {
        coverRecoveryApiBtn.disabled = false;
        coverRecoveryApiBtn.innerHTML = prevHtml;
      }
    });
  }

  if (closeCoverRecoveryModalBtn) closeCoverRecoveryModalBtn.addEventListener('click', closeCoverRecoveryModal);
  if (cancelCoverRecoveryBtn) cancelCoverRecoveryBtn.addEventListener('click', closeCoverRecoveryModal);
  if (coverRecoveryModal) {
    coverRecoveryModal.addEventListener('click', (e) => {
      if (e.target === coverRecoveryModal) closeCoverRecoveryModal();
    });
  }

  if (coverRecoveryRetryBtn) {
    coverRecoveryRetryBtn.addEventListener('click', async () => {
      if (!coverRecoveryTargetId) return;
      const item = readings.find((r) => r.id === coverRecoveryTargetId);
      if (item?.coverUrl) {
        await invalidatePwaCoverCache(item.coverUrl);
      }
      coverRetryNonces.set(coverRecoveryTargetId, Date.now());
      closeCoverRecoveryModal();
      renderList();
      showToast('Tentando recarregar capa...');
    });
  }

  if (coverRecoverySaveBtn) {
    coverRecoverySaveBtn.addEventListener('click', async () => {
      const rawInputVal = coverRecoveryUrlInput ? coverRecoveryUrlInput.value.trim() : '';
      const newUrl = normalizeCoverUrl(rawInputVal);

      if (coverRecoveryFormMode) {
        if (rawInputVal && !newUrl) {
          showToast('Informe uma URL de imagem válida.');
          coverRecoveryUrlInput?.focus();
          return;
        }
        if (coverUrlInput.value) await invalidatePwaCoverCache(coverUrlInput.value);
        if (newUrl) await invalidatePwaCoverCache(newUrl);
        coverUrlInput.value = newUrl;
        updateEditCoverPreview(newUrl, { bust: Boolean(newUrl) });
        closeCoverRecoveryModal();
        showToast(newUrl ? 'Capa aplicada!' : 'Capa removida.');
        return;
      }

      if (!coverRecoveryTargetId) return;
      if (!newUrl) {
        showToast('Informe uma URL de imagem válida.');
        coverRecoveryUrlInput?.focus();
        return;
      }
      const idx = readings.findIndex((r) => r.id === coverRecoveryTargetId);
      if (idx < 0) return;

      const oldUrl = readings[idx].coverUrl;
      if (oldUrl) await invalidatePwaCoverCache(oldUrl);
      await invalidatePwaCoverCache(newUrl);

      const now = Date.now();
      const updated = { ...readings[idx], coverUrl: newUrl, updatedAt: now };
      readings[idx] = updated;
      coverRetryNonces.set(updated.id, now);
      saveReadings();
      renderList();
      closeCoverRecoveryModal();
      showToast('Nova capa salva!');
      syncCloudAction(
        () => window.SupabaseSync.upsertReading(updated),
        'pwa:coverRecover',
        'readings',
        { type: 'upsert', id: updated.id, item: updated }
      );
    });
  }

  if (editEnrichBtn) {
    editEnrichBtn.addEventListener('click', async () => {
      const title = titleInput.value.trim();
      if (!title) {
        showToast('Digite o nome da obra primeiro.');
        titleInput.focus();
        return;
      }
      if (!globalThis.ReadingExtras?.fetchMetadataByTitle) return;
      const prevHtml = editEnrichBtn.innerHTML;
      editEnrichBtn.disabled = true;
      editEnrichBtn.innerHTML = `${heroIcon('clock', 14)} Buscando...`;
      try {
        const meta = await globalThis.ReadingExtras.fetchMetadataByTitle(title, urlInput.value.trim());
        if (!meta) {
          showToast('Nenhum dado encontrado para esta obra.');
          return;
        }
        committedPrimaryTitle = title;
        const nextCover = normalizeCoverUrl(meta.coverUrl);
        if (nextCover) {
          coverUrlInput.value = nextCover;
          updateEditCoverPreview(nextCover);
        }
        const nextAuthor = String(meta.author || '').trim();
        if (nextAuthor) authorInput.value = nextAuthor;
        const nextGenres = String(meta.genres || '').trim();
        if (nextGenres) genresInput.value = nextGenres;
        const nextType = String(meta.type || '').trim();
        if (nextType) typeInput.value = nextType;
        const nextSiteStatus = String(meta.siteStatus || '').trim();
        if (editSiteStatusInput && nextSiteStatus) {
          editSiteStatusInput.value = nextSiteStatus;
          applyAutoHiatusIfNeeded();
        }
        const rawSiteRating = Number(meta.siteRating);
        if (editSiteRatingInput && Number.isFinite(rawSiteRating) && rawSiteRating > 0) {
          const clampedRating = Math.max(0, Math.min(10, Math.round(rawSiteRating * 10) / 10));
          editSiteRatingInput.value = String(clampedRating);
        }
        const nextLatest = String(meta.latestChapter || '').trim();
        if (editLatestChapter && nextLatest && nextLatest !== '0') {
          editLatestChapter.value = nextLatest;
        }
        currentEditAltTitles = mergeAltTitlesList(
          currentEditAltTitles,
          title ? [{ title, source: 'site' }] : [],
          meta.altTitles
        );
        currentEditRelations = mergeRelationsList(currentEditRelations, meta.relations);
        renderEditAltTitles();
        renderEditRelations();
        showToast('Dados preenchidos!');
      } catch (err) {
        showToast('Erro ao buscar dados da obra.');
        addSystemNotification({
          type: 'error',
          title: 'Erro ao buscar metadados',
          message: err?.message || `Não foi possível buscar dados automáticos para "${title}".`
        });
      } finally {
        editEnrichBtn.disabled = false;
        editEnrichBtn.innerHTML = prevHtml;
      }
    });
  }

  readingForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = titleInput.value.trim();
    const url = urlInput.value.trim();
    if (!title || !url) return;

    applyAutoHiatusIfNeeded();

    const now = Date.now();
    const existingId = entryIdInput.value.trim();
    const entry = {
      id: existingId || generateId(),
      title,
      chapter: chapterInput.value.trim(),
      type: typeInput.value,
      url,
      publisher: publisherInput.value.trim(),
      status: statusInput.value,
      siteStatus: editSiteStatusInput ? editSiteStatusInput.value.trim() : '',
      author: authorInput.value.trim(),
      genres: genresInput.value.trim(),
      tags: tagsInput ? tagsInput.value.trim() : '',
      releaseDay: getReleaseScheduleFromPicker(),
      altUrls: getAltUrlsFromForm(),
      altTitles: normalizeAltTitlesList(currentEditAltTitles),
      relations: normalizeRelationsList(currentEditRelations),
      coverUrl: coverUrlInput.value.trim(),
      rating: currentEditRating,
      siteRating: editSiteRatingInput
        ? Math.max(0, Math.min(10, Math.round((Number(editSiteRatingInput.value) || 0) * 10) / 10))
        : 0,
      notes: notesInput.value.trim(),
      updatedAt: now
    };

    const idx = readings.findIndex((r) => r.id === entry.id);
    const existingHistory = idx >= 0 ? readings[idx].history : [];
    entry.isFavorite = idx >= 0 ? Boolean(readings[idx].isFavorite) : false;
    if (idx >= 0 && Array.isArray(readings[idx].relatedIds)) {
      entry.relatedIds = readings[idx].relatedIds;
    }
    entry.history = globalThis.ReadingExtras
      ? globalThis.ReadingExtras.recordHistory(existingHistory, entry.chapter, entry.url)
      : existingHistory || [];

    const rawLatest = editLatestChapter ? editLatestChapter.value.trim() : '';
    if (rawLatest) {
      const newChapNum = parseFloat(String(entry.chapter || '0').replace(',', '.'));
      const latestNum = parseFloat(String(rawLatest).replace(',', '.'));
      if (!Number.isNaN(newChapNum) && !Number.isNaN(latestNum) && newChapNum > latestNum) {
        entry.latestChapter = entry.chapter;
      } else {
        entry.latestChapter = rawLatest;
      }
    }

    if (idx >= 0) {
      entry.createdAt = readings[idx].createdAt || now;
      readings[idx] = entry;
      showToast('Leitura atualizada!');
    } else {
      entry.createdAt = now;
      readings.unshift(entry);
      showToast('Leitura salva!');
    }

    saveReadings();
    renderList();
    closeEditModal();
    if (globalThis.SiteRules?.learnFromUrl && entry.url && entry.chapter) {
      const learned = await globalThis.SiteRules.learnFromUrl(entry.url, entry.chapter);
      if (learned) {
        localStorage.setItem(RULES_TS_KEY, String(Date.now()));
        pushRulesIfEnabled();
        await refreshSiteRulesUI();
      }
    }
    if (globalThis.SearchEngines) {
      await globalThis.SearchEngines.registerFromReadingUrl(entry.url);
      await renderEngines();
    }
    syncCloudAction(
      () => window.SupabaseSync.upsertReading(entry),
      'pwa:autoUpsert',
      'readings',
      { type: 'upsert', id: entry.id, item: entry }
    );
  });

  // Settings Page
  const renderThemesGrid = () => {
    if (!globalThis.AppPreferences || !themesGrid) return;
    const currentPalette = document.documentElement.getAttribute('data-palette') || 'default';
    const currentMode = document.documentElement.getAttribute('data-mode') === 'light' ? 'light' : 'dark';
    themesGrid.innerHTML = '';
    for (const p of globalThis.AppPreferences.PALETTES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `theme-card${p.id === currentPalette ? ' active' : ''}`;
      const swatch = document.createElement('span');
      swatch.className = 'theme-swatch';
      swatch.style.background = currentMode === 'light' ? p.light : p.dark;
      swatch.style.borderColor = p.accent;
      const name = document.createElement('span');
      name.textContent = p.name;
      btn.append(swatch, name);
      btn.addEventListener('click', async () => {
        await globalThis.AppPreferences.setPalette(p.id);
        renderThemesGrid();
        pushAppearanceIfEnabled();
      });
      themesGrid.appendChild(btn);
    }
  };

  const renderSyncPrefsUI = () => {
    prefSyncReadings.checked = syncPrefs.syncReadings;
    prefSyncSearchEngines.checked = syncPrefs.syncSearchEngines;
    prefSyncAppearance.checked = syncPrefs.syncAppearance;
    if (prefSyncRules) prefSyncRules.checked = syncPrefs.syncRules !== false;
    prefAutoSyncChange.checked = syncPrefs.autoSyncOnChange;
    prefSyncStartup.checked = syncPrefs.syncOnStartup;
  };

  subtabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.subtab;
      subtabBtns.forEach((b) => b.classList.toggle('active', b === btn));
      subtabPanels.forEach((p) => p.classList.toggle('active', p.id === `subtab-${target}`));
    });
  });

  const renderAutoBackups = async () => {
    if (!autoBackupsList || !backupsCount) return;
    const backups = globalThis.ReadingExtras?.getAutoBackups
      ? await globalThis.ReadingExtras.getAutoBackups()
      : [];
    backupsCount.textContent = String(backups.length);
    autoBackupsList.innerHTML = '';

    if (!backups.length) {
      const empty = document.createElement('p');
      empty.className = 'search-hint';
      empty.textContent = 'Nenhum backup automático salvo ainda.';
      autoBackupsList.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    for (const bkp of backups) {
      const row = document.createElement('div');
      row.className = 'auto-backup-item';

      const info = document.createElement('div');
      info.className = 'auto-backup-info';

      const title = document.createElement('span');
      title.className = 'auto-backup-title';
      const dateStr = bkp.createdAt ? new Date(bkp.createdAt).toLocaleString('pt-BR') : 'Data desconhecida';
      title.textContent = `${dateStr} • ${bkp.reason || 'Automático'}`;

      const meta = document.createElement('span');
      meta.className = 'auto-backup-meta';
      const count = bkp.count ?? (Array.isArray(bkp.readings) ? bkp.readings.length : 0);
      meta.textContent = `${count} obra(s)`;

      info.append(title, meta);

      const restoreBtn = document.createElement('button');
      restoreBtn.type = 'button';
      restoreBtn.className = 'mini-btn';
      restoreBtn.textContent = 'Restaurar';
      restoreBtn.addEventListener('click', async () => {
        if (!Array.isArray(bkp.readings)) return;
        if (!window.confirm('Restaurar este backup substituirá sua lista local atual. Deseja continuar?')) return;
        readings = JSON.parse(JSON.stringify(bkp.readings)).map((r) =>
          r && typeof r === 'object'
            ? {
                ...r,
                altTitles: normalizeAltTitlesList(r.altTitles),
                relations: normalizeRelationsList(r.relations)
              }
            : r
        );
        saveReadings();
        renderList();
        await runCloudSync(true);
        await renderAutoBackups();
        showToast('Backup restaurado!');
      });

      row.append(info, restoreBtn);
      frag.appendChild(row);
    }
    autoBackupsList.appendChild(frag);
  };

  const scanAndRenderDuplicates = () => {
    if (!duplicatesList || !globalThis.ReadingExtras?.findDuplicateGroups) return;
    const groups = globalThis.ReadingExtras.findDuplicateGroups(readings);
    duplicatesList.innerHTML = '';

    if (!groups.length) {
      const empty = document.createElement('p');
      empty.className = 'search-hint';
      empty.textContent = 'Nenhuma obra duplicada ou parecida encontrada.';
      duplicatesList.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    for (const group of groups) {
      const row = document.createElement('div');
      row.className = 'auto-backup-item';

      const info = document.createElement('div');
      info.className = 'auto-backup-info';

      const title = document.createElement('span');
      title.className = 'auto-backup-title';
      title.textContent = group.map((g) => g.title).join(' / ');

      const meta = document.createElement('span');
      meta.className = 'auto-backup-meta';
      meta.textContent = group
        .map((g) => {
          const pub = g.publisher || 'Sem site';
          return g.chapter ? `${pub} (Cap. ${g.chapter})` : pub;
        })
        .join(' • ');

      info.append(title, meta);

      const mergeBtn = document.createElement('button');
      mergeBtn.type = 'button';
      mergeBtn.className = 'mini-btn';
      mergeBtn.textContent = 'Mesclar';
      mergeBtn.addEventListener('click', () => {
        const { mergedItem, removedIds } = globalThis.ReadingExtras.mergeDuplicateGroup(group);
        const removedSet = new Set(removedIds);
        readings = readings
          .filter((r) => !removedSet.has(r.id))
          .map((r) => (r.id === mergedItem.id ? mergedItem : r));
        saveReadings();
        renderList();
        syncCloudAction(
          async () => {
            await window.SupabaseSync.upsertReading(mergedItem);
            for (const rid of removedIds) {
              await window.SupabaseSync.deleteReading(rid);
            }
          },
          'pwa:mergeDuplicates',
          'readings',
          [
            { type: 'upsert', id: mergedItem.id, item: mergedItem },
            ...removedIds.map((rid) => ({ type: 'delete', id: rid }))
          ]
        );
        showToast(`"${mergedItem.title}" mesclada!`);
        scanAndRenderDuplicates();
      });

      row.append(info, mergeBtn);
      frag.appendChild(row);
    }
    duplicatesList.appendChild(frag);
  };

  if (scanDuplicatesBtn) {
    scanDuplicatesBtn.addEventListener('click', scanAndRenderDuplicates);
  }

  const renderCloudSettingsUI = async () => {
    const cs = getCloudSync();
    if (!cs || !cloudDestSelect) return;
    const cfg = await cs.getConfig();
    const dest = cfg.destination || 'supabase';
    cloudDestSelect.value = dest;

    if (!cloudProviderConfig) return;
    if (dest === 'supabase') {
      cloudProviderConfig.classList.add('hidden');
      return;
    }

    cloudProviderConfig.classList.remove('hidden');
    const isWebDav = dest === 'webdav';
    if (cloudOAuthFields) cloudOAuthFields.classList.toggle('hidden', isWebDav);
    if (cloudWebDavFields) cloudWebDavFields.classList.toggle('hidden', !isWebDav);

    const connected = await cs.isConnected(dest);
    const account = connected && cs.getAccountLabel ? await cs.getAccountLabel(dest) : '';
    const label = cs.PROVIDER_LABELS?.[dest] || dest;
    if (cloudProviderStatus) {
      cloudProviderStatus.textContent = connected
        ? account
          ? `● ${label} • ${account}`
          : `● ${label} conectado`
        : `○ ${label} desconectado`;
      cloudProviderStatus.classList.toggle('connected', connected);
    }
    if (cloudSwitchAccountBtn) {
      cloudSwitchAccountBtn.classList.toggle('hidden', !connected || isWebDav);
    }
    if (cloudDisconnectBtn) {
      cloudDisconnectBtn.classList.toggle('hidden', !connected);
    }
    if (cloudConnectBtn) {
      cloudConnectBtn.textContent = connected ? 'Reconectar' : 'Conectar';
    }
    if (cloudEncryptPinCheck) {
      cloudEncryptPinCheck.checked = Boolean(cfg.encryptWithPin);
    }

    if (isWebDav) {
      const w = cfg.providers?.webdav || {};
      if (cloudWebDavUrl) cloudWebDavUrl.value = w.url || '';
      if (cloudWebDavUser) cloudWebDavUser.value = w.username || '';
      if (cloudWebDavPass) cloudWebDavPass.value = w.password || '';
    } else {
      const p = cfg.providers?.[dest] || {};
      if (cloudOAuthClientId) cloudOAuthClientId.value = p.clientId || '';
      if (cloudOAuthClientSecret) cloudOAuthClientSecret.value = p.clientSecret || '';
      if (cloudOAuthRedirectUri && window.ChapTrackCloud?.oauth?.getDefaultRedirectUri) {
        cloudOAuthRedirectUri.value = window.ChapTrackCloud.oauth.getDefaultRedirectUri();
      }
    }
  };

  const openSettingsModal = async () => {
    const cfg = await window.SupabaseSync.getConfig();
    if (supabaseUrlInput) supabaseUrlInput.value = cfg.url;
    if (supabaseKeyInput) supabaseKeyInput.value = cfg.anonKey;
    if (redirectUrlInput) redirectUrlInput.value = window.SupabaseSync.getRedirectUrl();
    renderThemesGrid();
    renderSyncPrefsUI();
    await renderCloudSettingsUI();
    await renderAutoBackups();
    await refreshAutoDomainsUI();
    await refreshSiteRulesUI();
    await refreshPinUI();
    await renderSettingsLogs();
    switchTab('settings');
  };

  const closeSettingsModal = () => switchTab(lastActiveTab || 'list');

  settingsBtn.addEventListener('click', openSettingsModal);
  closeSettingsBtn.addEventListener('click', closeSettingsModal);

  const saveSyncPrefsFromUI = async (triggerSync = false) => {
    if (!globalThis.AppPreferences) return;
    syncPrefs = await globalThis.AppPreferences.setSyncPrefs({
      syncReadings: prefSyncReadings.checked,
      syncSearchEngines: prefSyncSearchEngines.checked,
      syncAppearance: prefSyncAppearance.checked,
      syncRules: prefSyncRules ? prefSyncRules.checked : true,
      autoSyncOnChange: prefAutoSyncChange.checked,
      syncOnStartup: prefSyncStartup.checked
    });
    if (triggerSync) {
      await runCloudSync(false);
    } else {
      showToast('Preferências de sincronização salvas.');
    }
  };

  [prefSyncReadings, prefSyncSearchEngines, prefSyncAppearance, prefSyncRules]
    .filter(Boolean)
    .forEach((el) => {
      el.addEventListener('change', () => saveSyncPrefsFromUI(el.checked));
    });
  [prefAutoSyncChange, prefSyncStartup].forEach((el) => {
    el.addEventListener('change', () => saveSyncPrefsFromUI(false));
  });

  // Cloud Destination Settings Handlers
  const persistCurrentProviderInputs = async () => {
    const cs = getCloudSync();
    if (!cs || !cloudDestSelect) return;
    const dest = cloudDestSelect.value || 'supabase';
    if (dest === 'supabase') return;
    if (dest === 'webdav') {
      await cs.saveConfig({
        providers: {
          webdav: {
            url: (cloudWebDavUrl?.value || '').trim(),
            username: (cloudWebDavUser?.value || '').trim(),
            password: cloudWebDavPass?.value || ''
          }
        }
      });
    } else {
      await cs.saveConfig({
        providers: {
          [dest]: {
            clientId: (cloudOAuthClientId?.value || '').trim(),
            clientSecret: (cloudOAuthClientSecret?.value || '').trim()
          }
        }
      });
    }
  };

  if (cloudDestSelect) {
    cloudDestSelect.addEventListener('change', async () => {
      const cs = getCloudSync();
      if (!cs) return;
      try {
        await cs.setDestination(cloudDestSelect.value);
        await renderCloudSettingsUI();
        await updateSyncUI();
        const label = cs.PROVIDER_LABELS?.[cloudDestSelect.value] || cloudDestSelect.value;
        showToast(`Destino alterado para ${label}.`);
      } catch (err) {
        showToast(err?.message || 'Erro ao alterar destino.');
      }
    });
  }

  [cloudOAuthClientId, cloudOAuthClientSecret, cloudWebDavUrl, cloudWebDavUser, cloudWebDavPass]
    .filter(Boolean)
    .forEach((inputEl) => {
      inputEl.addEventListener('change', () => {
        persistCurrentProviderInputs();
      });
    });

  if (copyCloudRedirectBtn && cloudOAuthRedirectUri) {
    copyCloudRedirectBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(cloudOAuthRedirectUri.value);
        showToast('Redirect URI copiada!');
      } catch {
        showToast('Não foi possível copiar a Redirect URI.');
      }
    });
  }

  if (cloudEncryptPinCheck) {
    cloudEncryptPinCheck.addEventListener('change', async () => {
      const cs = getCloudSync();
      if (!cs) return;
      if (cloudEncryptPinCheck.checked) {
        const pinCfg = globalThis.SecuritySync
          ? await globalThis.SecuritySync.getPinConfig()
          : { enabled: false };
        if (!pinCfg.enabled) {
          cloudEncryptPinCheck.checked = false;
          showToast('Defina um PIN em Configurações → Geral (Segurança) antes de ativar a criptografia.');
          return;
        }
        const pin = await obtainCloudPin(true);
        if (!pin) {
          cloudEncryptPinCheck.checked = false;
          return;
        }
      }
      await cs.saveConfig({ encryptWithPin: cloudEncryptPinCheck.checked });
      showToast(
        cloudEncryptPinCheck.checked
          ? 'Criptografia com PIN (AES-GCM) ativada!'
          : 'Criptografia com PIN desativada.'
      );
    });
  }

  if (cloudConnectBtn) {
    cloudConnectBtn.addEventListener('click', async () => {
      const cs = getCloudSync();
      if (!cs || !cloudDestSelect) return;
      const dest = cloudDestSelect.value;
      if (dest === 'supabase') return;
      const originalText = cloudConnectBtn.textContent;
      cloudConnectBtn.disabled = true;
      cloudConnectBtn.textContent = 'Conectando...';
      try {
        await persistCurrentProviderInputs();
        let loginHint = '';
        if (dest === 'google' || dest === 'onedrive') {
          try {
            const session = await window.SupabaseSync?.getSession?.();
            loginHint = session?.user?.email || '';
          } catch {
            loginHint = '';
          }
        }
        const extraOpts =
          dest === 'webdav'
            ? {
                url: (cloudWebDavUrl?.value || '').trim(),
                username: (cloudWebDavUser?.value || '').trim(),
                password: cloudWebDavPass?.value || ''
              }
            : {
                clientId: (cloudOAuthClientId?.value || '').trim(),
                clientSecret: (cloudOAuthClientSecret?.value || '').trim(),
                ...(loginHint ? { loginHint } : {})
              };
        await cs.connect(dest, extraOpts);
        await renderCloudSettingsUI();
        await updateSyncUI();
        const label = cs.PROVIDER_LABELS?.[dest] || dest;
        showToast(`${label} conectado com sucesso!`);
        await executeFileCloudSync('sync', false);
      } catch (err) {
        if (globalThis.AppLogger) await globalThis.AppLogger.logError('cloud:connect', err);
        showToast(err?.message || 'Falha ao conectar provedor de nuvem.');
      } finally {
        cloudConnectBtn.disabled = false;
        cloudConnectBtn.textContent = originalText;
        await renderCloudSettingsUI();
      }
    });
  }

  if (cloudSwitchAccountBtn) {
    cloudSwitchAccountBtn.addEventListener('click', async () => {
      const cs = getCloudSync();
      if (!cs || !cloudDestSelect) return;
      const dest = cloudDestSelect.value;
      if (dest === 'supabase' || dest === 'webdav') return;
      const originalText = cloudSwitchAccountBtn.textContent;
      cloudSwitchAccountBtn.disabled = true;
      cloudSwitchAccountBtn.textContent = 'Trocando...';
      try {
        await persistCurrentProviderInputs();
        await cs.connect(dest, {
          clientId: (cloudOAuthClientId?.value || '').trim(),
          clientSecret: (cloudOAuthClientSecret?.value || '').trim(),
          switchAccount: true
        });
        await renderCloudSettingsUI();
        await updateSyncUI();
        const label = cs.PROVIDER_LABELS?.[dest] || dest;
        showToast(`Conta ${label} alterada com sucesso!`);
        await executeFileCloudSync('sync', false);
      } catch (err) {
        if (globalThis.AppLogger) await globalThis.AppLogger.logError('cloud:switchAccount', err);
        showToast(err?.message || 'Falha ao trocar conta do provedor.');
      } finally {
        cloudSwitchAccountBtn.disabled = false;
        cloudSwitchAccountBtn.textContent = originalText;
        await renderCloudSettingsUI();
      }
    });
  }

  if (cloudDisconnectBtn) {
    cloudDisconnectBtn.addEventListener('click', async () => {
      const cs = getCloudSync();
      if (!cs || !cloudDestSelect) return;
      const dest = cloudDestSelect.value;
      await cs.disconnect(dest);
      await renderCloudSettingsUI();
      await updateSyncUI();
      showToast('Provedor desconectado.');
    });
  }

  syncAllNowBtn.addEventListener('click', () => runCloudSync(false));

  if (syncPushBtn) {
    syncPushBtn.addEventListener('click', async () => {
      const originalText = syncPushBtn.textContent;
      syncPushBtn.disabled = true;
      syncPushBtn.textContent = 'Enviando...';
      try {
        const dest = await getActiveCloudDestination();
        if (dest !== 'supabase') {
          await executeFileCloudSync('push', false);
          return;
        }
        const ctx = await window.SupabaseSync.ensureValidSession();
        if (!ctx) {
          await updateSyncUI();
          showToast('Entre com Google para enviar para a nuvem.');
          return;
        }
        await updateSyncUI('syncing');
        const res = await window.SupabaseSync.pushReadingsOnly(readings);
        if (res.synced) {
          showToast(`Enviado para a nuvem (${res.pushed} leituras)!`);
        } else {
          showToast('Não foi possível enviar para a nuvem.');
        }
      } catch (err) {
        if (globalThis.AppLogger) await globalThis.AppLogger.logError('sync:push', err);
        showToast(err.message || 'Erro ao enviar para a nuvem.');
      } finally {
        syncPushBtn.disabled = false;
        syncPushBtn.textContent = originalText;
        await updateSyncUI();
      }
    });
  }

  if (syncPullBtn) {
    syncPullBtn.addEventListener('click', async () => {
      const originalText = syncPullBtn.textContent;
      syncPullBtn.disabled = true;
      syncPullBtn.textContent = 'Recebendo...';
      try {
        const dest = await getActiveCloudDestination();
        if (dest !== 'supabase') {
          await executeFileCloudSync('pull', false);
          return;
        }
        const ctx = await window.SupabaseSync.ensureValidSession();
        if (!ctx) {
          await updateSyncUI();
          showToast('Entre com Google para receber da nuvem.');
          return;
        }
        await updateSyncUI('syncing');
        const res = await window.SupabaseSync.pullReadingsOnly();
        if (res.synced) {
          readings = res.readings.map((r) =>
            r && typeof r === 'object'
              ? {
                  ...r,
                  altTitles: normalizeAltTitlesList(r.altTitles),
                  relations: normalizeRelationsList(r.relations)
                }
              : r
          );
          saveReadings();
          renderList();
          showToast(`Recebido da nuvem (${res.readings.length} leituras)!`);
        } else {
          showToast('Não foi possível receber da nuvem.');
        }
      } catch (err) {
        if (globalThis.AppLogger) await globalThis.AppLogger.logError('sync:pull', err);
        showToast(err.message || 'Erro ao receber da nuvem.');
      } finally {
        syncPullBtn.disabled = false;
        syncPullBtn.textContent = originalText;
        await updateSyncUI();
      }
    });
  }
  if (copyRedirectBtn && redirectUrlInput) {
    copyRedirectBtn.addEventListener('click', async () => {
      await navigator.clipboard.writeText(redirectUrlInput.value);
      showToast('Redirect URL copiada!');
    });
  }

  if (settingsForm && supabaseUrlInput && supabaseKeyInput) {
    settingsForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      await window.SupabaseSync.saveConfig(supabaseUrlInput.value, supabaseKeyInput.value);
      closeSettingsModal();
      await updateSyncUI();
      showToast('Configuração salva!');
    });
  }

  const openCloudLoginModal = () => {
    if (!cloudLoginModal) return;
    cloudLoginModal.classList.remove('hidden');
  };

  const closeCloudLoginModal = () => {
    if (!cloudLoginModal) return;
    cloudLoginModal.classList.add('hidden');
  };

  const setCloudLoginModalBusy = (busy) => {
    if (!cloudLoginModal) return;
    cloudLoginModal.querySelectorAll('button').forEach((btn) => {
      btn.disabled = busy;
    });
  };

  const runSupabaseGoogleLogin = async () => {
    const cfg = await window.SupabaseSync.getConfig();
    if (!cfg.isConfigured) {
      await openSettingsModal();
      showToast('Informe a URL e Anon Key do Supabase.');
      return;
    }
    try {
      await window.SupabaseSync.signInWithGoogle();
    } catch (err) {
      showToast(err?.message || 'Erro ao iniciar login.');
    }
  };

  googleLoginBtn.addEventListener('click', () => {
    if (cloudLoginModal) {
      openCloudLoginModal();
    } else {
      runSupabaseGoogleLogin();
    }
  });

  if (closeCloudLoginModalBtn) {
    closeCloudLoginModalBtn.addEventListener('click', closeCloudLoginModal);
  }

  if (cloudLoginModal) {
    cloudLoginModal.addEventListener('click', (e) => {
      if (e.target === cloudLoginModal) {
        closeCloudLoginModal();
      }
    });

    cloudLoginModal.querySelectorAll('[data-cloud-login]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const provider = btn.getAttribute('data-cloud-login');
        if (!provider) return;
        const cs = getCloudSync();
        if (!cs) {
          showToast('Módulo de sincronização em nuvem indisponível.');
          return;
        }
        setCloudLoginModalBusy(true);
        try {
          await cs.setDestination(provider);
          await cs.connect(provider, {});
          closeCloudLoginModal();
          await renderCloudSettingsUI();
          await updateSyncUI();
          const label = cs.PROVIDER_LABELS?.[provider] || provider;
          showToast(`${label} conectado com sucesso!`);
          await executeFileCloudSync('sync', false);
        } catch (err) {
          if (globalThis.AppLogger) await globalThis.AppLogger.logError('cloud:login', err);
          showToast(err?.message || 'Falha ao conectar provedor de nuvem.');
        } finally {
          setCloudLoginModalBusy(false);
        }
      });
    });
  }

  if (cloudLoginSupabaseBtn) {
    cloudLoginSupabaseBtn.addEventListener('click', async () => {
      closeCloudLoginModal();
      const cs = getCloudSync();
      if (cs) {
        try {
          await cs.setDestination('supabase');
          await renderCloudSettingsUI();
          await updateSyncUI();
        } catch (err) {
          if (globalThis.AppLogger) await globalThis.AppLogger.logError('cloud:supabaseDest', err);
        }
      }
      await runSupabaseGoogleLogin();
    });
  }

  if (cloudLoginSettingsBtn) {
    cloudLoginSettingsBtn.addEventListener('click', async () => {
      closeCloudLoginModal();
      await openSettingsModal();
    });
  }

  syncNowBtn.addEventListener('click', () => runCloudSync(false));

  logoutBtn.addEventListener('click', async () => {
    const dest = await getActiveCloudDestination();
    if (dest !== 'supabase') {
      const cs = getCloudSync();
      if (cs) await cs.disconnect(dest);
      await renderCloudSettingsUI();
      await updateSyncUI();
      showToast('Desconectado.');
      return;
    }
    await window.SupabaseSync.signOut();
    await updateSyncUI();
    showToast('Desconectado.');
  });

  const renderStats = () => {
    if (!statsPanel || !globalThis.ReadingExtras) return;
    statsPanel.innerHTML = '';

    // Stats Filters (Site, Tipo, Gênero)
    const siteMap = new Map();
    const typeMap = new Map();
    const genreMap = new Map();
    for (const item of readings) {
      const pub = String(item.publisher || '').trim();
      if (pub && !siteMap.has(pub.toLowerCase())) siteMap.set(pub.toLowerCase(), pub);
      const tp = String(item.type || 'Mangá').trim();
      if (tp && !typeMap.has(tp.toLowerCase())) typeMap.set(tp.toLowerCase(), tp);
      for (const g of String(item.genres || '').split(',').map((s) => s.trim()).filter(Boolean)) {
        if (!genreMap.has(g.toLowerCase())) genreMap.set(g.toLowerCase(), g);
      }
    }

    const filtersBar = document.createElement('div');
    filtersBar.className = 'stats-filters-bar';

    const buildFilterSelect = (label, map, stateKey, emptyLabel) => {
      const select = document.createElement('select');
      select.className = 'stats-filter-select';
      select.setAttribute('aria-label', label);
      const emptyOpt = document.createElement('option');
      emptyOpt.value = '';
      emptyOpt.textContent = emptyLabel;
      select.appendChild(emptyOpt);
      const sorted = Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'pt-BR'));
      for (const val of sorted) {
        const opt = document.createElement('option');
        opt.value = val;
        opt.textContent = val;
        select.appendChild(opt);
      }
      const prev = statsFilterState[stateKey] || '';
      const matched = sorted.find((v) => v.toLowerCase() === prev.toLowerCase());
      select.value = matched || '';
      statsFilterState[stateKey] = select.value;
      select.addEventListener('change', () => {
        statsFilterState[stateKey] = select.value;
        renderStats();
      });
      return select;
    };

    filtersBar.append(
      buildFilterSelect('Filtrar resumo por site', siteMap, 'site', 'Todos os sites'),
      buildFilterSelect('Filtrar resumo por tipo', typeMap, 'type', 'Todos os tipos'),
      buildFilterSelect('Filtrar resumo por gênero', genreMap, 'genre', 'Todos os gêneros')
    );
    statsPanel.appendChild(filtersBar);

    const stats = globalThis.ReadingExtras.computeStats(readings, statsFilterState);

    const grid = document.createElement('div');
    grid.className = 'stats-grid';
    const boxes = [
      { value: stats.total, label: 'Obras' },
      { value: stats.totalChapters, label: 'Capítulos lidos' },
      { value: stats.favorites, label: 'Favoritos' },
      { value: `${stats.streakDays || 0}d`, label: '🔥 Sequência' },
      { value: stats.chaptersThisWeek || 0, label: '📅 Cap. (7d)' },
      { value: stats.chaptersThisMonth || 0, label: '🗓️ Cap. (30d)' }
    ];
    for (const b of boxes) {
      const box = document.createElement('div');
      box.className = 'stat-box';
      const val = document.createElement('span');
      val.className = 'stat-value';
      val.textContent = String(b.value);
      const lbl = document.createElement('span');
      lbl.className = 'stat-label';
      lbl.textContent = b.label;
      box.append(val, lbl);
      grid.appendChild(box);
    }
    statsPanel.appendChild(grid);

    const genreEntries = Object.entries(stats.byGenre || {}).sort((a, b) => b[1] - a[1]);
    if (genreEntries.length) {
      const bars = document.createElement('div');
      bars.className = 'stat-bars';
      const genreHeading = document.createElement('div');
      genreHeading.className = 'stat-bar-section-title';
      genreHeading.textContent = 'Por Gênero';
      const genreChart = document.createElement('div');
      genreChart.className = 'genre-bar-chart';
      const maxGenre = Math.max(1, ...genreEntries.map(([, c]) => c || 0));
      for (const [gn, count] of genreEntries) {
        const col = document.createElement('div');
        col.className = 'genre-bar-col';
        col.title = `${gn}: ${count}`;
        const bar = document.createElement('div');
        bar.className = 'genre-bar';
        const pct = count > 0 ? Math.max(12, Math.round((count / maxGenre) * 100)) : 6;
        bar.style.height = `${pct}%`;
        const lbl = document.createElement('span');
        lbl.className = 'genre-bar-lbl';
        lbl.textContent = gn.slice(0, 3);
        col.append(bar, lbl);
        genreChart.appendChild(col);
      }
      enableHorizontalDragScroll(genreChart);
      bars.append(genreHeading, genreChart);
      statsPanel.appendChild(bars);
    }

    const buildPieCard = (title, rawEntries, colorResolver) => {
      const card = document.createElement('div');
      card.className = 'stats-pie-card';
      const heading = document.createElement('div');
      heading.className = 'stats-pie-title';
      heading.textContent = title;
      card.appendChild(heading);

      const entries = rawEntries.filter(([, v]) => v > 0);
      const total = entries.reduce((sum, [, v]) => sum + v, 0);
      const svgNS = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(svgNS, 'svg');
      svg.setAttribute('viewBox', '0 0 100 100');
      svg.setAttribute('width', '190');
      svg.setAttribute('height', '190');
      svg.setAttribute('class', 'stats-pie-svg');
      svg.setAttribute('aria-label', title);

      if (!total) {
        const emptyCircle = document.createElementNS(svgNS, 'circle');
        emptyCircle.setAttribute('cx', '50');
        emptyCircle.setAttribute('cy', '50');
        emptyCircle.setAttribute('r', '42');
        emptyCircle.setAttribute('fill', 'var(--border)');
        svg.appendChild(emptyCircle);
        card.appendChild(svg);
        return card;
      }

      const tooltip = document.createElement('div');
      tooltip.className = 'stats-pie-tooltip hidden';

      const showSliceTooltip = (e, label, pct, count) => {
        tooltip.textContent = `${label}: ${pct}% (${count})`;
        tooltip.classList.remove('hidden');
        const rect = card.getBoundingClientRect();
        const relX = e.clientX - rect.left;
        const relY = e.clientY - rect.top;
        const maxLeft = Math.max(4, card.clientWidth - tooltip.offsetWidth - 4);
        const left = Math.min(Math.max(4, relX + 8), maxLeft);
        const top = Math.max(4, relY - 28);
        tooltip.style.left = `${left}px`;
        tooltip.style.top = `${top}px`;
      };

      const hideSliceTooltip = () => {
        tooltip.classList.add('hidden');
      };

      svg.addEventListener('mouseleave', hideSliceTooltip);

      let startAngle = -Math.PI / 2;
      const cx = 50;
      const cy = 50;
      const r = 42;

      entries.forEach(([label, val], idx) => {
        const color = colorResolver(label, idx);
        const ratio = val / total;
        const pct = Math.round(ratio * 100);
        let shape;
        if (entries.length === 1 || ratio >= 0.9999) {
          shape = document.createElementNS(svgNS, 'circle');
          shape.setAttribute('cx', String(cx));
          shape.setAttribute('cy', String(cy));
          shape.setAttribute('r', String(r));
          shape.setAttribute('fill', color);
        } else {
          const angle = ratio * Math.PI * 2;
          const endAngle = startAngle + angle;
          const x1 = cx + r * Math.cos(startAngle);
          const y1 = cy + r * Math.sin(startAngle);
          const x2 = cx + r * Math.cos(endAngle);
          const y2 = cy + r * Math.sin(endAngle);
          const largeArc = angle > Math.PI ? 1 : 0;
          shape = document.createElementNS(svgNS, 'path');
          shape.setAttribute(
            'd',
            `M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`
          );
          shape.setAttribute('fill', color);
          shape.setAttribute('stroke', 'var(--surface)');
          shape.setAttribute('stroke-width', '1.5');
          startAngle = endAngle;
        }
        shape.addEventListener('mouseenter', (e) => showSliceTooltip(e, label, pct, val));
        shape.addEventListener('mousemove', (e) => showSliceTooltip(e, label, pct, val));
        shape.addEventListener('mouseleave', hideSliceTooltip);
        svg.appendChild(shape);
      });

      card.append(svg, tooltip);
      return card;
    };

    const statusColors = {
      Lendo: '#7c5cff',
      Completo: '#22c55e',
      Planejando: '#38bdf8',
      'Em Pausa': '#f59e0b',
      Dropado: '#ef4444'
    };
    const piePalette = ['#7c5cff', '#38bdf8', '#22c55e', '#f59e0b', '#ec4899', '#a855f7', '#64748b'];
    const statusPieEntries = Object.entries(stats.byStatus || {});
    const typePieEntries = Object.entries(stats.byType || {}).sort((a, b) => b[1] - a[1]);

    const piesRow = document.createElement('div');
    piesRow.className = 'stats-pies-row';
    piesRow.append(
      buildPieCard('Por Status', statusPieEntries, (lbl, idx) => statusColors[lbl] || piePalette[idx % piePalette.length]),
      buildPieCard('Por Tipo', typePieEntries, (_lbl, idx) => piePalette[idx % piePalette.length])
    );
    statsPanel.appendChild(piesRow);

    const activity = Array.isArray(stats.dailyActivity) ? stats.dailyActivity : [];
    if (activity.length) {
      const actTitle = document.createElement('div');
      actTitle.className = 'stat-bar-section-title';
      actTitle.textContent = 'Atividade (últimos 14 dias)';
      const chart = document.createElement('div');
      chart.className = 'activity-chart';
      const maxDay = Math.max(1, ...activity.map((d) => d.count || 0));
      activity.forEach((d, idx) => {
        const col = document.createElement('div');
        col.className = 'activity-bar-col';
        col.title = `${d.label}: ${d.count} cap.`;
        const bar = document.createElement('div');
        bar.className = `activity-bar${d.count > 0 ? '' : ' empty'}`;
        const pct = d.count > 0 ? Math.max(12, Math.round((d.count / maxDay) * 100)) : 6;
        bar.style.height = `${pct}%`;
        const lbl = document.createElement('span');
        lbl.className = 'activity-bar-lbl';
        lbl.textContent = idx % 3 === 0 || idx === activity.length - 1 ? d.label.slice(0, 2) : '';
        col.append(bar, lbl);
        chart.appendChild(col);
      });
      statsPanel.append(actTitle, chart);
    }

    if (globalThis.ReadingExtras?.generateSummaryCardDataUrl) {
      const cardActions = document.createElement('div');
      cardActions.className = 'stats-card-actions';

      const genBtn = document.createElement('button');
      genBtn.type = 'button';
      genBtn.className = 'btn btn-secondary btn-sm';
      genBtn.innerHTML = `${heroIcon('sparkles', 14)} Gerar Card PNG`;

      const previewWrap = document.createElement('div');
      previewWrap.className = 'summary-card-preview hidden';

      const previewImg = document.createElement('img');
      previewImg.className = 'summary-card-img';
      previewImg.alt = 'Resumo da Biblioteca';

      const downloadLink = document.createElement('a');
      downloadLink.className = 'btn btn-primary btn-sm summary-card-download';
      downloadLink.download = 'chaptrack-resumo.png';
      downloadLink.innerHTML = `${heroIcon('download', 14)} Baixar PNG`;

      genBtn.addEventListener('click', () => {
        const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#7c5cff';
        const theme = document.documentElement.dataset.mode === 'light' ? 'light' : 'dark';
        const dataUrl = globalThis.ReadingExtras.generateSummaryCardDataUrl(readings, { accentColor: accent, theme });
        if (!dataUrl) {
          showToast('Não foi possível gerar a imagem.');
          return;
        }
        previewImg.src = dataUrl;
        downloadLink.href = dataUrl;
        previewWrap.classList.remove('hidden');
        showToast('Card resumo gerado!');
      });

      previewWrap.append(previewImg, downloadLink);
      cardActions.append(genBtn, previewWrap);
      statsPanel.appendChild(cardActions);
    }
  };

  const renderGlobalHistory = (query = '') => {
    if (!historyList) return;
    historyList.innerHTML = '';

    const allEntries = [];
    for (const item of readings) {
      const hist = Array.isArray(item.history) ? item.history : [];
      for (const h of hist) {
        allEntries.push({
          title: item.title || 'Sem título',
          seriesUrl: item.url || '',
          chapter: h.chapter || '',
          url: h.url || '',
          readAt: Number(h.readAt) || 0
        });
      }
    }

    allEntries.sort((a, b) => b.readAt - a.readAt);

    const q = normalizeText(query);
    const filtered = allEntries.filter((e) => {
      if (!q) return true;
      const dateStr = e.readAt ? new Date(e.readAt).toLocaleString('pt-BR') : '';
      return normalizeText(`${e.title} cap ${e.chapter} ${e.chapter} ${dateStr}`).includes(q);
    });

    if (!filtered.length) {
      const empty = document.createElement('p');
      empty.className = 'search-hint';
      empty.textContent = allEntries.length
        ? 'Nenhum registro encontrado para essa busca.'
        : 'Nenhum capítulo registrado ainda.';
      historyList.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    for (const h of filtered.slice(0, 200)) {
      const row = document.createElement('div');
      row.className = 'history-item';

      const left = document.createElement('span');
      left.className = 'history-chap';
      left.textContent = `${h.title} — Cap. ${h.chapter}`;

      const right = document.createElement('span');
      right.className = 'history-date';
      right.textContent = h.readAt ? new Date(h.readAt).toLocaleString('pt-BR') : '';
      row.append(left, right);

      const targetUrl =
        h.url ||
        (globalThis.SiteRules && h.seriesUrl
          ? globalThis.SiteRules.ensureChapterUrl(h.seriesUrl, h.chapter, null)
          : h.seriesUrl);
      if (targetUrl) {
        const link = document.createElement('a');
        link.className = 'history-item-link';
        link.href = targetUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.innerHTML = `Abrir ${heroIcon('external', 13)}`;
        row.appendChild(link);
      }
      frag.appendChild(row);
    }
    historyList.appendChild(frag);
  };

  const openGlobalHistoryModal = (initialQuery = '') => {
    if (!historyModal || !historyList) return;
    const query = typeof initialQuery === 'string' ? initialQuery : '';
    if (historyModalTitle) {
      historyModalTitle.textContent = query ? `Histórico: ${query}` : 'Histórico Geral de Leituras';
    }
    const historySearchInput = $('historySearchInput');
    if (historySearchInput) {
      historySearchInput.value = query;
      historySearchInput.oninput = () => renderGlobalHistory(historySearchInput.value);
    }
    renderGlobalHistory(query);
    historyModal.classList.remove('hidden');
  };

  if (globalHistoryBtn) {
    globalHistoryBtn.addEventListener('click', () => openGlobalHistoryModal(''));
  }

  const closeHistoryModal = () => {
    if (historyModal) historyModal.classList.add('hidden');
  };

  if (closeHistoryModalBtn) closeHistoryModalBtn.addEventListener('click', closeHistoryModal);
  if (historyModal) {
    historyModal.addEventListener('click', (e) => {
      if (e.target === historyModal) closeHistoryModal();
    });
  }

  const WEEKDAYS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];

  const closeScheduleModal = () => {
    if (scheduleModal) scheduleModal.classList.add('hidden');
  };

  const renderScheduleModal = () => {
    if (!scheduleList) return;
    scheduleList.innerHTML = '';
    const periodLabels = {
      quinzenal: 'Quinzenal',
      mensal: 'Mensal',
      bimonthly: 'Bimestral',
      hiato: 'Hiato',
      sem_periodicidade: 'Sem periodicidade',
      ...(globalThis.ReadingExtras?.RELEASE_PERIODICITIES || {})
    };
    const todayIdx = new Date().getDay();
    const groups = new Map();
    for (let d = 0; d < 7; d++) groups.set(d, []);
    const otherPeriodItems = [];

    for (const item of readings) {
      const parsed = globalThis.ReadingExtras?.parseReleaseSchedule
        ? globalThis.ReadingExtras.parseReleaseSchedule(item.releaseDay)
        : { days: item.releaseDay !== '' && item.releaseDay != null ? [String(item.releaseDay)] : [], periodicity: '' };
      if (parsed.days.length > 0) {
        for (const dStr of parsed.days) {
          const day = Number(dStr);
          if (Number.isInteger(day) && day >= 0 && day <= 6) {
            groups.get(day).push({ item, periodicity: parsed.periodicity });
          }
        }
      } else if (parsed.periodicity) {
        otherPeriodItems.push({ item, periodicity: parsed.periodicity });
      }
    }

    let totalScheduled = 0;
    const frag = document.createDocumentFragment();
    for (let d = 0; d < 7; d++) {
      const entries = groups.get(d);
      if (!entries.length) continue;
      totalScheduled += entries.length;
      entries.sort((a, b) => (a.item.title || '').localeCompare(b.item.title || '', 'pt-BR'));

      const dayBox = document.createElement('div');
      dayBox.className = `schedule-day${d === todayIdx ? ' today' : ''}`;

      const header = document.createElement('div');
      header.className = 'schedule-day-header';
      const dayName = document.createElement('span');
      dayName.textContent = `${WEEKDAYS[d]} (${entries.length})`;
      header.appendChild(dayName);
      if (d === todayIdx) {
        const badge = document.createElement('span');
        badge.className = 'schedule-today-badge';
        badge.textContent = 'Hoje';
        header.appendChild(badge);
      }
      dayBox.appendChild(header);

      const itemsWrap = document.createElement('div');
      itemsWrap.className = 'schedule-items';
      for (const { item, periodicity } of entries) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'schedule-item-btn';
        const titleSpan = document.createElement('span');
        const periodLabel = periodicity && periodLabels[periodicity];
        titleSpan.textContent = periodLabel ? `${item.title || 'Sem título'} (${periodLabel})` : (item.title || 'Sem título');
        const chapSpan = document.createElement('span');
        chapSpan.className = 'schedule-item-chap';
        chapSpan.textContent = item.chapter ? `Cap. ${item.chapter}` : (item.status || 'Lendo');
        btn.append(titleSpan, chapSpan);
        btn.addEventListener('click', () => {
          closeScheduleModal();
          openEditModal(item);
        });
        itemsWrap.appendChild(btn);
      }
      dayBox.appendChild(itemsWrap);
      frag.appendChild(dayBox);
    }

    if (otherPeriodItems.length > 0) {
      totalScheduled += otherPeriodItems.length;
      otherPeriodItems.sort((a, b) => (a.item.title || '').localeCompare(b.item.title || '', 'pt-BR'));
      const otherBox = document.createElement('div');
      otherBox.className = 'schedule-day';
      const header = document.createElement('div');
      header.className = 'schedule-day-header';
      const titleSpan = document.createElement('span');
      titleSpan.textContent = `Outras periodicidades (${otherPeriodItems.length})`;
      header.appendChild(titleSpan);
      otherBox.appendChild(header);

      const itemsWrap = document.createElement('div');
      itemsWrap.className = 'schedule-items';
      for (const { item, periodicity } of otherPeriodItems) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'schedule-item-btn';
        const tSpan = document.createElement('span');
        const periodLabel = periodLabels[periodicity] || periodicity;
        tSpan.textContent = `${item.title || 'Sem título'} (${periodLabel})`;
        const chapSpan = document.createElement('span');
        chapSpan.className = 'schedule-item-chap';
        chapSpan.textContent = item.chapter ? `Cap. ${item.chapter}` : (item.status || 'Lendo');
        btn.append(tSpan, chapSpan);
        btn.addEventListener('click', () => {
          closeScheduleModal();
          openEditModal(item);
        });
        itemsWrap.appendChild(btn);
      }
      otherBox.appendChild(itemsWrap);
      frag.appendChild(otherBox);
    }

    if (!totalScheduled) {
      const empty = document.createElement('p');
      empty.className = 'search-hint';
      empty.textContent = 'Nenhuma obra com agenda de lançamento definida.';
      scheduleList.appendChild(empty);
      return;
    }
    scheduleList.appendChild(frag);
  };

  const openScheduleModal = () => {
    if (!scheduleModal) return;
    renderScheduleModal();
    scheduleModal.classList.remove('hidden');
  };

  if (openScheduleBtn) openScheduleBtn.addEventListener('click', openScheduleModal);
  if (closeScheduleModalBtn) closeScheduleModalBtn.addEventListener('click', closeScheduleModal);
  if (scheduleModal) {
    scheduleModal.addEventListener('click', (e) => {
      if (e.target === scheduleModal) closeScheduleModal();
    });
  }

  // Notifications State & Modal
  const updateNotificationsBadge = () => {
    if (!notificationsBadge) return;
    const unreadCount = notifications.filter((n) => !n.isRead).length;
    if (unreadCount > 0) {
      notificationsBadge.textContent = unreadCount > 99 ? '99+' : String(unreadCount);
      notificationsBadge.classList.remove('hidden');
    } else {
      notificationsBadge.textContent = '0';
      notificationsBadge.classList.add('hidden');
    }
  };

  const saveNotifications = () => {
    try {
      localStorage.setItem(NOTIFS_STORAGE_KEY, JSON.stringify(notifications));
    } catch {}
    updateNotificationsBadge();
  };

  const loadNotifications = () => {
    try {
      const raw = localStorage.getItem(NOTIFS_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      notifications = Array.isArray(parsed) ? parsed : [];
    } catch {
      notifications = [];
    }
    updateNotificationsBadge();
  };

  const syncSingleNotification = (notif) => {
    if (!notif || typeof window.SupabaseSync?.upsertNotification !== 'function') return;
    syncCloudAction(
      () => window.SupabaseSync.upsertNotification(notif),
      'pwa:notifUpsert',
      'notifications'
    );
  };

  const deleteSingleNotification = (id) => {
    notifications = notifications.filter((n) => n.id !== id);
    saveNotifications();
    renderNotificationsModal();
    if (typeof window.SupabaseSync?.deleteNotification === 'function') {
      syncCloudAction(
        () => window.SupabaseSync.deleteNotification(id),
        'pwa:notifDelete',
        'notifications'
      );
    }
  };

  const addNotification = (payload) => {
    if (!payload?.id) return null;
    const existing = notifications.find((n) => n.id === payload.id);
    if (existing) return existing;
    const now = Date.now();
    const notif = {
      id: payload.id,
      type: payload.type || 'info',
      title: payload.title || 'Notificação',
      message: payload.message || '',
      url: payload.url || '',
      isRead: Boolean(payload.isRead),
      createdAt: payload.createdAt || now,
      updatedAt: payload.updatedAt || now
    };
    notifications.unshift(notif);
    if (notifications.length > 200) {
      notifications = notifications.slice(0, 200);
    }
    saveNotifications();
    if (notificationsModal && !notificationsModal.classList.contains('hidden')) {
      renderNotificationsModal();
    }
    return notif;
  };

  const addSystemNotification = ({ type = 'info', title = 'Sistema', message = '', url = '' } = {}) => {
    const id = `sys_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const notif = addNotification({ id, type, title, message, url });
    if (notif) syncSingleNotification(notif);
    return notif;
  };

  const closeNotificationsModal = () => {
    notifSelectMode = false;
    selectedNotifIds.clear();
    if (selectNotifsBtn) selectNotifsBtn.classList.remove('active');
    if (notificationsModal) notificationsModal.classList.add('hidden');
  };

  const renderNotificationsModal = () => {
    if (!notificationsList) return;
    notificationsList.innerHTML = '';
    const sorted = [...notifications].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    if (!sorted.length) {
      const empty = document.createElement('p');
      empty.className = 'search-hint';
      empty.textContent = 'Nenhuma notificação por enquanto.';
      notificationsList.appendChild(empty);
      return;
    }

    const resolveNotifKind = (n) => {
      const t = String(n?.type || '').toLowerCase();
      if (t === 'error') return { kind: 'error', label: 'Erro', icon: 'alert' };
      if (t === 'chapter' || t === 'new_chapter') return { kind: 'chapter', label: 'Novo Cap.', icon: 'sparkles' };
      return { kind: 'warn', label: 'Aviso', icon: 'info' };
    };

    const frag = document.createDocumentFragment();
    for (const notif of sorted) {
      const { kind, label, icon } = resolveNotifKind(notif);
      const isSelected = notifSelectMode && selectedNotifIds.has(notif.id);
      const card = document.createElement('div');
      card.className = `notif-card notif-kind-${kind}${notif.isRead ? '' : ' unread'}${isSelected ? ' selected' : ''}${notif.url || notifSelectMode ? ' clickable' : ''}`;

      const topRow = document.createElement('div');
      topRow.className = 'notif-card-top';

      const topLeft = document.createElement('div');
      topLeft.className = 'notif-card-top-left';

      if (notifSelectMode) {
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.className = 'notif-select-cb';
        cb.checked = isSelected;
        cb.setAttribute('aria-label', `Selecionar notificação ${notif.title || ''}`);
        cb.addEventListener('click', (e) => e.stopPropagation());
        cb.addEventListener('change', () => {
          if (cb.checked) selectedNotifIds.add(notif.id);
          else selectedNotifIds.delete(notif.id);
          card.classList.toggle('selected', cb.checked);
        });
        topLeft.appendChild(cb);
      }

      const badge = document.createElement('span');
      badge.className = `notif-type-badge kind-${kind}`;
      badge.innerHTML = `${heroIcon(icon, 11)}<span>${label}</span>`;
      topLeft.appendChild(badge);

      const meta = document.createElement('div');
      meta.className = 'notif-card-meta';
      const ts = Number(notif.createdAt || notif.updatedAt || Date.now());
      meta.textContent = new Date(ts).toLocaleString('pt-BR', {
        dateStyle: 'short',
        timeStyle: 'short'
      });
      topLeft.appendChild(meta);

      const actions = document.createElement('div');
      actions.className = 'notif-card-actions';

      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'notif-action-btn';
      toggleBtn.textContent = notif.isRead ? 'Não lida' : 'Lida';
      toggleBtn.title = notif.isRead ? 'Marcar como não lida' : 'Marcar como lida';
      toggleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        notif.isRead = !notif.isRead;
        notif.updatedAt = Date.now();
        saveNotifications();
        renderNotificationsModal();
        syncSingleNotification(notif);
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'notif-action-btn notif-delete-btn';
      delBtn.innerHTML = heroIcon('close', 14);
      delBtn.title = 'Excluir notificação';
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        selectedNotifIds.delete(notif.id);
        deleteSingleNotification(notif.id);
      });

      actions.append(toggleBtn, delBtn);
      topRow.append(topLeft, actions);

      const body = document.createElement('div');
      body.className = 'notif-card-body';

      const title = document.createElement('div');
      title.className = 'notif-card-title';
      title.textContent = notif.title || 'Notificação';
      body.appendChild(title);

      if (notif.message) {
        const msg = document.createElement('div');
        msg.className = 'notif-card-msg';
        msg.textContent = notif.message;
        body.appendChild(msg);
      }

      card.append(topRow, body);

      if (notifSelectMode) {
        card.addEventListener('click', (e) => {
          if (e.target.closest('button, input')) return;
          if (selectedNotifIds.has(notif.id)) selectedNotifIds.delete(notif.id);
          else selectedNotifIds.add(notif.id);
          const cb = card.querySelector('.notif-select-cb');
          const nextChecked = selectedNotifIds.has(notif.id);
          if (cb) cb.checked = nextChecked;
          card.classList.toggle('selected', nextChecked);
        });
      } else if (notif.url) {
        card.addEventListener('click', () => {
          window.open(notif.url, '_blank', 'noopener');
          if (!notif.isRead) {
            notif.isRead = true;
            notif.updatedAt = Date.now();
            saveNotifications();
            renderNotificationsModal();
            syncSingleNotification(notif);
          }
        });
      }

      frag.appendChild(card);
    }
    notificationsList.appendChild(frag);
  };

  const openNotificationsModal = () => {
    if (!notificationsModal) return;
    renderNotificationsModal();
    notificationsModal.classList.remove('hidden');
  };

  if (notificationsBtn) notificationsBtn.addEventListener('click', openNotificationsModal);
  if (closeNotificationsBtn) closeNotificationsBtn.addEventListener('click', closeNotificationsModal);
  if (notificationsModal) {
    notificationsModal.addEventListener('click', (e) => {
      if (e.target === notificationsModal) closeNotificationsModal();
    });
  }
  if (selectNotifsBtn) {
    selectNotifsBtn.addEventListener('click', () => {
      notifSelectMode = !notifSelectMode;
      if (!notifSelectMode) selectedNotifIds.clear();
      selectNotifsBtn.classList.toggle('active', notifSelectMode);
      renderNotificationsModal();
    });
  }
  if (markAllNotifsReadBtn) {
    markAllNotifsReadBtn.addEventListener('click', () => {
      const hasSelection = selectedNotifIds.size >= 1;
      const now = Date.now();
      const updated = [];
      for (const n of notifications) {
        if (hasSelection && !selectedNotifIds.has(n.id)) continue;
        if (!n.isRead) {
          n.isRead = true;
          n.updatedAt = now;
          updated.push(n);
        }
      }
      if (!updated.length) return;
      if (hasSelection) selectedNotifIds.clear();
      saveNotifications();
      renderNotificationsModal();
      for (const n of updated) {
        syncSingleNotification(n);
      }
    });
  }
  if (clearAllNotifsBtn) {
    clearAllNotifsBtn.addEventListener('click', () => {
      if (!notifications.length) return;
      const hasSelection = selectedNotifIds.size >= 1;
      const targetIds = hasSelection
        ? notifications.filter((n) => selectedNotifIds.has(n.id)).map((n) => n.id).filter(Boolean)
        : notifications.map((n) => n.id).filter(Boolean);
      if (!targetIds.length) return;
      if (hasSelection) {
        const removeSet = new Set(targetIds);
        notifications = notifications.filter((n) => !removeSet.has(n.id));
        selectedNotifIds.clear();
      } else {
        notifications = [];
      }
      saveNotifications();
      renderNotificationsModal();
      if (typeof window.SupabaseSync?.deleteNotification === 'function') {
        for (const id of targetIds) {
          syncCloudAction(
            () => window.SupabaseSync.deleteNotification(id),
            'pwa:notifDelete',
            'notifications'
          );
        }
      }
    });
  }

  const parseTags = (raw) =>
    String(raw || '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

  const populateTagFilter = () => {
    if (!filterTag) return;
    const prev = filterTag.value;
    const tagMap = new Map();
    for (const item of readings) {
      for (const tag of parseTags(item.tags)) {
        const key = tag.toLowerCase();
        if (!tagMap.has(key)) tagMap.set(key, tag);
      }
    }
    const sorted = Array.from(tagMap.values()).sort((a, b) => a.localeCompare(b, 'pt-BR'));
    filterTag.innerHTML = '<option value="">Todas as tags</option>';
    for (const tag of sorted) {
      const opt = document.createElement('option');
      opt.value = tag;
      opt.textContent = tag;
      filterTag.appendChild(opt);
    }
    const hasPrev = sorted.some((t) => t.toLowerCase() === prev.toLowerCase());
    filterTag.value = hasPrev ? sorted.find((t) => t.toLowerCase() === prev.toLowerCase()) : '';
  };

  const searchableSelectRegistry = new WeakMap();

  const syncSearchableSelect = (selectEl) => {
    const api = searchableSelectRegistry.get(selectEl);
    if (api) api.sync();
  };

  const initSearchableSelect = (selectEl, { searchPlaceholder = 'Buscar...' } = {}) => {
    if (!selectEl || searchableSelectRegistry.has(selectEl)) return;
    const parent = selectEl.parentNode;
    if (!parent) return;

    const wrapper = document.createElement('div');
    wrapper.className = 'searchable-select';
    parent.insertBefore(wrapper, selectEl);
    wrapper.appendChild(selectEl);
    selectEl.classList.add('searchable-select-native');
    selectEl.tabIndex = -1;

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'searchable-select-trigger';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');

    const labelSpan = document.createElement('span');
    labelSpan.className = 'searchable-select-label';
    const caret = document.createElement('span');
    caret.className = 'searchable-select-caret';
    caret.textContent = '▾';
    trigger.append(labelSpan, caret);

    const menu = document.createElement('div');
    menu.className = 'searchable-select-menu hidden';

    const searchBox = document.createElement('input');
    searchBox.type = 'search';
    searchBox.className = 'searchable-select-search';
    searchBox.placeholder = searchPlaceholder;
    searchBox.setAttribute('aria-label', searchPlaceholder);

    const optionsList = document.createElement('div');
    optionsList.className = 'searchable-select-options';
    optionsList.setAttribute('role', 'listbox');

    menu.append(searchBox, optionsList);
    wrapper.append(trigger, menu);

    const renderOptions = () => {
      const q = searchBox.value.trim().toLowerCase();
      const qNorm = normalizeText(q);
      const opts = Array.from(selectEl.options);
      optionsList.innerHTML = '';

      const allOpt = opts.find((o) => o.value === '');
      const restOpts = opts.filter((o) => o.value !== '');
      const matching = restOpts.filter((o) => {
        if (!q) return true;
        const txt = o.textContent.toLowerCase();
        if (txt.includes(q)) return true;
        return qNorm ? normalizeText(o.textContent).includes(qNorm) : false;
      });

      const toShow = allOpt ? [allOpt, ...matching] : matching;
      if (toShow.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'searchable-select-empty';
        empty.textContent = 'Nenhum resultado';
        optionsList.appendChild(empty);
        return;
      }

      for (const opt of toShow) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `searchable-select-option${opt.value === selectEl.value ? ' selected' : ''}`;
        btn.textContent = opt.textContent;
        btn.setAttribute('role', 'option');
        btn.setAttribute('aria-selected', String(opt.value === selectEl.value));
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          selectEl.value = opt.value;
          closeMenu();
          sync();
          selectEl.dispatchEvent(new Event('change', { bubbles: true }));
        });
        optionsList.appendChild(btn);
      }

      if (q && matching.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'searchable-select-empty';
        empty.textContent = 'Nenhum item encontrado';
        optionsList.appendChild(empty);
      }
    };

    const sync = () => {
      const selectedOpt = Array.from(selectEl.options).find((o) => o.value === selectEl.value);
      labelSpan.textContent = selectedOpt ? selectedOpt.textContent : (selectEl.options[0]?.textContent || 'Todos');
      if (!menu.classList.contains('hidden')) {
        renderOptions();
      }
    };

    const closeMenu = () => {
      menu.classList.add('hidden');
      wrapper.classList.remove('open');
      trigger.setAttribute('aria-expanded', 'false');
    };

    const openMenu = () => {
      document.querySelectorAll('.searchable-select.open').forEach((other) => {
        if (other !== wrapper) {
          other.classList.remove('open');
          const m = other.querySelector('.searchable-select-menu');
          if (m) m.classList.add('hidden');
          const t = other.querySelector('.searchable-select-trigger');
          if (t) t.setAttribute('aria-expanded', 'false');
        }
      });
      searchBox.value = '';
      menu.classList.remove('hidden');
      wrapper.classList.add('open');
      trigger.setAttribute('aria-expanded', 'true');
      renderOptions();
      searchBox.focus();
    };

    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      if (menu.classList.contains('hidden')) openMenu();
      else closeMenu();
    });

    searchBox.addEventListener('input', renderOptions);
    searchBox.addEventListener('click', (e) => e.stopPropagation());
    searchBox.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeMenu();
        trigger.focus();
      }
    });

    document.addEventListener('click', (e) => {
      if (!wrapper.contains(e.target)) closeMenu();
    });

    searchableSelectRegistry.set(selectEl, { sync, closeMenu });
    sync();
  };

  initSearchableSelect(genreFilter, { searchPlaceholder: 'Buscar gênero...' });
  initSearchableSelect(filterAuthorSelect, { searchPlaceholder: 'Buscar autor...' });
  initSearchableSelect(siteFilter, { searchPlaceholder: 'Buscar site...' });

  const populateGenreFilter = () => {
    if (!genreFilter) return;
    const prev = genreFilter.value;
    const genreMap = new Map();
    for (const item of readings) {
      for (const g of parseTags(item.genres)) {
        const key = g.toLowerCase();
        if (!genreMap.has(key)) genreMap.set(key, g);
      }
    }
    const sorted = Array.from(genreMap.values()).sort((a, b) => a.localeCompare(b, 'pt-BR'));
    genreFilter.innerHTML = '<option value="">Todos os gêneros</option>';
    for (const g of sorted) {
      const opt = document.createElement('option');
      opt.value = g;
      opt.textContent = g;
      genreFilter.appendChild(opt);
    }
    const found = prev ? sorted.find((g) => g.toLowerCase() === prev.toLowerCase()) : '';
    genreFilter.value = found || '';
    syncSearchableSelect(genreFilter);
  };

  const populateAuthorFilter = () => {
    if (!filterAuthorSelect) return;
    const authorMap = new Map();
    for (const item of readings) {
      const a = String(item.author || '').trim();
      if (a && !authorMap.has(a.toLowerCase())) authorMap.set(a.toLowerCase(), a);
    }
    const sorted = Array.from(authorMap.values()).sort((a, b) => a.localeCompare(b, 'pt-BR'));
    filterAuthorSelect.innerHTML = '<option value="">Autor (todos)</option>';
    for (const a of sorted) {
      const opt = document.createElement('option');
      opt.value = a;
      opt.textContent = a;
      filterAuthorSelect.appendChild(opt);
    }
    let matched = '';
    if (filterAuthor) {
      const normFilter = normalizeText(filterAuthor);
      matched =
        sorted.find((a) =>
          normFilter ? normalizeText(a) === normFilter : a.toLowerCase().trim() === filterAuthor.toLowerCase().trim()
        ) || '';
    }
    filterAuthorSelect.value = matched;
    syncSearchableSelect(filterAuthorSelect);
  };

  const populateSiteFilter = () => {
    if (!siteFilter) return;
    const prev = siteFilter.value;
    const siteMap = new Map();
    for (const item of readings) {
      const s = String(item.publisher || '').trim();
      if (s && !siteMap.has(s.toLowerCase())) siteMap.set(s.toLowerCase(), s);
    }
    const sorted = Array.from(siteMap.values()).sort((a, b) => a.localeCompare(b, 'pt-BR'));
    siteFilter.innerHTML = '<option value="">Todos os sites</option>';
    for (const s of sorted) {
      const opt = document.createElement('option');
      opt.value = s;
      opt.textContent = s;
      siteFilter.appendChild(opt);
    }
    const found = prev ? sorted.find((s) => s.toLowerCase() === prev.toLowerCase()) : '';
    siteFilter.value = found || '';
    syncSearchableSelect(siteFilter);
  };

  const populateSiteStatusFilter = () => {
    if (!filterSiteStatus) return;
    const prev = filterSiteStatus.value;
    const defaults = ['On Going', 'Hiatus', 'Completa', 'Dropped', 'Parada', 'Cancelada', 'Axed'];
    const map = new Map();
    for (const st of defaults) map.set(st.toLowerCase(), st);
    for (const item of readings) {
      const st = String(item.siteStatus || '').trim();
      if (st && !map.has(st.toLowerCase())) map.set(st.toLowerCase(), st);
    }
    filterSiteStatus.innerHTML = '<option value="">Todos (site)</option>';
    for (const st of map.values()) {
      const opt = document.createElement('option');
      opt.value = st;
      opt.textContent = st;
      filterSiteStatus.appendChild(opt);
    }
    const found = Array.from(map.values()).find((st) => st.toLowerCase() === prev.toLowerCase());
    filterSiteStatus.value = found || '';
  };

  const updateActiveFiltersBadge = () => {
    const badge = $('activeFiltersBadge');
    if (!badge) return;
    let count = 0;
    if (filterType && filterType.value) count++;
    if (filterStatus && filterStatus.value) count++;
    if (filterSiteStatus && filterSiteStatus.value) count++;
    if (filterTag && filterTag.value) count++;
    if (genreFilter && genreFilter.value) count++;
    if (siteFilter && siteFilter.value) count++;
    if (filterFavOnly) count++;
    if (filterTodayOnly) count++;
    if (filterStalledOnly) count++;
    if (filterLetter) count++;
    if (filterAuthor) count++;
    badge.textContent = String(count);
    badge.classList.toggle('hidden', count === 0);
  };

  const toggleFiltersBtn = $('toggleFiltersBtn');
  const filtersAccordion = $('filtersAccordion');
  if (toggleFiltersBtn && filtersAccordion) {
    toggleFiltersBtn.addEventListener('click', () => {
      const isOpen = filtersAccordion.classList.toggle('open');
      toggleFiltersBtn.setAttribute('aria-expanded', String(isOpen));
    });
  }

  const updateClearFiltersBtn = () => {
    updateActiveFiltersBadge();
    if (!clearFiltersBtn) return;
    const hasFilters = Boolean(
      searchInput.value.trim() ||
      filterType.value ||
      filterStatus.value ||
      (filterSiteStatus && filterSiteStatus.value) ||
      (filterTag && filterTag.value) ||
      (genreFilter && genreFilter.value) ||
      (siteFilter && siteFilter.value) ||
      filterFavOnly ||
      filterTodayOnly ||
      filterStalledOnly ||
      filterLetter ||
      filterAuthor
    );
    clearFiltersBtn.classList.toggle('hidden', !hasFilters);
  };

  const updateBulkBar = () => {
    if (!bulkActionsBar || !bulkSelectedCount) return;
    bulkActionsBar.classList.toggle('hidden', !selectMode);
    bulkSelectedCount.textContent = `${selectedIds.size} selecionada(s)`;
  };

  // Render List
  const jumpToReading = (targetId, targetTitle = '') => {
    if (!targetId) return;
    let targetCard = Array.from(listContainer.children).find((el) => el.dataset?.readingId === targetId);
    if (!targetCard) {
      searchInput.value = '';
      filterType.value = '';
      filterStatus.value = '';
      if (filterSiteStatus) filterSiteStatus.value = '';
      if (filterTag) filterTag.value = '';
      if (genreFilter) genreFilter.value = '';
      if (siteFilter) siteFilter.value = '';
      filterFavOnly = false;
      filterTodayOnly = false;
      filterStalledOnly = false;
      filterLetter = '';
      filterAuthor = '';
      if (filterAuthorSelect) filterAuthorSelect.value = '';
      statusChips.forEach((c) => c.classList.toggle('active', c.dataset.status === ''));
      if (filterFavChip) filterFavChip.classList.remove('active');
      if (filterTodayChip) filterTodayChip.classList.remove('active');
      if (filterStalledChip) filterStalledChip.classList.remove('active');
      if (letterFilterBar) {
        letterFilterBar.querySelectorAll('.letter-btn').forEach((btn) => {
          btn.classList.toggle('active', btn.dataset.letter === '');
        });
      }
      renderList();
      targetCard = Array.from(listContainer.children).find((el) => el.dataset?.readingId === targetId);
    }
    if (!targetCard) {
      showToast(targetTitle ? `Obra "${targetTitle}" não encontrada.` : 'Obra não encontrada.');
      return;
    }
    targetCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
    targetCard.classList.remove('card-highlight');
    void targetCard.offsetWidth;
    targetCard.classList.add('card-highlight');
    setTimeout(() => targetCard.classList.remove('card-highlight'), 1800);
  };

  const renderList = () => {
    if (navListCount) navListCount.textContent = String(readings.length);
    populateTagFilter();
    populateGenreFilter();
    populateAuthorFilter();
    populateSiteFilter();
    populateSiteStatusFilter();
    updateClearFiltersBtn();
    updateBulkBar();
    const query = normalizeSearch(searchInput.value);
    const fType = filterType.value;
    const fStatus = filterStatus.value;
    const fSiteStatus = filterSiteStatus ? filterSiteStatus.value : '';
    const fTag = filterTag ? filterTag.value : '';
    const fGenre = genreFilter ? genreFilter.value : '';
    const fSite = siteFilter ? siteFilter.value : '';
    const sortMode = sortBy.value;
    const dirMul = sortDir === 'asc' ? -1 : 1;

    if (statsPanel && !statsPanel.classList.contains('hidden')) {
      renderStats();
    }

    const filtered = readings
      .filter((item) => {
        if (filterFavOnly && !item.isFavorite) return false;
        if (filterTodayOnly) {
          const isToday = globalThis.ReadingExtras?.isReleaseToday
            ? globalThis.ReadingExtras.isReleaseToday(item.releaseDay)
            : String(item.releaseDay ?? '') === String(new Date().getDay());
          if (!isToday) return false;
        }
        if (
          filterStalledOnly &&
          (!globalThis.ReadingExtras?.isStalledReading || !globalThis.ReadingExtras.isStalledReading(item, 30))
        ) {
          return false;
        }
        if (fType && item.type !== fType) return false;
        if (fStatus && item.status !== fStatus) return false;
        if (fSiteStatus && (item.siteStatus || '').toLowerCase() !== fSiteStatus.toLowerCase()) return false;
        if (fTag) {
          const itemTags = parseTags(item.tags).map((t) => t.toLowerCase());
          if (!itemTags.includes(fTag.toLowerCase())) return false;
        }
        if (fGenre) {
          const itemGenres = parseTags(item.genres).map((g) => g.toLowerCase());
          if (!itemGenres.includes(fGenre.toLowerCase())) return false;
        }
        if (fSite) {
          const normItemSite = normalizeText(item.publisher);
          const normFilterSite = normalizeText(fSite);
          if (
            normFilterSite
              ? normItemSite !== normFilterSite
              : String(item.publisher || '').trim().toLowerCase() !== fSite.trim().toLowerCase()
          ) {
            return false;
          }
        }
        if (filterAuthor) {
          const normItemAuthor = normalizeText(item.author);
          const normFilterAuthor = normalizeText(filterAuthor);
          if (
            normFilterAuthor
              ? normItemAuthor !== normFilterAuthor
              : String(item.author || '').trim().toLowerCase() !== filterAuthor.trim().toLowerCase()
          ) {
            return false;
          }
        }
        if (filterLetter) {
          const firstChar = String(item.title || '')
            .trim()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toUpperCase()
            .charAt(0);
          if (filterLetter === '#') {
            if (/^[A-Z]$/.test(firstChar)) return false;
          } else if (firstChar !== filterLetter) {
            return false;
          }
        }
        if (query) {
          const altTitleText = Array.isArray(item.altTitles)
            ? item.altTitles.map((a) => a?.title).filter(Boolean).join(' ')
            : '';
          const hay = normalizeSearch(
            `${item.title} ${altTitleText} ${item.publisher} ${item.author} ${item.genres} ${item.tags} ${item.siteStatus || ''} ${item.notes}`
          );
          if (!hay.includes(query)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const favDiff = (b.isFavorite ? 1 : 0) - (a.isFavorite ? 1 : 0);
        if (favDiff !== 0) return favDiff;
        if (sortMode === 'title') return dirMul * (a.title || '').localeCompare(b.title || '', 'pt-BR');
        if (sortMode === 'chapter') return dirMul * ((parseFloat(b.chapter) || 0) - (parseFloat(a.chapter) || 0));
        if (sortMode === 'rating') return dirMul * ((b.rating || 0) - (a.rating || 0));
        return dirMul * ((b.updatedAt || 0) - (a.updatedAt || 0));
      });

    listContainer.innerHTML = '';
    if (filtered.length === 0) {
      emptyState.classList.remove('hidden');
      return;
    }
    emptyState.classList.add('hidden');

    const frag = document.createDocumentFragment();
    for (const item of filtered) {
      const itemHost = (() => {
        try {
          return new URL(item.url).hostname.replace(/^www\./i, '').toLowerCase();
        } catch {
          return '';
        }
      })();
      const cardHref =
        globalThis.SiteRules && item.chapter
          ? globalThis.SiteRules.ensureChapterUrl(item.url, item.chapter, null)
          : item.url;

      const card = document.createElement('article');
      card.className = `card${selectMode ? ' is-select-mode' : ''}${selectMode && selectedIds.has(item.id) ? ' selected' : ''}`;
      const wsCat = globalThis.ReadingExtras?.getWorkStatusCategory
        ? globalThis.ReadingExtras.getWorkStatusCategory(item.siteStatus)
        : '';
      if (wsCat) card.classList.add('card-work-status-' + wsCat);
      if (item.id) card.dataset.readingId = item.id;
      card.addEventListener('click', (e) => {
        if (selectMode) {
          if (e.target.closest('a, button')) return;
          if (selectedIds.has(item.id)) {
            selectedIds.delete(item.id);
          } else {
            selectedIds.add(item.id);
          }
          const cb = card.querySelector('.card-select-cb');
          if (cb) cb.checked = selectedIds.has(item.id);
          card.classList.toggle('selected', selectedIds.has(item.id));
          updateBulkBar();
          return;
        }
        if (e.target.closest('a, button, input, .card-actions')) return;
        if (cardHref) window.open(cardHref, '_blank', 'noopener');
      });

      const coverDiv = document.createElement('div');
      coverDiv.className = 'card-cover card-cover-wrap';
      if (selectMode) {
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.className = 'card-select-cb';
        cb.checked = selectedIds.has(item.id);
        cb.setAttribute('aria-label', `Selecionar ${item.title}`);
        cb.addEventListener('click', (e) => e.stopPropagation());
        cb.addEventListener('change', () => {
          if (cb.checked) selectedIds.add(item.id);
          else selectedIds.delete(item.id);
          card.classList.toggle('selected', cb.checked);
          updateBulkBar();
        });
        coverDiv.appendChild(cb);
      }

      const cleanCoverUrl = normalizeCoverUrl(item.coverUrl);
      if (cleanCoverUrl) {
        const spinner = document.createElement('div');
        spinner.className = 'cover-loading-spinner';
        spinner.setAttribute('aria-hidden', 'true');
        coverDiv.appendChild(spinner);

        const img = document.createElement('img');
        img.referrerPolicy = 'no-referrer';
        img.alt = '';
        img.loading = 'lazy';
        const nonce = coverRetryNonces.get(item.id) || 0;
        let activeStrategy = getCoverStrategy(cleanCoverUrl) || 'direct';
        img.src = resolveCoverSrc(cleanCoverUrl, activeStrategy, nonce);
        img.onload = () => {
          spinner.remove();
          setCoverStrategy(cleanCoverUrl, activeStrategy);
        };
        img.onerror = () => {
          if (activeStrategy === 'direct') {
            activeStrategy = 'wsrv';
            img.src = resolveCoverSrc(cleanCoverUrl, 'wsrv', nonce);
            return;
          }
          spinner.remove();
          img.remove();
          const fallbackIcon = document.createElement('span');
          fallbackIcon.innerHTML = heroIcon('book', 28);
          coverDiv.appendChild(fallbackIcon);
          const recoverBtn = document.createElement('button');
          recoverBtn.type = 'button';
          recoverBtn.className = 'cover-recover-btn';
          recoverBtn.title = 'Recuperar capa';
          recoverBtn.setAttribute('aria-label', 'Recuperar capa');
          recoverBtn.innerHTML = `${heroIcon('refresh', 14)}<span>Recuperar</span>`;
          recoverBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            openCoverRecoveryModal(item);
          });
          coverDiv.appendChild(recoverBtn);
        };
        coverDiv.appendChild(img);
      } else {
        const fallbackIcon = document.createElement('span');
        fallbackIcon.innerHTML = heroIcon('book', 28);
        coverDiv.appendChild(fallbackIcon);
      }

      const makeFilterPill = (el, filterTitle, handler) => {
        el.classList.add('pill-filterable');
        el.title = filterTitle;
        el.setAttribute('role', 'button');
        el.tabIndex = 0;
        const trigger = (e) => {
          e.stopPropagation();
          handler();
        };
        el.addEventListener('click', trigger);
        el.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            trigger(e);
          }
        });
      };

      const statusVal = item.status || 'Lendo';
      const statusPill = document.createElement('span');
      statusPill.className = `pill pill-status-${statusVal} card-cover-status`;
      statusPill.textContent = statusVal;
      makeFilterPill(statusPill, `Filtrar por status: ${statusVal}`, () => {
        if (filterStatus) {
          filterStatus.value = filterStatus.value === statusVal ? '' : statusVal;
          statusChips.forEach((c) => c.classList.toggle('active', c.dataset.status === filterStatus.value));
          renderList();
        }
      });
      coverDiv.appendChild(statusPill);

      const favBtn = document.createElement('button');
      favBtn.type = 'button';
      favBtn.className = `fav-btn card-cover-fav${item.isFavorite ? ' active' : ''}`;
      favBtn.innerHTML = heroIcon(item.isFavorite ? 'star' : 'starOutline', 14);
      favBtn.title = item.isFavorite ? 'Remover dos favoritos' : 'Favoritar';
      favBtn.setAttribute('aria-label', favBtn.title);
      favBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        item.isFavorite = !item.isFavorite;
        item.updatedAt = Date.now();
        saveReadings();
        renderList();
        syncCloudAction(
          () => window.SupabaseSync.upsertReading(item),
          'pwa:favSync',
          'readings',
          { type: 'upsert', id: item.id, item }
        );
      });
      coverDiv.appendChild(favBtn);

      const quickLinks = document.createElement('div');
      quickLinks.className = 'card-quick-links card-cover-links';

      const seriesHref = globalThis.SiteRules ? globalThis.SiteRules.getSeriesUrl(item.url) : item.url;
      const seriesBtn = document.createElement('a');
      seriesBtn.className = 'card-link-btn';
      seriesBtn.href = seriesHref;
      seriesBtn.target = '_blank';
      seriesBtn.rel = 'noopener noreferrer';
      setCustomOrHeroIcon(seriesBtn, appIcons.series, '🏠', 'home', 13);
      seriesBtn.title = 'Abrir página inicial do mangá';
      seriesBtn.setAttribute('aria-label', 'Abrir página inicial do mangá');
      quickLinks.appendChild(seriesBtn);

      const chapLinkBtn = document.createElement('a');
      chapLinkBtn.className = 'card-link-btn';
      chapLinkBtn.href = cardHref;
      chapLinkBtn.target = '_blank';
      chapLinkBtn.rel = 'noopener noreferrer';
      setCustomOrHeroIcon(chapLinkBtn, appIcons.chapter, '📖', 'book', 13);
      chapLinkBtn.title = item.chapter ? `Abrir capítulo ${item.chapter}` : 'Abrir capítulo salvo';
      chapLinkBtn.setAttribute('aria-label', chapLinkBtn.title);
      quickLinks.appendChild(chapLinkBtn);

      coverDiv.appendChild(quickLinks);

      if (item.latestChapter) {
        const latestNum = parseFloat(String(item.latestChapter).replace(',', '.'));
        const curNum = parseFloat(String(item.chapter || '0').replace(',', '.'));
        if (!Number.isNaN(latestNum) && latestNum > (Number.isNaN(curNum) ? 0 : curNum)) {
          const nextNum = Number.isNaN(curNum) ? 1 : Math.floor(curNum) + 1;
          const nextChap = nextNum <= latestNum ? String(nextNum) : String(item.latestChapter);
          const newPill = document.createElement('a');
          newPill.className = 'new-chap-btn card-cover-new';
          newPill.href =
            nextChap === String(item.latestChapter) && item.latestChapterUrl
              ? item.latestChapterUrl
              : globalThis.SiteRules
                ? globalThis.SiteRules.ensureChapterUrl(
                    item.url,
                    nextChap,
                    null,
                    item.latestChapterUrl || item.history?.[0]?.url || ''
                  )
                : item.url;
          newPill.target = '_blank';
          newPill.rel = 'noopener noreferrer';
          newPill.innerHTML = `${heroIcon('sparkles', 11)} Cap. `;
          newPill.appendChild(document.createTextNode(nextChap));
          newPill.title = `Abrir próximo capítulo (${nextChap})`;
          coverDiv.appendChild(newPill);
        }
      }

      card.appendChild(coverDiv);

      const bodyDiv = document.createElement('div');
      bodyDiv.className = 'card-body';

      const titleLink = document.createElement('a');
      titleLink.className = 'card-title';
      titleLink.href = cardHref;
      titleLink.target = '_blank';
      titleLink.rel = 'noopener noreferrer';
      titleLink.textContent = item.title;
      bodyDiv.appendChild(titleLink);

      const metaDiv = document.createElement('div');
      metaDiv.className = 'card-meta';

      if (item.publisher) {
        const pubPill = document.createElement('span');
        pubPill.className = 'pill pill-site';
        pubPill.textContent = item.publisher;
        makeFilterPill(pubPill, `Filtrar por site/publicadora: ${item.publisher}`, () => {
          if (siteFilter) {
            const matchOpt = Array.from(siteFilter.options).find(
              (o) => o.value.toLowerCase() === item.publisher.trim().toLowerCase()
            );
            const targetVal = matchOpt ? matchOpt.value : item.publisher.trim();
            siteFilter.value = siteFilter.value.toLowerCase() === targetVal.toLowerCase() ? '' : targetVal;
            renderList();
          } else if (searchInput) {
            searchInput.value = searchInput.value.trim() === item.publisher ? '' : item.publisher;
            renderList();
          }
        });
        metaDiv.appendChild(pubPill);
      }

      const typeVal = item.type || 'Mangá';
      const typePill = document.createElement('span');
      typePill.className = 'pill pill-type';
      typePill.textContent = typeVal;
      makeFilterPill(typePill, `Filtrar por tipo: ${typeVal}`, () => {
        if (filterType) {
          filterType.value = filterType.value === typeVal ? '' : typeVal;
          renderList();
        }
      });
      metaDiv.appendChild(typePill);

      if (item.siteStatus) {
        const siteStatusPill = document.createElement('span');
        const slug = String(item.siteStatus)
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '');
        siteStatusPill.className = `pill site-status-pill site-status-${slug}`;
        siteStatusPill.textContent = item.siteStatus;
        makeFilterPill(siteStatusPill, `Filtrar por status no site: ${item.siteStatus}`, () => {
          if (filterSiteStatus) {
            filterSiteStatus.value =
              filterSiteStatus.value.toLowerCase() === item.siteStatus.toLowerCase() ? '' : item.siteStatus;
            renderList();
          }
        });
        metaDiv.appendChild(siteStatusPill);
      }

      if (Number(item.siteRating) > 0) {
        const siteRatingPill = document.createElement('span');
        siteRatingPill.className = 'pill pill-site-rating';
        const formattedSiteRating = Number(item.siteRating).toFixed(1).replace(/\.0$/, '');
        siteRatingPill.textContent = `Avaliação do site: ${formattedSiteRating} ★`;
        metaDiv.appendChild(siteRatingPill);
      }

      if (item.rating > 0) {
        const ratingPill = document.createElement('span');
        ratingPill.className = 'pill pill-rating';
        ratingPill.innerHTML = `${heroIcon('star', 12)} ${item.rating}`;
        metaDiv.appendChild(ratingPill);
      }

      const scheduleText = globalThis.ReadingExtras?.formatReleaseSchedule
        ? globalThis.ReadingExtras.formatReleaseSchedule(item.releaseDay, { short: true })
        : '';
      if (scheduleText) {
        const dayPill = document.createElement('span');
        dayPill.className = 'pill pill-day';
        dayPill.innerHTML = `${heroIcon('calendar', 12)} `;
        dayPill.appendChild(document.createTextNode(scheduleText));
        const isToday = globalThis.ReadingExtras?.isReleaseToday
          ? globalThis.ReadingExtras.isReleaseToday(item.releaseDay)
          : String(item.releaseDay ?? '') === String(new Date().getDay());
        const fullSchedule = globalThis.ReadingExtras?.formatReleaseSchedule
          ? globalThis.ReadingExtras.formatReleaseSchedule(item.releaseDay, { short: false })
          : scheduleText;
        makeFilterPill(
          dayPill,
          isToday ? `Lança: ${fullSchedule} (clique para filtrar Hoje)` : `Lança: ${fullSchedule} (clique para abrir Agenda)`,
          () => {
            if (isToday && filterTodayChip) {
              filterTodayOnly = !filterTodayOnly;
              filterTodayChip.classList.toggle('active', filterTodayOnly);
              renderList();
            } else if (typeof openScheduleModal === 'function') {
              openScheduleModal();
            }
          }
        );
        metaDiv.appendChild(dayPill);
      }

      if (Array.isArray(item.altUrls) && item.altUrls.length > 0) {
        for (const alt of item.altUrls) {
          if (!alt?.url) continue;
          const altLink = document.createElement('a');
          altLink.className = 'pill pill-alt-link';
          altLink.href = alt.url;
          altLink.target = '_blank';
          altLink.rel = 'noopener noreferrer';
          altLink.innerHTML = `${heroIcon('link', 12)} `;
          altLink.appendChild(document.createTextNode(alt.label || 'Fonte'));
          metaDiv.appendChild(altLink);
        }
      }

      for (const tag of parseTags(item.tags)) {
        const tagPill = document.createElement('span');
        tagPill.className = 'pill pill-tag';
        tagPill.textContent = tag;
        makeFilterPill(tagPill, `Filtrar por tag: ${tag}`, () => {
          if (filterTag) {
            filterTag.value = filterTag.value.toLowerCase() === tag.toLowerCase() ? '' : tag;
            renderList();
          }
        });
        metaDiv.appendChild(tagPill);
      }

      const allGenres = parseTags(item.genres);
      for (const genre of allGenres) {
        const genrePill = document.createElement('span');
        genrePill.className = 'pill pill-genre';
        genrePill.textContent = genre;
        makeFilterPill(genrePill, `Filtrar por gênero: ${genre}`, () => {
          if (genreFilter) {
            const matchOpt = Array.from(genreFilter.options).find(
              (o) => o.value.toLowerCase() === genre.toLowerCase()
            );
            const targetVal = matchOpt ? matchOpt.value : genre;
            genreFilter.value = genreFilter.value.toLowerCase() === targetVal.toLowerCase() ? '' : targetVal;
            renderList();
          }
        });
        metaDiv.appendChild(genrePill);
      }

      const isStalled = globalThis.ReadingExtras?.isStalledReading
        ? globalThis.ReadingExtras.isStalledReading(item, 30)
        : false;
      if (isStalled) {
        const days = globalThis.ReadingExtras.getDaysSinceUpdate(item);
        const stalledPill = document.createElement('span');
        stalledPill.className = 'pill pill-stalled';
        stalledPill.innerHTML = `${heroIcon('clock', 12)} ${days}d`;
        makeFilterPill(stalledPill, `Sem atualização há ${days} dias (clique para filtrar Paradas)`, () => {
          if (filterStalledChip) {
            filterStalledOnly = !filterStalledOnly;
            filterStalledChip.classList.toggle('active', filterStalledOnly);
            renderList();
          }
        });
        metaDiv.appendChild(stalledPill);
      }
      bodyDiv.appendChild(metaDiv);

      if (item.author) {
        const subDiv = document.createElement('div');
        subDiv.className = 'card-sub';
        subDiv.title = [item.author, item.genres].filter(Boolean).join(' • ');

        const appendSubFilterBtn = (text, titleText, onClick) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'card-sub-link';
          btn.textContent = text;
          btn.title = titleText;
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            onClick();
          });
          subDiv.appendChild(btn);
        };

        appendSubFilterBtn(item.author, `Filtrar por autor: ${item.author}`, () => {
          filterAuthor = normalizeText(filterAuthor) === normalizeText(item.author) ? '' : item.author;
          renderList();
        });

        bodyDiv.appendChild(subDiv);
      }

      const relatedList = globalThis.ReadingExtras?.getRelatedReadings
        ? globalThis.ReadingExtras.getRelatedReadings(readings, item)
        : [];
      if (relatedList.length > 0) {
        const relRow = document.createElement('div');
        relRow.className = 'card-related';
        for (const rel of relatedList) {
          const relBtn = document.createElement('button');
          relBtn.type = 'button';
          relBtn.className = 'pill pill-related';
          relBtn.innerHTML = `${heroIcon('book', 12)} `;
          relBtn.appendChild(document.createTextNode(rel.title));
          relBtn.title = `Ir para ${rel.title}`;
          relBtn.addEventListener('click', () => jumpToReading(rel.id, rel.title));
          relRow.appendChild(relBtn);
        }
        bodyDiv.appendChild(relRow);
      }

      const itemRelations = normalizeRelationsList(item.relations);
      if (itemRelations.length > 0) {
        const relationsRow = document.createElement('div');
        relationsRow.className = 'card-relations';
        for (const rel of itemRelations) {
          const isPrequel = rel.relation_type === 'prequel';
          const relBtn = document.createElement('button');
          relBtn.type = 'button';
          relBtn.className = `pill pill-relation pill-relation-${isPrequel ? 'prequel' : 'sequel'}`;
          relBtn.textContent = isPrequel ? `⏮ Prequel: ${rel.title}` : `⏭ Sequência: ${rel.title}`;
          relBtn.title = relBtn.textContent;
          relBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const targetNorm = normalizeSearch(rel.title);
            const localMatch = readings.find((r) => {
              if (!r) return false;
              if (rel.url && r.url && r.url === rel.url) return true;
              if (targetNorm && normalizeSearch(r.title) === targetNorm) return true;
              return (
                targetNorm &&
                Array.isArray(r.altTitles) &&
                r.altTitles.some((a) => normalizeSearch(a?.title) === targetNorm)
              );
            });
            if (localMatch) {
              jumpToReading(localMatch.id, localMatch.title);
              return;
            }
            if (rel.url && /^https?:\/\//i.test(rel.url)) {
              window.open(rel.url, '_blank', 'noopener');
              return;
            }
            if (multiSearchInput) {
              multiSearchInput.value = rel.title;
              switchTab('search');
              renderSearchResults(rel.title);
            }
          });
          relationsRow.appendChild(relBtn);
        }
        bodyDiv.appendChild(relationsRow);
      }

      if (isStalled) {
        const stalledActions = document.createElement('div');
        stalledActions.className = 'stalled-actions';

        const pauseBtn = document.createElement('button');
        pauseBtn.type = 'button';
        pauseBtn.className = 'stalled-action-btn';
        pauseBtn.textContent = 'Pausar';
        pauseBtn.addEventListener('click', () => {
          item.status = 'Em Pausa';
          item.updatedAt = Date.now();
          saveReadings();
          renderList();
          syncCloudAction(
            () => window.SupabaseSync.upsertReading(item),
            'pwa:stalledPauseSync',
            'readings',
            { type: 'upsert', id: item.id, item }
          );
          showToast(`"${item.title}" marcada como Em Pausa.`);
        });

        const dropBtn = document.createElement('button');
        dropBtn.type = 'button';
        dropBtn.className = 'stalled-action-btn stalled-action-btn--drop';
        dropBtn.textContent = 'Dropar';
        dropBtn.addEventListener('click', () => {
          item.status = 'Dropado';
          item.updatedAt = Date.now();
          saveReadings();
          renderList();
          syncCloudAction(
            () => window.SupabaseSync.upsertReading(item),
            'pwa:stalledDropSync',
            'readings',
            { type: 'upsert', id: item.id, item }
          );
          showToast(`"${item.title}" marcada como Dropado.`);
        });

        stalledActions.append(pauseBtn, dropBtn);
        bodyDiv.appendChild(stalledActions);
      }
      card.appendChild(bodyDiv);

      const actionsDiv = document.createElement('div');
      actionsDiv.className = 'card-actions';

      const chapGroup = document.createElement('div');
      chapGroup.className = 'chap-group';

      const chapBadge = document.createElement('span');
      chapBadge.className = 'chap-badge';
      chapBadge.textContent = `Cap. ${item.chapter || '0'} / ${item.latestChapter || '???'}`;
      chapGroup.appendChild(chapBadge);
      actionsDiv.appendChild(chapGroup);

      const btnsDiv = document.createElement('div');
      btnsDiv.className = 'card-btns';

      const historyBtn = document.createElement('button');
      historyBtn.type = 'button';
      historyBtn.className = 'small-icon-btn';
      historyBtn.innerHTML = heroIcon('clock', 15);
      historyBtn.title = 'Histórico desta obra';
      historyBtn.setAttribute('aria-label', 'Histórico desta obra');
      historyBtn.addEventListener('click', () => openGlobalHistoryModal(item.title || ''));

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'small-icon-btn';
      setCustomOrHeroIcon(editBtn, appIcons.edit, '✏️', 'pencil', 15);
      editBtn.addEventListener('click', () => openEditModal(item));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'small-icon-btn';
      setCustomOrHeroIcon(delBtn, appIcons.delete, '🗑️', 'trash', 15);
      delBtn.addEventListener('click', () => {
        const prevSnapshot = [...readings];
        const deletedItem = item;
        readings = readings.filter((r) => r.id !== item.id);
        if (globalThis.SecuritySync?.removeRelatedReference) {
          readings = globalThis.SecuritySync.removeRelatedReference(readings, item.id);
        }
        selectedIds.delete(item.id);
        saveReadings();
        renderList();

        if (pendingUndoDelete) {
          clearTimeout(pendingUndoDelete.timer);
          const pendingId = pendingUndoDelete.id;
          syncCloudAction(
            () => window.SupabaseSync.deleteReading(pendingId),
            'pwa:deleteSync',
            'readings',
            { type: 'delete', id: pendingId }
          );
        }

        const timer = setTimeout(() => {
          pendingUndoDelete = null;
          syncCloudAction(
            () => window.SupabaseSync.deleteReading(deletedItem.id),
            'pwa:deleteSync',
            'readings',
            { type: 'delete', id: deletedItem.id }
          );
        }, 4500);

        pendingUndoDelete = { id: deletedItem.id, timer };

        showToast(`"${deletedItem.title}" removida.`, () => {
          clearTimeout(timer);
          pendingUndoDelete = null;
          readings = prevSnapshot;
          saveReadings();
          renderList();
          showToast('Exclusão desfeita!');
        });
      });

      btnsDiv.appendChild(historyBtn);
      btnsDiv.appendChild(editBtn);
      btnsDiv.appendChild(delBtn);
      actionsDiv.appendChild(btnsDiv);

      card.appendChild(actionsDiv);
      frag.appendChild(card);
    }

    listContainer.appendChild(frag);
  };

  searchInput.addEventListener('input', renderList);
  filterType.addEventListener('change', renderList);
  filterStatus.addEventListener('change', () => {
    statusChips.forEach((chip) => {
      chip.classList.toggle('active', chip.dataset.status === filterStatus.value);
    });
    renderList();
  });
  if (filterSiteStatus) filterSiteStatus.addEventListener('change', renderList);
  if (filterTag) filterTag.addEventListener('change', renderList);
  if (genreFilter) genreFilter.addEventListener('change', renderList);
  if (siteFilter) siteFilter.addEventListener('change', renderList);
  if (filterAuthorSelect) {
    filterAuthorSelect.addEventListener('change', () => {
      filterAuthor = filterAuthorSelect.value;
      renderList();
    });
  }
  sortBy.addEventListener('change', renderList);

  if (sortDirBtn) {
    sortDirBtn.addEventListener('click', () => {
      sortDir = sortDir === 'desc' ? 'asc' : 'desc';
      sortDirBtn.textContent = sortDir === 'desc' ? '↓' : '↑';
      renderList();
    });
  }

  if (clearFiltersBtn) {
    clearFiltersBtn.addEventListener('click', () => {
      searchInput.value = '';
      filterType.value = '';
      filterStatus.value = '';
      if (filterSiteStatus) filterSiteStatus.value = '';
      if (filterTag) filterTag.value = '';
      if (genreFilter) genreFilter.value = '';
      if (siteFilter) siteFilter.value = '';
      filterFavOnly = false;
      filterTodayOnly = false;
      filterStalledOnly = false;
      filterLetter = '';
      filterAuthor = '';
      if (filterAuthorSelect) filterAuthorSelect.value = '';
      sortBy.value = 'updated';
      sortDir = 'desc';
      if (sortDirBtn) sortDirBtn.textContent = '↓';
      statusChips.forEach((c) => c.classList.toggle('active', c.dataset.status === ''));
      if (filterFavChip) filterFavChip.classList.remove('active');
      if (filterTodayChip) filterTodayChip.classList.remove('active');
      if (filterStalledChip) filterStalledChip.classList.remove('active');
      if (letterFilterBar) {
        letterFilterBar.querySelectorAll('.letter-btn').forEach((btn) => {
          btn.classList.toggle('active', btn.dataset.letter === '');
        });
      }
      renderList();
    });
  }

  if (letterFilterBar) {
    const letters = [
      { label: 'Todos', value: '' },
      { label: '#', value: '#' },
      ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((ch) => ({ label: ch, value: ch }))
    ];
    const frag = document.createDocumentFragment();
    for (const entry of letters) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `letter-btn${entry.value === filterLetter ? ' active' : ''}`;
      btn.dataset.letter = entry.value;
      btn.textContent = entry.label;
      btn.addEventListener('click', () => {
        filterLetter = entry.value;
        letterFilterBar.querySelectorAll('.letter-btn').forEach((b) => {
          b.classList.toggle('active', b.dataset.letter === filterLetter);
        });
        renderList();
      });
      frag.appendChild(btn);
    }
    letterFilterBar.innerHTML = '';
    letterFilterBar.appendChild(frag);
    enableHorizontalDragScroll(letterFilterBar);
  }

  if (letterScrollRightBtn && letterFilterBar) {
    letterScrollRightBtn.addEventListener('click', () => {
      letterFilterBar.scrollBy({ left: 140, behavior: 'smooth' });
    });
  }

  if (checkMangaDexBtn) {
    checkMangaDexBtn.addEventListener('click', async () => {
      if (!globalThis.ReadingExtras?.checkMangaDexChapter) return;
      const targets = readings.filter((item) => {
        if ((item.status || 'Lendo') !== 'Lendo') return false;
        const urls = [item.url, ...(Array.isArray(item.altUrls) ? item.altUrls.map((a) => a?.url) : [])];
        return urls.some((u) => /mangadex\.org/i.test(String(u || '')));
      });
      if (!targets.length) {
        showToast('Nenhuma obra "Lendo" com link do MangaDex.');
        return;
      }
      const prevHtml = checkMangaDexBtn.innerHTML;
      checkMangaDexBtn.disabled = true;
      checkMangaDexBtn.innerHTML = `${heroIcon('refresh', 13)} Verificando...`;
      try {
        let updatedCount = 0;
        const updatedItems = [];
        for (const item of targets) {
          const res = await globalThis.ReadingExtras.checkMangaDexChapter(item);
          if (res?.latestChapter) {
            const latestNum = parseFloat(String(res.latestChapter).replace(',', '.'));
            const curNum = parseFloat(String(item.chapter || '0').replace(',', '.'));
            const isNewer =
              Number.isNaN(latestNum) || Number.isNaN(curNum) ? true : latestNum > curNum;
            const isSame = !Number.isNaN(latestNum) && !Number.isNaN(curNum) && latestNum === curNum;

            if (isNewer || isSame) {
              item.latestChapter = res.latestChapter;
              if (res.latestChapterUrl) item.latestChapterUrl = res.latestChapterUrl;
              item.updatedAt = Date.now();
              updatedItems.push(item);
            }
            if (isNewer) {
              updatedCount++;
              const notif = addNotification({
                id: `chap_${item.id}_${res.latestChapter}`,
                type: 'chapter',
                title: item.title || 'Novo capítulo',
                message: `Capítulo ${res.latestChapter} disponível no MangaDex`,
                url: res.latestChapterUrl || item.url || ''
              });
              if (notif) syncSingleNotification(notif);
            }
          }
        }
        if (updatedItems.length > 0) {
          saveReadings();
          renderList();
          for (const item of updatedItems) {
            syncCloudAction(
              () => window.SupabaseSync.upsertReading(item),
              'pwa:mangadexCheck',
              'readings',
              { type: 'upsert', id: item.id, item }
            );
          }
        }
        if (updatedCount > 0) {
          showToast(`${updatedCount} obra(s) com novo capítulo no MangaDex!`);
          addSystemNotification({
            type: 'info',
            title: 'Verificação do MangaDex',
            message: `${updatedCount} obra(s) com novo capítulo encontrado.`
          });
        } else {
          showToast('Nenhum capítulo novo encontrado no MangaDex.');
          addSystemNotification({
            type: 'info',
            title: 'Verificação do MangaDex',
            message: 'Nenhum capítulo novo encontrado nas obras em leitura.'
          });
        }
      } catch (err) {
        showToast('Erro ao verificar MangaDex.');
        addSystemNotification({
          type: 'error',
          title: 'Erro no MangaDex',
          message: err?.message || 'Não foi possível verificar novos capítulos no MangaDex.'
        });
      } finally {
        checkMangaDexBtn.disabled = false;
        checkMangaDexBtn.innerHTML = prevHtml;
      }
    });
  }

  if (selectModeBtn) {
    selectModeBtn.addEventListener('click', () => {
      selectMode = !selectMode;
      if (!selectMode) selectedIds.clear();
      selectModeBtn.classList.toggle('active', selectMode);
      renderList();
    });
  }

  if (bulkStatusSelect) {
    bulkStatusSelect.addEventListener('change', () => {
      const nextStatus = bulkStatusSelect.value;
      bulkStatusSelect.value = '';
      if (!nextStatus || selectedIds.size === 0) return;
      const now = Date.now();
      const updatedItems = [];
      readings = readings.map((r) => {
        if (!selectedIds.has(r.id)) return r;
        const updated = { ...r, status: nextStatus, updatedAt: now };
        updatedItems.push(updated);
        return updated;
      });
      saveReadings();
      renderList();
      for (const item of updatedItems) {
        syncCloudAction(
          () => window.SupabaseSync.upsertReading(item),
          'pwa:bulkStatus',
          'readings',
          { type: 'upsert', id: item.id, item }
        );
      }
      showToast(`Status alterado para "${nextStatus}" em ${updatedItems.length} obra(s).`);
      addSystemNotification({
        type: 'bulk',
        title: 'Alteração em massa',
        message: `Status alterado para "${nextStatus}" em ${updatedItems.length} obra(s).`
      });
    });
  }

  if (bulkAddTagBtn) {
    bulkAddTagBtn.addEventListener('click', () => {
      if (selectedIds.size === 0) {
        showToast('Selecione ao menos uma obra.');
        return;
      }
      const rawTag = window.prompt('Digite a tag para adicionar às obras selecionadas:');
      const newTag = String(rawTag || '').trim();
      if (!newTag) return;
      const now = Date.now();
      const updatedItems = [];
      readings = readings.map((r) => {
        if (!selectedIds.has(r.id)) return r;
        const existingTags = parseTags(r.tags);
        if (!existingTags.some((t) => t.toLowerCase() === newTag.toLowerCase())) {
          existingTags.push(newTag);
        }
        const updated = { ...r, tags: existingTags.join(', '), updatedAt: now };
        updatedItems.push(updated);
        return updated;
      });
      saveReadings();
      renderList();
      for (const item of updatedItems) {
        syncCloudAction(
          () => window.SupabaseSync.upsertReading(item),
          'pwa:bulkTag',
          'readings',
          { type: 'upsert', id: item.id, item }
        );
      }
      showToast(`Tag "${newTag}" adicionada a ${updatedItems.length} obra(s).`);
      addSystemNotification({
        type: 'bulk',
        title: 'Tag adicionada em massa',
        message: `Tag "${newTag}" adicionada a ${updatedItems.length} obra(s).`
      });
    });
  }

  if (bulkDeleteBtn) {
    bulkDeleteBtn.addEventListener('click', () => {
      if (selectedIds.size === 0) {
        showToast('Selecione ao menos uma obra.');
        return;
      }
      const count = selectedIds.size;
      if (!window.confirm(`Excluir ${count} obra(s) selecionada(s)?`)) return;
      const idsToDelete = Array.from(selectedIds);
      readings = readings.filter((r) => !selectedIds.has(r.id));
      if (globalThis.SecuritySync?.removeRelatedReference) {
        for (const id of idsToDelete) {
          readings = globalThis.SecuritySync.removeRelatedReference(readings, id);
        }
      }
      selectedIds.clear();
      saveReadings();
      renderList();
      for (const id of idsToDelete) {
        syncCloudAction(
          () => window.SupabaseSync.deleteReading(id),
          'pwa:bulkDelete',
          'readings',
          { type: 'delete', id }
        );
      }
      showToast(`${count} obra(s) excluída(s).`);
      addSystemNotification({
        type: 'bulk',
        title: 'Exclusão em massa',
        message: `${count} obra(s) excluída(s) da biblioteca.`
      });
    });
  }

  statusChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      filterStatus.value = chip.dataset.status;
      statusChips.forEach((c) => c.classList.toggle('active', c === chip));
      renderList();
    });
  });

  if (filterFavChip) {
    filterFavChip.addEventListener('click', () => {
      filterFavOnly = !filterFavOnly;
      filterFavChip.classList.toggle('active', filterFavOnly);
      renderList();
    });
  }

  if (filterTodayChip) {
    filterTodayChip.addEventListener('click', () => {
      filterTodayOnly = !filterTodayOnly;
      filterTodayChip.classList.toggle('active', filterTodayOnly);
      renderList();
    });
  }

  if (filterStalledChip) {
    filterStalledChip.addEventListener('click', () => {
      filterStalledOnly = !filterStalledOnly;
      filterStalledChip.classList.toggle('active', filterStalledOnly);
      renderList();
    });
  }

  if (toggleStatsBtn && statsPanel) {
    toggleStatsBtn.addEventListener('click', () => {
      const isHidden = statsPanel.classList.toggle('hidden');
      toggleStatsBtn.classList.toggle('active', !isHidden);
      if (!isHidden) renderStats();
    });
  }

  // Export & Import
  const downloadFile = (filename, content, mimeType) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  exportJsonBtn.addEventListener('click', () => {
    if (!readings.length) return showToast('Lista vazia.');
    const date = new Date().toISOString().slice(0, 10);
    downloadFile(`chaptrack-${date}.json`, JSON.stringify(readings, null, 2), 'application/json');
    showToast('JSON exportado!');
  });

  exportCsvBtn.addEventListener('click', () => {
    if (!readings.length) return showToast('Lista vazia.');
    const headers = ['Nome', 'Capítulo', 'Tipo', 'Status', 'Publicadora', 'Autor', 'Gêneros', 'Link', 'Notas', 'Títulos alternativos'];
    const esc = (v) => `"${String(v || '').replace(/"/g, '""')}"`;
    const rows = readings.map((r) =>
      [
        r.title,
        r.chapter,
        r.type,
        r.status,
        r.publisher,
        r.author,
        r.genres,
        r.url,
        r.notes,
        Array.isArray(r.altTitles) ? r.altTitles.map((a) => a?.title).filter(Boolean).join(' | ') : ''
      ].map(esc).join(',')
    );
    const csv = '\uFEFF' + [headers.map(esc).join(','), ...rows].join('\r\n');
    const date = new Date().toISOString().slice(0, 10);
    downloadFile(`chaptrack-${date}.csv`, csv, 'text/csv;charset=utf-8');
    showToast('CSV exportado!');
  });

  if (exportMdBtn) {
    exportMdBtn.addEventListener('click', () => {
      if (!readings.length) return showToast('Lista vazia.');
      if (!globalThis.ReadingExtras?.generateMarkdownExport) return;
      const md = globalThis.ReadingExtras.generateMarkdownExport(readings);
      const date = new Date().toISOString().slice(0, 10);
      downloadFile(`chaptrack-${date}.md`, md, 'text/markdown;charset=utf-8');
      showToast('Markdown exportado!');
    });
  }

  if (printPdfBtn) {
    printPdfBtn.addEventListener('click', () => {
      window.print();
    });
  }

  const mergeImportedReadings = async (imported) => {
    if (globalThis.ReadingExtras?.saveAutoBackup) {
      await globalThis.ReadingExtras.saveAutoBackup(readings, 'Pré-importação');
    }
    let added = 0;
    let updated = 0;
    for (const item of imported) {
      if (!item || !item.title || !item.url) continue;
      const itemTitleNorm = normalizeSearch(item.title);
      const idx = readings.findIndex((r) => {
        if (item.id && r.id === item.id) return true;
        if (itemTitleNorm && normalizeSearch(r.title) === itemTitleNorm) return true;
        return (
          itemTitleNorm &&
          Array.isArray(r.altTitles) &&
          r.altTitles.some((a) => normalizeSearch(a?.title) === itemTitleNorm)
        );
      });
      const cleanItem = {
        id: item.id || generateId(),
        title: String(item.title),
        chapter: String(item.chapter || ''),
        type: String(item.type || 'Mangá'),
        url: String(item.url),
        publisher: String(item.publisher || ''),
        status: String(item.status || 'Lendo'),
        siteStatus: String(item.siteStatus || ''),
        author: String(item.author || ''),
        genres: String(item.genres || ''),
        tags: String(item.tags || ''),
        releaseDay: item.releaseDay != null ? String(item.releaseDay) : '',
        altUrls: Array.isArray(item.altUrls)
          ? item.altUrls.filter((a) => a && a.url).map((a) => ({ label: String(a.label || ''), url: String(a.url) }))
          : [],
        altTitles: normalizeAltTitlesList(item.altTitles),
        relations: normalizeRelationsList(item.relations),
        coverUrl: String(item.coverUrl || ''),
        rating: Math.max(0, Math.min(5, Number(item.rating) || 0)),
        siteRating: Math.max(0, Math.min(10, Math.round((Number(item.siteRating) || 0) * 10) / 10)),
        notes: String(item.notes || ''),
        isFavorite: Boolean(item.isFavorite),
        relatedIds: Array.isArray(item.relatedIds) ? item.relatedIds : [],
        history: Array.isArray(item.history) ? item.history : [],
        createdAt: item.createdAt || Date.now(),
        updatedAt: item.updatedAt || Date.now()
      };
      if (idx >= 0) {
        const existing = readings[idx];
        const mergedAltMap = new Map();
        for (const a of Array.isArray(existing.altUrls) ? existing.altUrls : []) {
          if (a?.url) mergedAltMap.set(a.url, a);
        }
        for (const a of cleanItem.altUrls) {
          if (a?.url && !mergedAltMap.has(a.url)) mergedAltMap.set(a.url, a);
        }
        const baseMerged = globalThis.ReadingExtras?.mergeImportedReading
          ? globalThis.ReadingExtras.mergeImportedReading(existing, cleanItem)
          : { ...existing, ...cleanItem, id: existing.id };
        readings[idx] = {
          ...baseMerged,
          id: existing.id,
          tags: existing.tags || cleanItem.tags || '',
          releaseDay:
            existing.releaseDay != null && existing.releaseDay !== ''
              ? existing.releaseDay
              : (cleanItem.releaseDay ?? ''),
          altUrls: Array.from(mergedAltMap.values()),
          altTitles: mergeAltTitlesList(existing.altTitles, cleanItem.altTitles),
          relations: mergeRelationsList(existing.relations, cleanItem.relations),
          isFavorite: Boolean(existing.isFavorite || cleanItem.isFavorite),
          relatedIds:
            Array.isArray(existing.relatedIds) && existing.relatedIds.length
              ? existing.relatedIds
              : cleanItem.relatedIds
        };
        updated++;
      } else {
        readings.push(cleanItem);
        added++;
      }
    }
    saveReadings();
    renderList();
    await renderAutoBackups();
    await runCloudSync(true);
    showToast(`Importado: ${added} novos, ${updated} atualizados.`);
    addSystemNotification({
      type: 'import',
      title: 'Importação concluída',
      message: `${added} obra(s) adicionada(s) e ${updated} atualizada(s).`
    });
  };

  importJsonBtn.addEventListener('click', () => importFileInput.click());
  if (importMalBtn) importMalBtn.addEventListener('click', () => importFileInput.click());

  importFileInput.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const isXml = file.name.toLowerCase().endsWith('.xml') || file.type.includes('xml');
      const imported = isXml && globalThis.ReadingExtras
        ? globalThis.ReadingExtras.parseMalXml(text)
        : JSON.parse(text);
      if (!Array.isArray(imported)) {
        addSystemNotification({
          type: 'error',
          title: 'Erro na importação',
          message: `O arquivo "${file.name}" não contém uma lista válida de obras.`
        });
        return showToast('Arquivo inválido.');
      }
      await mergeImportedReadings(imported);
    } catch (err) {
      showToast('Erro ao importar arquivo.');
      addSystemNotification({
        type: 'error',
        title: 'Erro na importação',
        message: err?.message || `Falha ao ler ou importar o arquivo "${file.name}".`
      });
    } finally {
      importFileInput.value = '';
    }
  });

  if (importAniListBtn && aniListUserInput) {
    importAniListBtn.addEventListener('click', async () => {
      if (!globalThis.ReadingExtras) return;
      const username = aniListUserInput.value.trim();
      if (!username) return showToast('Informe o usuário do AniList.');
      importAniListBtn.disabled = true;
      const prevText = importAniListBtn.textContent;
      importAniListBtn.textContent = '...';
      try {
        const imported = await globalThis.ReadingExtras.fetchAniListMangaList(username);
        await mergeImportedReadings(imported);
      } catch (err) {
        const msg = err.message || 'Erro ao importar do AniList.';
        showToast(msg);
        addSystemNotification({
          type: 'error',
          title: 'Erro ao importar do AniList',
          message: msg
        });
      } finally {
        importAniListBtn.disabled = false;
        importAniListBtn.textContent = prevText;
      }
    });
  }

  // Tabs
  const switchTab = (tabName) => {
    if (tabName !== 'settings') {
      lastActiveTab = tabName;
    }
    tabBtns.forEach((btn) => {
      const isTarget = btn.dataset.tab === tabName;
      btn.classList.toggle('active', isTarget);
      btn.setAttribute('aria-selected', String(isTarget));
    });
    tabPanels.forEach((panel) => {
      panel.classList.toggle('active', panel.id === `tab-${tabName}`);
    });
    if (tabName === 'sites') renderEngines();
  };

  tabBtns.forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));

  // Search Engines & Modal
  const openEngineModal = (eng = null) => {
    if (eng) {
      engineModalTitle.textContent = 'Editar Site de Busca';
      engineIdInput.value = eng.id || '';
      engineNameInput.value = eng.name || '';
      engineTemplateInput.value = eng.template || '';
      saveEngineBtn.textContent = 'Atualizar Site';
    } else {
      engineModalTitle.textContent = 'Cadastrar Site de Busca';
      engineIdInput.value = '';
      engineNameInput.value = '';
      engineTemplateInput.value = '';
      saveEngineBtn.textContent = 'Salvar Site';
    }
    engineModal.classList.remove('hidden');
    engineNameInput.focus();
  };

  const closeEngineModal = () => {
    engineModal.classList.add('hidden');
  };

  addEngineBtn.addEventListener('click', () => openEngineModal(null));
  closeEngineModalBtn.addEventListener('click', closeEngineModal);
  cancelEngineBtn.addEventListener('click', closeEngineModal);

  const renderEngines = async () => {
    if (!globalThis.SearchEngines) return;
    const engines = await globalThis.SearchEngines.getEngines();
    enginesCountBadge.textContent = String(engines.length);
    enginesList.innerHTML = '';

    if (!engines.length) {
      enginesEmptyState.classList.remove('hidden');
      return;
    }
    enginesEmptyState.classList.add('hidden');

    const frag = document.createDocumentFragment();
    for (const eng of engines) {
      const card = document.createElement('div');
      card.className = 'engine-card';

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.className = 'engine-check';
      cb.checked = eng.enabled !== false;
      cb.addEventListener('change', async () => {
        await globalThis.SearchEngines.toggleEngine(eng.id, cb.checked);
        syncCloudAction(
          () => window.SupabaseSync.upsertSearchEngine({ ...eng, enabled: cb.checked, updatedAt: Date.now() }),
          'pwa:engineToggleSync',
          'engines'
        );
        if (multiSearchInput.value.trim()) {
          await renderSearchResults(multiSearchInput.value.trim());
        }
      });
      card.appendChild(cb);

      const info = document.createElement('div');
      info.className = 'engine-info';
      const nameEl = document.createElement('span');
      nameEl.className = 'engine-name';
      nameEl.textContent = eng.name || eng.host;
      const urlEl = document.createElement('span');
      urlEl.className = 'engine-url';
      urlEl.textContent = eng.template;
      info.appendChild(nameEl);
      info.appendChild(urlEl);
      card.appendChild(info);

      const actions = document.createElement('div');
      actions.className = 'engine-actions';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'small-icon-btn';
      setCustomOrHeroIcon(editBtn, appIcons.edit, '✏️', 'pencil', 15);
      editBtn.addEventListener('click', () => openEngineModal(eng));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'small-icon-btn';
      setCustomOrHeroIcon(delBtn, appIcons.delete, '🗑️', 'trash', 15);
      delBtn.addEventListener('click', async () => {
        await globalThis.SearchEngines.removeEngine(eng.id);
        syncCloudAction(() => window.SupabaseSync.deleteSearchEngine(eng.id), 'pwa:engineDeleteSync', 'engines');
        await renderEngines();
        if (multiSearchInput.value.trim()) {
          await renderSearchResults(multiSearchInput.value.trim());
        }
        showToast('Site removido.');
      });

      actions.appendChild(editBtn);
      actions.appendChild(delBtn);
      card.appendChild(actions);
      frag.appendChild(card);
    }
    enginesList.appendChild(frag);
  };

  const renderSearchResults = async (term) => {
    const cleanTerm = (term || '').trim();
    searchResultsList.innerHTML = '';
    lastGeneratedUrls = [];

    if (!cleanTerm) {
      searchResultsHeader.classList.add('hidden');
      searchPromptEmpty.classList.remove('hidden');
      return;
    }

    const engines = await globalThis.SearchEngines.getEngines();
    const active = engines.filter((eng) => eng.enabled !== false && eng.template);

    if (!active.length) {
      searchResultsHeader.classList.add('hidden');
      searchPromptEmpty.classList.remove('hidden');
      return showToast('Marque ou cadastre ao menos um site.');
    }

    searchPromptEmpty.classList.add('hidden');
    searchResultsHeader.classList.remove('hidden');
    searchResultsCount.textContent = `${active.length} site(s) para "${cleanTerm}"`;

    const frag = document.createDocumentFragment();
    for (const eng of active) {
      const targetUrl = globalThis.SearchEngines.buildSearchUrl(eng.template, cleanTerm);
      if (!targetUrl) continue;
      lastGeneratedUrls.push(targetUrl);

      const card = document.createElement('article');
      card.className = 'g-card';
      card.addEventListener('click', (e) => {
        if (e.target.closest('a, button')) return;
        window.open(targetUrl, '_blank', 'noopener');
      });

      const siteLine = document.createElement('div');
      siteLine.className = 'g-card-site';
      const siteName = document.createElement('span');
      siteName.textContent = eng.name || eng.host;
      const dot = document.createElement('span');
      dot.textContent = '•';
      const hostEl = document.createElement('span');
      hostEl.className = 'g-card-host';
      hostEl.textContent = eng.host || '';
      siteLine.appendChild(siteName);
      siteLine.appendChild(dot);
      siteLine.appendChild(hostEl);
      card.appendChild(siteLine);

      const link = document.createElement('a');
      link.className = 'g-card-title';
      link.href = targetUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = `Buscar "${cleanTerm}" em ${eng.name || eng.host}`;
      card.appendChild(link);

      const urlLine = document.createElement('div');
      urlLine.className = 'g-card-url';
      urlLine.textContent = targetUrl;
      card.appendChild(urlLine);

      const snippet = document.createElement('div');
      snippet.className = 'g-card-snippet';
      snippet.textContent = `Pesquisa direta no catálogo de ${eng.name || eng.host}.`;
      card.appendChild(snippet);

      frag.appendChild(card);
    }
    searchResultsList.appendChild(frag);
  };

  openAllResultsBtn.addEventListener('click', () => {
    let blocked = false;
    for (const u of lastGeneratedUrls) {
      const win = window.open(u, '_blank', 'noopener');
      if (!win) blocked = true;
    }
    if (blocked) {
      showToast('Navegador bloqueou múltiplas abas — libere pop-ups para este site.');
    }
  });

  insertPlaceholderBtn.addEventListener('click', () => {
    const ph = globalThis.SearchEngines.PLACEHOLDER;
    if (!engineTemplateInput.value.includes(ph)) {
      engineTemplateInput.value += ph;
    }
    engineTemplateInput.focus();
  });

  engineForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = engineNameInput.value.trim();
    const template = engineTemplateInput.value.trim();
    if (!name || !template) return;

    const savedEng = await globalThis.SearchEngines.upsertEngine({
      id: engineIdInput.value.trim() || undefined,
      name,
      template
    });
    syncCloudAction(() => window.SupabaseSync.upsertSearchEngine(savedEng), 'pwa:engineUpsertSync', 'engines');
    closeEngineModal();
    await renderEngines();
    if (multiSearchInput.value.trim()) {
      await renderSearchResults(multiSearchInput.value.trim());
    }
    showToast('Site de busca salvo!');
  });

  const SEARCH_HISTORY_KEY = 'search_history';
  const AUTO_DOMAINS_KEY = 'auto_track_domains';
  const SITE_RULES_KEY = 'site_url_rules';
  const RULES_TS_KEY = 'rules_updated_at';
  const MAX_SEARCH_HISTORY = 15;

  const readJsonLocal = (key, fallback) => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  };

  const getSearchHistory = () => {
    const list = readJsonLocal(SEARCH_HISTORY_KEY, []);
    return Array.isArray(list) ? list : [];
  };

  const getRulesSnapshot = () => ({
    autoDomains: readJsonLocal(AUTO_DOMAINS_KEY, []),
    siteRules: readJsonLocal(SITE_RULES_KEY, {}),
    searchHistory: getSearchHistory(),
    updatedAt: Number(localStorage.getItem(RULES_TS_KEY) || 0)
  });

  const applyRulesSnapshot = (snap) => {
    if (!snap || typeof snap !== 'object') return;
    if (Array.isArray(snap.autoDomains)) {
      localStorage.setItem(AUTO_DOMAINS_KEY, JSON.stringify(snap.autoDomains));
    }
    if (snap.siteRules && typeof snap.siteRules === 'object') {
      localStorage.setItem(SITE_RULES_KEY, JSON.stringify(snap.siteRules));
    }
    if (Array.isArray(snap.searchHistory)) {
      localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(snap.searchHistory.slice(0, MAX_SEARCH_HISTORY)));
    }
    if (snap.updatedAt) {
      localStorage.setItem(RULES_TS_KEY, String(snap.updatedAt));
    }
  };

  const pushRulesMetadataIfEnabled = () => {
    if (!window.SupabaseSync?.pushRulesMetadata) return;
    syncCloudAction(
      () => window.SupabaseSync.pushRulesMetadata(getRulesSnapshot()),
      'pwa:pushRules',
      'rules'
    );
  };

  const pushRulesIfEnabled = () => pushRulesMetadataIfEnabled();

  const normalizeAutoDomain = (raw) => {
    let val = String(raw || '').trim().toLowerCase();
    if (!val) return '';
    if (/^https?:\/\//i.test(val)) {
      try {
        val = new URL(val).hostname.toLowerCase();
      } catch {
        return '';
      }
    } else {
      val = val.split(/[/?#]/)[0].split(':')[0];
    }
    val = val.replace(/^www\./i, '').trim();
    if (!val || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(val)) return '';
    return val;
  };

  async function refreshAutoDomainsUI() {
    if (!autoDomainsList || !autoDomainsCount) return;
    const rawList = readJsonLocal(AUTO_DOMAINS_KEY, []);
    const domains = Array.isArray(rawList) ? rawList.filter(Boolean) : [];
    autoDomainsCount.textContent = String(domains.length);
    autoDomainsList.innerHTML = '';

    if (!domains.length) {
      const empty = document.createElement('p');
      empty.className = 'search-hint';
      empty.textContent = 'Nenhum domínio ativado.';
      autoDomainsList.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    for (const domain of domains) {
      const row = document.createElement('div');
      row.className = 'auto-domain-item';
      const label = document.createElement('span');
      label.textContent = domain;
      label.title = domain;
      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'small-icon-btn';
      rmBtn.innerHTML = heroIcon('close', 13);
      rmBtn.title = 'Remover domínio';
      rmBtn.setAttribute('aria-label', `Remover ${domain}`);
      rmBtn.addEventListener('click', async () => {
        const next = domains.filter((d) => d !== domain);
        localStorage.setItem(AUTO_DOMAINS_KEY, JSON.stringify(next));
        localStorage.setItem(RULES_TS_KEY, String(Date.now()));
        pushRulesIfEnabled();
        await refreshAutoDomainsUI();
        showToast(`${domain} removido.`);
      });
      row.append(label, rmBtn);
      frag.appendChild(row);
    }
    autoDomainsList.appendChild(frag);
  }

  const addAutoDomain = async () => {
    if (!newAutoDomainInput) return;
    const host = normalizeAutoDomain(newAutoDomainInput.value);
    if (!host) {
      showToast('Informe um domínio válido (ex: mangadex.org).');
      newAutoDomainInput.focus();
      return;
    }
    const rawList = readJsonLocal(AUTO_DOMAINS_KEY, []);
    const domains = Array.isArray(rawList) ? [...rawList] : [];
    if (!domains.some((d) => String(d).toLowerCase() === host)) {
      domains.push(host);
      localStorage.setItem(AUTO_DOMAINS_KEY, JSON.stringify(domains));
      localStorage.setItem(RULES_TS_KEY, String(Date.now()));
      pushRulesIfEnabled();
      showToast(`${host} adicionado!`);
    } else {
      showToast(`${host} já está cadastrado.`);
    }
    newAutoDomainInput.value = '';
    await refreshAutoDomainsUI();
  };

  if (addAutoDomainBtn) {
    addAutoDomainBtn.addEventListener('click', addAutoDomain);
  }
  if (newAutoDomainInput) {
    newAutoDomainInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addAutoDomain();
      }
    });
  }

  async function refreshSiteRulesUI() {
    if (!siteRulesList || !siteRulesCount || !globalThis.SiteRules) return;
    const rules = await globalThis.SiteRules.getAllRules();
    const entries = Object.entries(rules || {});
    siteRulesCount.textContent = String(entries.length);
    siteRulesList.innerHTML = '';

    if (!entries.length) {
      const empty = document.createElement('p');
      empty.className = 'search-hint';
      empty.textContent = 'Nenhuma regra aprendida ainda.';
      siteRulesList.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    for (const [host, rule] of entries) {
      const tpl = rule?.template || rule?.patterns?.[0]?.template || '';
      const row = document.createElement('div');
      row.className = 'auto-domain-item';
      const label = document.createElement('span');
      label.textContent = `${host} → ${tpl}`;
      label.title = `${host} → ${tpl}`;
      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'small-icon-btn';
      rmBtn.innerHTML = heroIcon('close', 13);
      rmBtn.title = 'Remover regra';
      rmBtn.setAttribute('aria-label', `Remover regra de ${host}`);
      rmBtn.addEventListener('click', async () => {
        await globalThis.SiteRules.removeRule(host);
        localStorage.setItem(RULES_TS_KEY, String(Date.now()));
        pushRulesIfEnabled();
        await refreshSiteRulesUI();
        showToast(`Regra de ${host} removida.`);
      });
      row.append(label, rmBtn);
      frag.appendChild(row);
    }
    siteRulesList.appendChild(frag);
  }

  const renderSearchHistory = () => {
    if (!searchHistoryBar || !searchHistoryChips) return;
    const history = getSearchHistory();
    searchHistoryChips.innerHTML = '';
    if (!history.length) {
      searchHistoryBar.classList.add('hidden');
      return;
    }
    searchHistoryBar.classList.remove('hidden');
    const frag = document.createDocumentFragment();
    for (const term of history) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'search-history-chip';
      chip.textContent = term;
      chip.title = term;
      chip.addEventListener('click', async () => {
        multiSearchInput.value = term;
        await renderSearchResults(term);
      });
      frag.appendChild(chip);
    }
    searchHistoryChips.appendChild(frag);
  };

  const addSearchHistoryTerm = (term) => {
    const clean = (term || '').trim();
    if (!clean) return;
    const prev = getSearchHistory().filter((t) => t.toLowerCase() !== clean.toLowerCase());
    const next = [clean, ...prev].slice(0, MAX_SEARCH_HISTORY);
    localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(next));
    localStorage.setItem(RULES_TS_KEY, String(Date.now()));
    renderSearchHistory();
    pushRulesMetadataIfEnabled();
  };

  if (clearSearchHistoryBtn) {
    clearSearchHistoryBtn.addEventListener('click', () => {
      localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify([]));
      localStorage.setItem(RULES_TS_KEY, String(Date.now()));
      renderSearchHistory();
      pushRulesMetadataIfEnabled();
    });
  }

  multiSearchForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    addSearchHistoryTerm(multiSearchInput.value);
    await renderSearchResults(multiSearchInput.value);
  });

  // Register Service Worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  // Handle Android Web Share Target (?share_title=...&share_text=...&share_url=...)
  const handleShareTarget = () => {
    const params = new URLSearchParams(window.location.search);
    const sUrl = params.get('share_url') || '';
    const sText = params.get('share_text') || '';
    const sTitle = params.get('share_title') || '';
    if (!sUrl && !sText && !sTitle) return;

    const urlMatch = `${sUrl} ${sText}`.match(/https?:\/\/[^\s]+/i);
    const sharedUrl = urlMatch ? urlMatch[0] : '';
    const chapMatch = sharedUrl.match(
      /(?:chapter|cap[ií]tulo|cap|chap|ch|epis[oó]dio|episode|ep)[\/=\-_]+(\d+(?:[.,]\d+)?)/i
    );
    const sharedChap = chapMatch ? chapMatch[1].replace(',', '.') : '';
    const cleanTitle = (sTitle || sText.replace(sharedUrl, ''))
      .replace(/\s*[-–—|:]?\s*(?:Chapter|Cap[ií]tulo|Cap\.?|Ch\.?)\s*\d+.*$/i, '')
      .trim();

    window.history.replaceState(null, '', window.location.pathname);

    if (sharedUrl) {
      const baseUrl = globalThis.SiteRules ? globalThis.SiteRules.getSeriesUrl(sharedUrl) : sharedUrl;
      const normTitle = normalizeSearch(cleanTitle);
      const existing = readings.find(
        (r) =>
          r.url === baseUrl ||
          r.url === sharedUrl ||
          (normTitle &&
            (normalizeSearch(r.title) === normTitle ||
              (Array.isArray(r.altTitles) && r.altTitles.some((a) => normalizeSearch(a?.title) === normTitle))))
      );
      if (existing) {
        openEditModal({
          ...existing,
          chapter: sharedChap || existing.chapter,
          url: baseUrl || existing.url
        });
      } else {
        openEditModal(null);
        titleInput.value = cleanTitle;
        urlInput.value = baseUrl;
        chapterInput.value = sharedChap;
      }
      showToast('Link compartilhado carregado!');
    }
  };

  // PIN Lock & Data Integrity
  const refreshPinUI = async () => {
    if (!globalThis.SecuritySync) return;
    const cfg = await globalThis.SecuritySync.getPinConfig();
    if (lockNowBtn) {
      lockNowBtn.classList.toggle('hidden', !cfg.enabled);
    }
    if (pinStatusLabel) {
      pinStatusLabel.innerHTML = cfg.enabled
        ? `${heroIcon('lock', 14)} PIN ativo nesta sessão/dispositivo`
        : 'PIN desativado';
    }
    if (removePinBtn) {
      removePinBtn.classList.toggle('hidden', !cfg.enabled);
    }
  };

  const showPinLockOverlay = () => {
    if (!pinLockOverlay) return;
    if (pinUnlockError) {
      pinUnlockError.textContent = '';
      pinUnlockError.classList.add('hidden');
    }
    if (pinUnlockInput) {
      pinUnlockInput.value = '';
    }
    pinLockOverlay.classList.remove('hidden');
    if (pinUnlockInput) {
      setTimeout(() => pinUnlockInput.focus(), 50);
    }
  };

  const hidePinLockOverlay = () => {
    if (!pinLockOverlay) return;
    pinLockOverlay.classList.add('hidden');
    if (pinUnlockError) {
      pinUnlockError.textContent = '';
      pinUnlockError.classList.add('hidden');
    }
    if (pinUnlockInput) pinUnlockInput.value = '';
  };

  const handlePinUnlock = async () => {
    if (!globalThis.SecuritySync || !pinUnlockInput) return;
    const rawPin = String(pinUnlockInput.value || '').trim();
    const ok = await globalThis.SecuritySync.verifyPin(rawPin);
    if (ok) {
      cachedCloudPin = rawPin;
      hidePinLockOverlay();
      return;
    }
    if (pinUnlockError) {
      pinUnlockError.textContent = 'PIN incorreto. Tente novamente.';
      pinUnlockError.classList.remove('hidden');
    }
    pinUnlockInput.value = '';
    pinUnlockInput.focus();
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
      if (!globalThis.SecuritySync) return;
      cachedCloudPin = null;
      globalThis.SecuritySync.lockSession();
      showPinLockOverlay();
    });
  }
  if (pinForgotBtn) {
    pinForgotBtn.addEventListener('click', async () => {
      if (!globalThis.SecuritySync) return;
      const confirmed = window.confirm(
        'Redefinir o PIN irá apagar todas as leituras salvas localmente neste dispositivo. Deseja continuar?'
      );
      if (!confirmed) return;
      cachedCloudPin = null;
      await globalThis.SecuritySync.removePin();
      readings = [];
      saveReadings();
      renderList();
      hidePinLockOverlay();
      await refreshPinUI();
      showToast('PIN redefinido e dados locais limpos.');
    });
  }
  if (savePinBtn && pinSetupInput) {
    savePinBtn.addEventListener('click', async () => {
      if (!globalThis.SecuritySync) return;
      try {
        const cleanPin = String(pinSetupInput.value || '').trim();
        await globalThis.SecuritySync.setPin(cleanPin);
        cachedCloudPin = cleanPin;
        pinSetupInput.value = '';
        await refreshPinUI();
        showToast('PIN definido com sucesso!');
      } catch (err) {
        showToast(err.message || 'PIN inválido. Use 4 a 6 dígitos numéricos.');
      }
    });
  }
  if (removePinBtn) {
    removePinBtn.addEventListener('click', async () => {
      if (!globalThis.SecuritySync) return;
      cachedCloudPin = null;
      await globalThis.SecuritySync.removePin();
      const cs = getCloudSync();
      if (cs) {
        const cloudCfg = await cs.getConfig();
        if (cloudCfg.encryptWithPin) {
          await cs.saveConfig({ encryptWithPin: false });
          await renderCloudSettingsUI();
        }
      }
      if (pinSetupInput) pinSetupInput.value = '';
      await refreshPinUI();
      showToast('PIN removido.');
    });
  }

  if (runIntegrityCheckBtn && integrityReportBox) {
    runIntegrityCheckBtn.addEventListener('click', () => {
      if (!globalThis.SecuritySync?.auditAndRepairReadings) return;
      const { readings: repaired, report } = globalThis.SecuritySync.auditAndRepairReadings(readings);
      if (report.fixedCount > 0) {
        readings = repaired;
        saveReadings();
        renderList();
      }
      integrityReportBox.innerHTML = '';
      const summary = document.createElement('p');
      summary.className = 'integrity-summary';
      summary.innerHTML =
        report.fixedCount > 0
          ? `${heroIcon('sparkles', 14)} ${report.total} obra(s) verificada(s) — ${report.fixedCount} registro(s) reparado(s).`
          : `${heroIcon('check', 14)} Biblioteca íntegra (${report.total} obra(s) verificada(s), nenhum problema encontrado).`;
      integrityReportBox.appendChild(summary);

      if (report.issues.length > 0) {
        const ul = document.createElement('ul');
        ul.className = 'integrity-issues-list';
        for (const issue of report.issues) {
          const li = document.createElement('li');
          li.textContent = issue;
          ul.appendChild(li);
        }
        integrityReportBox.appendChild(ul);
      }
      integrityReportBox.classList.remove('hidden');
      showToast(report.fixedCount > 0 ? 'Biblioteca reparada!' : 'Nenhum problema encontrado.');
    });
  }

  // Logs Viewer in Settings
  const renderSettingsLogs = async () => {
    if (!logsViewerPre) return;
    if (!globalThis.AppLogger?.formatLogs) {
      logsViewerPre.textContent = 'Logger indisponível.';
      return;
    }
    logsViewerPre.textContent = await globalThis.AppLogger.formatLogs();
  };

  if (copyLogsBtn) {
    copyLogsBtn.addEventListener('click', async () => {
      if (!globalThis.AppLogger?.formatLogs) return;
      const text = await globalThis.AppLogger.formatLogs();
      try {
        await navigator.clipboard.writeText(text);
        showToast('Logs copiados!');
      } catch {
        showToast('Não foi possível copiar os logs.');
      }
    });
  }

  if (downloadLogsBtn) {
    downloadLogsBtn.addEventListener('click', async () => {
      if (!globalThis.AppLogger?.formatLogs) return;
      const text = await globalThis.AppLogger.formatLogs();
      downloadFile('chaptrack-logs.txt', text, 'text/plain;charset=utf-8');
      showToast('Logs baixados!');
    });
  }

  if (clearLogsBtn) {
    clearLogsBtn.addEventListener('click', async () => {
      if (!globalThis.AppLogger?.clearLogs) return;
      await globalThis.AppLogger.clearLogs();
      await renderSettingsLogs();
      showToast('Logs limpos.');
    });
  }

  // Global Keyboard Shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (headerMenuDropdown && !headerMenuDropdown.classList.contains('hidden')) {
        closeHeaderMenu();
        return;
      }
      if (cloudLoginModal && !cloudLoginModal.classList.contains('hidden')) {
        closeCloudLoginModal();
        return;
      }
      if (coverRecoveryModal && !coverRecoveryModal.classList.contains('hidden')) {
        closeCoverRecoveryModal();
        return;
      }
      if (editModal && !editModal.classList.contains('hidden')) {
        if (isTitleComboboxOpen()) {
          closeTitleCombobox();
          return;
        }
        closeEditModal();
        return;
      }
      if (engineModal && !engineModal.classList.contains('hidden')) {
        closeEngineModal();
        return;
      }
      if (historyModal && !historyModal.classList.contains('hidden')) {
        closeHistoryModal();
        return;
      }
      if (scheduleModal && !scheduleModal.classList.contains('hidden')) {
        closeScheduleModal();
        return;
      }
      if (notificationsModal && !notificationsModal.classList.contains('hidden')) {
        closeNotificationsModal();
        return;
      }
      if (document.getElementById('tab-settings')?.classList.contains('active')) {
        closeSettingsModal();
      }
      return;
    }

    const tag = (e.target?.tagName || '').toLowerCase();
    const isInput = tag === 'input' || tag === 'textarea' || tag === 'select' || Boolean(e.target?.isContentEditable);
    if (isInput) return;

    const isSlash = e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey;
    const isCtrlK = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k';
    if (isSlash || isCtrlK) {
      e.preventDefault();
      if (!document.getElementById('tab-list')?.classList.contains('active')) {
        switchTab('list');
      }
      if (searchInput) {
        searchInput.focus();
        searchInput.select?.();
      }
    }
  });

  // Init
  const init = async () => {
    await initTheme();
    if (globalThis.SecuritySync) {
      const pinCfg = await globalThis.SecuritySync.getPinConfig();
      if (pinCfg.enabled && !globalThis.SecuritySync.isSessionUnlocked()) {
        showPinLockOverlay();
      }
      await refreshPinUI();
    }
    loadReadings();
    loadNotifications();
    if (globalThis.ReadingExtras?.maybeDailyBackup) {
      await globalThis.ReadingExtras.maybeDailyBackup(readings);
    }
    await renderAutoBackups();
    if (globalThis.SearchEngines) {
      for (const r of readings) {
        await globalThis.SearchEngines.registerFromReadingUrl(r.url);
      }
      await renderEngines();
    }
    renderList();
    renderSearchHistory();
    try {
      await window.SupabaseSync.handleWebOAuthCallback();
    } catch {
      showToast('Erro ao finalizar login Google.');
    }
    await updateSyncUI();
    await refreshOfflineQueueBadge();
    await flushOfflineQueue();
    handleShareTarget();
    if (syncPrefs.syncOnStartup) {
      await runCloudSync(true);
    }
    if (globalThis.SearchEngines) {
      for (const r of readings) {
        await globalThis.SearchEngines.registerFromReadingUrl(r.url);
      }
      await renderEngines();
    }
  };

  const initDragScroll = (el) => {
    if (!el || el.dataset.dragScrollBound) return;
    el.dataset.dragScrollBound = '1';
    let isDown = false;
    let startX = 0;
    let startScrollLeft = 0;
    let didDrag = false;

    el.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      isDown = true;
      didDrag = false;
      startX = e.pageX;
      startScrollLeft = el.scrollLeft;
      el.classList.add('is-dragging');
    });

    window.addEventListener('mousemove', (e) => {
      if (!isDown) return;
      const dx = e.pageX - startX;
      if (Math.abs(dx) > 5) didDrag = true;
      if (didDrag) {
        e.preventDefault();
        el.scrollLeft = startScrollLeft - dx;
      }
    });

    const stopDrag = () => {
      if (!isDown) return;
      isDown = false;
      el.classList.remove('is-dragging');
    };

    window.addEventListener('mouseup', stopDrag);
    el.addEventListener(
      'click',
      (e) => {
        if (didDrag) {
          e.preventDefault();
          e.stopPropagation();
          didDrag = false;
        }
      },
      true
    );
  };

  initDragScroll(document.getElementById('statusChips'));
  init();
})();
