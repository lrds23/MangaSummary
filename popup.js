(() => {
  const STORAGE_KEY = 'readings';
  const NOTIFICATIONS_KEY = 'app_notifications';
  const EXT_COVER_CACHE = 'chaptrack-ext-covers-v1';

  // State
  let readings = [];
  let notifications = [];
  let siteRulesCache = {};
  const coverBlobUrlMap = new Map();
  const coverRetryNonces = new Map();
  let activeCoverRecoveryId = null;
  let appIcons = { series: '🏠', chapter: '📖', edit: '✏️', delete: '🗑️', search: '🔍' };
  let syncPrefs = {
    syncReadings: true,
    syncSearchEngines: true,
    syncAppearance: true,
    syncRules: true,
    autoSyncOnChange: true,
    syncOnStartup: true
  };
  let currentRating = 0;
  let currentAltTitles = [];
  let currentRelations = [];
  let committedPrimaryTitle = '';
  let isTitleDropdownOpen = false;
  let notifSelectMode = false;
  const selectedNotifIds = new Set();
  let lastActiveTab = 'save';
  let toastTimer = null;

  // DOM Elements
  const $ = (id) => document.getElementById(id);

  // Heroicons (24x24 solid) SVG paths
  const HEROICON_SVGS = {
    bell: '<path fill-rule="evenodd" d="M5.25 9a6.75 6.75 0 0 1 13.5 0v.75c0 2.123.8 4.057 2.118 5.52a.75.75 0 0 1-.297 1.206c-1.544.57-3.16.99-4.831 1.243a3.75 3.75 0 1 1-7.48 0 24.585 24.585 0 0 1-4.831-1.244.75.75 0 0 1-.298-1.205A8.217 8.217 0 0 0 5.25 9.75V9Zm4.502 8.9a2.25 2.25 0 1 0 4.496 0 25.057 25.057 0 0 1-4.496 0Z" clip-rule="evenodd" />',
    sun: '<path d="M12 2.25a.75.75 0 0 1 .75.75v2.25a.75.75 0 0 1-1.5 0V3a.75.75 0 0 1 .75-.75ZM7.5 12a4.5 4.5 0 1 1 9 0 4.5 4.5 0 0 1-9 0ZM18.894 6.166a.75.75 0 0 0-1.06-1.06l-1.591 1.59a.75.75 0 1 0 1.06 1.061l1.591-1.59ZM21.75 12a.75.75 0 0 1-.75.75h-2.25a.75.75 0 0 1 0-1.5H21a.75.75 0 0 1 .75.75ZM17.834 18.894a.75.75 0 0 0 1.06-1.06l-1.59-1.591a.75.75 0 1 0-1.061 1.06l1.59 1.591ZM12 18a.75.75 0 0 1 .75.75V21a.75.75 0 0 1-1.5 0v-2.25A.75.75 0 0 1 12 18ZM7.758 17.303a.75.75 0 0 0-1.061-1.06l-1.591 1.59a.75.75 0 0 0 1.06 1.061l1.591-1.59ZM6 12a.75.75 0 0 1-.75.75H3a.75.75 0 0 1 0-1.5h2.25A.75.75 0 0 1 6 12ZM6.697 7.757a.75.75 0 0 0 1.06-1.06l-1.59-1.591a.75.75 0 0 0-1.061 1.06l1.59 1.591Z" />',
    moon: '<path fill-rule="evenodd" d="M9.528 1.718a.75.75 0 0 1 .162.819A8.97 8.97 0 0 0 9 6a9 9 0 0 0 9 9 8.97 8.97 0 0 0 3.463-.69.75.75 0 0 1 .981.98 10.503 10.503 0 0 1-9.694 6.46c-5.799 0-10.5-4.7-10.5-10.5 0-4.368 2.667-8.112 6.46-9.694a.75.75 0 0 1 .818.162Z" clip-rule="evenodd" />',
    settings: '<path fill-rule="evenodd" d="M11.078 2.25c-.917 0-1.699.663-1.85 1.567L9.05 4.889c-.02.12-.115.26-.297.348a7.493 7.493 0 0 0-.986.57c-.166.115-.334.126-.45.083L6.3 5.508a1.875 1.875 0 0 0-2.282.819l-.922 1.597a1.875 1.875 0 0 0 .432 2.385l.84.692c.095.078.17.229.154.43a7.598 7.598 0 0 0 0 1.139c.015.2-.059.352-.153.43l-.841.692a1.875 1.875 0 0 0-.432 2.385l.922 1.597a1.875 1.875 0 0 0 2.282.818l1.019-.382c.115-.043.283-.031.45.082.312.214.641.405.985.57.182.088.277.228.297.35l.178 1.071c.151.904.933 1.567 1.85 1.567h1.844c.916 0 1.699-.663 1.85-1.567l.178-1.072c.02-.12.114-.26.297-.349.344-.165.673-.356.985-.57.167-.114.335-.125.45-.082l1.02.382a1.875 1.875 0 0 0 2.28-.819l.923-1.597a1.875 1.875 0 0 0-.432-2.385l-.84-.692c-.095-.078-.17-.229-.154-.43a7.614 7.614 0 0 0 0-1.139c-.016-.2.059-.352.153-.43l.84-.692c.708-.582.891-1.59.433-2.385l-.922-1.597a1.875 1.875 0 0 0-2.282-.818l-1.02.382c-.114.043-.282.031-.449-.083a7.49 7.49 0 0 0-.985-.57c-.183-.087-.277-.227-.297-.348l-.179-1.072a1.875 1.875 0 0 0-1.85-1.567h-1.843ZM12 15.75a3.75 3.75 0 1 0 0-7.5 3.75 3.75 0 0 0 0 7.5Z" clip-rule="evenodd" />',
    refresh: '<path fill-rule="evenodd" d="M4.755 10.059a7.5 7.5 0 0 1 12.548-3.364l1.903 1.903h-3.183a.75.75 0 1 0 0 1.5h4.992a.75.75 0 0 0 .75-.75V4.356a.75.75 0 0 0-1.5 0v3.18l-1.9-1.9A9 9 0 0 0 3.306 9.67a.75.75 0 1 0 1.45.388Zm15.408 3.352a.75.75 0 0 0-.919.53 7.5 7.5 0 0 1-12.548 3.364l-1.902-1.903h3.183a.75.75 0 0 0 0-1.5H2.984a.75.75 0 0 0-.75.75v4.992a.75.75 0 0 0 1.5 0v-3.18l1.9 1.9a9 9 0 0 0 15.059-4.035.75.75 0 0 0-.53-.918Z" clip-rule="evenodd" />',
    trash: '<path fill-rule="evenodd" d="M16.5 4.478v.227a48.816 48.816 0 0 1 3.878.512.75.75 0 1 1-.256 1.478l-.209-.035-1.005 13.07a3 3 0 0 1-2.991 2.77H8.084a3 3 0 0 1-2.991-2.77L4.087 6.66l-.209.035a.75.75 0 0 1-.256-1.478A48.567 48.567 0 0 1 7.5 4.705v-.227c0-1.564 1.213-2.9 2.816-2.951a52.662 52.662 0 0 1 3.369 0c1.603.051 2.815 1.387 2.815 2.951Zm-6.136-1.452a51.196 51.196 0 0 1 3.273 0C14.39 3.05 15 3.684 15 4.478v.113a49.488 49.488 0 0 0-6 0v-.113c0-.794.609-1.428 1.364-1.452Zm-.355 5.945a.75.75 0 1 0-1.5.058l.347 9a.75.75 0 1 0 1.499-.058l-.346-9Zm5.48.058a.75.75 0 1 0-1.498-.058l-.347 9a.75.75 0 0 0 1.5.058l.345-9Z" clip-rule="evenodd" />',
    star: '<path fill-rule="evenodd" d="M10.788 3.21c.448-1.077 1.976-1.077 2.424 0l2.082 5.006 5.404.434c1.164.093 1.636 1.545.749 2.305l-4.117 3.527 1.257 5.273c.271 1.136-.964 2.033-1.96 1.425L12 18.354 7.373 21.18c-.996.608-2.231-.29-1.96-1.425l1.257-5.273-4.117-3.527c-.887-.76-.415-2.212.749-2.305l5.404-.434 2.082-5.005Z" clip-rule="evenodd" />',
    starOutline: '<path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M11.48 3.499a.562.562 0 0 1 1.04 0l2.125 5.111a.563.563 0 0 0 .475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 0 0-.182.557l1.285 5.385a.562.562 0 0 1-.84.61l-4.725-2.885a.562.562 0 0 0-.586 0L6.982 20.54a.562.562 0 0 1-.84-.61l1.285-5.386a.562.562 0 0 0-.182-.557l-4.204-3.602a.562.562 0 0 1 .321-.988l5.518-.442a.563.563 0 0 0 .475-.345L11.48 3.5Z" />',
    pencil: '<path d="M21.731 2.269a2.625 2.625 0 0 0-3.712 0l-1.157 1.157 3.712 3.712 1.157-1.157a2.625 2.625 0 0 0 0-3.712ZM19.513 8.199l-3.712-3.712-12.15 12.15a5.25 5.25 0 0 0-1.32 2.214l-.8 2.685a.75.75 0 0 0 .933.933l2.685-.8a5.25 5.25 0 0 0 2.214-1.32L19.513 8.2Z" />',
    clock: '<path fill-rule="evenodd" d="M12 2.25c-5.385 0-9.75 4.365-9.75 9.75s4.365 9.75 9.75 9.75 9.75-4.365 9.75-9.75S17.385 2.25 12 2.25ZM12.75 6a.75.75 0 0 0-1.5 0v6c0 .414.336.75.75.75h4.5a.75.75 0 0 0 0-1.5h-3.75V6Z" clip-rule="evenodd" />',
    clipboard: '<path fill-rule="evenodd" d="M7.502 6h7.128A3.375 3.375 0 0 1 18 9.375v9.375a3 3 0 0 0 3-3V6.108c0-1.505-1.125-2.811-2.664-2.94a48.972 48.972 0 0 0-.673-.05A3 3 0 0 0 15 1.5h-1.5a3 3 0 0 0-2.663 1.618c-.225.015-.45.032-.673.05C8.662 3.295 7.554 4.542 7.502 6ZM13.5 3A1.5 1.5 0 0 0 12 4.5h4.5A1.5 1.5 0 0 0 15 3h-1.5Z" clip-rule="evenodd" /><path fill-rule="evenodd" d="M3 9.375C3 8.339 3.84 7.5 4.875 7.5h9.75c1.036 0 1.875.84 1.875 1.875v11.25c0 1.035-.84 1.875-1.875 1.875h-9.75A1.875 1.875 0 0 1 3 20.625V9.375Zm9.586 4.594a.75.75 0 0 0-1.172-.938l-2.476 3.096-.908-.907a.75.75 0 0 0-1.06 1.06l1.5 1.5a.75.75 0 0 0 1.116-.062l3-3.75Z" clip-rule="evenodd" />',
    book: '<path d="M11.25 4.533A9.707 9.707 0 0 0 6 3a9.735 9.735 0 0 0-3.25.555.75.75 0 0 0-.5.707v14.25a.75.75 0 0 0 1 .707A8.237 8.237 0 0 1 6 18.75c1.995 0 3.823.707 5.25 1.886V4.533ZM12.75 20.636A8.214 8.214 0 0 1 18 18.75c.966 0 1.89.166 2.75.47a.75.75 0 0 0 1-.708V4.262a.75.75 0 0 0-.5-.707A9.735 9.735 0 0 0 18 3a9.707 9.707 0 0 0-5.25 1.533v16.103Z" />',
    search: '<path fill-rule="evenodd" d="M10.5 3.75a6.75 6.75 0 1 0 0 13.5 6.75 6.75 0 0 0 0-13.5ZM2.25 10.5a8.25 8.25 0 1 1 14.59 5.28l4.69 4.69a.75.75 0 1 1-1.06 1.06l-4.69-4.69A8.25 8.25 0 0 1 2.25 10.5Z" clip-rule="evenodd" />',
    calendar: '<path fill-rule="evenodd" d="M6.75 2.25A.75.75 0 0 1 7.5 3v1.5h9V3A.75.75 0 0 1 18 3v1.5h.75a3 3 0 0 1 3 3v11.25a3 3 0 0 1-3 3H5.25a3 3 0 0 1-3-3V7.5a3 3 0 0 1 3-3H6V3a.75.75 0 0 1 .75-.75Zm13.5 9a1.5 1.5 0 0 0-1.5-1.5H5.25a1.5 1.5 0 0 0-1.5 1.5v7.5a1.5 1.5 0 0 0 1.5 1.5h13.5a1.5 1.5 0 0 0 1.5-1.5v-7.5Z" clip-rule="evenodd" />',
    chart: '<path d="M18.375 2.25c-1.035 0-1.875.84-1.875 1.875v15.75c0 1.035.84 1.875 1.875 1.875h.75c1.035 0 1.875-.84 1.875-1.875V4.125c0-1.036-.84-1.875-1.875-1.875h-.75ZM9.75 8.625c0-1.036.84-1.875 1.875-1.875h.75c1.036 0 1.875.84 1.875 1.875v11.25c0 1.035-.84 1.875-1.875 1.875h-.75a1.875 1.875 0 0 1-1.875-1.875V8.625ZM3 13.125c0-1.036.84-1.875 1.875-1.875h.75c1.036 0 1.875.84 1.875 1.875v6.75c0 1.035-.84 1.875-1.875 1.875h-.75A1.875 1.875 0 0 1 3 19.875v-6.75Z" />',
    plus: '<path fill-rule="evenodd" d="M12 3.75a.75.75 0 0 1 .75.75v6.75h6.75a.75.75 0 0 1 0 1.5h-6.75v6.75a.75.75 0 0 1-1.5 0v-6.75H4.5a.75.75 0 0 1 0-1.5h6.75V4.5a.75.75 0 0 1 .75-.75Z" clip-rule="evenodd" />',
    check: '<path fill-rule="evenodd" d="M19.916 4.626a.75.75 0 0 1 .208 1.04l-9 13.5a.75.75 0 0 1-1.154.114l-6-6a.75.75 0 0 1 1.06-1.06l5.353 5.353 8.493-12.74a.75.75 0 0 1 1.04-.207Z" clip-rule="evenodd" />',
    close: '<path fill-rule="evenodd" d="M5.47 5.47a.75.75 0 0 1 1.06 0L12 10.94l5.47-5.47a.75.75 0 1 1 1.06 1.06L13.06 12l5.47 5.47a.75.75 0 1 1-1.06 1.06L12 13.06l-5.47 5.47a.75.75 0 0 1-1.06-1.06L10.94 12 5.47 6.53a.75.75 0 0 1 0-1.06Z" clip-rule="evenodd" />',
    sparkles: '<path fill-rule="evenodd" d="M9 4.5a.75.75 0 0 1 .721.544l.813 2.846a3.75 3.75 0 0 0 2.576 2.576l2.846.813a.75.75 0 0 1 0 1.442l-2.846.813a3.75 3.75 0 0 0-2.576 2.576l-.813 2.846a.75.75 0 0 1-1.442 0l-.813-2.846a3.75 3.75 0 0 0-2.576-2.576l-2.846-.813a.75.75 0 0 1 0-1.442l2.846-.813A3.75 3.75 0 0 0 7.466 7.89l.813-2.846A.75.75 0 0 1 9 4.5ZM18 1.5a.75.75 0 0 1 .728.568l.258 1.036c.236.94.97 1.674 1.91 1.91l1.036.258a.75.75 0 0 1 0 1.456l-1.036.258c-.94.236-1.674.97-1.91 1.91l-.258 1.036a.75.75 0 0 1-1.456 0l-.258-1.036a2.625 2.625 0 0 0-1.91-1.91l-1.036-.258a.75.75 0 0 1 0-1.456l1.036-.258a2.625 2.625 0 0 0 1.91-1.91l.258-1.036A.75.75 0 0 1 18 1.5ZM16.5 15a.75.75 0 0 1 .712.513l.394 1.183c.15.447.5.799.948.948l1.183.395a.75.75 0 0 1 0 1.422l-1.183.395c-.447.15-.799.5-.948.948l-.395 1.183a.75.75 0 0 1-1.422 0l-.395-1.183a1.5 1.5 0 0 0-.948-.948l-1.183-.395a.75.75 0 0 1 0-1.422l1.183-.395c.447-.15.799-.5.948-.948l.395-1.183A.75.75 0 0 1 16.5 15Z" clip-rule="evenodd" />',
    alert: '<path fill-rule="evenodd" d="M9.401 3.003c1.155-2 4.043-2 5.197 0l7.355 12.748c1.154 2-.29 4.5-2.599 4.5H4.645c-2.309 0-3.752-2.5-2.598-4.5L9.4 3.003ZM12 8.25a.75.75 0 0 1 .75.75v3.75a.75.75 0 0 1-1.5 0V9a.75.75 0 0 1 .75-.75Zm0 8.25a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Z" clip-rule="evenodd" />',
    info: '<path fill-rule="evenodd" d="M2.25 12c0-5.385 4.365-9.75 9.75-9.75s9.75 4.365 9.75 9.75-4.365 9.75-9.75 9.75S2.25 17.385 2.25 12Zm8.706-1.442c1.146-.573 2.437.463 2.126 1.706l-.709 2.836.042-.02a.75.75 0 0 1 .67 1.34l-.04.022c-1.147.573-2.438-.463-2.127-1.706l.71-2.836-.042.02a.75.75 0 1 1-.671-1.34l.041-.022ZM12 9a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Z" clip-rule="evenodd" />',
    external: '<path fill-rule="evenodd" d="M15.75 2.25H21a.75.75 0 0 1 .75.75v5.25a.75.75 0 0 1-1.5 0V4.81L8.03 17.03a.75.75 0 0 1-1.06-1.06L19.19 3.75h-3.44a.75.75 0 0 1 0-1.5Zm-10.5 4.5a1.5 1.5 0 0 0-1.5 1.5v10.5a1.5 1.5 0 0 0 1.5 1.5h10.5a1.5 1.5 0 0 0 1.5-1.5V10.5a.75.75 0 0 1 1.5 0v8.25a3 3 0 0 1-3 3H5.25a3 3 0 0 1-3-3V8.25a3 3 0 0 1 3-3h8.25a.75.75 0 0 1 0 1.5H5.25Z" clip-rule="evenodd" />',
    home: '<path d="M11.47 3.841a.75.75 0 0 1 1.06 0l8.69 8.69a.75.75 0 1 0 1.06-1.061l-8.689-8.69a2.25 2.25 0 0 0-3.182 0l-8.69 8.69a.75.75 0 1 0 1.061 1.06l8.69-8.689Z" /><path d="m12 5.432 8.159 8.159c.03.03.06.058.091.086v6.198c0 1.035-.84 1.875-1.875 1.875H15a.75.75 0 0 1-.75-.75v-4.5a.75.75 0 0 0-.75-.75h-3a.75.75 0 0 0-.75.75V21a.75.75 0 0 1-.75.75H5.625a1.875 1.875 0 0 1-1.875-1.875v-6.198a2.29 2.29 0 0 0 .091-.086L12 5.432Z" />',
    link: '<path fill-rule="evenodd" d="M19.902 4.098a3.75 3.75 0 0 0-5.304 0l-4.5 4.5a3.75 3.75 0 0 0 1.035 6.037.75.75 0 0 1-.646 1.353 5.25 5.25 0 0 1-1.449-8.45l4.5-4.5a5.25 5.25 0 1 1 7.424 7.424l-1.757 1.757a.75.75 0 1 1-1.06-1.06l1.757-1.757a3.75 3.75 0 0 0 0-5.304Zm-7.389 4.267a.75.75 0 0 1 1-.353 5.25 5.25 0 0 1 1.449 8.45l-4.5 4.5a5.25 5.25 0 1 1-7.424-7.424l1.757-1.757a.75.75 0 1 1 1.06 1.06l-1.757 1.757a3.75 3.75 0 1 0 5.304 5.304l4.5-4.5a3.75 3.75 0 0 0-1.035-6.037.75.75 0 0 1-.354-1Z" clip-rule="evenodd" />',
    signal: '<path fill-rule="evenodd" d="M1.371 8.143c5.858-5.857 15.356-5.857 21.213 0a.75.75 0 0 1 0 1.061l-.53.53a.75.75 0 0 1-1.06 0c-4.98-4.979-13.053-4.979-18.032 0a.75.75 0 0 1-1.06 0l-.53-.53a.75.75 0 0 1 0-1.06Zm3.182 3.182c4.1-4.1 10.749-4.1 14.85 0a.75.75 0 0 1 0 1.061l-.53.53a.75.75 0 0 1-1.062 0 8.25 8.25 0 0 0-11.667 0 .75.75 0 0 1-1.06 0l-.53-.53a.75.75 0 0 1 0-1.06Zm3.204 3.182a6 6 0 0 1 8.486 0 .75.75 0 0 1 0 1.061l-.53.53a.75.75 0 0 1-1.061 0 3.75 3.75 0 0 0-5.304 0 .75.75 0 0 1-1.06 0l-.53-.53a.75.75 0 0 1 0-1.06Zm3.182 3.182a1.5 1.5 0 0 1 2.122 0 .75.75 0 0 1 0 1.061l-.53.53a.75.75 0 0 1-1.061 0l-.53-.53a.75.75 0 0 1 0-1.06Z" clip-rule="evenodd" />',
    photo: '<path fill-rule="evenodd" d="M1.5 6a2.25 2.25 0 0 1 2.25-2.25h16.5A2.25 2.25 0 0 1 22.5 6v12a2.25 2.25 0 0 1-2.25 2.25H3.75A2.25 2.25 0 0 1 1.5 18V6ZM3 16.06V18c0 .414.336.75.75.75h16.5A.75.75 0 0 0 21 18v-1.94l-2.69-2.689a1.5 1.5 0 0 0-2.12 0l-.88.879.97.97a.75.75 0 1 1-1.06 1.06l-5.16-5.159a1.5 1.5 0 0 0-2.12 0L3 16.061Zm10.125-7.81a1.125 1.125 0 1 1 2.25 0 1.125 1.125 0 0 1-2.25 0Z" clip-rule="evenodd" />',
    download: '<path fill-rule="evenodd" d="M12 2.25a.75.75 0 0 1 .75.75v11.69l3.22-3.22a.75.75 0 1 1 1.06 1.06l-4.5 4.5a.75.75 0 0 1-1.06 0l-4.5-4.5a.75.75 0 1 1 1.06-1.06l3.22 3.22V3a.75.75 0 0 1 .75-.75Zm-9 13.5a.75.75 0 0 1 .75.75v2.25a1.5 1.5 0 0 0 1.5 1.5h13.5a1.5 1.5 0 0 0 1.5-1.5V16.5a.75.75 0 0 1 1.5 0v2.25a3 3 0 0 1-3 3H5.25a3 3 0 0 1-3-3V16.5a.75.75 0 0 1 .75-.75Z" clip-rule="evenodd" />',
    shieldCheck: '<path fill-rule="evenodd" d="M12.516 2.17a.75.75 0 0 0-1.032 0 11.209 11.209 0 0 1-7.877 3.08.75.75 0 0 0-.722.515A12.74 12.74 0 0 0 2.25 9.75c0 5.942 4.064 10.933 9.563 12.348a.749.749 0 0 0 .374 0c5.499-1.415 9.563-6.406 9.563-12.348 0-1.39-.223-2.73-.635-3.985a.75.75 0 0 0-.722-.516l-.143.001c-2.996 0-5.717-1.17-7.734-3.08Zm3.094 8.016a.75.75 0 1 0-1.22-.872l-3.236 4.53L9.53 12.22a.75.75 0 0 0-1.06 1.06l2.25 2.25a.75.75 0 0 0 1.14-.094l3.75-5.25Z" clip-rule="evenodd" />',
    checkCircle: '<path fill-rule="evenodd" d="M2.25 12c0-5.385 4.365-9.75 9.75-9.75s9.75 4.365 9.75 9.75-4.365 9.75-9.75 9.75S2.25 17.385 2.25 12Zm13.36-1.814a.75.75 0 1 0-1.22-.872l-3.236 4.53L9.53 12.22a.75.75 0 0 0-1.06 1.06l2.25 2.25a.75.75 0 0 0 1.14-.094l3.75-5.25Z" clip-rule="evenodd" />',
    chevronRight: '<path fill-rule="evenodd" d="M16.28 11.47a.75.75 0 0 1 0 1.06l-7.5 7.5a.75.75 0 0 1-1.06-1.06L14.69 12 7.72 5.03a.75.75 0 0 1 1.06-1.06l7.5 7.5Z" clip-rule="evenodd" />'
  };

  const heroIcon = (name, size = 16) => {
    const paths = HEROICON_SVGS[name] || '';
    if (!paths) return '';
    return `<svg class="hi-icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${paths}</svg>`;
  };

  const DEFAULT_APP_ICON_EMOJIS = {
    series: '🏠',
    chapter: '📖',
    edit: '✏️',
    delete: '🗑️',
    search: '🔍'
  };

  const setAppIconContent = (el, key, heroName, size = 15) => {
    if (!el) return;
    const custom = appIcons[key];
    if (!custom || custom === DEFAULT_APP_ICON_EMOJIS[key]) {
      el.innerHTML = heroIcon(heroName, size);
    } else {
      el.textContent = custom;
    }
  };

  const tabBtns = document.querySelectorAll('.tab-btn');
  const tabPanels = document.querySelectorAll('.tab-panel');
  const listCountBadge = $('listCountBadge');

  const reExtractBtn = $('reExtractBtn');
  const refreshAllCoversBtn = $('refreshAllCoversBtn');
  const extLoadingOverlay = $('extLoadingOverlay');
  const batchCaptureBtn = $('batchCaptureBtn');
  const openFullTabBtn = $('openFullTabBtn');
  const globalHistoryBtn = $('globalHistoryBtn');
  const themeToggleBtn = $('themeToggleBtn');
  const offlineQueueBtn = $('offlineQueueBtn');
  const lockNowBtn = $('lockNowBtn');
  const headerMenuBtn = $('headerMenuBtn');
  const headerMenuDropdown = $('headerMenuDropdown');

  // PIN Lock & Integrity Elements
  const pinLockOverlay = $('pinLockOverlay');
  const pinUnlockInput = $('pinUnlockInput');
  const pinUnlockError = $('pinUnlockError');
  const pinUnlockBtn = $('pinUnlockBtn');
  const pinForgotBtn = $('pinForgotBtn');
  const pinStatusLabel = $('pinStatusLabel');
  const pinSetupInput = $('pinSetupInput');
  const savePinBtn = $('savePinBtn');
  const removePinBtn = $('removePinBtn');
  const runIntegrityCheckBtn = $('runIntegrityCheckBtn');
  const integrityReportBox = $('integrityReportBox');

  const extractBanner = $('extractBanner');
  const extractBannerText = $('extractBannerText');
  const saveAsNewBtn = $('saveAsNewBtn');

  const form = $('readingForm');
  const entryIdInput = $('entryId');
  const titleCombobox = $('titleCombobox');
  const titleInput = $('titleInput');
  const titleComboboxToggleBtn = $('titleComboboxToggleBtn');
  const titleComboboxDropdown = $('titleComboboxDropdown');
  const titleComboboxList = $('titleComboboxList');
  const openAddAltTitleBtn = $('openAddAltTitleBtn');
  const addAltTitleInlineRow = $('addAltTitleInlineRow');
  const enrichFormBtn = $('enrichFormBtn');
  const chapterInput = $('chapterInput');
  const latestChapterInput = $('latestChapterInput');
  const typeInput = $('typeInput');
  const urlInput = $('urlInput');
  const publisherInput = $('publisherInput');
  const statusInput = $('statusInput');
  const siteStatusInput = $('siteStatusInput');
  const authorInput = $('authorInput');
  const genresInput = $('genresInput');
  const tagsInput = $('tagsInput');
  const coverUrlInput = $('coverUrlInput');
  const notesInput = $('notesInput');
  const releaseDaysGroup = $('releaseDaysGroup');
  const releasePeriodicityInput = $('releasePeriodicityInput');
  const siteRatingInput = $('siteRatingInput');
  const altUrlsList = $('altUrlsList');
  const addAltUrlBtn = $('addAltUrlBtn');
  const newAltTitleInput = $('newAltTitleInput');
  const addAltTitleBtn = $('addAltTitleBtn');
  const relationsList = $('relationsList');
  const relationTypeInput = $('relationTypeInput');
  const relationTitleInput = $('relationTitleInput');
  const relationUrlInput = $('relationUrlInput');
  const addRelationBtn = $('addRelationBtn');
  const relatedReadingsSection = $('relatedReadingsSection');
  const relatedSelectInput = $('relatedSelectInput');
  const linkRelatedBtn = $('linkRelatedBtn');
  const relatedChipsList = $('relatedChipsList');
  const ratingPicker = $('ratingPicker');
  const starBtns = ratingPicker ? ratingPicker.querySelectorAll('.star-btn') : [];

  const coverPreviewImg = $('coverPreviewImg');
  const coverPlaceholder = $('coverPlaceholder');
  const footerCoverPreviewImg = $('footerCoverPreviewImg');
  const footerCoverPlaceholder = $('footerCoverPlaceholder');
  const footerCoverStatus = $('footerCoverStatus');
  const refreshCoverBtn = $('refreshCoverBtn');

  const decChapterBtn = $('decChapterBtn');
  const incChapterBtn = $('incChapterBtn');
  const openSeriesUrlBtn = $('openSeriesUrlBtn');
  const openChapterUrlBtn = $('openChapterUrlBtn');
  const copyUrlBtn = $('copyUrlBtn');
  const resetBtn = $('resetBtn');
  const saveBtn = $('saveBtn');

  const searchInput = $('searchInput');
  const filterType = $('filterType');
  const filterStatus = $('filterStatus');
  const filterSiteStatus = $('filterSiteStatus');
  const filterTag = $('filterTag');
  const genreFilter = $('genreFilter');
  const genreSearchInput = $('genreSearchInput');
  const genreComboboxList = $('genreComboboxList');
  const filterAuthorSelect = $('filterAuthor');
  const authorSearchInput = $('authorSearchInput');
  const authorComboboxList = $('authorComboboxList');
  const sortBy = $('sortBy');
  const sortDirBtn = $('sortDirBtn');
  const clearFiltersBtn = $('clearFiltersBtn');
  const filterFavoriteBtn = $('filterFavoriteBtn');
  const filterTodayBtn = $('filterTodayBtn');
  const filterStalledBtn = $('filterStalledBtn');
  const openScheduleBtn = $('openScheduleBtn');
  const toggleStatsBtn = $('toggleStatsBtn');
  const checkChaptersBtn = $('checkChaptersBtn');
  const refreshAllMetaBtn = $('refreshAllMetaBtn');
  const bulkSelectBtn = $('bulkSelectBtn');
  const bulkActionsBar = $('bulkActionsBar');
  const bulkSelectedCount = $('bulkSelectedCount');
  const bulkStatusSelect = $('bulkStatusSelect');
  const bulkStatusBtn = $('bulkStatusBtn');
  const bulkTagBtn = $('bulkTagBtn');
  const bulkDeleteBtn = $('bulkDeleteBtn');
  const statsPanel = $('statsPanel');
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
  const historyModal = $('historyModal');
  const historyModalTitle = $('historyModalTitle');
  const closeHistoryModalBtn = $('closeHistoryModalBtn');
  const historyList = $('historyList');
  const batchCaptureModal = $('batchCaptureModal');
  const closeBatchCaptureModalBtn = $('closeBatchCaptureModalBtn');
  const cancelBatchCaptureBtn = $('cancelBatchCaptureBtn');
  const confirmBatchCaptureBtn = $('confirmBatchCaptureBtn');
  const batchCaptureSummary = $('batchCaptureSummary');
  const batchToggleAllBtn = $('batchToggleAllBtn');
  const batchCaptureList = $('batchCaptureList');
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
  const notificationsEmpty = $('notificationsEmpty');
  const coverRecoveryModal = $('coverRecoveryModal');
  const coverRecoveryModalTitle = $('coverRecoveryModalTitle');
  const closeCoverRecoveryModalBtn = $('closeCoverRecoveryModalBtn');
  const coverRecoveryTitle = $('coverRecoveryTitle');
  const coverRecoveryPreviewImg = $('coverRecoveryPreviewImg');
  const coverRecoveryPreviewPlaceholder = $('coverRecoveryPreviewPlaceholder');
  const coverRecoveryRetryBtn = $('coverRecoveryRetryBtn');
  const coverRecoveryUrlInput = $('coverRecoveryUrlInput');
  const coverRecoverySaveBtn = $('coverRecoverySaveBtn');
  const coverRecoveryApiBtn = $('coverRecoveryApiBtn');
  const coverRecoveryApiStatus = $('coverRecoveryApiStatus');
  const coverRecoveryApiGrid = $('coverRecoveryApiGrid');
  const pickCoverApiBtn = $('pickCoverApiBtn');
  let activeCoverRecoveryFormMode = false;
  const letterFilterBar = $('letterFilterBar');
  const letterScrollRightBtn = $('letterScrollRightBtn');
  let batchCandidates = [];
  let filterFavoritesOnly = false;
  let filterTodayOnly = false;
  let filterStalledOnly = false;
  let filterLetter = '';
  let filterAuthor = '';
  let sortDirection = 'desc';
  let bulkSelectMode = false;
  const selectedReadingIds = new Set();
  let statsVisible = false;
  let statsFilterSite = '';
  let statsFilterType = '';
  let statsFilterGenre = '';
  const toastEl = $('toast');
  const toastText = $('toastText');
  const toastUndoBtn = $('toastUndoBtn');
  let pendingUndoDelete = null;

  // Sync & Settings Elements
  const settingsBtn = $('settingsBtn');
  const closeSettingsBtn = $('closeSettingsBtn');
  const settingsForm = $('settingsForm');
  const supabaseUrlInput = $('supabaseUrlInput');
  const supabaseKeyInput = $('supabaseKeyInput');
  const redirectUrlInput = $('redirectUrlInput');
  const copyRedirectBtn = $('copyRedirectBtn');
  const subtabBtns = document.querySelectorAll('.subtab-btn');
  const subtabPanels = document.querySelectorAll('.subtab-panel');
  const themesGrid = $('themesGrid');
  const resetIconsBtn = $('resetIconsBtn');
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
  const cloudOAuthFields = $('cloudOAuthFields');
  const cloudWebdavFields = $('cloudWebdavFields');
  const cloudClientIdInput = $('cloudClientIdInput');
  const cloudClientSecretInput = $('cloudClientSecretInput');
  const cloudRedirectUriInput = $('cloudRedirectUriInput');
  const copyCloudRedirectBtn = $('copyCloudRedirectBtn');
  const webdavUrlInput = $('webdavUrlInput');
  const webdavUserInput = $('webdavUserInput');
  const webdavPassInput = $('webdavPassInput');
  const cloudConnectBtn = $('cloudConnectBtn');
  const cloudSwitchAccountBtn = $('cloudSwitchAccountBtn');
  const cloudDisconnectBtn = $('cloudDisconnectBtn');
  const cloudProviderStatus = $('cloudProviderStatus');
  const cloudEncryptPinCheck = $('cloudEncryptPinCheck');

  const syncDot = $('syncDot');
  const syncStatusText = $('syncStatusText');
  const googleLoginBtn = $('googleLoginBtn');
  const syncNowBtn = $('syncNowBtn');
  const logoutBtn = $('logoutBtn');
  const cloudLoginModal = $('cloudLoginModal');
  const closeCloudLoginModalBtn = $('closeCloudLoginModal');
  const cloudLoginSupabaseBtn = $('cloudLoginSupabaseBtn');
  const cloudLoginSettingsBtn = $('cloudLoginSettingsBtn');

  const logsCount = $('logsCount');
  const logsViewer = $('logsViewer');
  const copyLogsBtn = $('copyLogsBtn');
  const downloadLogsBtn = $('downloadLogsBtn');
  const clearLogsBtn = $('clearLogsBtn');

  // Auto-track Elements
  const AUTO_DOMAINS_KEY = 'auto_track_domains';
  const IGNORED_DOMAINS_KEY = 'ignored_domains';
  const autoTrackBanner = $('autoTrackBanner');
  const autoTrackText = $('autoTrackText');
  const enableAutoTrackBtn = $('enableAutoTrackBtn');
  const dismissAutoTrackBtn = $('dismissAutoTrackBtn');
  const autoDomainsCount = $('autoDomainsCount');
  const autoDomainsList = $('autoDomainsList');
  const promptNewMangaToggle = $('promptNewMangaToggle');
  const PROMPT_NEW_MANGA_KEY = 'prompt_new_manga';
  const notifyChaptersToggle = $('notifyChaptersToggle');
  const NOTIFY_NEW_CHAPTERS_KEY = 'notify_new_chapters';
  const backupsCount = $('backupsCount');
  const autoBackupsList = $('autoBackupsList');
  const siteRulesCount = $('siteRulesCount');
  const siteRulesList = $('siteRulesList');
  const scanDuplicatesBtn = $('scanDuplicatesBtn');
  const duplicatesList = $('duplicatesList');
  let currentTabHost = '';
  let forceSaveAsNew = false;

  // Search Engines Tab & Modal Elements
  const SEARCH_HISTORY_KEY = 'search_history';
  const RULES_UPDATED_AT_KEY = 'rules_updated_at';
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
  const notFoundSummary = $('notFoundSummary');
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

  // Helpers
  const applyIconsToStaticUI = () => {
    setAppIconContent(openSeriesUrlBtn, 'series', 'home', 15);
    setAppIconContent(openChapterUrlBtn, 'chapter', 'book', 15);
  };

  const applyModeIcon = (mode) => {
    if (!themeToggleBtn) return;
    const ico = themeToggleBtn.querySelector('.menu-ico');
    const iconSvg = heroIcon(mode === 'light' ? 'moon' : 'sun', ico ? 15 : 16);
    if (ico) {
      ico.innerHTML = iconSvg;
    } else {
      themeToggleBtn.innerHTML = iconSvg;
    }
  };

  // Header Hamburger Menu
  const closeHeaderMenu = () => {
    if (!headerMenuDropdown || !headerMenuBtn) return;
    headerMenuDropdown.classList.add('hidden');
    headerMenuBtn.setAttribute('aria-expanded', 'false');
  };

  const toggleHeaderMenu = () => {
    if (!headerMenuDropdown || !headerMenuBtn) return;
    const isHidden = headerMenuDropdown.classList.toggle('hidden');
    headerMenuBtn.setAttribute('aria-expanded', String(!isHidden));
  };

  if (headerMenuBtn && headerMenuDropdown) {
    headerMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleHeaderMenu();
    });

    headerMenuDropdown.addEventListener('click', (e) => {
      if (e.target.closest('.header-menu-item')) {
        closeHeaderMenu();
      }
    });

    document.addEventListener('click', (e) => {
      if (
        !headerMenuDropdown.classList.contains('hidden') &&
        !headerMenuDropdown.contains(e.target) &&
        !headerMenuBtn.contains(e.target)
      ) {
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
      applyIconsToStaticUI();
    }
  };

  const pushAppearanceIfEnabled = () => {
    if (!globalThis.AppPreferences || !window.SupabaseSync?.pushAppearance) return;
    syncCloudAction(async () => {
      const snap = await globalThis.AppPreferences.getAppearanceSnapshot();
      await window.SupabaseSync.pushAppearance(snap);
    }, 'popup:pushAppearance', 'appearance');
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

  const normalizeSearch = (str) =>
    globalThis.ReadingExtras?.normalizeSearchText
      ? globalThis.ReadingExtras.normalizeSearchText(str)
      : String(str || '')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .replace(/\s+/g, ' ')
          .trim();

  const normalizeAltTitles = (raw) => {
    if (globalThis.ReadingExtras?.normalizeAltTitles) {
      return globalThis.ReadingExtras.normalizeAltTitles(raw);
    }
    if (!Array.isArray(raw)) return [];
    const allowed = new Set(['site', 'anilist', 'mangadex', 'jikan', 'mangaupdates', 'kitsu', 'metron', 'manual']);
    const map = new Map();
    for (const entry of raw) {
      if (!entry) continue;
      const t = String(typeof entry === 'string' ? entry : entry.title || '').trim();
      if (!t) continue;
      const key = t.toLowerCase();
      const rawSrc = typeof entry === 'object' ? String(entry.source || '').trim().toLowerCase() : 'manual';
      const source = allowed.has(rawSrc) ? rawSrc : 'manual';
      const lang = typeof entry === 'object' && entry.lang ? String(entry.lang).trim() : '';
      const existing = map.get(key);
      if (!existing) {
        map.set(key, lang ? { title: t, source, lang } : { title: t, source });
      } else if (!existing.lang && lang) {
        existing.lang = lang;
      }
    }
    return Array.from(map.values());
  };

  const mergeAltTitles = (...lists) => {
    if (globalThis.ReadingExtras?.mergeAltTitles) {
      return globalThis.ReadingExtras.mergeAltTitles(...lists);
    }
    const combined = [];
    for (const list of lists) {
      if (Array.isArray(list)) combined.push(...list);
    }
    return normalizeAltTitles(combined);
  };

  const getWorkStatusCategoryFallback = (raw) => {
    const s = normalizeSearch(raw);
    if (!s) return '';
    if (s.includes('hiat') || s.includes('parad') || s.includes('paus') || s.includes('stall')) return 'hiatus';
    if (s.includes('going') || s.includes('andamento') || s.includes('lancamento') || s.includes('releasing') || s.includes('publish')) {
      return 'ongoing';
    }
    if (s.includes('complet') || s.includes('finish') || s.includes('finaliz') || s.includes('conclu')) {
      return 'completed';
    }
    if (s.includes('drop') || s.includes('abandon')) return 'dropped';
    if (s.includes('axed') || s.includes('cancel') || s.includes('machad')) return 'axed';
    return '';
  };

  const normalizeRelations = (raw) => {
    if (globalThis.ReadingExtras?.normalizeRelations) {
      return globalThis.ReadingExtras.normalizeRelations(raw);
    }
    if (!Array.isArray(raw)) return [];
    const allowedTypes = new Set(['sequel', 'prequel']);
    const map = new Map();
    for (const entry of raw) {
      if (!entry || typeof entry !== 'object') continue;
      const rawType = String(entry.relation_type || entry.relationType || entry.type || '')
        .trim()
        .toLowerCase();
      const relationType = allowedTypes.has(rawType) ? rawType : '';
      const title = String(entry.title || '').replace(/\s+/g, ' ').trim();
      if (!relationType || !title) continue;
      const url = String(entry.url || '').trim();
      const source = entry.source ? String(entry.source).trim().toLowerCase() : '';
      const key = `${relationType}|${title.toLowerCase()}`;
      const existing = map.get(key);
      if (!existing) {
        const next = { relation_type: relationType, title };
        if (source) next.source = source;
        if (url) next.url = url;
        map.set(key, next);
      } else {
        if (!existing.url && url) existing.url = url;
        if (!existing.source && source) existing.source = source;
      }
    }
    return Array.from(map.values());
  };

  const mergeRelations = (...lists) => {
    if (globalThis.ReadingExtras?.mergeRelations) {
      return globalThis.ReadingExtras.mergeRelations(...lists);
    }
    const combined = [];
    for (const list of lists) {
      if (Array.isArray(list)) combined.push(...list);
    }
    return normalizeRelations(combined);
  };

  const parseTags = (str) =>
    Array.from(
      new Set(
        String(str || '')
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
      )
    );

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
    filterTag.innerHTML = '';
    const allOpt = document.createElement('option');
    allOpt.value = '';
    allOpt.textContent = 'Todas as tags';
    filterTag.appendChild(allOpt);
    for (const tag of sorted) {
      const opt = document.createElement('option');
      opt.value = tag;
      opt.textContent = tag;
      filterTag.appendChild(opt);
    }
    if (prev && sorted.some((t) => t.toLowerCase() === prev.toLowerCase())) {
      const match = sorted.find((t) => t.toLowerCase() === prev.toLowerCase());
      filterTag.value = match;
    } else {
      filterTag.value = '';
    }
  };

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
    genreFilter.innerHTML = '';
    const allOpt = document.createElement('option');
    allOpt.value = '';
    allOpt.textContent = 'Todos os gêneros';
    genreFilter.appendChild(allOpt);
    for (const g of sorted) {
      const opt = document.createElement('option');
      opt.value = g;
      opt.textContent = g;
      genreFilter.appendChild(opt);
    }
    if (prev && sorted.some((g) => g.toLowerCase() === prev.toLowerCase())) {
      const match = sorted.find((g) => g.toLowerCase() === prev.toLowerCase());
      genreFilter.value = match;
    } else {
      genreFilter.value = '';
    }
    if (genreSearchInput && document.activeElement !== genreSearchInput) {
      genreSearchInput.value = genreFilter.value || '';
    }
  };

  const populateAuthorFilter = () => {
    if (!filterAuthorSelect) return;
    const authorMap = new Map();
    for (const item of readings) {
      const a = String(item.author || '').trim();
      if (!a) continue;
      const key = a.toLowerCase();
      if (!authorMap.has(key)) authorMap.set(key, a);
    }
    const sorted = Array.from(authorMap.values()).sort((a, b) => a.localeCompare(b, 'pt-BR'));
    filterAuthorSelect.innerHTML = '';
    const allOpt = document.createElement('option');
    allOpt.value = '';
    allOpt.textContent = 'Autor (todos)';
    filterAuthorSelect.appendChild(allOpt);
    for (const a of sorted) {
      const opt = document.createElement('option');
      opt.value = a;
      opt.textContent = a;
      filterAuthorSelect.appendChild(opt);
    }
    if (filterAuthor && sorted.some((a) => a.toLowerCase() === filterAuthor.toLowerCase())) {
      const match = sorted.find((a) => a.toLowerCase() === filterAuthor.toLowerCase());
      filterAuthorSelect.value = match;
    } else {
      filterAuthorSelect.value = '';
    }
    if (authorSearchInput && document.activeElement !== authorSearchInput) {
      authorSearchInput.value = filterAuthorSelect.value || '';
    }
  };

  const isNonReadingPage = (rawUrl) => {
    try {
      const u = new URL(rawUrl);
      const path = u.pathname.replace(/\/+$/, '') || '/';
      const hasHashRoute = /^#\/.+/.test(u.hash || '');
      const hasQuery = Boolean(u.search && u.search.length > 1);
      if (path === '/' && !hasQuery && !hasHashRoute) return true;
      if (
        /^\/(?:home|index(?:\.html?)?|latest|popular|trending|updates|comics|series|manga|manhwa|manhua|webtoons?|genres?|tags?|search|login|register|signup|account|profile|bookmarks?|library|history|about|contact|dmca|privacy|terms)$/i.test(
          path
        ) &&
        !hasQuery
      ) {
        return true;
      }
      return false;
    } catch {
      return true;
    }
  };

  const generateId = () =>
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : 'id_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);

  const appendCoverRetryNonce = (rawUrl, nonce) => {
    if (!rawUrl || !nonce) return rawUrl;
    const sep = rawUrl.includes('?') ? '&' : '?';
    return `${rawUrl}${sep}_r=${nonce}`;
  };

  const resolveCachedExtCover = async (rawUrl, forceRefresh = false) => {
    if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) return rawUrl;
    if (!forceRefresh && coverBlobUrlMap.has(rawUrl)) {
      return coverBlobUrlMap.get(rawUrl);
    }
    if (typeof caches !== 'undefined') {
      try {
        const cache = await caches.open(EXT_COVER_CACHE);
        const match = await cache.match(rawUrl);
        if (match) {
          const blob = await match.blob();
          if (blob && blob.size > 0) {
            const prev = coverBlobUrlMap.get(rawUrl);
            if (prev) URL.revokeObjectURL(prev);
            const objUrl = URL.createObjectURL(blob);
            coverBlobUrlMap.set(rawUrl, objUrl);
            return objUrl;
          }
        }
      } catch {
        // Ignore CacheStorage errors
      }
    }
    return rawUrl;
  };

  const inflightCoverWarmMap = new Map();

  const compressCoverBlob = async (blob) => {
    if (!blob || blob.size <= 55 * 1024) return blob;
    if (typeof createImageBitmap !== 'function' || typeof OffscreenCanvas !== 'function') {
      return blob;
    }
    try {
      const bmp = await createImageBitmap(blob);
      const maxW = 240;
      const scale = bmp.width > maxW ? maxW / bmp.width : 1;
      const w = Math.max(1, Math.round(bmp.width * scale));
      const h = Math.max(1, Math.round(bmp.height * scale));
      const canvas = new OffscreenCanvas(w, h);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        bmp.close?.();
        return blob;
      }
      ctx.drawImage(bmp, 0, 0, w, h);
      bmp.close?.();
      const out = await canvas.convertToBlob({ type: 'image/webp', quality: 0.82 });
      return out && out.size > 0 && out.size < blob.size ? out : blob;
    } catch {
      return blob;
    }
  };

  const warmExtCoverCache = async (rawUrl, forceRefresh = false) => {
    if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) return null;
    if (!forceRefresh && inflightCoverWarmMap.has(rawUrl)) {
      return inflightCoverWarmMap.get(rawUrl);
    }
    const task = (async () => {
      const candidates = [
        rawUrl,
        `https://wsrv.nl/?url=${encodeURIComponent(rawUrl)}&w=240&output=webp`
      ];
      for (const target of candidates) {
        try {
          const res = await fetch(target, {
            cache: forceRefresh ? 'reload' : 'default',
            referrerPolicy: 'no-referrer'
          });
          if (!res.ok) continue;
          const rawBlob = await res.blob();
          if (!rawBlob || rawBlob.size === 0) continue;
          const blob = await compressCoverBlob(rawBlob);
          if (typeof caches !== 'undefined') {
            try {
              const cache = await caches.open(EXT_COVER_CACHE);
              await cache.put(
                rawUrl,
                new Response(blob, {
                  status: 200,
                  headers: { 'Content-Type': blob.type || 'image/jpeg' }
                })
              );
            } catch {
              // Ignore CacheStorage put errors
            }
          }
          const prev = coverBlobUrlMap.get(rawUrl);
          if (prev) URL.revokeObjectURL(prev);
          const objUrl = URL.createObjectURL(blob);
          coverBlobUrlMap.set(rawUrl, objUrl);
          return objUrl;
        } catch {
          // Try next candidate
        }
      }
      return null;
    })();
    inflightCoverWarmMap.set(rawUrl, task);
    try {
      return await task;
    } finally {
      inflightCoverWarmMap.delete(rawUrl);
    }
  };

  const preloadAllCachedCovers = async () => {
    const urls = Array.from(
      new Set(
        readings
          .map((r) => String(r?.coverUrl || '').trim())
          .filter((u) => u && /^https?:\/\//i.test(u))
      )
    );
    if (!urls.length) return;
    if (typeof caches !== 'undefined') {
      try {
        const cache = await caches.open(EXT_COVER_CACHE);
        await Promise.all(
          urls.map(async (rawUrl) => {
            if (coverBlobUrlMap.has(rawUrl)) return;
            try {
              const match = await cache.match(rawUrl);
              if (!match) return;
              const blob = await match.blob();
              if (blob && blob.size > 0) {
                const objUrl = URL.createObjectURL(blob);
                coverBlobUrlMap.set(rawUrl, objUrl);
              }
            } catch {
              // Ignore single entry error
            }
          })
        );
      } catch {
        // Ignore CacheStorage errors
      }
    }
    const missing = urls.filter((u) => !coverBlobUrlMap.has(u));
    if (missing.length > 0) {
      // Warm missing covers in throttled batches in background
      (async () => {
        const CONCURRENCY = 4;
        for (let i = 0; i < missing.length; i += CONCURRENCY) {
          await Promise.all(missing.slice(i, i + CONCURRENCY).map((u) => warmExtCoverCache(u, false)));
        }
      })();
    }
  };

  const invalidateExtCoverCache = async (rawUrl) => {
    if (!rawUrl) return;
    const prev = coverBlobUrlMap.get(rawUrl);
    if (prev) {
      URL.revokeObjectURL(prev);
      coverBlobUrlMap.delete(rawUrl);
    }
    if (typeof caches !== 'undefined') {
      try {
        const cache = await caches.open(EXT_COVER_CACHE);
        await cache.delete(rawUrl);
      } catch {
        // Ignore CacheStorage delete errors
      }
    }
  };

  const hideExtLoadingOverlay = () => {
    if (!extLoadingOverlay || extLoadingOverlay.classList.contains('hidden')) return;
    extLoadingOverlay.classList.add('is-hiding');
    setTimeout(() => {
      extLoadingOverlay.classList.add('hidden');
    }, 230);
  };

  const getReleaseDaysFromForm = () => {
    if (!releaseDaysGroup) return [];
    return Array.from(releaseDaysGroup.querySelectorAll('input[type="checkbox"]:checked'))
      .map((cb) => String(cb.value))
      .filter((v) => v !== '');
  };

  const setReleaseDaysInForm = (days, legacyDay = '') => {
    if (!releaseDaysGroup) return;
    const normalized = new Set(
      Array.isArray(days) && days.length
        ? days.map((d) => String(d))
        : legacyDay !== undefined && legacyDay !== null && String(legacyDay).trim() !== ''
        ? [String(legacyDay).trim()]
        : []
    );
    releaseDaysGroup.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
      cb.checked = normalized.has(String(cb.value));
    });
  };

  const applyAutoHiatusIfNeeded = () => {
    if (siteStatusInput && siteStatusInput.value === 'Hiatus') {
      if (releasePeriodicityInput) releasePeriodicityInput.value = 'hiatus';
      setReleaseDaysInForm([], '');
    }
  };

  if (siteStatusInput) {
    siteStatusInput.addEventListener('change', applyAutoHiatusIfNeeded);
  }

  const getUrlHost = (u) => {
    try {
      return new URL(u).hostname.replace(/^www\./i, '').toLowerCase();
    } catch {
      return '';
    }
  };

  const getReadingSiteLabel = (item) => {
    const pub = String(item?.publisher || '').trim();
    if (pub) return pub;
    return getUrlHost(item?.url || '');
  };

  const PERIODICITY_LABELS = {
    weekly: 'Semanal',
    biweekly: 'Quinzenal',
    monthly: 'Mensal',
    bimonthly: 'Bimestral',
    hiatus: 'Hiato'
  };

  const WEEKDAY_SHORTS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

  const formatReleaseScheduleSafe = (item) => {
    if (typeof item === 'string' && globalThis.ReadingExtras?.formatReleaseSchedule) {
      return globalThis.ReadingExtras.formatReleaseSchedule(item);
    }
    const days = Array.isArray(item?.releaseDays) && item.releaseDays.length
      ? item.releaseDays.map((d) => String(d))
      : item?.releaseDay !== undefined && item?.releaseDay !== null && String(item.releaseDay).trim() !== ''
      ? [String(item.releaseDay).trim()]
      : [];
    const dayLabels = days
      .map((d) => WEEKDAY_SHORTS[Number(d)])
      .filter(Boolean);
    const periodKey = item?.releasePeriodicity || '';
    const period =
      PERIODICITY_LABELS[periodKey] ||
      (periodKey && globalThis.ReadingExtras?.formatReleaseSchedule
        ? globalThis.ReadingExtras.formatReleaseSchedule(periodKey)
        : '');
    if (dayLabels.length && period && periodKey !== 'weekly') {
      return `${dayLabels.join('/')} (${period})`;
    }
    if (dayLabels.length) return dayLabels.join('/');
    if (period) return period;
    if (globalThis.ReadingExtras?.formatReleaseSchedule && item?.mode) {
      return globalThis.ReadingExtras.formatReleaseSchedule(item);
    }
    return '';
  };

  const isReleaseTodaySafe = (item) => {
    if (globalThis.ReadingExtras?.isReleaseToday) {
      return Boolean(globalThis.ReadingExtras.isReleaseToday(item));
    }
    const todayStr = String(new Date().getDay());
    const days = Array.isArray(item?.releaseDays) && item.releaseDays.length
      ? item.releaseDays.map((d) => String(d))
      : item?.releaseDay !== undefined && item?.releaseDay !== null && String(item.releaseDay).trim() !== ''
      ? [String(item.releaseDay).trim()]
      : [];
    return days.includes(todayStr);
  };

  let coverPreviewSeq = 0;
  const updateCoverPreview = (url, forceRefresh = false) => {
    const seq = ++coverPreviewSeq;
    const setStatus = (txt) => {
      if (footerCoverStatus) footerCoverStatus.textContent = txt;
    };
    const showPreviewImgs = (srcUrl) => {
      const imgs = [coverPreviewImg, footerCoverPreviewImg].filter(Boolean);
      imgs.forEach((imgEl) => {
        imgEl.referrerPolicy = 'no-referrer';
        imgEl.src = srcUrl;
        imgEl.classList.remove('hidden');
      });
      if (coverPlaceholder) coverPlaceholder.classList.add('hidden');
      if (footerCoverPlaceholder) footerCoverPlaceholder.classList.add('hidden');
    };
    const hidePreviewImgs = (statusMsg = 'Nenhuma capa definida') => {
      const imgs = [coverPreviewImg, footerCoverPreviewImg].filter(Boolean);
      imgs.forEach((imgEl) => {
        imgEl.src = '';
        imgEl.classList.add('hidden');
      });
      if (coverPlaceholder) coverPlaceholder.classList.remove('hidden');
      if (footerCoverPlaceholder) footerCoverPlaceholder.classList.remove('hidden');
      setStatus(statusMsg);
    };

    const applyPreviewSrc = (srcUrl, rawUrl) => {
      if (seq !== coverPreviewSeq) return;
      showPreviewImgs(srcUrl);
      try {
        const host = new URL(rawUrl).hostname.replace(/^www\./i, '');
        setStatus(host || 'Capa carregada');
      } catch {
        setStatus('Capa carregada');
      }
      let triedWarmFallback = srcUrl.startsWith('blob:');
      const onLoaded = () => {
        if (seq !== coverPreviewSeq) return;
        if (srcUrl && !srcUrl.startsWith('blob:')) {
          warmExtCoverCache(rawUrl, false);
        }
      };
      const onFailed = async () => {
        if (seq !== coverPreviewSeq) return;
        if (!triedWarmFallback) {
          triedWarmFallback = true;
          const fallbackUrl = await warmExtCoverCache(rawUrl, false);
          if (seq !== coverPreviewSeq) return;
          if (fallbackUrl) {
            showPreviewImgs(fallbackUrl);
            return;
          }
        }
        hidePreviewImgs('Falha ao carregar capa');
      };
      if (coverPreviewImg) {
        coverPreviewImg.onload = onLoaded;
        coverPreviewImg.onerror = onFailed;
      }
      if (footerCoverPreviewImg) {
        footerCoverPreviewImg.onload = onLoaded;
        footerCoverPreviewImg.onerror = onFailed;
      }
    };

    if (url && /^https?:\/\//i.test(url)) {
      if (!forceRefresh && coverBlobUrlMap.has(url)) {
        applyPreviewSrc(coverBlobUrlMap.get(url), url);
        return;
      }
      if (forceRefresh) {
        (async () => {
          await invalidateExtCoverCache(url);
          const refreshed = await warmExtCoverCache(url, true);
          applyPreviewSrc(refreshed || appendCoverRetryNonce(url, Date.now()), url);
        })();
        return;
      }
      resolveCachedExtCover(url, false).then((resolved) => {
        applyPreviewSrc(resolved, url);
      });
    } else {
      hidePreviewImgs('Nenhuma capa definida');
    }
  };

  const setBanner = (type, text, showSaveAsNew = false) => {
    if (!text) {
      extractBanner.classList.add('hidden');
      return;
    }
    extractBanner.className = `banner banner-${type}`;
    extractBannerText.textContent = text;
    saveAsNewBtn.classList.toggle('hidden', !showSaveAsNew);
    extractBanner.classList.remove('hidden');
  };

  // Storage
  const loadReadings = async () => {
    const res = await chrome.storage.local.get(STORAGE_KEY);
    readings = Array.isArray(res[STORAGE_KEY]) ? res[STORAGE_KEY] : [];
    listCountBadge.textContent = String(readings.length);
    if (globalThis.SiteRules) {
      siteRulesCache = await globalThis.SiteRules.getAllRules();
    }
  };

  const saveReadings = async () => {
    await chrome.storage.local.set({ [STORAGE_KEY]: readings });
    listCountBadge.textContent = String(readings.length);
  };

  // Cloud File-Sync Facade & Tombstones
  const CLOUD_TOMBSTONES_KEY = 'chaptrack_cloud_tombstones_v1';
  const cloudSyncClient = window.ChapTrackCloud?.createCloudSync
    ? window.ChapTrackCloud.createCloudSync({
        getPin: () =>
          globalThis.SecuritySync?.getSessionPin ? globalThis.SecuritySync.getSessionPin() : null
      })
    : window.ChapTrackCloud?.CloudSync || null;

  const isFileCloudDestination = async () => {
    if (!cloudSyncClient) return false;
    const cfg = await cloudSyncClient.getConfig();
    return Boolean(cfg && cfg.destination && cfg.destination !== 'supabase');
  };

  const loadCloudTombstones = async () => {
    const stored = await chrome.storage.local.get(CLOUD_TOMBSTONES_KEY);
    const raw = stored[CLOUD_TOMBSTONES_KEY];
    return {
      readings: raw && raw.readings && typeof raw.readings === 'object' ? { ...raw.readings } : {},
      notifications:
        raw && raw.notifications && typeof raw.notifications === 'object'
          ? { ...raw.notifications }
          : {}
    };
  };

  const saveCloudTombstones = async (tombstones) => {
    const cutoff = Date.now() - 180 * 24 * 60 * 60 * 1000;
    const prune = (obj) => {
      const out = {};
      for (const [k, v] of Object.entries(obj || {})) {
        const ts = Number(v) || 0;
        if (ts > cutoff) out[k] = ts;
      }
      return out;
    };
    await chrome.storage.local.set({
      [CLOUD_TOMBSTONES_KEY]: {
        readings: prune(tombstones.readings),
        notifications: prune(tombstones.notifications)
      }
    });
  };

  const recordCloudTombstone = async (type, id) => {
    if (!id) return;
    const tombstones = await loadCloudTombstones();
    if (!tombstones[type]) tombstones[type] = {};
    tombstones[type][String(id)] = Date.now();
    await saveCloudTombstones(tombstones);
  };

  const resolveCloudPin = async (cfg, { interactive = false } = {}) => {
    if (!cfg || !cfg.encryptWithPin) return null;
    const cached = globalThis.SecuritySync?.getSessionPin
      ? globalThis.SecuritySync.getSessionPin()
      : '';
    if (cached) return cached;
    if (!interactive) return null;
    const entered = window.prompt(
      'Digite seu PIN para criptografar/descriptografar o arquivo na nuvem:'
    );
    const clean = String(entered || '').trim();
    if (!clean) {
      throw new Error('PIN obrigatório para sincronizar o arquivo criptografado.');
    }
    if (globalThis.SecuritySync?.verifyPin) {
      const pinCfg = await globalThis.SecuritySync.getPinConfig();
      if (pinCfg.enabled) {
        const ok = await globalThis.SecuritySync.verifyPin(clean);
        if (!ok) throw new Error('PIN incorreto.');
      } else if (globalThis.SecuritySync.setSessionPin) {
        globalThis.SecuritySync.setSessionPin(clean);
      }
    }
    return clean;
  };

  const buildLocalCloudSnapshot = async () => {
    const tombstones = await loadCloudTombstones();
    const activeReadingIds = new Set(readings.map((r) => String(r.id)));
    const readingTombstones = Object.entries(tombstones.readings || {})
      .filter(([id]) => !activeReadingIds.has(id))
      .map(([id, ts]) => ({ id, deletedAt: Number(ts) || Date.now(), updatedAt: Number(ts) || Date.now() }));

    const activeNotifIds = new Set(notifications.map((n) => String(n.id)));
    const notifTombstones = Object.entries(tombstones.notifications || {})
      .filter(([id]) => !activeNotifIds.has(id))
      .map(([id, ts]) => ({ id, deletedAt: Number(ts) || Date.now(), updatedAt: Number(ts) || Date.now() }));

    const searchEngines = globalThis.SearchEngines ? await globalThis.SearchEngines.getEngines() : [];
    const appearance = globalThis.AppPreferences
      ? await globalThis.AppPreferences.getAppearanceSnapshot()
      : null;
    const rules = await getRulesMetadataSnapshot();

    return {
      readings: [...readings, ...readingTombstones],
      searchEngines,
      appearance,
      rules,
      notifications: [...notifications, ...notifTombstones]
    };
  };

  const applyMergedCloudSnapshot = async (merged) => {
    if (!merged || typeof merged !== 'object') return;
    const tombstones = await loadCloudTombstones();

    if (syncPrefs.syncReadings && Array.isArray(merged.readings)) {
      const nextReadings = [];
      const nextReadingTombstones = { ...tombstones.readings };
      for (const item of merged.readings) {
        if (!item || !item.id) continue;
        if (Number(item.deletedAt) > 0) {
          nextReadingTombstones[String(item.id)] = Math.max(
            Number(nextReadingTombstones[String(item.id)]) || 0,
            Number(item.deletedAt) || Date.now()
          );
        } else {
          delete nextReadingTombstones[String(item.id)];
          nextReadings.push(item);
        }
      }
      tombstones.readings = nextReadingTombstones;
      readings = nextReadings;
      await saveReadings();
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
      applyIconsToStaticUI();
      renderList();
      renderEngines();
      if ($('tab-settings').classList.contains('active')) {
        renderThemesGrid();
      }
    }

    if (syncPrefs.syncRules && merged.rules && typeof merged.rules === 'object') {
      const r = merged.rules;
      await chrome.storage.local.set({
        [AUTO_DOMAINS_KEY]: Array.isArray(r.autoDomains) ? r.autoDomains : [],
        site_url_rules: r.siteRules && typeof r.siteRules === 'object' ? r.siteRules : {},
        [SEARCH_HISTORY_KEY]: Array.isArray(r.searchHistory) ? r.searchHistory : [],
        [RULES_UPDATED_AT_KEY]: Number(r.updatedAt) || Date.now()
      });
      if (globalThis.SiteRules) {
        siteRulesCache = await globalThis.SiteRules.getAllRules();
      }
      await renderSearchHistory();
      if ($('tab-settings').classList.contains('active')) {
        await refreshAutoDomainsUI();
        await refreshSiteRulesUI();
      }
    }

    if (Array.isArray(merged.notifications)) {
      const nextNotifs = [];
      const nextNotifTombstones = { ...tombstones.notifications };
      for (const n of merged.notifications) {
        if (!n || !n.id) continue;
        if (Number(n.deletedAt) > 0) {
          nextNotifTombstones[String(n.id)] = Math.max(
            Number(nextNotifTombstones[String(n.id)]) || 0,
            Number(n.deletedAt) || Date.now()
          );
        } else {
          delete nextNotifTombstones[String(n.id)];
          nextNotifs.push(n);
        }
      }
      tombstones.notifications = nextNotifTombstones;
      notifications = nextNotifs;
      await saveNotifications();
      updateNotificationsBadge();
      if (notificationsModal && !notificationsModal.classList.contains('hidden')) {
        renderNotifications();
      }
    }

    await saveCloudTombstones(tombstones);
  };

  const runCloudFileSync = async (mode = 'sync', silent = false) => {
    if (!cloudSyncClient) return;
    try {
      const cfg = await cloudSyncClient.getConfig();
      const connected = await cloudSyncClient.isConnected(cfg.destination);
      if (!connected) {
        await updateSyncUI();
        if (!silent) {
          const label = cloudSyncClient.PROVIDER_LABELS[cfg.destination] || cfg.destination;
          showToast(`Conecte sua conta ${label} nas configurações para sincronizar.`);
        }
        return;
      }
      const pin = await resolveCloudPin(cfg, { interactive: !silent });
      if (cfg.encryptWithPin && !pin) {
        return;
      }
      await updateSyncUI('syncing');
      const localData = await buildLocalCloudSnapshot();
      const res = await cloudSyncClient.runSync({ localData, mode, pin });
      if (res && res.synced && res.merged) {
        await applyMergedCloudSnapshot(res.merged);
        if (!silent) {
          const label = res.label || cloudSyncClient.PROVIDER_LABELS[cfg.destination] || 'nuvem';
          if (mode === 'push') {
            showToast(`Biblioteca enviada para ${label}!`);
          } else if (mode === 'pull') {
            showToast(`Biblioteca recebida de ${label}!`);
          } else {
            showToast(`Sincronizado com ${label}!`);
          }
        }
      }
    } catch (err) {
      if (globalThis.AppLogger) {
        globalThis.AppLogger.logError(`popup:cloudFileSync:${mode}`, err);
      }
      if (!silent) showToast(err.message || 'Erro ao sincronizar na nuvem.');
    } finally {
      await updateSyncUI();
    }
  };

  // Supabase & Cloud Sync UI & Actions
  const updateSyncUI = async (stateOverride = null) => {
    if (stateOverride === 'syncing') {
      syncDot.className = 'sync-dot syncing';
      syncStatusText.textContent = 'Sincronizando...';
      return;
    }

    if (cloudSyncClient) {
      const cloudCfg = await cloudSyncClient.getConfig();
      if (cloudCfg && cloudCfg.destination && cloudCfg.destination !== 'supabase') {
        const label = cloudSyncClient.PROVIDER_LABELS[cloudCfg.destination] || cloudCfg.destination;
        const connected = await cloudSyncClient.isConnected(cloudCfg.destination);
        if (connected) {
          const accountLabel =
            typeof cloudSyncClient.getAccountLabel === 'function'
              ? await cloudSyncClient.getAccountLabel(cloudCfg.destination)
              : '';
          syncDot.className = 'sync-dot online';
          syncStatusText.textContent = accountLabel
            ? `${label} • ${accountLabel}`
            : `${label} • Conectado`;
          googleLoginBtn.classList.add('hidden');
          syncNowBtn.classList.remove('hidden');
          logoutBtn.classList.remove('hidden');
        } else {
          syncDot.className = 'sync-dot offline';
          syncStatusText.textContent = `${label} • Desconectado`;
          googleLoginBtn.classList.remove('hidden');
          syncNowBtn.classList.add('hidden');
          logoutBtn.classList.add('hidden');
        }
        return;
      }
    }

    if (!window.SupabaseSync) return;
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
      syncStatusText.textContent = cfg.isConfigured ? 'Desconectado' : 'Modo local (configure)';
      googleLoginBtn.classList.remove('hidden');
      syncNowBtn.classList.add('hidden');
      logoutBtn.classList.add('hidden');
    }
  };

  const getRulesMetadataSnapshot = async () => {
    const stored = await chrome.storage.local.get([
      AUTO_DOMAINS_KEY,
      'site_url_rules',
      SEARCH_HISTORY_KEY,
      RULES_UPDATED_AT_KEY
    ]);
    return {
      autoDomains: Array.isArray(stored[AUTO_DOMAINS_KEY]) ? stored[AUTO_DOMAINS_KEY] : [],
      siteRules:
        stored.site_url_rules && typeof stored.site_url_rules === 'object' ? stored.site_url_rules : {},
      searchHistory: Array.isArray(stored[SEARCH_HISTORY_KEY]) ? stored[SEARCH_HISTORY_KEY] : [],
      updatedAt: Number(stored[RULES_UPDATED_AT_KEY]) || 0
    };
  };

  const pushRulesIfEnabled = async () => {
    await chrome.storage.local.set({ [RULES_UPDATED_AT_KEY]: Date.now() });
    if (!window.SupabaseSync?.pushRulesMetadata) return;
    syncCloudAction(
      async () => {
        const snap = await getRulesMetadataSnapshot();
        await window.SupabaseSync.pushRulesMetadata(snap);
      },
      'popup:pushRules',
      'rules'
    );
  };

  const refreshOfflineQueueBadge = async () => {
    if (!offlineQueueBtn || !globalThis.SecuritySync?.getQueue) return;
    const queue = await globalThis.SecuritySync.getQueue();
    const count = Array.isArray(queue) ? queue.length : 0;
    if (count > 0) {
      offlineQueueBtn.innerHTML = `${heroIcon('signal', 14)}<span>${count}</span>`;
      offlineQueueBtn.title = `${count} alteração(ões) pendente(s) de sincronização (clique para reenviar)`;
      offlineQueueBtn.classList.remove('hidden');
    } else {
      offlineQueueBtn.innerHTML = `${heroIcon('signal', 14)}<span>0</span>`;
      offlineQueueBtn.classList.add('hidden');
    }
  };

  const enqueueSyncOps = async (queueOp) => {
    if (!globalThis.SecuritySync?.enqueueSyncOp || !queueOp) return;
    const ops = Array.isArray(queueOp) ? queueOp : [queueOp];
    for (const op of ops) {
      if (op && op.id && (op.type === 'upsert' || op.type === 'delete')) {
        await globalThis.SecuritySync.enqueueSyncOp(op);
      }
    }
    await refreshOfflineQueueBadge();
  };

  const flushOfflineQueue = async (manual = false) => {
    if (!globalThis.SecuritySync?.flushQueue || !window.SupabaseSync) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      if (manual) showToast('Sem conexão no momento.');
      return;
    }
    try {
      const ctx = await window.SupabaseSync.ensureValidSession();
      if (!ctx) {
        if (manual) showToast('Faça login para sincronizar a fila.');
        return;
      }
      const res = await globalThis.SecuritySync.flushQueue(window.SupabaseSync);
      await refreshOfflineQueueBadge();
      if (res.processed > 0) {
        showToast(`${res.processed} alteração(ões) pendente(s) sincronizada(s)!`);
        await updateSyncUI();
      } else if (manual && res.remaining > 0) {
        showToast('Algumas alterações ainda aguardam conexão.');
      } else if (manual && res.remaining === 0) {
        showToast('Nenhuma alteração pendente.');
      }
    } catch (err) {
      if (globalThis.AppLogger) {
        globalThis.AppLogger.logError('popup:flushOfflineQueue', err);
      }
      if (manual) showToast('Erro ao reenviar fila offline.');
    }
  };

  if (offlineQueueBtn) {
    offlineQueueBtn.addEventListener('click', () => flushOfflineQueue(true));
  }
  window.addEventListener('online', async () => {
    if (await isFileCloudDestination()) {
      await runCloudSync(true);
    } else {
      await flushOfflineQueue(false);
    }
  });

  const syncCloudAction = async (fn, source, category = 'readings', queueOp = null) => {
    if (!syncPrefs.autoSyncOnChange) return;
    if (category === 'readings' && !syncPrefs.syncReadings) return;
    if (category === 'engines' && !syncPrefs.syncSearchEngines) return;
    if (category === 'appearance' && !syncPrefs.syncAppearance) return;
    if (category === 'rules' && !syncPrefs.syncRules) return;

    if (await isFileCloudDestination()) {
      try {
        const cfg = await cloudSyncClient.getConfig();
        if (!(await cloudSyncClient.isConnected(cfg.destination))) return;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
        if (cfg.encryptWithPin) {
          const pin = await resolveCloudPin(cfg, { interactive: false });
          if (!pin) return;
        }
        cloudSyncClient.scheduleAutoSync(
          buildLocalCloudSnapshot,
          async (err, res) => {
            try {
              if (err) {
                if (globalThis.AppLogger) {
                  globalThis.AppLogger.logError(source || 'popup:cloudAutoSync', err);
                }
                showToast(err.message || 'Erro ao sincronizar na nuvem.');
              } else if (res && res.synced && res.merged && res.localChanged) {
                await applyMergedCloudSnapshot(res.merged);
              }
            } finally {
              await updateSyncUI();
            }
          },
          2000
        );
      } catch (err) {
        if (globalThis.AppLogger) {
          globalThis.AppLogger.logError(source || 'popup:cloudAutoSync', err);
        }
      }
      return;
    }

    if (!window.SupabaseSync) return;
    try {
      const session = await window.SupabaseSync.getSession();
      if (!session || !session.user) return;
      if (queueOp && typeof navigator !== 'undefined' && navigator.onLine === false) {
        await enqueueSyncOps(queueOp);
        showToast('Offline: alteração salva na fila de sincronização.');
        return;
      }
      await updateSyncUI('syncing');
      await fn();
    } catch (err) {
      if (
        queueOp &&
        globalThis.SecuritySync &&
        (globalThis.SecuritySync.isNetworkError(err) ||
          (typeof navigator !== 'undefined' && navigator.onLine === false))
      ) {
        await enqueueSyncOps(queueOp);
        showToast('Sem conexão: alteração salva na fila.');
        return;
      }
      if (globalThis.AppLogger) {
        globalThis.AppLogger.logError(source, err);
      }
      showToast(err.message || 'Erro ao sincronizar alteração.');
    } finally {
      await updateSyncUI();
    }
  };

  const runCloudSync = async (silent = false) => {
    if (await isFileCloudDestination()) {
      return runCloudFileSync('sync', silent);
    }
    if (!window.SupabaseSync) return;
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
          readings = result.readings;
          await saveReadings();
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
          applyIconsToStaticUI();
          renderList();
          renderEngines();
          if ($('tab-settings').classList.contains('active')) {
            renderThemesGrid();
          }
          anySynced = true;
        }
      }
      if (syncPrefs.syncRules && window.SupabaseSync.syncRulesMetadata) {
        const localRulesSnap = await getRulesMetadataSnapshot();
        const rulesRes = await window.SupabaseSync.syncRulesMetadata(localRulesSnap);
        if (rulesRes.synced && rulesRes.rules) {
          if (rulesRes.source === 'remote') {
            const r = rulesRes.rules;
            await chrome.storage.local.set({
              [AUTO_DOMAINS_KEY]: Array.isArray(r.autoDomains) ? r.autoDomains : [],
              site_url_rules: r.siteRules && typeof r.siteRules === 'object' ? r.siteRules : {},
              [SEARCH_HISTORY_KEY]: Array.isArray(r.searchHistory) ? r.searchHistory : [],
              [RULES_UPDATED_AT_KEY]: Number(r.updatedAt) || Date.now()
            });
            if (globalThis.SiteRules) {
              siteRulesCache = await globalThis.SiteRules.getAllRules();
            }
            await renderSearchHistory();
            if ($('tab-settings').classList.contains('active')) {
              await refreshAutoDomainsUI();
              await refreshSiteRulesUI();
            }
          } else if (rulesRes.source === 'local' && rulesRes.rules.updatedAt) {
            await chrome.storage.local.set({ [RULES_UPDATED_AT_KEY]: rulesRes.rules.updatedAt });
          }
          anySynced = true;
        }
      }
      if (window.SupabaseSync.syncNotifications) {
        const notifRes = await window.SupabaseSync.syncNotifications(notifications);
        if (notifRes.synced) {
          notifications = Array.isArray(notifRes.notifications) ? notifRes.notifications : [];
          await saveNotifications();
          updateNotificationsBadge();
          if (notificationsModal && !notificationsModal.classList.contains('hidden')) {
            renderNotifications();
          }
          anySynced = true;
        }
      }
      if (anySynced && !silent) showToast('Sincronizado com a nuvem!');
    } catch (err) {
      if (globalThis.AppLogger) {
        globalThis.AppLogger.logError('popup:runCloudSync', err);
      }
      if (!silent) showToast(err.message || 'Erro ao sincronizar.');
    } finally {
      await updateSyncUI();
    }
  };

  const refreshLogsUI = async () => {
    if (!globalThis.AppLogger) return;
    const logs = await globalThis.AppLogger.getLogs();
    logsCount.textContent = String(logs.length);
    logsViewer.textContent = await globalThis.AppLogger.formatLogs();
  };

  const refreshAutoDomainsUI = async () => {
    const stored = await chrome.storage.local.get([AUTO_DOMAINS_KEY, PROMPT_NEW_MANGA_KEY]);
    promptNewMangaToggle.checked = stored[PROMPT_NEW_MANGA_KEY] !== false;
    const domains = Array.isArray(stored[AUTO_DOMAINS_KEY]) ? stored[AUTO_DOMAINS_KEY] : [];
    autoDomainsCount.textContent = String(domains.length);
    autoDomainsList.innerHTML = '';
    if (!domains.length) {
      const empty = document.createElement('span');
      empty.className = 'sync-text';
      empty.textContent = 'Nenhum domínio ativado.';
      autoDomainsList.appendChild(empty);
      return;
    }
    for (const domain of domains) {
      const row = document.createElement('div');
      row.className = 'auto-domain-item';
      const label = document.createElement('span');
      label.textContent = domain;
      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'small-icon-btn delete';
      rmBtn.innerHTML = heroIcon('close', 13);
      rmBtn.title = 'Remover domínio';
      rmBtn.addEventListener('click', async () => {
        const next = domains.filter((d) => d !== domain);
        await chrome.storage.local.set({ [AUTO_DOMAINS_KEY]: next });
        await pushRulesIfEnabled();
        await refreshAutoDomainsUI();
        showToast(`${domain} removido.`);
      });
      row.appendChild(label);
      row.appendChild(rmBtn);
      autoDomainsList.appendChild(row);
    }
  };

  const refreshSiteRulesUI = async () => {
    if (!globalThis.SiteRules) return;
    const rules = await globalThis.SiteRules.getAllRules();
    const entries = Object.entries(rules);
    siteRulesCount.textContent = String(entries.length);
    siteRulesList.innerHTML = '';
    if (!entries.length) {
      const empty = document.createElement('span');
      empty.className = 'sync-text';
      empty.textContent = 'Nenhuma regra aprendida ainda.';
      siteRulesList.appendChild(empty);
      return;
    }
    for (const [host, rule] of entries) {
      const row = document.createElement('div');
      row.className = 'auto-domain-item';
      const label = document.createElement('span');
      label.textContent = `${host} → ${rule.template}`;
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
      row.appendChild(label);
      row.appendChild(rmBtn);
      siteRulesList.appendChild(row);
    }
  };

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

  const refreshAutoBackupsUI = async () => {
    if (!globalThis.ReadingExtras?.getAutoBackups || !autoBackupsList || !backupsCount) return;
    const backups = await globalThis.ReadingExtras.getAutoBackups();
    backupsCount.textContent = String(backups.length);
    autoBackupsList.innerHTML = '';
    if (!backups.length) {
      const empty = document.createElement('span');
      empty.className = 'sync-text';
      empty.textContent = 'Nenhum backup automático salvo ainda.';
      autoBackupsList.appendChild(empty);
      return;
    }
    for (const b of backups) {
      const row = document.createElement('div');
      row.className = 'auto-domain-item';
      const label = document.createElement('span');
      const dateStr = b.createdAt
        ? new Date(b.createdAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
        : '';
      label.textContent = `${dateStr} • ${b.reason || 'Automático'} (${b.count || 0})`;
      const restoreBtn = document.createElement('button');
      restoreBtn.type = 'button';
      restoreBtn.className = 'mini-btn';
      restoreBtn.textContent = 'Restaurar';
      restoreBtn.addEventListener('click', async () => {
        if (!confirm('Restaurar este backup substituirá sua lista local atual. Deseja continuar?')) {
          return;
        }
        readings = Array.isArray(b.readings) ? JSON.parse(JSON.stringify(b.readings)) : [];
        await saveReadings();
        renderList();
        await refreshAutoBackupsUI();
        await runCloudSync(true);
        showToast(`Backup restaurado (${readings.length} obras)!`);
      });
      row.append(label, restoreBtn);
      autoBackupsList.appendChild(row);
    }
  };

  const scanAndRenderDuplicates = () => {
    if (!duplicatesList || !globalThis.ReadingExtras?.findDuplicateGroups) return;
    const groups = globalThis.ReadingExtras.findDuplicateGroups(readings);
    duplicatesList.innerHTML = '';

    if (!groups.length) {
      const empty = document.createElement('span');
      empty.className = 'sync-text';
      empty.textContent = 'Nenhuma duplicata encontrada.';
      duplicatesList.appendChild(empty);
      return;
    }

    for (const group of groups) {
      const row = document.createElement('div');
      row.className = 'auto-domain-item';

      const label = document.createElement('span');
      label.textContent = group
        .map((g) => `${g.title}${g.publisher ? ` (${g.publisher})` : ''}`)
        .join(' • ');

      const mergeBtn = document.createElement('button');
      mergeBtn.type = 'button';
      mergeBtn.className = 'mini-btn';
      mergeBtn.textContent = 'Mesclar';
      mergeBtn.addEventListener('click', async () => {
        if (!globalThis.ReadingExtras?.mergeDuplicateGroup) return;
        const { mergedItem, removedIds } = globalThis.ReadingExtras.mergeDuplicateGroup(group);
        readings = readings
          .filter((r) => !removedIds.includes(r.id))
          .map((r) => (r.id === mergedItem.id ? mergedItem : r));
        for (const rid of removedIds) {
          await recordCloudTombstone('readings', rid);
        }
        await saveReadings();
        renderList();
        syncCloudAction(
          async () => {
            await window.SupabaseSync.upsertReading(mergedItem);
            for (const rid of removedIds) {
              await window.SupabaseSync.deleteReading(rid);
            }
          },
          'popup:mergeDuplicates',
          'readings',
          [
            { type: 'upsert', id: mergedItem.id, item: mergedItem },
            ...removedIds.map((rid) => ({ type: 'delete', id: rid }))
          ]
        );
        scanAndRenderDuplicates();
        showToast(`"${mergedItem.title}" mesclada!`);
      });

      row.append(label, mergeBtn);
      duplicatesList.appendChild(row);
    }
  };

  if (scanDuplicatesBtn) {
    scanDuplicatesBtn.addEventListener('click', scanAndRenderDuplicates);
  }

  const refreshPinSettingsUI = async () => {
    if (!globalThis.SecuritySync?.getPinConfig) return;
    const cfg = await globalThis.SecuritySync.getPinConfig();
    if (pinStatusLabel) {
      pinStatusLabel.textContent = cfg.enabled ? 'PIN ativado' : 'PIN desativado';
    }
    if (removePinBtn) {
      removePinBtn.classList.toggle('hidden', !cfg.enabled);
    }
    if (lockNowBtn) {
      lockNowBtn.classList.toggle('hidden', !cfg.enabled);
    }
  };

  const getCloudOAuthRedirectUri = () => {
    if (
      typeof chrome !== 'undefined' &&
      chrome.identity &&
      typeof chrome.identity.getRedirectURL === 'function'
    ) {
      return chrome.identity.getRedirectURL('cloud-oauth');
    }
    return window.ChapTrackCloud?.oauth?.getDefaultRedirectUri
      ? window.ChapTrackCloud.oauth.getDefaultRedirectUri()
      : '';
  };

  const renderCloudDestinationUI = async () => {
    if (!cloudSyncClient || !cloudDestSelect) return;
    const cfg = await cloudSyncClient.getConfig();
    const dest = cfg.destination || 'supabase';
    cloudDestSelect.value = dest;

    const isFile = dest !== 'supabase';
    if (cloudProviderConfig) {
      cloudProviderConfig.classList.toggle('hidden', !isFile);
    }
    if (!isFile) return;

    const isWebdav = dest === 'webdav';
    if (cloudOAuthFields) cloudOAuthFields.classList.toggle('hidden', isWebdav);
    if (cloudWebdavFields) cloudWebdavFields.classList.toggle('hidden', !isWebdav);

    if (isWebdav) {
      const w = cfg.providers.webdav || {};
      if (webdavUrlInput) webdavUrlInput.value = w.url || '';
      if (webdavUserInput) webdavUserInput.value = w.username || '';
      if (webdavPassInput) webdavPassInput.value = w.password || '';
      if (cloudConnectBtn) cloudConnectBtn.textContent = 'Conectar / Testar';
    } else {
      const p = cfg.providers[dest] || {};
      if (cloudClientIdInput) cloudClientIdInput.value = p.clientId || '';
      if (cloudClientSecretInput) cloudClientSecretInput.value = p.clientSecret || '';
      if (cloudRedirectUriInput) cloudRedirectUriInput.value = getCloudOAuthRedirectUri();
      if (cloudConnectBtn) cloudConnectBtn.textContent = 'Conectar';
    }

    const connected = await cloudSyncClient.isConnected(dest);
    const accountLabel =
      connected && typeof cloudSyncClient.getAccountLabel === 'function'
        ? await cloudSyncClient.getAccountLabel(dest)
        : '';
    if (cloudSwitchAccountBtn) {
      cloudSwitchAccountBtn.classList.toggle('hidden', !connected || isWebdav);
    }
    if (cloudDisconnectBtn) {
      cloudDisconnectBtn.classList.toggle('hidden', !connected);
    }
    if (cloudProviderStatus) {
      cloudProviderStatus.textContent = connected
        ? accountLabel
          ? `Conectado • ${accountLabel}`
          : 'Conectado'
        : 'Desconectado';
      cloudProviderStatus.title = accountLabel || '';
      cloudProviderStatus.classList.toggle('connected', connected);
      cloudProviderStatus.classList.toggle('disconnected', !connected);
    }
    if (cloudEncryptPinCheck) {
      cloudEncryptPinCheck.checked = Boolean(cfg.encryptWithPin);
    }
  };

  const saveCurrentCloudProviderInputs = async () => {
    if (!cloudSyncClient || !cloudDestSelect) return;
    const dest = cloudDestSelect.value;
    if (dest === 'supabase') return;
    if (dest === 'webdav') {
      await cloudSyncClient.saveConfig({
        providers: {
          webdav: {
            url: webdavUrlInput ? webdavUrlInput.value.trim() : '',
            username: webdavUserInput ? webdavUserInput.value.trim() : '',
            password: webdavPassInput ? webdavPassInput.value : ''
          }
        }
      });
    } else {
      await cloudSyncClient.saveConfig({
        providers: {
          [dest]: {
            clientId: cloudClientIdInput ? cloudClientIdInput.value.trim() : '',
            clientSecret: cloudClientSecretInput ? cloudClientSecretInput.value.trim() : ''
          }
        }
      });
    }
  };

  const openSettingsModal = async () => {
    const cfg = await window.SupabaseSync.getConfig();
    if (supabaseUrlInput) supabaseUrlInput.value = cfg.url;
    if (supabaseKeyInput) supabaseKeyInput.value = cfg.anonKey;
    if (redirectUrlInput) redirectUrlInput.value = window.SupabaseSync.getRedirectUrl();
    if (notifyChaptersToggle) {
      const storedNotify = await chrome.storage.local.get(NOTIFY_NEW_CHAPTERS_KEY);
      notifyChaptersToggle.checked = storedNotify[NOTIFY_NEW_CHAPTERS_KEY] !== false;
    }
    await refreshPinSettingsUI();
    await refreshAutoDomainsUI();
    await refreshSiteRulesUI();
    await refreshAutoBackupsUI();
    await refreshLogsUI();
    renderThemesGrid();
    renderSyncPrefsUI();
    await renderCloudDestinationUI();
    switchTab('settings');
  };

  copyLogsBtn.addEventListener('click', async () => {
    if (!globalThis.AppLogger) return;
    const text = await globalThis.AppLogger.formatLogs();
    await navigator.clipboard.writeText(text);
    showToast('Logs copiados!');
  });

  downloadLogsBtn.addEventListener('click', async () => {
    if (!globalThis.AppLogger) return;
    const text = await globalThis.AppLogger.formatLogs();
    const date = new Date().toISOString().slice(0, 10);
    downloadFile(`chaptrack-logs-${date}.txt`, text, 'text/plain;charset=utf-8');
    showToast('Arquivo de log baixado!');
  });

  clearLogsBtn.addEventListener('click', async () => {
    if (!globalThis.AppLogger) return;
    await globalThis.AppLogger.clearLogs();
    await refreshLogsUI();
    showToast('Logs limpos.');
  });

  const closeSettingsModal = () => {
    switchTab(lastActiveTab || 'save');
  };

  settingsBtn.addEventListener('click', openSettingsModal);
  promptNewMangaToggle.addEventListener('change', async () => {
    await chrome.storage.local.set({ [PROMPT_NEW_MANGA_KEY]: promptNewMangaToggle.checked });
    showToast(
      promptNewMangaToggle.checked
        ? 'Aviso para novos mangás ativado.'
        : 'Aviso desativado (apenas obras salvas serão atualizadas).'
    );
  });
  if (notifyChaptersToggle) {
    notifyChaptersToggle.addEventListener('change', async () => {
      await chrome.storage.local.set({ [NOTIFY_NEW_CHAPTERS_KEY]: notifyChaptersToggle.checked });
      showToast(
        notifyChaptersToggle.checked
          ? 'Notificações de novos capítulos ativadas.'
          : 'Notificações de novos capítulos desativadas.'
      );
    });
  }
  closeSettingsBtn.addEventListener('click', closeSettingsModal);

  if (resetIconsBtn) {
    resetIconsBtn.addEventListener('click', async () => {
      if (!globalThis.AppPreferences) return;
      appIcons = await globalThis.AppPreferences.resetIcons();
      applyIconsToStaticUI();
      renderList();
      renderEngines();
      pushAppearanceIfEnabled();
      showToast('Ícones restaurados!');
    });
  }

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

  if (cloudDestSelect && cloudSyncClient) {
    cloudDestSelect.addEventListener('change', async () => {
      try {
        await cloudSyncClient.setDestination(cloudDestSelect.value);
        await renderCloudDestinationUI();
        await updateSyncUI();
        const label =
          cloudSyncClient.PROVIDER_LABELS[cloudDestSelect.value] || cloudDestSelect.value;
        showToast(`Destino alterado para ${label}.`);
      } catch (err) {
        showToast(err.message || 'Erro ao alterar destino.');
      }
    });
  }

  [cloudClientIdInput, cloudClientSecretInput, webdavUrlInput, webdavUserInput, webdavPassInput]
    .filter(Boolean)
    .forEach((el) => {
      el.addEventListener('change', () => {
        saveCurrentCloudProviderInputs().catch(() => {});
      });
    });

  if (copyCloudRedirectBtn && cloudRedirectUriInput) {
    copyCloudRedirectBtn.addEventListener('click', async () => {
      await navigator.clipboard.writeText(cloudRedirectUriInput.value);
      showToast('Redirect URI copiada!');
    });
  }

  const getAppLoginHint = async (dest) => {
    if (dest !== 'google' && dest !== 'onedrive') return '';
    try {
      const session = window.SupabaseSync?.getSession
        ? await window.SupabaseSync.getSession()
        : null;
      return session?.user?.email || '';
    } catch {
      return '';
    }
  };

  if (cloudConnectBtn && cloudSyncClient) {
    cloudConnectBtn.addEventListener('click', async () => {
      const dest = cloudDestSelect ? cloudDestSelect.value : 'supabase';
      if (dest === 'supabase') return;
      const origLabel = cloudConnectBtn.textContent;
      cloudConnectBtn.disabled = true;
      cloudConnectBtn.textContent = 'Conectando...';
      try {
        await saveCurrentCloudProviderInputs();
        const loginHint = dest === 'webdav' ? '' : await getAppLoginHint(dest);
        const extraOpts =
          dest === 'webdav'
            ? {
                url: webdavUrlInput ? webdavUrlInput.value.trim() : '',
                username: webdavUserInput ? webdavUserInput.value.trim() : '',
                password: webdavPassInput ? webdavPassInput.value : ''
              }
            : {
                clientId: cloudClientIdInput ? cloudClientIdInput.value.trim() : '',
                clientSecret: cloudClientSecretInput ? cloudClientSecretInput.value.trim() : '',
                redirectUri: getCloudOAuthRedirectUri(),
                loginHint
              };
        await cloudSyncClient.connect(dest, extraOpts);
        await renderCloudDestinationUI();
        await updateSyncUI();
        const label = cloudSyncClient.PROVIDER_LABELS[dest] || dest;
        const accountLabel =
          typeof cloudSyncClient.getAccountLabel === 'function'
            ? await cloudSyncClient.getAccountLabel(dest)
            : '';
        showToast(accountLabel ? `Conectado ao ${label} (${accountLabel})!` : `Conectado ao ${label}!`);
      } catch (err) {
        if (globalThis.AppLogger) {
          globalThis.AppLogger.logError(`popup:cloudConnect:${dest}`, err);
        }
        showToast(err.message || 'Erro ao conectar provedor.');
      } finally {
        cloudConnectBtn.disabled = false;
        cloudConnectBtn.textContent = origLabel;
      }
    });
  }

  if (cloudSwitchAccountBtn && cloudSyncClient) {
    cloudSwitchAccountBtn.addEventListener('click', async () => {
      const dest = cloudDestSelect ? cloudDestSelect.value : 'supabase';
      if (dest === 'supabase' || dest === 'webdav') return;
      const origLabel = cloudSwitchAccountBtn.textContent;
      cloudSwitchAccountBtn.disabled = true;
      cloudSwitchAccountBtn.textContent = 'Trocando...';
      try {
        await saveCurrentCloudProviderInputs();
        await cloudSyncClient.connect(dest, {
          clientId: cloudClientIdInput ? cloudClientIdInput.value.trim() : '',
          clientSecret: cloudClientSecretInput ? cloudClientSecretInput.value.trim() : '',
          redirectUri: getCloudOAuthRedirectUri(),
          switchAccount: true
        });
        await renderCloudDestinationUI();
        await updateSyncUI();
        const label = cloudSyncClient.PROVIDER_LABELS[dest] || dest;
        const accountLabel =
          typeof cloudSyncClient.getAccountLabel === 'function'
            ? await cloudSyncClient.getAccountLabel(dest)
            : '';
        showToast(
          accountLabel ? `${label} alterado para ${accountLabel}!` : `Conta do ${label} alterada!`
        );
      } catch (err) {
        if (globalThis.AppLogger) {
          globalThis.AppLogger.logError(`popup:cloudSwitchAccount:${dest}`, err);
        }
        showToast(err.message || 'Erro ao trocar conta do provedor.');
      } finally {
        cloudSwitchAccountBtn.disabled = false;
        cloudSwitchAccountBtn.textContent = origLabel;
      }
    });
  }

  if (cloudDisconnectBtn && cloudSyncClient) {
    cloudDisconnectBtn.addEventListener('click', async () => {
      const dest = cloudDestSelect ? cloudDestSelect.value : 'supabase';
      if (dest === 'supabase') return;
      try {
        await cloudSyncClient.disconnect(dest);
        await renderCloudDestinationUI();
        await updateSyncUI();
        const label = cloudSyncClient.PROVIDER_LABELS[dest] || dest;
        showToast(`${label} desconectado.`);
      } catch (err) {
        showToast(err.message || 'Erro ao desconectar.');
      }
    });
  }

  if (cloudEncryptPinCheck && cloudSyncClient) {
    cloudEncryptPinCheck.addEventListener('change', async () => {
      if (cloudEncryptPinCheck.checked) {
        const pinCfg = globalThis.SecuritySync?.getPinConfig
          ? await globalThis.SecuritySync.getPinConfig()
          : { enabled: false };
        if (!pinCfg.enabled) {
          cloudEncryptPinCheck.checked = false;
          showToast('Crie um PIN na aba Segurança antes de ativar a criptografia.');
          return;
        }
      }
      await cloudSyncClient.saveConfig({ encryptWithPin: cloudEncryptPinCheck.checked });
      showToast(
        cloudEncryptPinCheck.checked
          ? 'Criptografia AES-GCM com PIN ativada para a nuvem.'
          : 'Criptografia na nuvem desativada.'
      );
    });
  }

  syncAllNowBtn.addEventListener('click', () => runCloudSync(false));
  if (syncPushBtn) {
    syncPushBtn.addEventListener('click', async () => {
      if (await isFileCloudDestination()) {
        return runCloudFileSync('push', false);
      }
      if (!window.SupabaseSync?.pushReadingsOnly) return;
      try {
        const ctx = await window.SupabaseSync.ensureValidSession();
        if (!ctx) {
          showToast('Entre com Google para enviar para a nuvem.');
          return;
        }
        await updateSyncUI('syncing');
        const res = await window.SupabaseSync.pushReadingsOnly(readings);
        if (res.synced) {
          showToast(`${res.pushed} leitura(s) enviada(s) para a nuvem!`);
        }
      } catch (err) {
        if (globalThis.AppLogger) {
          globalThis.AppLogger.logError('popup:syncPush', err);
        }
        showToast(err.message || 'Erro ao enviar para a nuvem.');
      } finally {
        await updateSyncUI();
      }
    });
  }
  if (syncPullBtn) {
    syncPullBtn.addEventListener('click', async () => {
      if (await isFileCloudDestination()) {
        return runCloudFileSync('pull', false);
      }
      if (!window.SupabaseSync?.pullReadingsOnly) return;
      try {
        const ctx = await window.SupabaseSync.ensureValidSession();
        if (!ctx) {
          showToast('Entre com Google para receber da nuvem.');
          return;
        }
        await updateSyncUI('syncing');
        const res = await window.SupabaseSync.pullReadingsOnly();
        if (res.synced) {
          readings = Array.isArray(res.readings) ? res.readings : [];
          await saveReadings();
          renderList();
          showToast(`${readings.length} leitura(s) recebida(s) da nuvem!`);
        }
      } catch (err) {
        if (globalThis.AppLogger) {
          globalThis.AppLogger.logError('popup:syncPull', err);
        }
        showToast(err.message || 'Erro ao receber da nuvem.');
      } finally {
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
      showToast('Configuração do Supabase salva!');
    });
  }

  const setCloudLoginModalBusy = (busy) => {
    if (!cloudLoginModal) return;
    cloudLoginModal.querySelectorAll('button').forEach((btn) => {
      btn.disabled = busy;
    });
  };

  const closeCloudLoginModal = () => {
    if (!cloudLoginModal) return;
    cloudLoginModal.classList.add('hidden');
  };

  const openCloudLoginModal = async () => {
    if (!cloudLoginModal) return;
    let activeDest = 'supabase';
    if (cloudSyncClient) {
      try {
        const cfg = await cloudSyncClient.getConfig();
        if (cfg && cfg.destination) activeDest = cfg.destination;
      } catch {
        // ignore config read error
      }
    }
    cloudLoginModal.querySelectorAll('[data-cloud-login]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.cloudLogin === activeDest);
    });
    if (cloudLoginSupabaseBtn) {
      cloudLoginSupabaseBtn.classList.toggle('is-active', activeDest === 'supabase');
    }
    setCloudLoginModalBusy(false);
    cloudLoginModal.classList.remove('hidden');
  };

  const runSupabaseGoogleSignIn = async () => {
    const cfg = await window.SupabaseSync.getConfig();
    if (!cfg.isConfigured) {
      await openSettingsModal();
      showToast('Informe a URL e Anon Key do Supabase.');
      return;
    }
    try {
      await updateSyncUI('syncing');
      await window.SupabaseSync.signInWithGoogle();
      await runCloudSync(false);
    } catch (err) {
      if (globalThis.AppLogger) {
        globalThis.AppLogger.logError('popup:googleLogin', err);
      }
      await updateSyncUI();
      showToast(err.message || 'Falha no login Google.');
    }
  };

  googleLoginBtn.addEventListener('click', () => {
    openCloudLoginModal();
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
        const provider = btn.dataset.cloudLogin;
        if (!provider || !cloudSyncClient) return;
        setCloudLoginModalBusy(true);
        try {
          await cloudSyncClient.setDestination(provider);
          await cloudSyncClient.connect(provider, {});
          closeCloudLoginModal();
          await renderCloudDestinationUI();
          await updateSyncUI();
          await runCloudSync(false);
          const label = cloudSyncClient.PROVIDER_LABELS[provider] || provider;
          const accountLabel =
            typeof cloudSyncClient.getAccountLabel === 'function'
              ? await cloudSyncClient.getAccountLabel(provider)
              : '';
          showToast(accountLabel ? `Conectado ao ${label} (${accountLabel})!` : `Conectado ao ${label}!`);
        } catch (err) {
          if (globalThis.AppLogger) {
            globalThis.AppLogger.logError(`popup:cloudLoginModal:${provider}`, err);
          }
          await updateSyncUI();
          showToast(err.message || 'Erro ao conectar provedor.');
        } finally {
          setCloudLoginModalBusy(false);
        }
      });
    });
  }

  if (cloudLoginSupabaseBtn) {
    cloudLoginSupabaseBtn.addEventListener('click', async () => {
      closeCloudLoginModal();
      if (cloudSyncClient) {
        try {
          await cloudSyncClient.setDestination('supabase');
          await renderCloudDestinationUI();
        } catch {
          // ignore
        }
      }
      await runSupabaseGoogleSignIn();
    });
  }

  if (cloudLoginSettingsBtn) {
    cloudLoginSettingsBtn.addEventListener('click', async () => {
      closeCloudLoginModal();
      await openSettingsModal();
      subtabBtns.forEach((b) => b.classList.toggle('active', b.dataset.subtab === 'sync'));
      subtabPanels.forEach((p) => p.classList.toggle('active', p.id === 'subtab-sync'));
    });
  }

  syncNowBtn.addEventListener('click', () => runCloudSync(false));

  logoutBtn.addEventListener('click', async () => {
    if (cloudSyncClient) {
      const cloudCfg = await cloudSyncClient.getConfig();
      if (cloudCfg && cloudCfg.destination && cloudCfg.destination !== 'supabase') {
        try {
          await cloudSyncClient.disconnect(cloudCfg.destination);
          await renderCloudDestinationUI();
          await updateSyncUI();
          showToast('Desconectado.');
        } catch (err) {
          showToast(err.message || 'Erro ao desconectar.');
        }
        return;
      }
    }
    await window.SupabaseSync.signOut();
    await updateSyncUI();
    showToast('Desconectado.');
  });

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
    if (tabName === 'list') {
      renderList();
    } else if (tabName === 'sites') {
      renderEngines();
    }
  };

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Form Population & Reset
  const setRatingUI = (val) => {
    currentRating = Math.max(0, Math.min(10, Number(val) || 0));
    starBtns.forEach((btn) => {
      const v = Number(btn.dataset.value);
      btn.classList.toggle('active', v <= currentRating);
    });
  };

  starBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = Number(btn.dataset.value);
      setRatingUI(val === currentRating ? 0 : val);
    });
  });

  const addAltUrlRow = (label = '', url = '') => {
    if (!altUrlsList) return;
    const row = document.createElement('div');
    row.className = 'alt-url-row';

    const labelInp = document.createElement('input');
    labelInp.type = 'text';
    labelInp.className = 'alt-url-label';
    labelInp.placeholder = 'Site (ex: MangaDex)';
    labelInp.value = label;

    const urlInp = document.createElement('input');
    urlInp.type = 'url';
    urlInp.className = 'alt-url-href';
    urlInp.placeholder = 'https://...';
    urlInp.value = url;

    const rmBtn = document.createElement('button');
    rmBtn.type = 'button';
    rmBtn.className = 'small-icon-btn delete';
    rmBtn.title = 'Remover fonte';
    rmBtn.innerHTML = heroIcon('close', 13);
    rmBtn.addEventListener('click', () => row.remove());

    row.append(labelInp, urlInp, rmBtn);
    altUrlsList.appendChild(row);
  };

  const renderAltUrlsEditor = (altUrls = []) => {
    if (!altUrlsList) return;
    altUrlsList.innerHTML = '';
    for (const alt of Array.isArray(altUrls) ? altUrls : []) {
      if (!alt) continue;
      addAltUrlRow(alt.label || '', alt.url || '');
    }
  };

  const getAltUrlsFromEditor = () => {
    if (!altUrlsList) return [];
    const rows = altUrlsList.querySelectorAll('.alt-url-row');
    const result = [];
    rows.forEach((row) => {
      const url = row.querySelector('.alt-url-href')?.value.trim() || '';
      if (!url) return;
      let label = row.querySelector('.alt-url-label')?.value.trim() || '';
      if (!label) {
        try {
          label = new URL(url).hostname.replace(/^www\./i, '');
        } catch {
          label = 'Alternativo';
        }
      }
      result.push({ label, url });
    });
    return result;
  };

  if (addAltUrlBtn) {
    addAltUrlBtn.addEventListener('click', () => addAltUrlRow('', ''));
  }

  const updateTitleComboboxToggle = () => {
    if (!titleComboboxToggleBtn) return;
    const primaryKey = (titleInput?.value || '').trim().toLowerCase();
    const count = currentAltTitles.filter(
      (entry) => entry.title.trim().toLowerCase() !== primaryKey
    ).length;
    titleComboboxToggleBtn.textContent = count > 0 ? `▾ ${count}` : '▾';
    titleComboboxToggleBtn.title = `Ver e gerenciar títulos alternativos (${count})`;
  };

  const resetInlineAddAltTitle = () => {
    if (addAltTitleInlineRow) addAltTitleInlineRow.classList.add('hidden');
    if (openAddAltTitleBtn) openAddAltTitleBtn.classList.remove('hidden');
    if (newAltTitleInput) newAltTitleInput.value = '';
  };

  const closeTitleCombobox = () => {
    isTitleDropdownOpen = false;
    if (titleComboboxDropdown) titleComboboxDropdown.classList.add('hidden');
    if (titleComboboxToggleBtn) titleComboboxToggleBtn.setAttribute('aria-expanded', 'false');
    resetInlineAddAltTitle();
  };

  const renderTitleComboboxList = () => {
    if (!titleComboboxList) return;
    titleComboboxList.innerHTML = '';

    const rawInput = (titleInput?.value || '').trim();
    const inputKey = rawInput.toLowerCase();
    const committedKey = committedPrimaryTitle.trim().toLowerCase();

    const remaining = currentAltTitles.filter(
      (entry) => entry.title.trim().toLowerCase() !== inputKey
    );

    const shouldFilter = Boolean(rawInput) && inputKey !== committedKey;
    const queryNorm = shouldFilter ? normalizeSearch(rawInput) : '';
    const visible = shouldFilter
      ? remaining.filter((entry) => normalizeSearch(entry.title).includes(queryNorm))
      : remaining;

    if (visible.length === 0) {
      const emptyEl = document.createElement('div');
      emptyEl.className = 'title-combobox-empty';
      emptyEl.textContent = shouldFilter
        ? 'Nenhum título alternativo corresponde à busca.'
        : 'Nenhum título alternativo cadastrado.';
      titleComboboxList.appendChild(emptyEl);
      return;
    }

    for (const entry of visible) {
      const opt = document.createElement('div');
      opt.className = 'title-combobox-option';
      opt.setAttribute('role', 'option');
      opt.tabIndex = 0;
      opt.title = `Definir "${entry.title}" como título principal`;

      const textEl = document.createElement('span');
      textEl.className = 'title-combobox-option-text';
      textEl.textContent = entry.title;

      const sourceBadge = document.createElement('span');
      sourceBadge.className = 'alt-title-badge';
      sourceBadge.textContent = entry.source || 'manual';

      opt.append(textEl, sourceBadge);

      if (entry.lang) {
        const langBadge = document.createElement('span');
        langBadge.className = 'alt-title-lang';
        langBadge.textContent = entry.lang;
        opt.appendChild(langBadge);
      }

      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'small-icon-btn delete alt-title-rm-btn';
      rmBtn.title = 'Remover título alternativo';
      rmBtn.textContent = '×';
      rmBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const key = entry.title.trim().toLowerCase();
        renderAltTitlesEditor(
          currentAltTitles.filter((item) => item.title.trim().toLowerCase() !== key)
        );
      });

      const promoteEntry = () => {
        const prevPrimary = committedPrimaryTitle.trim();
        if (titleInput) {
          titleInput.value = entry.title;
          syncTitleTooltip();
        }
        const promotedKey = entry.title.trim().toLowerCase();
        const withoutPromoted = currentAltTitles.filter(
          (item) => item.title.trim().toLowerCase() !== promotedKey
        );
        const nextList =
          prevPrimary && prevPrimary.toLowerCase() !== promotedKey
            ? mergeAltTitles(withoutPromoted, [{ title: prevPrimary, source: 'site' }])
            : withoutPromoted;
        committedPrimaryTitle = entry.title;
        renderAltTitlesEditor(nextList);
        closeTitleCombobox();
      };

      opt.addEventListener('click', promoteEntry);
      opt.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          promoteEntry();
        }
      });

      opt.appendChild(rmBtn);
      titleComboboxList.appendChild(opt);
    }
  };

  const openTitleCombobox = () => {
    if (!titleComboboxDropdown) return;
    isTitleDropdownOpen = true;
    renderTitleComboboxList();
    titleComboboxDropdown.classList.remove('hidden');
    if (titleComboboxToggleBtn) titleComboboxToggleBtn.setAttribute('aria-expanded', 'true');
  };

  const renderAltTitlesEditor = (altTitles = []) => {
    currentAltTitles = normalizeAltTitles(altTitles);
    updateTitleComboboxToggle();
    if (isTitleDropdownOpen) {
      renderTitleComboboxList();
    }
  };

  const addManualAltTitle = () => {
    if (!newAltTitleInput) return;
    const raw = newAltTitleInput.value.trim();
    if (!raw) return;
    renderAltTitlesEditor(mergeAltTitles(currentAltTitles, [{ title: raw, source: 'manual' }]));
    newAltTitleInput.value = '';
    newAltTitleInput.focus();
  };

  if (openAddAltTitleBtn) {
    openAddAltTitleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openAddAltTitleBtn.classList.add('hidden');
      if (addAltTitleInlineRow) addAltTitleInlineRow.classList.remove('hidden');
      if (newAltTitleInput) newAltTitleInput.focus();
    });
  }
  if (addAltTitleBtn) {
    addAltTitleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      addManualAltTitle();
    });
  }
  if (newAltTitleInput) {
    newAltTitleInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addManualAltTitle();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeTitleCombobox();
      }
    });
  }
  if (titleComboboxToggleBtn) {
    titleComboboxToggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (isTitleDropdownOpen) {
        closeTitleCombobox();
      } else {
        openTitleCombobox();
        if (titleInput) titleInput.focus();
      }
    });
  }
  document.addEventListener('click', (e) => {
    if (isTitleDropdownOpen && titleCombobox && !titleCombobox.contains(e.target)) {
      closeTitleCombobox();
    }
  });

  const renderRelationsEditor = (relations = []) => {
    currentRelations = normalizeRelations(relations);
    if (!relationsList) return;
    relationsList.innerHTML = '';

    for (const rel of currentRelations) {
      const relType =
        String(rel.relation_type || rel.relationType || rel.type || '').toLowerCase() === 'prequel'
          ? 'prequel'
          : 'sequel';
      const row = document.createElement('div');
      row.className = 'relation-row';

      const typeBadge = document.createElement('span');
      typeBadge.className = `relation-type-badge is-${relType}`;
      typeBadge.textContent = relType === 'prequel' ? 'Prequel' : 'Sequência';

      const titleEl = document.createElement('span');
      titleEl.className = 'relation-title';
      titleEl.textContent = rel.title;
      titleEl.title = rel.title;

      row.append(typeBadge, titleEl);

      if (rel.url && /^https?:\/\//i.test(rel.url)) {
        const linkEl = document.createElement('a');
        linkEl.className = 'relation-url-link';
        linkEl.href = rel.url;
        linkEl.target = '_blank';
        linkEl.rel = 'noopener noreferrer';
        linkEl.title = rel.url;
        linkEl.innerHTML = heroIcon('external', 12);
        row.appendChild(linkEl);
      }

      if (rel.source) {
        const sourceBadge = document.createElement('span');
        sourceBadge.className = 'alt-title-badge';
        sourceBadge.textContent = rel.source;
        row.appendChild(sourceBadge);
      }

      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'small-icon-btn delete alt-title-rm-btn';
      rmBtn.title = 'Remover relação';
      rmBtn.textContent = '×';
      rmBtn.addEventListener('click', () => {
        const targetTitleKey = rel.title.trim().toLowerCase();
        renderRelationsEditor(
          currentRelations.filter((item) => {
            const itemType =
              String(item.relation_type || item.relationType || item.type || '').toLowerCase() === 'prequel'
                ? 'prequel'
                : 'sequel';
            return !(itemType === relType && item.title.trim().toLowerCase() === targetTitleKey);
          })
        );
      });

      row.appendChild(rmBtn);
      relationsList.appendChild(row);
    }
  };

  const addManualRelation = () => {
    if (!relationTitleInput) return;
    const relationType = relationTypeInput?.value === 'prequel' ? 'prequel' : 'sequel';
    const title = relationTitleInput.value.trim();
    const url = relationUrlInput ? relationUrlInput.value.trim() : '';
    if (!title) {
      showToast('Informe o título da sequência ou prequel.');
      relationTitleInput.focus();
      return;
    }
    if (url && !/^https?:\/\//i.test(url)) {
      showToast('URL inválida (use http:// ou https://).');
      if (relationUrlInput) relationUrlInput.focus();
      return;
    }
    const entry = url
      ? { relation_type: relationType, title, url, source: 'manual' }
      : { relation_type: relationType, title, source: 'manual' };
    renderRelationsEditor(mergeRelations(currentRelations, [entry]));
    relationTitleInput.value = '';
    if (relationUrlInput) relationUrlInput.value = '';
  };

  if (addRelationBtn) {
    addRelationBtn.addEventListener('click', addManualRelation);
  }
  if (relationTitleInput) {
    relationTitleInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addManualRelation();
      }
    });
  }
  if (relationUrlInput) {
    relationUrlInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addManualRelation();
      }
    });
  }

  const syncRelatedPairToCloud = (idA, idB) => {
    const itemA = readings.find((r) => r.id === idA);
    const itemB = readings.find((r) => r.id === idB);
    const queueOps = [
      itemA ? { type: 'upsert', id: itemA.id, item: itemA } : null,
      itemB ? { type: 'upsert', id: itemB.id, item: itemB } : null
    ].filter(Boolean);
    syncCloudAction(
      async () => {
        if (itemA) await window.SupabaseSync.upsertReading(itemA);
        if (itemB) await window.SupabaseSync.upsertReading(itemB);
      },
      'popup:relatedSync',
      'readings',
      queueOps
    );
  };

  const renderRelatedEditor = (currentId) => {
    if (!relatedReadingsSection || !relatedSelectInput || !relatedChipsList) return;
    const cleanId = String(currentId || '').trim();
    const currentItem = cleanId ? readings.find((r) => r.id === cleanId) : null;
    if (!currentItem) {
      relatedReadingsSection.classList.add('hidden');
      relatedChipsList.innerHTML = '';
      relatedSelectInput.innerHTML = '<option value="">Selecionar obra...</option>';
      return;
    }

    relatedReadingsSection.classList.remove('hidden');
    const related = globalThis.ReadingExtras?.getRelatedReadings
      ? globalThis.ReadingExtras.getRelatedReadings(readings, currentItem)
      : [];
    const relatedIdSet = new Set(related.map((r) => r.id));

    relatedChipsList.innerHTML = '';
    for (const rel of related) {
      const chip = document.createElement('span');
      chip.className = 'related-chip';

      const lbl = document.createElement('span');
      lbl.innerHTML = heroIcon('book', 13);
      lbl.appendChild(document.createTextNode(` ${rel.title}`));

      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'related-chip-rm';
      rmBtn.title = `Desvincular ${rel.title}`;
      rmBtn.innerHTML = heroIcon('close', 12);
      rmBtn.addEventListener('click', async () => {
        if (!globalThis.ReadingExtras?.unlinkRelatedReadings) return;
        readings = globalThis.ReadingExtras.unlinkRelatedReadings(readings, cleanId, rel.id);
        await saveReadings();
        syncRelatedPairToCloud(cleanId, rel.id);
        renderRelatedEditor(cleanId);
        renderList();
        showToast(`"${rel.title}" desvinculada.`);
      });

      chip.append(lbl, rmBtn);
      relatedChipsList.appendChild(chip);
    }

    const candidates = readings
      .filter((r) => r && r.id && r.id !== cleanId && !relatedIdSet.has(r.id))
      .sort((a, b) => (a.title || '').localeCompare(b.title || '', 'pt-BR'));

    relatedSelectInput.innerHTML = '<option value="">Selecionar obra...</option>';
    for (const c of candidates) {
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.textContent = c.title || 'Sem título';
      relatedSelectInput.appendChild(opt);
    }
  };

  if (linkRelatedBtn) {
    linkRelatedBtn.addEventListener('click', async () => {
      const currentId = entryIdInput.value.trim();
      const targetId = relatedSelectInput ? relatedSelectInput.value : '';
      if (!currentId || !targetId) {
        showToast('Selecione uma obra para vincular.');
        return;
      }
      if (!globalThis.ReadingExtras?.linkRelatedReadings) return;
      readings = globalThis.ReadingExtras.linkRelatedReadings(readings, currentId, targetId);
      await saveReadings();
      syncRelatedPairToCloud(currentId, targetId);
      renderRelatedEditor(currentId);
      renderList();
      showToast('Obra vinculada!');
    });
  }

  const syncTitleTooltip = () => {
    if (titleInput) titleInput.title = titleInput.value.trim();
  };

  if (titleInput) {
    titleInput.addEventListener('focus', () => {
      openTitleCombobox();
    });
    titleInput.addEventListener('input', () => {
      syncTitleTooltip();
      updateTitleComboboxToggle();
      openTitleCombobox();
    });
    titleInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isTitleDropdownOpen) {
        e.preventDefault();
        e.stopPropagation();
        closeTitleCombobox();
      }
    });
  }

  const clearForm = () => {
    entryIdInput.value = '';
    committedPrimaryTitle = '';
    titleInput.value = '';
    syncTitleTooltip();
    closeTitleCombobox();
    chapterInput.value = '';
    if (latestChapterInput) latestChapterInput.value = '';
    typeInput.value = 'Mangá';
    urlInput.value = '';
    publisherInput.value = '';
    statusInput.value = 'Lendo';
    if (siteStatusInput) siteStatusInput.value = '';
    authorInput.value = '';
    genresInput.value = '';
    if (tagsInput) tagsInput.value = '';
    coverUrlInput.value = '';
    notesInput.value = '';
    setReleaseDaysInForm([], '');
    if (releasePeriodicityInput) releasePeriodicityInput.value = '';
    if (siteRatingInput) siteRatingInput.value = '';
    renderAltUrlsEditor([]);
    renderAltTitlesEditor([]);
    renderRelationsEditor([]);
    if (relationTitleInput) relationTitleInput.value = '';
    if (relationUrlInput) relationUrlInput.value = '';
    if (newAltTitleInput) newAltTitleInput.value = '';
    renderRelatedEditor('');
    setRatingUI(0);
    saveBtn.textContent = 'Salvar Leitura';
    updateCoverPreview('');
    setBanner('', '');
  };

  const populateForm = (item) => {
    const nextTitle = String(item.title || '').trim();
    entryIdInput.value = item.id || '';
    committedPrimaryTitle = nextTitle;
    titleInput.value = item.title || '';
    syncTitleTooltip();
    closeTitleCombobox();
    chapterInput.value = item.chapter || '';
    if (latestChapterInput) latestChapterInput.value = item.latestChapter || '';
    typeInput.value = item.type || 'Mangá';
    urlInput.value = item.url || '';
    publisherInput.value = item.publisher || '';
    statusInput.value = item.status || 'Lendo';
    if (siteStatusInput) {
      const ss = item.siteStatus ? String(item.siteStatus) : '';
      if (ss && !Array.from(siteStatusInput.options).some((o) => o.value === ss)) {
        const opt = document.createElement('option');
        opt.value = ss;
        opt.textContent = ss;
        siteStatusInput.appendChild(opt);
      }
      siteStatusInput.value = ss;
    }
    authorInput.value = item.author || '';
    genresInput.value = item.genres || '';
    if (tagsInput) tagsInput.value = item.tags || '';
    coverUrlInput.value = item.coverUrl || '';
    notesInput.value = item.notes || '';
    setReleaseDaysInForm(item.releaseDays, item.releaseDay);
    if (releasePeriodicityInput) {
      releasePeriodicityInput.value = item.releasePeriodicity ? String(item.releasePeriodicity) : '';
    }
    applyAutoHiatusIfNeeded();
    if (siteRatingInput) {
      siteRatingInput.value = Number(item.siteRating) > 0 ? String(item.siteRating) : '';
    }
    renderAltUrlsEditor(Array.isArray(item.altUrls) ? item.altUrls : []);
    renderAltTitlesEditor(Array.isArray(item.altTitles) ? item.altTitles : []);
    renderRelationsEditor(Array.isArray(item.relations) ? item.relations : []);
    if (relationTitleInput) relationTitleInput.value = '';
    if (relationUrlInput) relationUrlInput.value = '';
    if (newAltTitleInput) newAltTitleInput.value = '';
    renderRelatedEditor(item.id || '');
    setRatingUI(item.rating || 0);
    saveBtn.textContent = item.id ? 'Atualizar Leitura' : 'Salvar Leitura';
    updateCoverPreview(item.coverUrl || '');
  };

  // Find existing reading matching extracted site+series or title
  const findExistingMatch = (extracted) => {
    if (globalThis.SiteRules && globalThis.SiteRules.findMatchingReading) {
      return globalThis.SiteRules.findMatchingReading(readings, extracted);
    }
    const normTitle = normalizeText(extracted.title);
    return readings.find((r) => {
      if (extracted.url && r.url === extracted.url) return true;
      if (normTitle && normalizeText(r.title) === normTitle) return true;
      return false;
    });
  };

  // Extract metadata from active tab
  const isSiteOrInvalidAuthor = (val, rawUrl = '', publisher = '') => {
    const clean = String(val || '').replace(/\s+/g, ' ').trim();
    if (!clean || /^(?:updating|n\/a|none|unknown|desconhecido|-|—|_|\?)$/i.test(clean)) return true;
    const compact = (s) =>
      String(s || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]/g, '');
    const norm = compact(clean);
    if (!norm || norm.length < 2) return true;
    if (/^(?:admin|staff|team|editor|redacao|scan|scans|uploader|unknown|anonimo|anonymous)$/i.test(norm)) {
      return true;
    }
    try {
      const hostCompact = new URL(rawUrl).hostname
        .replace(/^www\./i, '')
        .replace(/\.[a-z]{2,}$/i, '')
        .replace(/[^a-z0-9]/g, '')
        .toLowerCase();
      if (hostCompact && hostCompact.length >= 4 && (norm === hostCompact || norm.includes(hostCompact))) {
        return true;
      }
    } catch {
      // Ignore invalid URL
    }
    const pubCompact = compact(publisher);
    if (pubCompact && pubCompact.length >= 4 && norm === pubCompact) return true;
    return false;
  };

  const extractFromActiveTab = async (options = {}) => {
    const preferExtractedTitle = Boolean(options && options.preferExtractedTitle);
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab || !tab.id || !tab.url) {
        setBanner('warn', 'Nenhuma aba ativa encontrada.');
        return;
      }

      if (!/^https?:\/\//i.test(tab.url)) {
        setBanner('warn', 'Página interna do navegador — preencha manualmente.');
        return;
      }

      if (globalThis.SearchEngines && tab.url) {
        const host = (() => {
          try {
            return new URL(tab.url).hostname.replace(/^www\./i, '').toLowerCase();
          } catch {
            return '';
          }
        })();
        if (host) {
          globalThis.SearchEngines.captureFromUrl(tab.url, [host]).then(() => renderEngines()).catch(() => {});
        }
      }

      if (isNonReadingPage(tab.url)) {
        clearForm();
        autoTrackBanner.classList.add('hidden');
        setBanner('info', 'Página inicial do site — abra uma obra ou capítulo para extrair.');
        return;
      }

      if (globalThis.SiteRules) {
        const rule = await globalThis.SiteRules.getRuleForUrl(tab.url);
        if (rule && rule.regex) {
          await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            func: (r) => {
              globalThis.__MANGA_SITE_RULE__ = r;
            },
            args: [rule.regex]
          });
        }
      }

      const results = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['extractor.js']
      });

      const data = results && results[0] && results[0].result;
      if (!data) {
        urlInput.value = tab.url;
        titleInput.value = tab.title || '';
        syncTitleTooltip();
        setBanner('warn', 'Não foi possível extrair detalhes. Preencha manualmente.');
        return;
      }

      // Check if site looks like a comic/manga reader and offer auto-tracking
      try {
        currentTabHost = new URL(tab.url).hostname.replace(/^www\./i, '').toLowerCase();
      } catch {
        currentTabHost = '';
      }

      if (currentTabHost) {
        const domStored = await chrome.storage.local.get([AUTO_DOMAINS_KEY, IGNORED_DOMAINS_KEY]);
        const autoDomains = Array.isArray(domStored[AUTO_DOMAINS_KEY]) ? domStored[AUTO_DOMAINS_KEY] : [];
        const ignoredDomains = Array.isArray(domStored[IGNORED_DOMAINS_KEY]) ? domStored[IGNORED_DOMAINS_KEY] : [];

        const looksLikeReader =
          Boolean(data.chapter) ||
          /manga|manhwa|manhua|webtoon|comic|chapter|cap[ií]tulo|leitor/i.test(
            `${tab.url} ${data.type} ${data.genres}`
          );

        if (looksLikeReader && !autoDomains.includes(currentTabHost) && !ignoredDomains.includes(currentTabHost)) {
          autoTrackText.textContent = `Site de leitura (${currentTabHost}). Gravar capítulos automaticamente?`;
          autoTrackBanner.classList.remove('hidden');
        } else {
          autoTrackBanner.classList.add('hidden');
        }
      }

      if (data.chapter && data.url && globalThis.SiteRules) {
        const learned = await globalThis.SiteRules.learnFromUrl(data.url, data.chapter);
        siteRulesCache = await globalThis.SiteRules.getAllRules();
        if (learned) await pushRulesIfEnabled();
      }

      const baseSeriesUrl = globalThis.SiteRules
        ? globalThis.SiteRules.getSeriesUrl(data.url || tab.url)
        : data.url || tab.url;

      if (data.searchTemplate && globalThis.SearchEngines?.registerDiscoveredTemplate) {
        Promise.resolve(
          globalThis.SearchEngines.registerDiscoveredTemplate({
            url: data.url || tab.url,
            name: data.siteName || data.publisher || '',
            template: data.searchTemplate
          })
        )
          .then((res) => {
            if (res?.created && res.engine && window.SupabaseSync?.upsertSearchEngine) {
              syncCloudAction(
                () => window.SupabaseSync.upsertSearchEngine(res.engine),
                'popup:engineAutoSync',
                'engines'
              );
            }
            return renderEngines();
          })
          .catch(() => {});
      }

      const existing = findExistingMatch(data);
      forceSaveAsNew = false;
      if (existing) {
        const cleanExistingUrl = globalThis.SiteRules
          ? globalThis.SiteRules.getSeriesUrl(existing.url || baseSeriesUrl)
          : existing.url || baseSeriesUrl;
        const existingTitleClean = String(existing.title || '').trim();
        const extractedTitleClean = String(data.title || '').trim();
        const isCleanerPrefix =
          Boolean(extractedTitleClean) &&
          existingTitleClean.length > extractedTitleClean.length &&
          existingTitleClean.toLowerCase().startsWith(extractedTitleClean.toLowerCase()) &&
          /^\s*[-–—\|•·:]/.test(existingTitleClean.slice(extractedTitleClean.length));
        const nextTitle =
          (preferExtractedTitle || isCleanerPrefix) && extractedTitleClean
            ? extractedTitleClean
            : existingTitleClean || extractedTitleClean;
        const mergedAltTitles = mergeAltTitles(
          existing.altTitles,
          extractedTitleClean ? [{ title: extractedTitleClean, source: 'site' }] : [],
          existingTitleClean && nextTitle !== existingTitleClean
            ? [{ title: existingTitleClean, source: 'site' }]
            : []
        );
        const mergedRelations = mergeRelations(existing.relations, data.relations);
        populateForm({
          ...existing,
          title: nextTitle,
          altTitles: mergedAltTitles,
          relations: mergedRelations,
          url: baseSeriesUrl || cleanExistingUrl,
          chapter: data.chapter || existing.chapter,
          latestChapter: data.latestChapter || existing.latestChapter || '',
          publisher: existing.publisher || data.publisher,
          siteStatus: existing.siteStatus || data.siteStatus || '',
          author:
            isSiteOrInvalidAuthor(existing.author, baseSeriesUrl || cleanExistingUrl, existing.publisher || data.publisher) && data.author
              ? data.author
              : existing.author || data.author,
          genres: existing.genres || data.genres,
          coverUrl: existing.coverUrl || data.coverUrl
        });
        const capInfo = existing.chapter ? `Cap. ${existing.chapter}` : 'salva';
        setBanner('update', `Obra já na lista (${capInfo}). Salvando atualizará.`, true);
      } else {
        const scrapedTitle = String(data.title || '').trim();
        populateForm({
          id: '',
          url: baseSeriesUrl,
          title: data.title || tab.title || '',
          altTitles: scrapedTitle ? normalizeAltTitles([{ title: scrapedTitle, source: 'site' }]) : [],
          relations: normalizeRelations(data.relations),
          chapter: data.chapter || '',
          latestChapter: data.latestChapter || '',
          type: data.type || 'Mangá',
          publisher: data.publisher || '',
          status: 'Lendo',
          siteStatus: data.siteStatus || '',
          author: data.author || '',
          genres: data.genres || '',
          coverUrl: data.coverUrl || '',
          notes: ''
        });
        setBanner('info', 'Dados extraídos automaticamente do site.');
      }

      const skipEnrich = Boolean(options && options.skipEnrich);
      const formTitleAfterExtract = (titleInput?.value || '').trim();
      const formEntryIdAfterExtract = entryIdInput ? entryIdInput.value.trim() : '';
      const formUrlAfterExtract = (urlInput?.value || '').trim();
      if (!skipEnrich && formTitleAfterExtract && globalThis.ReadingExtras?.fetchMetadataByTitle) {
        globalThis.ReadingExtras.fetchMetadataByTitle(formTitleAfterExtract, formUrlAfterExtract)
          .then((meta) => {
            if (!meta) return;
            const curTitle = (titleInput?.value || '').trim();
            const curId = entryIdInput ? entryIdInput.value.trim() : '';
            if (curId !== formEntryIdAfterExtract) return;
            if (normalizeText(curTitle) !== normalizeText(formTitleAfterExtract)) return;

            if (Array.isArray(meta.altTitles) && meta.altTitles.length > 0) {
              renderAltTitlesEditor(mergeAltTitles(currentAltTitles, meta.altTitles));
            }
            if (Array.isArray(meta.relations) && meta.relations.length > 0) {
              renderRelationsEditor(mergeRelations(currentRelations, meta.relations));
            }
          })
          .catch(() => {});
      }
    } catch (err) {
      if (globalThis.AppLogger) {
        globalThis.AppLogger.logError('popup:extractFromActiveTab', err);
      }
      setBanner('warn', 'Site bloqueou leitura automática — preencha manualmente.');
    }
  };

  // Chapter Stepper
  const stepChapter = (delta) => {
    const raw = (chapterInput.value || '').trim().replace(',', '.');
    if (!raw) {
      chapterInput.value = delta > 0 ? '1' : '0';
      return;
    }
    const num = parseFloat(raw);
    if (Number.isNaN(num)) return;
    const next = Math.max(0, Math.round((num + delta) * 100) / 100);
    chapterInput.value = String(next);
  };

  decChapterBtn.addEventListener('click', () => stepChapter(-1));
  incChapterBtn.addEventListener('click', () => stepChapter(1));

  if (enrichFormBtn) {
    enrichFormBtn.addEventListener('click', async () => {
      const title = titleInput.value.trim();
      if (!title) {
        showToast('Digite o nome da obra antes de buscar dados.');
        titleInput.focus();
        return;
      }
      if (!globalThis.ReadingExtras?.fetchMetadataByTitle) return;

      const origHtml = enrichFormBtn.innerHTML;
      enrichFormBtn.disabled = true;
      enrichFormBtn.innerHTML = `${heroIcon('clock', 14)} Buscando...`;
      try {
        const meta = await globalThis.ReadingExtras.fetchMetadataByTitle(title, urlInput.value.trim());
        if (!meta) {
          showToast('Nenhum dado encontrado para este título.');
          return;
        }
        let filled = 0;
        if (meta.coverUrl && String(meta.coverUrl).trim()) {
          const nextCover = String(meta.coverUrl).trim();
          const prevCover = coverUrlInput.value.trim();
          if (prevCover && prevCover !== nextCover) {
            await invalidateExtCoverCache(prevCover);
          }
          coverUrlInput.value = nextCover;
          updateCoverPreview(nextCover, prevCover !== nextCover);
          filled++;
        }
        if (meta.author && String(meta.author).trim()) {
          authorInput.value = String(meta.author).trim();
          filled++;
        }
        if (meta.genres && String(meta.genres).trim()) {
          genresInput.value = String(meta.genres).trim();
          filled++;
        }
        if (meta.type && String(meta.type).trim()) {
          const hasOpt = Array.from(typeInput.options).some((o) => o.value === meta.type);
          if (hasOpt) {
            typeInput.value = meta.type;
            filled++;
          }
        }
        if (siteStatusInput && meta.siteStatus && String(meta.siteStatus).trim()) {
          const ss = String(meta.siteStatus).trim();
          if (!Array.from(siteStatusInput.options).some((o) => o.value === ss)) {
            const opt = document.createElement('option');
            opt.value = ss;
            opt.textContent = ss;
            siteStatusInput.appendChild(opt);
          }
          siteStatusInput.value = ss;
          applyAutoHiatusIfNeeded();
          filled++;
        }
        if (siteRatingInput && Number(meta.siteRating) > 0) {
          siteRatingInput.value = String(meta.siteRating);
          filled++;
        }
        if (latestChapterInput && meta.latestChapter && String(meta.latestChapter).trim()) {
          latestChapterInput.value = String(meta.latestChapter).trim();
          filled++;
        }
        const prevAltsJson = JSON.stringify(currentAltTitles);
        const nextAlts = mergeAltTitles(
          currentAltTitles,
          title ? [{ title, source: 'site' }] : [],
          meta.altTitles
        );
        if (JSON.stringify(nextAlts) !== prevAltsJson) {
          filled++;
        }
        renderAltTitlesEditor(nextAlts);

        const prevRelsJson = JSON.stringify(currentRelations);
        const nextRels = mergeRelations(currentRelations, meta.relations);
        if (JSON.stringify(nextRels) !== prevRelsJson) {
          filled++;
        }
        renderRelationsEditor(nextRels);

        showToast(filled > 0 ? 'Dados preenchidos!' : 'Nenhum dado novo encontrado.');
      } catch {
        showToast('Erro ao buscar metadados online.');
      } finally {
        enrichFormBtn.disabled = false;
        enrichFormBtn.innerHTML = origHtml;
      }
    });
  }

  openSeriesUrlBtn.addEventListener('click', () => {
    const raw = urlInput.value.trim();
    if (!raw) return showToast('Nenhuma URL informada.');
    const target = globalThis.SiteRules ? globalThis.SiteRules.getSeriesUrl(raw) : raw;
    chrome.tabs.create({ url: target });
  });

  openChapterUrlBtn.addEventListener('click', async () => {
    const raw = urlInput.value.trim();
    if (!raw) return showToast('Nenhuma URL informada.');
    const chap = chapterInput.value.trim();
    let target = raw;
    if (chap && globalThis.SiteRules) {
      const rule = await globalThis.SiteRules.getRuleForUrl(raw);
      target = globalThis.SiteRules.ensureChapterUrl(raw, chap, rule);
    }
    chrome.tabs.create({ url: target });
  });

  coverUrlInput.addEventListener('input', () => {
    updateCoverPreview(coverUrlInput.value.trim());
  });

  if (pickCoverApiBtn) {
    pickCoverApiBtn.addEventListener('click', () => {
      openCoverRecoveryModal(
        {
          id: entryIdInput?.value || '',
          title: titleInput.value.trim(),
          coverUrl: coverUrlInput.value.trim()
        },
        { formMode: true, autoSearch: false }
      );
    });
  }

  if (refreshCoverBtn) {
    refreshCoverBtn.addEventListener('click', async () => {
      const url = coverUrlInput.value.trim();
      if (!url || !/^https?:\/\//i.test(url)) {
        showToast('Informe uma URL de capa válida para atualizar.');
        return;
      }
      refreshCoverBtn.disabled = true;
      try {
        await invalidateExtCoverCache(url);
        const refreshed = await warmExtCoverCache(url, true);
        updateCoverPreview(url, !refreshed);
        showToast(refreshed ? 'Capa recarregada!' : 'Tentando recarregar capa...');
      } finally {
        refreshCoverBtn.disabled = false;
      }
    });
  }

  copyUrlBtn.addEventListener('click', async () => {
    const val = urlInput.value.trim();
    if (!val) return;
    await navigator.clipboard.writeText(val);
    showToast('Link copiado!');
  });

  saveAsNewBtn.addEventListener('click', () => {
    forceSaveAsNew = true;
    entryIdInput.value = '';
    saveBtn.textContent = 'Salvar Leitura';
    setBanner('info', 'Modo novo registro ativado (forçar novo).');
  });

  resetBtn.addEventListener('click', clearForm);

  enableAutoTrackBtn.addEventListener('click', async () => {
    if (!currentTabHost) return;
    const stored = await chrome.storage.local.get([AUTO_DOMAINS_KEY, IGNORED_DOMAINS_KEY]);
    const autoDomains = Array.isArray(stored[AUTO_DOMAINS_KEY]) ? stored[AUTO_DOMAINS_KEY] : [];
    const ignoredDomains = Array.isArray(stored[IGNORED_DOMAINS_KEY]) ? stored[IGNORED_DOMAINS_KEY] : [];
    if (!autoDomains.includes(currentTabHost)) autoDomains.push(currentTabHost);
    const nextIgnored = ignoredDomains.filter((d) => d !== currentTabHost);
    await chrome.storage.local.set({
      [AUTO_DOMAINS_KEY]: autoDomains,
      [IGNORED_DOMAINS_KEY]: nextIgnored
    });
    await pushRulesIfEnabled();
    autoTrackBanner.classList.add('hidden');
    showToast(`Auto-gravação ativada para ${currentTabHost}!`);
    if (titleInput.value.trim() && urlInput.value.trim()) {
      form.requestSubmit();
    }
  });

  dismissAutoTrackBtn.addEventListener('click', async () => {
    if (!currentTabHost) return;
    const stored = await chrome.storage.local.get(IGNORED_DOMAINS_KEY);
    const ignoredDomains = Array.isArray(stored[IGNORED_DOMAINS_KEY]) ? stored[IGNORED_DOMAINS_KEY] : [];
    if (!ignoredDomains.includes(currentTabHost)) ignoredDomains.push(currentTabHost);
    await chrome.storage.local.set({ [IGNORED_DOMAINS_KEY]: ignoredDomains });
    autoTrackBanner.classList.add('hidden');
  });
  reExtractBtn.addEventListener('click', () => {
    switchTab('save');
    extractFromActiveTab({ preferExtractedTitle: true });
  });

  if (refreshAllCoversBtn) {
    refreshAllCoversBtn.addEventListener('click', async () => {
      if (headerMenuDropdown && !headerMenuDropdown.classList.contains('hidden')) {
        headerMenuDropdown.classList.add('hidden');
        if (headerMenuBtn) headerMenuBtn.setAttribute('aria-expanded', 'false');
      }
      const itemsWithCover = readings.filter((r) => r.coverUrl && /^https?:\/\//i.test(r.coverUrl));
      for (const objUrl of coverBlobUrlMap.values()) {
        try {
          URL.revokeObjectURL(objUrl);
        } catch {
          // Ignore revoke errors
        }
      }
      coverBlobUrlMap.clear();
      if (typeof caches !== 'undefined') {
        try {
          await caches.delete(EXT_COVER_CACHE);
        } catch {
          // Ignore CacheStorage delete errors
        }
      }
      const nonce = Date.now();
      for (const item of itemsWithCover) {
        if (item.id) coverRetryNonces.set(item.id, nonce);
      }
      renderList();
      if (coverUrlInput && coverUrlInput.value.trim()) {
        updateCoverPreview(coverUrlInput.value.trim(), true);
      }
      showToast(
        itemsWithCover.length
          ? `Cache limpo! Recarregando ${itemsWithCover.length} capa(s)...`
          : 'Cache de capas limpo!'
      );
    });
  }

  openFullTabBtn.addEventListener('click', () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('popup.html?full=1') });
  });

  // Save Form Submit
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = titleInput.value.trim();
    const url = urlInput.value.trim();
    if (!title || !url) {
      showToast('Preencha Nome e Link.');
      return;
    }

    const now = Date.now();
    let existingId = entryIdInput.value.trim();
    let matchedExisting = null;

    // Prevent accidental duplicates unless the user explicitly forced "Salvar como novo"
    if (!existingId && !forceSaveAsNew) {
      matchedExisting = findExistingMatch({ url, title });
      if (matchedExisting) {
        existingId = matchedExisting.id;
      }
    } else if (existingId) {
      matchedExisting = readings.find((r) => r.id === existingId) || null;
    }

    const chapterVal = chapterInput.value.trim();
    let finalUrl = url;
    let learnedRuleFromSubmit = null;
    if (globalThis.SiteRules) {
      if (chapterVal) {
        learnedRuleFromSubmit = await globalThis.SiteRules.learnFromUrl(url, chapterVal);
        siteRulesCache = await globalThis.SiteRules.getAllRules();
      }
      finalUrl = globalThis.SiteRules.getSeriesUrl(url);
      urlInput.value = finalUrl;
    }

    const existingHistory = matchedExisting?.history;
    const nextHistory = globalThis.ReadingExtras?.recordHistory
      ? globalThis.ReadingExtras.recordHistory(existingHistory, chapterVal, finalUrl)
      : Array.isArray(existingHistory)
      ? existingHistory
      : [];

    applyAutoHiatusIfNeeded();
    const releaseDays = getReleaseDaysFromForm();
    const releasePeriodicity = releasePeriodicityInput ? releasePeriodicityInput.value : '';
    const parsedSiteRating = siteRatingInput ? parseFloat(String(siteRatingInput.value).replace(',', '.')) : NaN;
    const siteRating =
      Number.isFinite(parsedSiteRating) && parsedSiteRating > 0
        ? Math.round(Math.min(10, Math.max(0, parsedSiteRating)) * 10) / 10
        : Number(matchedExisting?.siteRating) > 0 && !siteRatingInput
        ? Number(matchedExisting.siteRating)
        : 0;

    const entryData = {
      id: existingId || generateId(),
      title,
      chapter: chapterVal,
      type: typeInput.value,
      url: finalUrl,
      publisher: publisherInput.value.trim(),
      status: statusInput.value,
      siteStatus: siteStatusInput ? siteStatusInput.value.trim() : '',
      author: authorInput.value.trim(),
      genres: genresInput.value.trim(),
      tags: tagsInput ? tagsInput.value.trim() : '',
      coverUrl: coverUrlInput.value.trim(),
      notes: notesInput.value.trim(),
      releaseDay: releaseDays.length ? releaseDays[0] : '',
      releaseDays,
      releasePeriodicity,
      siteRating,
      altUrls: getAltUrlsFromEditor(),
      altTitles: normalizeAltTitles(currentAltTitles),
      relations: normalizeRelations(currentRelations),
      rating: currentRating,
      isFavorite: Boolean(matchedExisting?.isFavorite),
      relatedIds: Array.isArray(matchedExisting?.relatedIds) ? matchedExisting.relatedIds : [],
      history: nextHistory,
      updatedAt: now
    };

    entryData.latestChapter = latestChapterInput ? latestChapterInput.value.trim() : '';
    if (matchedExisting?.latestChapterUrl) {
      entryData.latestChapterUrl = matchedExisting.latestChapterUrl;
    }

    if (entryData.latestChapter) {
      const savedNum = parseFloat(chapterVal.replace(',', '.'));
      const latestNum = parseFloat(String(entryData.latestChapter).replace(',', '.'));
      if (!Number.isNaN(savedNum) && !Number.isNaN(latestNum) && savedNum > latestNum) {
        entryData.latestChapter = chapterVal;
        entryData.latestChapterUrl = finalUrl || matchedExisting?.latestChapterUrl || '';
      }
    }

    const idx = readings.findIndex((r) => r.id === entryData.id);
    if (idx >= 0) {
      entryData.createdAt = readings[idx].createdAt || now;
      readings[idx] = entryData;
      showToast('Leitura atualizada!');
    } else {
      entryData.createdAt = now;
      readings.unshift(entryData);
      showToast('Leitura salva!');
    }

    await saveReadings();
    committedPrimaryTitle = title;
    forceSaveAsNew = false;
    if (learnedRuleFromSubmit) {
      await pushRulesIfEnabled();
    }
    if (globalThis.SearchEngines) {
      const reg = await globalThis.SearchEngines.registerFromReadingUrl(entryData.url);
      if (reg) {
        syncCloudAction(() => window.SupabaseSync.upsertSearchEngine(reg), 'popup:engineAutoSync', 'engines');
      }
      await renderEngines();
    }
    syncCloudAction(
      () => window.SupabaseSync.upsertReading(entryData),
      'popup:autoUpsert',
      'readings',
      { type: 'upsert', id: entryData.id, item: entryData }
    );
    if (chrome?.runtime?.sendMessage) {
      chrome.runtime.sendMessage({ type: 'ENRICH_READING', id: entryData.id }).catch(() => {});
    }
    entryIdInput.value = entryData.id;
    renderRelatedEditor(entryData.id);
    saveBtn.textContent = 'Atualizar Leitura';
    setBanner('update', 'Salvo na sua lista.', true);
    renderList();
  });

  const focusReadingCard = (targetId) => {
    if (!targetId) return;
    if (searchInput) searchInput.value = '';
    if (filterType) filterType.value = '';
    if (filterStatus) filterStatus.value = '';
    if (filterSiteStatus) filterSiteStatus.value = '';
    if (filterTag) filterTag.value = '';
    filterFavoritesOnly = false;
    filterTodayOnly = false;
    filterStalledOnly = false;
    if (filterFavoriteBtn) {
      filterFavoriteBtn.classList.remove('active');
      filterFavoriteBtn.setAttribute('aria-pressed', 'false');
    }
    if (filterTodayBtn) {
      filterTodayBtn.classList.remove('active');
      filterTodayBtn.setAttribute('aria-pressed', 'false');
    }
    if (filterStalledBtn) {
      filterStalledBtn.classList.remove('active');
      filterStalledBtn.setAttribute('aria-pressed', 'false');
    }
    filterLetter = '';
    updateLetterFilterBar();
    renderList();

    const targetCard = listContainer?.querySelector(`.card[data-reading-id="${targetId}"]`);
    if (targetCard) {
      targetCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
      targetCard.classList.add('card-highlight');
      setTimeout(() => targetCard.classList.remove('card-highlight'), 1800);
    } else {
      showToast('Obra vinculada não encontrada na lista.');
    }
  };

  const updateBulkBar = () => {
    if (!bulkActionsBar) return;
    bulkActionsBar.classList.toggle('hidden', !bulkSelectMode);
    if (bulkSelectedCount) {
      const n = selectedReadingIds.size;
      bulkSelectedCount.textContent = `${n} ${n === 1 ? 'selecionada' : 'selecionadas'}`;
    }
  };

  const updateLetterFilterBar = () => {
    if (!letterFilterBar) return;
    const buttons = letterFilterBar.querySelectorAll('.letter-chip');
    buttons.forEach((btn) => {
      const val = btn.dataset.letter ?? '';
      const isActive = val === filterLetter;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    });
  };

  const initLetterFilterBar = () => {
    if (!letterFilterBar) return;
    const letters = ['', '#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')];
    const frag = document.createDocumentFragment();
    for (const letter of letters) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'letter-chip';
      btn.dataset.letter = letter;
      btn.textContent = letter === '' ? 'Todos' : letter;
      btn.setAttribute('aria-pressed', String(letter === filterLetter));
      if (letter === filterLetter) btn.classList.add('active');
      btn.addEventListener('click', () => {
        filterLetter = letter;
        updateLetterFilterBar();
        renderList();
      });
      frag.appendChild(btn);
    }
    letterFilterBar.innerHTML = '';
    letterFilterBar.appendChild(frag);
  };

  if (letterScrollRightBtn && letterFilterBar) {
    letterScrollRightBtn.addEventListener('click', () => {
      letterFilterBar.scrollBy({ left: 140, behavior: 'smooth' });
    });
  }

  if (letterFilterBar) {
    letterFilterBar.addEventListener(
      'wheel',
      (e) => {
        const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        if (delta !== 0) {
          e.preventDefault();
          letterFilterBar.scrollLeft += delta;
        }
      },
      { passive: false }
    );

    let isDraggingLetters = false;
    let dragStartX = 0;
    let dragStartScrollLeft = 0;
    let didDragLetters = false;

    letterFilterBar.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      isDraggingLetters = true;
      didDragLetters = false;
      dragStartX = e.clientX;
      dragStartScrollLeft = letterFilterBar.scrollLeft;
      letterFilterBar.classList.add('dragging');
    });

    window.addEventListener('mousemove', (e) => {
      if (!isDraggingLetters) return;
      const dx = e.clientX - dragStartX;
      if (Math.abs(dx) > 4) didDragLetters = true;
      letterFilterBar.scrollLeft = dragStartScrollLeft - dx;
    });

    const stopDraggingLetters = () => {
      if (!isDraggingLetters) return;
      isDraggingLetters = false;
      letterFilterBar.classList.remove('dragging');
    };

    window.addEventListener('mouseup', stopDraggingLetters);
    letterFilterBar.addEventListener(
      'click',
      (e) => {
        if (didDragLetters) {
          e.preventDefault();
          e.stopPropagation();
          didDragLetters = false;
        }
      },
      true
    );
  }

  initLetterFilterBar();

  const updateActiveFiltersBadge = () => {
    const badge = $('activeFiltersBadge');
    if (!badge) return;
    let count = 0;
    if (filterType && filterType.value) count++;
    if (filterStatus && filterStatus.value) count++;
    if (filterSiteStatus && filterSiteStatus.value) count++;
    if (filterTag && filterTag.value) count++;
    if (genreFilter && genreFilter.value) count++;
    if (filterFavoritesOnly) count++;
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

  // Render List
  const renderList = () => {
    populateTagFilter();
    populateGenreFilter();
    populateAuthorFilter();
    updateActiveFiltersBadge();
    const query = normalizeSearch(searchInput.value);
    const fType = filterType.value;
    const fStatus = filterStatus.value;
    const fSiteStatus = filterSiteStatus ? filterSiteStatus.value : '';
    const fTag = filterTag ? filterTag.value : '';
    const fGenre = genreFilter ? genreFilter.value : '';
    const sortMode = sortBy.value;

    let filtered = readings.filter((item) => {
      if (filterFavoritesOnly && !item.isFavorite) return false;
      if (filterTodayOnly && !isReleaseTodaySafe(item)) return false;
      if (filterStalledOnly && !globalThis.ReadingExtras?.isStalledReading?.(item, 30)) return false;
      if (filterAuthor && normalizeText(item.author) !== normalizeText(filterAuthor)) return false;
      if (fType && item.type !== fType) return false;
      if (fStatus && item.status !== fStatus) return false;
      if (fSiteStatus && (item.siteStatus || '') !== fSiteStatus) return false;
      if (fTag) {
        const itemTags = parseTags(item.tags).map((t) => t.toLowerCase());
        if (!itemTags.includes(fTag.toLowerCase())) return false;
      }
      if (fGenre) {
        const itemGenres = parseTags(item.genres).map((g) => g.toLowerCase());
        if (!itemGenres.includes(fGenre.toLowerCase())) return false;
      }
      if (filterLetter) {
        const normFirst = String(item.title || '')
          .trim()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toUpperCase()
          .charAt(0);
        if (filterLetter === '#') {
          if (normFirst && /[A-Z]/.test(normFirst)) return false;
        } else if (normFirst !== filterLetter) {
          return false;
        }
      }
      if (query) {
        const altStr = Array.isArray(item.altTitles)
          ? item.altTitles.map((a) => a?.title || '').filter(Boolean).join(' ')
          : '';
        const hay = normalizeSearch(
          `${item.title || ''} ${altStr} ${item.author || ''} ${item.publisher || ''} ${item.genres || ''} ${item.tags || ''} ${item.notes || ''} ${item.siteStatus || ''}`
        );
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    const dirMult = sortDirection === 'asc' ? -1 : 1;
    filtered.sort((a, b) => {
      const favDiff = (b.isFavorite ? 1 : 0) - (a.isFavorite ? 1 : 0);
      if (favDiff !== 0) return favDiff;
      if (sortMode === 'title') {
        return (a.title || '').localeCompare(b.title || '', 'pt-BR') * dirMult;
      }
      if (sortMode === 'chapter') {
        const ca = parseFloat(a.chapter) || 0;
        const cb = parseFloat(b.chapter) || 0;
        return (cb - ca) * dirMult;
      }
      if (sortMode === 'rating') {
        return ((b.rating || 0) - (a.rating || 0)) * dirMult;
      }
      return ((b.updatedAt || 0) - (a.updatedAt || 0)) * dirMult;
    });

    updateBulkBar();

    if (statsVisible) {
      renderStatsPanel();
    }

    listContainer.innerHTML = '';
    if (filtered.length === 0) {
      emptyState.classList.remove('hidden');
      return;
    }
    emptyState.classList.add('hidden');

    const frag = document.createDocumentFragment();
    for (const item of filtered) {
      const card = document.createElement('article');
      card.className = 'card';
      card.dataset.readingId = item.id || '';
      const wsCat = globalThis.ReadingExtras?.getWorkStatusCategory
        ? globalThis.ReadingExtras.getWorkStatusCategory(item.siteStatus)
        : getWorkStatusCategoryFallback(item.siteStatus);
      if (wsCat) {
        card.classList.add('card-work-status-' + wsCat);
      }

      if (bulkSelectMode) {
        const bulkCb = document.createElement('input');
        bulkCb.type = 'checkbox';
        bulkCb.className = 'card-bulk-cb';
        bulkCb.checked = selectedReadingIds.has(item.id);
        bulkCb.setAttribute('aria-label', `Selecionar ${item.title || 'obra'}`);
        bulkCb.addEventListener('change', () => {
          if (bulkCb.checked) {
            selectedReadingIds.add(item.id);
          } else {
            selectedReadingIds.delete(item.id);
          }
          updateBulkBar();
        });
        card.appendChild(bulkCb);
      }

      // Cover
      const coverDiv = document.createElement('div');
      coverDiv.className = 'card-cover card-cover-wrap';
      if (item.coverUrl && /^https?:\/\//i.test(item.coverUrl)) {
        const spinner = document.createElement('div');
        spinner.className = 'cover-loading-spinner';
        spinner.setAttribute('aria-hidden', 'true');
        coverDiv.appendChild(spinner);

        const img = document.createElement('img');
        img.referrerPolicy = 'no-referrer';
        img.alt = '';
        img.loading = 'lazy';
        const removeSpinner = () => {
          if (spinner.parentNode) spinner.remove();
        };
        const showCoverRecoverFallback = () => {
          removeSpinner();
          coverDiv.innerHTML = heroIcon('book', 24);
          const recoverBtn = document.createElement('button');
          recoverBtn.type = 'button';
          recoverBtn.className = 'cover-recover-btn';
          recoverBtn.title = 'Recuperar capa';
          recoverBtn.setAttribute('aria-label', `Recuperar capa de ${item.title || 'obra'}`);
          recoverBtn.innerHTML = `${heroIcon('refresh', 13)}<span>Recuperar</span>`;
          recoverBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            openCoverRecoveryModal(item);
          });
          coverDiv.appendChild(recoverBtn);
        };
        let triedWarmFallback = false;
        const retryNonce = coverRetryNonces.get(item.id) || 0;
        img.onerror = async () => {
          if (!triedWarmFallback) {
            triedWarmFallback = true;
            const fallbackUrl = await warmExtCoverCache(item.coverUrl, retryNonce > 0);
            if (!coverDiv.contains(img)) return;
            if (fallbackUrl) {
              img.src = fallbackUrl;
              return;
            }
          }
          showCoverRecoverFallback();
        };
        img.onload = () => {
          removeSpinner();
          if (img.src && !img.src.startsWith('blob:')) {
            warmExtCoverCache(item.coverUrl, false);
          }
        };
        if (!retryNonce && coverBlobUrlMap.has(item.coverUrl)) {
          triedWarmFallback = true;
          img.src = coverBlobUrlMap.get(item.coverUrl);
        } else {
          resolveCachedExtCover(item.coverUrl, retryNonce > 0).then((resolved) => {
            if (!coverDiv.contains(img)) return;
            const isBlob = Boolean(resolved && resolved.startsWith('blob:'));
            if (isBlob) triedWarmFallback = true;
            const finalSrc = isBlob
              ? resolved
              : appendCoverRetryNonce(item.coverUrl, retryNonce);
            img.src = finalSrc;
          });
        }
        coverDiv.appendChild(img);
      } else {
        coverDiv.innerHTML = heroIcon('book', 24);
      }
      card.appendChild(coverDiv);

      // Body
      const bodyDiv = document.createElement('div');
      bodyDiv.className = 'card-body';

      const getHost = (u) => {
        try {
          return new URL(u).hostname.replace(/^www\./i, '').toLowerCase();
        } catch {
          return '';
        }
      };
      const itemHost = getHost(item.url);
      const itemRule = itemHost ? siteRulesCache[itemHost] : null;
      const cardHref =
        globalThis.SiteRules && item.chapter
          ? globalThis.SiteRules.ensureChapterUrl(item.url, item.chapter, itemRule)
          : item.url;

      const titleLink = document.createElement('a');
      titleLink.className = 'card-title';
      titleLink.href = cardHref;
      titleLink.target = '_blank';
      titleLink.rel = 'noopener noreferrer';
      titleLink.textContent = item.title;
      titleLink.title = `${item.title} (${cardHref})`;
      bodyDiv.appendChild(titleLink);

      const metaDiv = document.createElement('div');
      metaDiv.className = 'card-meta';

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

      const siteLabel = getReadingSiteLabel(item);
      if (siteLabel) {
        const pubPill = document.createElement('span');
        pubPill.className = 'pill pill-site';
        pubPill.textContent = siteLabel;
        makeFilterPill(pubPill, `Filtrar por site: ${siteLabel}`, () => {
          if (searchInput) {
            searchInput.value = searchInput.value.trim() === siteLabel ? '' : siteLabel;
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

      const statusVal = item.status || 'Lendo';
      const statusPill = document.createElement('span');
      statusPill.className = `pill pill-status-${statusVal}`;
      statusPill.textContent = statusVal;
      makeFilterPill(statusPill, `Filtrar por status: ${statusVal}`, () => {
        if (filterStatus) {
          filterStatus.value = filterStatus.value === statusVal ? '' : statusVal;
          renderList();
        }
      });
      metaDiv.appendChild(statusPill);

      if (item.siteStatus) {
        const siteStatusSlug = item.siteStatus
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '');
        const siteStatusPill = document.createElement('span');
        siteStatusPill.className = `pill site-status-pill site-status-${siteStatusSlug}`;
        siteStatusPill.textContent = item.siteStatus;
        makeFilterPill(siteStatusPill, `Filtrar por status no site: ${item.siteStatus}`, () => {
          if (filterSiteStatus) {
            filterSiteStatus.value =
              filterSiteStatus.value === item.siteStatus ? '' : item.siteStatus;
            renderList();
          }
        });
        metaDiv.appendChild(siteStatusPill);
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

      const itemGenresList = parseTags(item.genres);
      for (const genre of itemGenresList.slice(0, 3)) {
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

      const scheduleLabel = formatReleaseScheduleSafe(item);
      if (scheduleLabel) {
        const dayPill = document.createElement('span');
        dayPill.className = 'pill pill-day';
        dayPill.innerHTML = heroIcon('calendar', 11);
        dayPill.appendChild(document.createTextNode(` ${scheduleLabel}`));
        const isToday = isReleaseTodaySafe(item);
        makeFilterPill(
          dayPill,
          isToday ? `Lança hoje: ${scheduleLabel} (clique para filtrar Hoje)` : `Lançamento: ${scheduleLabel} (clique para abrir Agenda)`,
          () => {
            if (isToday && filterTodayBtn) {
              filterTodayOnly = !filterTodayOnly;
              filterTodayBtn.classList.toggle('active', filterTodayOnly);
              filterTodayBtn.setAttribute('aria-pressed', String(filterTodayOnly));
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
          altLink.innerHTML = heroIcon('link', 11);
          altLink.appendChild(document.createTextNode(` ${alt.label || 'Fonte'}`));
          altLink.title = alt.url;
          metaDiv.appendChild(altLink);
        }
      }

      const isStalled = Boolean(globalThis.ReadingExtras?.isStalledReading?.(item, 30));
      if (isStalled) {
        const days = globalThis.ReadingExtras.getDaysSinceUpdate(item);
        const stalledPill = document.createElement('span');
        stalledPill.className = 'pill pill-stalled';
        stalledPill.innerHTML = heroIcon('clock', 11);
        stalledPill.appendChild(document.createTextNode(` ${days}d`));
        makeFilterPill(stalledPill, `Sem atualização há ${days} dias (clique para filtrar Paradas)`, () => {
          if (filterStalledBtn) {
            filterStalledOnly = !filterStalledOnly;
            filterStalledBtn.classList.toggle('active', filterStalledOnly);
            filterStalledBtn.setAttribute('aria-pressed', String(filterStalledOnly));
            renderList();
          }
        });
        metaDiv.appendChild(stalledPill);
      }

      const relatedList = globalThis.ReadingExtras?.getRelatedReadings
        ? globalThis.ReadingExtras.getRelatedReadings(readings, item)
        : [];
      for (const rel of relatedList) {
        const relChip = document.createElement('button');
        relChip.type = 'button';
        relChip.className = 'pill pill-related';
        relChip.innerHTML = heroIcon('book', 11);
        relChip.appendChild(document.createTextNode(` ${rel.title}`));
        relChip.title = `Ir para ${rel.title}`;
        relChip.addEventListener('click', (e) => {
          e.stopPropagation();
          focusReadingCard(rel.id);
        });
        metaDiv.appendChild(relChip);
      }

      const itemRelations = Array.isArray(item.relations) ? item.relations : [];
      for (const rel of itemRelations) {
        if (!rel || !rel.title) continue;
        const relType =
          String(rel.relation_type || rel.relationType || rel.type || '').toLowerCase() === 'prequel'
            ? 'prequel'
            : 'sequel';
        const prefix = relType === 'prequel' ? '⏮ Prequel' : '⏭ Sequência';
        const relPill = document.createElement('button');
        relPill.type = 'button';
        relPill.className = `pill pill-relation pill-relation-${relType}`;
        relPill.textContent = `${prefix}: ${rel.title}`;
        relPill.title = `${relType === 'prequel' ? 'Prequel' : 'Sequência'}: ${rel.title}`;
        relPill.addEventListener('click', async (e) => {
          e.stopPropagation();
          const targetNorm = normalizeText(rel.title);
          const match = targetNorm
            ? readings.find(
                (r) =>
                  r.id !== item.id &&
                  (normalizeText(r.title) === targetNorm ||
                    (Array.isArray(r.altTitles) &&
                      r.altTitles.some((a) => normalizeText(a?.title) === targetNorm)))
              ) ||
              readings.find(
                (r) =>
                  normalizeText(r.title) === targetNorm ||
                  (Array.isArray(r.altTitles) &&
                    r.altTitles.some((a) => normalizeText(a?.title) === targetNorm))
              )
            : null;
          if (match) {
            focusReadingCard(match.id);
            return;
          }
          if (rel.url && /^https?:\/\//i.test(rel.url)) {
            chrome.tabs.create({ url: rel.url });
            return;
          }
          if (multiSearchInput) {
            multiSearchInput.value = rel.title;
          }
          switchTab('search');
          await saveSearchHistory(rel.title);
          await renderSearchResults(rel.title);
        });
        metaDiv.appendChild(relPill);
      }
      bodyDiv.appendChild(metaDiv);

      const siteRatingVal = Number(item.siteRating);
      const hasSiteRating = Number.isFinite(siteRatingVal) && siteRatingVal > 0;
      const hasPersonalRating = Number(item.rating) > 0;
      if (hasSiteRating || hasPersonalRating) {
        const ratingsRow = document.createElement('div');
        ratingsRow.className = 'card-ratings';
        if (hasSiteRating) {
          const siteRatingSpan = document.createElement('span');
          siteRatingSpan.className = 'card-site-rating';
          const formattedSiteRating = Number.isInteger(siteRatingVal)
            ? String(siteRatingVal)
            : siteRatingVal.toFixed(1).replace(/\.0$/, '');
          siteRatingSpan.textContent = `Avaliação do site: ${formattedSiteRating} ★`;
          ratingsRow.appendChild(siteRatingSpan);
        }
        if (hasPersonalRating) {
          const ratingPill = document.createElement('span');
          ratingPill.className = 'pill pill-rating';
          ratingPill.innerHTML = heroIcon('star', 11);
          ratingPill.appendChild(document.createTextNode(` ${item.rating}`));
          ratingsRow.appendChild(ratingPill);
        }
        bodyDiv.appendChild(ratingsRow);
      }

      const remainingGenresList = itemGenresList.slice(3);
      if (item.author || remainingGenresList.length > 0) {
        const subDiv = document.createElement('div');
        subDiv.className = 'card-sub';
        subDiv.title = [item.author, item.genres].filter(Boolean).join(' • ');

        if (item.author) {
          const authorBtn = document.createElement('button');
          authorBtn.type = 'button';
          authorBtn.className = `card-sub-link${normalizeText(filterAuthor) === normalizeText(item.author) ? ' is-active' : ''}`;
          authorBtn.textContent = item.author;
          authorBtn.title = `Filtrar por autor: ${item.author}`;
          authorBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            filterAuthor = normalizeText(filterAuthor) === normalizeText(item.author) ? '' : item.author;
            if (authorSearchInput) authorSearchInput.value = filterAuthor || '';
            renderList();
          });
          subDiv.appendChild(authorBtn);
        }

        if (item.author && remainingGenresList.length > 0) {
          subDiv.appendChild(document.createTextNode(' • '));
        }

        remainingGenresList.forEach((genre, idx) => {
          if (idx > 0) subDiv.appendChild(document.createTextNode(', '));
          const genreBtn = document.createElement('button');
          genreBtn.type = 'button';
          const isGenreActive = genreFilter && genreFilter.value.toLowerCase() === genre.toLowerCase();
          genreBtn.className = `card-sub-link${isGenreActive ? ' is-active' : ''}`;
          genreBtn.textContent = genre;
          genreBtn.title = `Filtrar por gênero: ${genre}`;
          genreBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (genreFilter) {
              const matchOpt = Array.from(genreFilter.options).find(
                (o) => o.value.toLowerCase() === genre.toLowerCase()
              );
              const targetVal = matchOpt ? matchOpt.value : genre;
              genreFilter.value = genreFilter.value.toLowerCase() === targetVal.toLowerCase() ? '' : targetVal;
              if (genreSearchInput) genreSearchInput.value = genreFilter.value || '';
              renderList();
            }
          });
          subDiv.appendChild(genreBtn);
        });

        bodyDiv.appendChild(subDiv);
      }

      if (isStalled) {
        const stalledRow = document.createElement('div');
        stalledRow.className = 'stalled-actions';

        const pauseBtn = document.createElement('button');
        pauseBtn.type = 'button';
        pauseBtn.className = 'stalled-action-btn';
        pauseBtn.textContent = 'Pausar';
        pauseBtn.title = 'Alterar status para Em Pausa';
        pauseBtn.addEventListener('click', async () => {
          item.status = 'Em Pausa';
          item.updatedAt = Date.now();
          await saveReadings();
          syncCloudAction(
            () => window.SupabaseSync.upsertReading(item),
            'popup:stalledPause',
            'readings',
            { type: 'upsert', id: item.id, item }
          );
          renderList();
          showToast(`"${item.title}" marcada como Em Pausa.`);
        });

        const dropBtn = document.createElement('button');
        dropBtn.type = 'button';
        dropBtn.className = 'stalled-action-btn drop';
        dropBtn.textContent = 'Dropar';
        dropBtn.title = 'Alterar status para Dropado';
        dropBtn.addEventListener('click', async () => {
          item.status = 'Dropado';
          item.updatedAt = Date.now();
          await saveReadings();
          syncCloudAction(
            () => window.SupabaseSync.upsertReading(item),
            'popup:stalledDrop',
            'readings',
            { type: 'upsert', id: item.id, item }
          );
          renderList();
          showToast(`"${item.title}" marcada como Dropada.`);
        });

        stalledRow.append(pauseBtn, dropBtn);
        bodyDiv.appendChild(stalledRow);
      }

      card.appendChild(bodyDiv);

      // Actions
      const actionsDiv = document.createElement('div');
      actionsDiv.className = 'card-actions';

      const chapGroup = document.createElement('div');
      chapGroup.className = 'chap-group';

      const chapBadge = document.createElement('span');
      chapBadge.className = 'chap-badge';
      chapBadge.textContent = `Cap. ${item.chapter || '0'} / ${item.latestChapter || '???'}`;
      chapGroup.appendChild(chapBadge);
      actionsDiv.appendChild(chapGroup);

      if (item.latestChapter) {
        const curNum = parseFloat(String(item.chapter || '0').replace(',', '.'));
        const latNum = parseFloat(String(item.latestChapter).replace(',', '.'));
        if (!Number.isNaN(latNum) && (Number.isNaN(curNum) || latNum > curNum)) {
          const nextNum = Number.isNaN(curNum) ? 1 : Math.floor(curNum) + 1;
          const nextChap = nextNum <= latNum ? String(nextNum) : String(item.latestChapter);
          const nextHref =
            nextChap === String(item.latestChapter) && item.latestChapterUrl
              ? item.latestChapterUrl
              : globalThis.SiteRules
                ? globalThis.SiteRules.ensureChapterUrl(
                    item.url,
                    nextChap,
                    itemRule,
                    item.latestChapterUrl || item.history?.[0]?.url || ''
                  )
                : cardHref;
          const newChapLink = document.createElement('a');
          newChapLink.className = 'pill pill-new-chap';
          newChapLink.href = nextHref;
          newChapLink.target = '_blank';
          newChapLink.rel = 'noopener noreferrer';
          newChapLink.innerHTML = heroIcon('sparkles', 11);
          newChapLink.appendChild(document.createTextNode(` Cap. ${nextChap}`));
          newChapLink.title = `Abrir novo capítulo (${nextChap})`;
          actionsDiv.appendChild(newChapLink);
        }
      }

      const btnsDiv = document.createElement('div');
      btnsDiv.className = 'card-btns';

      const favBtn = document.createElement('button');
      favBtn.type = 'button';
      favBtn.className = `fav-btn${item.isFavorite ? ' active' : ''}`;
      favBtn.title = item.isFavorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos';
      favBtn.innerHTML = heroIcon(item.isFavorite ? 'star' : 'starOutline', 15);
      favBtn.addEventListener('click', async () => {
        item.isFavorite = !item.isFavorite;
        item.updatedAt = Date.now();
        await saveReadings();
        syncCloudAction(
          () => window.SupabaseSync.upsertReading(item),
          'popup:favSync',
          'readings',
          { type: 'upsert', id: item.id, item }
        );
        renderList();
      });

      const historyBtn = document.createElement('button');
      historyBtn.type = 'button';
      historyBtn.className = 'small-icon-btn';
      historyBtn.title = 'Histórico desta obra';
      historyBtn.innerHTML = heroIcon('clock', 14);
      historyBtn.addEventListener('click', () => {
        openGlobalHistoryModal(item.title || '');
      });

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'small-icon-btn';
      editBtn.title = 'Editar';
      setAppIconContent(editBtn, 'edit', 'pencil', 14);
      editBtn.addEventListener('click', () => {
        populateForm(item);
        setBanner('update', 'Editando registro salvo.');
        switchTab('save');
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'small-icon-btn delete';
      delBtn.title = 'Excluir';
      setAppIconContent(delBtn, 'delete', 'trash', 14);
      delBtn.addEventListener('click', async () => {
        const deletedItem = item;
        const prevReadings = readings;
        readings = readings.filter((r) => r.id !== item.id);
        if (globalThis.SecuritySync?.removeRelatedReference) {
          readings = globalThis.SecuritySync.removeRelatedReference(readings, item.id);
        }
        selectedReadingIds.delete(item.id);
        await saveReadings();
        renderList();

        if (pendingUndoDelete) {
          clearTimeout(pendingUndoDelete.timer);
          const prevId = pendingUndoDelete.id;
          await recordCloudTombstone('readings', prevId);
          syncCloudAction(
            () => window.SupabaseSync.deleteReading(prevId),
            'popup:deleteSync',
            'readings',
            { type: 'delete', id: prevId }
          );
        }

        const timer = setTimeout(async () => {
          pendingUndoDelete = null;
          await recordCloudTombstone('readings', deletedItem.id);
          syncCloudAction(
            () => window.SupabaseSync.deleteReading(deletedItem.id),
            'popup:deleteSync',
            'readings',
            { type: 'delete', id: deletedItem.id }
          );
        }, 4500);

        pendingUndoDelete = { id: deletedItem.id, timer };

        showToast(`"${deletedItem.title}" removida.`, async () => {
          clearTimeout(timer);
          pendingUndoDelete = null;
          readings = prevReadings;
          await saveReadings();
          renderList();
          showToast('Exclusão desfeita!');
        });
      });

      btnsDiv.appendChild(favBtn);
      btnsDiv.appendChild(historyBtn);
      btnsDiv.appendChild(editBtn);
      btnsDiv.appendChild(delBtn);
      actionsDiv.appendChild(btnsDiv);

      card.appendChild(actionsDiv);
      frag.appendChild(card);
    }

    listContainer.appendChild(frag);
  };

  const setupSearchableCombobox = ({ inputEl, listEl, selectEl, allLabel, onSelect }) => {
    if (!inputEl || !listEl || !selectEl) return;

    const closeList = () => {
      listEl.classList.add('hidden');
      inputEl.setAttribute('aria-expanded', 'false');
    };

    const renderOptions = (query = '') => {
      const q = normalizeText(query);
      const opts = Array.from(selectEl.options);
      const filtered = opts.filter((opt, idx) => {
        if (idx === 0) return true;
        if (!q) return true;
        return normalizeText(opt.textContent).includes(q);
      });

      listEl.innerHTML = '';
      if (filtered.length <= 1 && q) {
        const allOpt = filtered[0];
        if (allOpt) {
          const li = document.createElement('li');
          li.className = `combobox-option${selectEl.value === '' ? ' is-selected' : ''}`;
          li.setAttribute('role', 'option');
          li.textContent = allOpt.textContent || allLabel;
          li.addEventListener('mousedown', (e) => {
            e.preventDefault();
            selectEl.value = '';
            inputEl.value = '';
            closeList();
            onSelect('');
          });
          listEl.appendChild(li);
        }
        const emptyLi = document.createElement('li');
        emptyLi.className = 'combobox-empty';
        emptyLi.textContent = 'Nenhum resultado';
        listEl.appendChild(emptyLi);
        return;
      }

      for (const opt of filtered) {
        const li = document.createElement('li');
        li.className = `combobox-option${opt.value === selectEl.value ? ' is-selected' : ''}`;
        li.setAttribute('role', 'option');
        li.textContent = opt.textContent;
        li.addEventListener('mousedown', (e) => {
          e.preventDefault();
          selectEl.value = opt.value;
          inputEl.value = opt.value || '';
          closeList();
          onSelect(opt.value);
        });
        listEl.appendChild(li);
      }
    };

    const openList = (query = '') => {
      renderOptions(query);
      listEl.classList.remove('hidden');
      inputEl.setAttribute('aria-expanded', 'true');
    };

    inputEl.addEventListener('focus', () => {
      openList('');
      if (inputEl.value) inputEl.select();
    });

    inputEl.addEventListener('input', () => {
      const val = inputEl.value;
      if (val === '' && selectEl.value !== '') {
        selectEl.value = '';
        onSelect('');
      }
      openList(val);
    });

    inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        inputEl.value = selectEl.value || '';
        closeList();
        inputEl.blur();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const firstMatch = listEl.querySelector('.combobox-option');
        if (firstMatch) {
          firstMatch.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
        }
      }
    });

    inputEl.addEventListener('blur', () => {
      setTimeout(() => {
        closeList();
        inputEl.value = selectEl.value || '';
      }, 120);
    });
  };

  setupSearchableCombobox({
    inputEl: genreSearchInput,
    listEl: genreComboboxList,
    selectEl: genreFilter,
    allLabel: 'Todos os gêneros',
    onSelect: () => renderList()
  });

  setupSearchableCombobox({
    inputEl: authorSearchInput,
    listEl: authorComboboxList,
    selectEl: filterAuthorSelect,
    allLabel: 'Autor (todos)',
    onSelect: (val) => {
      filterAuthor = val;
      renderList();
    }
  });

  searchInput.addEventListener('input', renderList);
  filterType.addEventListener('change', renderList);
  filterStatus.addEventListener('change', renderList);
  if (filterSiteStatus) filterSiteStatus.addEventListener('change', renderList);
  if (filterTag) filterTag.addEventListener('change', renderList);
  if (genreFilter) genreFilter.addEventListener('change', renderList);
  if (filterAuthorSelect) {
    filterAuthorSelect.addEventListener('change', () => {
      filterAuthor = filterAuthorSelect.value;
      renderList();
    });
  }
  sortBy.addEventListener('change', renderList);

  if (sortDirBtn) {
    sortDirBtn.addEventListener('click', () => {
      sortDirection = sortDirection === 'desc' ? 'asc' : 'desc';
      sortDirBtn.textContent = sortDirection === 'asc' ? '↑' : '↓';
      sortDirBtn.title = sortDirection === 'asc' ? 'Ordem crescente' : 'Ordem decrescente';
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
      sortBy.value = 'updated';
      sortDirection = 'desc';
      if (sortDirBtn) {
        sortDirBtn.textContent = '↓';
        sortDirBtn.title = 'Inverter ordem';
      }
      filterFavoritesOnly = false;
      filterTodayOnly = false;
      filterStalledOnly = false;
      if (filterFavoriteBtn) {
        filterFavoriteBtn.classList.remove('active');
        filterFavoriteBtn.setAttribute('aria-pressed', 'false');
      }
      if (filterTodayBtn) {
        filterTodayBtn.classList.remove('active');
        filterTodayBtn.setAttribute('aria-pressed', 'false');
      }
      if (filterStalledBtn) {
        filterStalledBtn.classList.remove('active');
        filterStalledBtn.setAttribute('aria-pressed', 'false');
      }
      filterLetter = '';
      filterAuthor = '';
      if (filterAuthorSelect) filterAuthorSelect.value = '';
      if (genreSearchInput) genreSearchInput.value = '';
      if (authorSearchInput) authorSearchInput.value = '';
      updateLetterFilterBar();
      renderList();
    });
  }

  if (bulkSelectBtn) {
    bulkSelectBtn.addEventListener('click', () => {
      bulkSelectMode = !bulkSelectMode;
      bulkSelectBtn.classList.toggle('active', bulkSelectMode);
      bulkSelectBtn.setAttribute('aria-pressed', String(bulkSelectMode));
      if (!bulkSelectMode) {
        selectedReadingIds.clear();
      }
      renderList();
    });
  }

  if (bulkStatusBtn) {
    bulkStatusBtn.addEventListener('click', async () => {
      if (!selectedReadingIds.size) {
        showToast('Selecione ao menos uma obra.');
        return;
      }
      const nextStatus = bulkStatusSelect ? bulkStatusSelect.value : 'Lendo';
      const now = Date.now();
      const updatedItems = [];
      readings = readings.map((item) => {
        if (!selectedReadingIds.has(item.id)) return item;
        const updated = { ...item, status: nextStatus, updatedAt: now };
        updatedItems.push(updated);
        return updated;
      });
      await saveReadings();
      syncCloudAction(
        async () => {
          for (const it of updatedItems) {
            await window.SupabaseSync.upsertReading(it);
          }
        },
        'popup:bulkStatusSync',
        'readings',
        updatedItems.map((it) => ({ type: 'upsert', id: it.id, item: it }))
      );
      renderList();
      showToast(`${updatedItems.length} obra(s) atualizada(s) para "${nextStatus}".`);
    });
  }

  if (bulkTagBtn) {
    bulkTagBtn.addEventListener('click', async () => {
      if (!selectedReadingIds.size) {
        showToast('Selecione ao menos uma obra.');
        return;
      }
      const rawTag = prompt('Digite a tag para adicionar às obras selecionadas:');
      const cleanTag = String(rawTag || '').trim();
      if (!cleanTag) return;

      const now = Date.now();
      const updatedItems = [];
      readings = readings.map((item) => {
        if (!selectedReadingIds.has(item.id)) return item;
        const existingTags = parseTags(item.tags);
        if (!existingTags.some((t) => t.toLowerCase() === cleanTag.toLowerCase())) {
          existingTags.push(cleanTag);
        }
        const updated = { ...item, tags: existingTags.join(', '), updatedAt: now };
        updatedItems.push(updated);
        return updated;
      });
      await saveReadings();
      syncCloudAction(
        async () => {
          for (const it of updatedItems) {
            await window.SupabaseSync.upsertReading(it);
          }
        },
        'popup:bulkTagSync',
        'readings',
        updatedItems.map((it) => ({ type: 'upsert', id: it.id, item: it }))
      );
      renderList();
      showToast(`Tag "${cleanTag}" adicionada a ${updatedItems.length} obra(s).`);
    });
  }

  if (bulkDeleteBtn) {
    bulkDeleteBtn.addEventListener('click', async () => {
      if (!selectedReadingIds.size) {
        showToast('Selecione ao menos uma obra.');
        return;
      }
      const idsToDelete = Array.from(selectedReadingIds);
      if (!confirm(`Excluir ${idsToDelete.length} obra(s) selecionada(s)?`)) return;

      readings = readings.filter((r) => !selectedReadingIds.has(r.id));
      if (globalThis.SecuritySync?.removeRelatedReference) {
        for (const id of idsToDelete) {
          readings = globalThis.SecuritySync.removeRelatedReference(readings, id);
        }
      }
      selectedReadingIds.clear();
      for (const id of idsToDelete) {
        await recordCloudTombstone('readings', id);
      }
      await saveReadings();
      syncCloudAction(
        async () => {
          for (const id of idsToDelete) {
            await window.SupabaseSync.deleteReading(id);
          }
        },
        'popup:bulkDeleteSync',
        'readings',
        idsToDelete.map((id) => ({ type: 'delete', id }))
      );
      renderList();
      showToast(`${idsToDelete.length} obra(s) excluída(s).`);
    });
  }

  if (checkChaptersBtn) {
    checkChaptersBtn.addEventListener('click', async () => {
      const origHtml = checkChaptersBtn.innerHTML;
      checkChaptersBtn.disabled = true;
      checkChaptersBtn.innerHTML = `${heroIcon('clock', 13)} Verificando...`;
      try {
        const res = await new Promise((resolve) => {
          chrome.runtime.sendMessage({ type: 'CHECK_NEW_CHAPTERS' }, (response) => {
            if (chrome.runtime.lastError) {
              resolve(null);
              return;
            }
            resolve(response);
          });
        });
        await loadReadings();
        await loadNotifications();
        renderList();
        const count = Number(res?.foundCount || 0);
        showToast(
          count > 0
            ? `${count} novo(s) capítulo(s) encontrado(s)!`
            : 'Nenhum capítulo novo encontrado.'
        );
        await addSystemNotification({
          type: 'info',
          title: 'Verificação de capítulos concluída',
          message:
            count > 0
              ? `${count} novo(s) capítulo(s) encontrado(s) durante a verificação.`
              : 'Nenhum capítulo novo encontrado no momento.'
        });
      } catch (err) {
        showToast('Erro ao verificar novos capítulos.');
        await addSystemNotification({
          type: 'error',
          title: 'Erro ao verificar capítulos',
          message: err?.message || 'Não foi possível verificar novos capítulos.'
        });
      } finally {
        checkChaptersBtn.disabled = false;
        checkChaptersBtn.innerHTML = origHtml;
      }
    });
  }

  if (refreshAllMetaBtn) {
    refreshAllMetaBtn.addEventListener('click', async () => {
      const origHtml = refreshAllMetaBtn.innerHTML;
      refreshAllMetaBtn.disabled = true;
      refreshAllMetaBtn.innerHTML = `${heroIcon('clock', 13)} Atualizando...`;
      try {
        const res = await new Promise((resolve) => {
          chrome.runtime.sendMessage({ type: 'REFRESH_ALL_METADATA' }, (response) => {
            if (chrome.runtime.lastError) {
              resolve(null);
              return;
            }
            resolve(response);
          });
        });
        await loadReadings();
        renderList();
        const count = Number(res?.updatedCount || 0);
        showToast(
          count > 0
            ? `${count} obra(s) atualizada(s)!`
            : 'Nenhuma alteração encontrada.'
        );
        await addSystemNotification({
          type: 'info',
          title: 'Atualização de dados concluída',
          message:
            count > 0
              ? `${count} obra(s) tiveram metadados atualizados.`
              : 'Nenhuma alteração de metadados encontrada nas obras.'
        });
      } catch (err) {
        showToast('Erro ao atualizar dados das obras.');
        await addSystemNotification({
          type: 'error',
          title: 'Erro ao atualizar dados',
          message: err?.message || 'Não foi possível atualizar os metadados das obras.'
        });
      } finally {
        refreshAllMetaBtn.disabled = false;
        refreshAllMetaBtn.innerHTML = origHtml;
      }
    });
  }

  const renderStatsPanel = () => {
    if (!statsPanel || !globalThis.ReadingExtras?.computeStats) return;

    const siteOptions = Array.from(
      new Set(readings.map((r) => getReadingSiteLabel(r)).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const typeOptions = Array.from(
      new Set(readings.map((r) => String(r.type || 'Mangá').trim()).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const genreOptions = Array.from(
      new Set(readings.flatMap((r) => parseTags(r.genres)))
    ).sort((a, b) => a.localeCompare(b, 'pt-BR'));

    if (statsFilterSite && !siteOptions.includes(statsFilterSite)) statsFilterSite = '';
    if (statsFilterType && !typeOptions.includes(statsFilterType)) statsFilterType = '';
    if (statsFilterGenre && !genreOptions.some((g) => g.toLowerCase() === statsFilterGenre.toLowerCase())) {
      statsFilterGenre = '';
    }

    const filteredReadings = readings.filter((item) => {
      if (statsFilterSite && getReadingSiteLabel(item) !== statsFilterSite) return false;
      if (statsFilterType && (item.type || 'Mangá') !== statsFilterType) return false;
      if (statsFilterGenre) {
        const itemGenres = parseTags(item.genres).map((g) => g.toLowerCase());
        if (!itemGenres.includes(statsFilterGenre.toLowerCase())) return false;
      }
      return true;
    });

    const stats = globalThis.ReadingExtras.computeStats(filteredReadings);
    statsPanel.innerHTML = '';

    const filtersRow = document.createElement('div');
    filtersRow.className = 'stats-filters';

    const buildStatsSelect = (id, ariaLabel, allLabel, options, currentVal, onChange) => {
      const sel = document.createElement('select');
      sel.id = id;
      sel.setAttribute('aria-label', ariaLabel);
      const defOpt = document.createElement('option');
      defOpt.value = '';
      defOpt.textContent = allLabel;
      sel.appendChild(defOpt);
      for (const optVal of options) {
        const opt = document.createElement('option');
        opt.value = optVal;
        opt.textContent = optVal;
        sel.appendChild(opt);
      }
      sel.value = currentVal;
      sel.addEventListener('change', () => {
        onChange(sel.value);
        renderStatsPanel();
      });
      return sel;
    };

    filtersRow.append(
      buildStatsSelect('statsSiteFilter', 'Filtrar resumo por site', 'Todos os sites', siteOptions, statsFilterSite, (v) => {
        statsFilterSite = v;
      }),
      buildStatsSelect('statsTypeFilter', 'Filtrar resumo por tipo', 'Todos os tipos', typeOptions, statsFilterType, (v) => {
        statsFilterType = v;
      }),
      buildStatsSelect('statsGenreFilter', 'Filtrar resumo por gênero', 'Todos os gêneros', genreOptions, statsFilterGenre, (v) => {
        statsFilterGenre = v;
      })
    );
    statsPanel.appendChild(filtersRow);

    const grid = document.createElement('div');
    grid.className = 'stats-grid';
    const boxes = [
      { label: 'Obras', value: stats.total },
      { label: 'Capítulos', value: stats.totalChapters },
      { label: 'Favoritos', value: stats.favorites }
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

    const activityRow = document.createElement('div');
    activityRow.className = 'stats-activity-row';
    const streakCount = Number(stats.streakDays) || 0;
    const activityBoxes = [
      { label: streakCount === 1 ? 'dia seguido' : 'dias seguidos', value: `🔥 ${streakCount}` },
      { label: 'Cap. semana', value: String(stats.chaptersThisWeek || 0) },
      { label: 'Cap. mês', value: String(stats.chaptersThisMonth || 0) }
    ];
    for (const b of activityBoxes) {
      const box = document.createElement('div');
      box.className = 'stat-box';
      const val = document.createElement('span');
      val.className = 'stat-value';
      val.textContent = b.value;
      const lbl = document.createElement('span');
      lbl.className = 'stat-label';
      lbl.textContent = b.label;
      box.append(val, lbl);
      activityRow.appendChild(box);
    }
    statsPanel.appendChild(activityRow);

    if (Array.isArray(stats.dailyActivity) && stats.dailyActivity.length) {
      const chart = document.createElement('div');
      chart.className = 'activity-chart';

      const chartTitle = document.createElement('div');
      chartTitle.className = 'activity-chart-title';
      chartTitle.textContent = 'Atividade (últimos 14 dias)';
      chart.appendChild(chartTitle);

      const barsWrap = document.createElement('div');
      barsWrap.className = 'activity-bars';
      const maxCount = Math.max(1, ...stats.dailyActivity.map((d) => Number(d.count) || 0));

      for (const day of stats.dailyActivity) {
        const count = Number(day.count) || 0;
        const col = document.createElement('div');
        col.className = 'activity-bar-col';
        col.title = `${day.label}: ${count} ${count === 1 ? 'capítulo' : 'capítulos'}`;

        const track = document.createElement('div');
        track.className = 'activity-bar-track';

        const bar = document.createElement('div');
        bar.className = `activity-bar${count === 0 ? ' is-zero' : ''}`;
        bar.style.height = count > 0 ? `${Math.max(10, Math.round((count / maxCount) * 100))}%` : '4%';

        const lbl = document.createElement('span');
        lbl.className = 'activity-bar-label';
        lbl.textContent = String(day.label || '').slice(0, 2);

        track.appendChild(bar);
        col.append(track, lbl);
        barsWrap.appendChild(col);
      }

      chart.appendChild(barsWrap);
      statsPanel.appendChild(chart);
    }

    const byGenreMap = stats.byGenre && Object.keys(stats.byGenre).length
      ? stats.byGenre
      : (() => {
          const map = {};
          for (const item of filteredReadings) {
            const chapRaw = parseFloat(String(item.chapter || '0').replace(',', '.'));
            const chapCount = !Number.isNaN(chapRaw) && chapRaw > 0 ? Math.ceil(chapRaw) : 0;
            for (const g of parseTags(item.genres)) {
              if (!map[g]) map[g] = { count: 0, chapters: 0 };
              map[g].count += 1;
              map[g].chapters += chapCount;
            }
          }
          return map;
        })();

    const genreEntries = Object.entries(byGenreMap).sort((a, b) => {
      const ca = typeof a[1] === 'object' ? a[1].count : Number(a[1]) || 0;
      const cb = typeof b[1] === 'object' ? b[1].count : Number(b[1]) || 0;
      return cb - ca || a[0].localeCompare(b[0], 'pt-BR');
    });

    const PIE_COLORS = ['#7c5cff', '#22c55e', '#f59e0b', '#ec4899', '#06b6d4', '#ef4444', '#a855f7', '#64748b'];
    const buildPieChartCard = (title, rawItems, maxSlices = 5) => {
      const card = document.createElement('div');
      card.className = 'stats-pie-card';

      const heading = document.createElement('div');
      heading.className = 'activity-chart-title';
      heading.textContent = title;
      card.appendChild(heading);

      const cleaned = rawItems
        .map(([label, val]) => ({ label, value: Number(val) || 0 }))
        .filter((d) => d.value > 0)
        .sort((a, b) => b.value - a.value);

      if (!cleaned.length) {
        const empty = document.createElement('span');
        empty.className = 'sync-text';
        empty.textContent = 'Sem dados';
        card.appendChild(empty);
        return card;
      }

      const slices = cleaned.slice(0, maxSlices);
      if (cleaned.length > maxSlices) {
        const restSum = cleaned.slice(maxSlices).reduce((acc, d) => acc + d.value, 0);
        if (restSum > 0) slices.push({ label: 'Outros', value: restSum });
      }

      const total = slices.reduce((acc, d) => acc + d.value, 0);
      const body = document.createElement('div');
      body.className = 'stats-pie-body';

      const svgNS = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(svgNS, 'svg');
      svg.setAttribute('viewBox', '0 0 100 100');
      svg.setAttribute('class', 'stats-pie-svg');
      svg.setAttribute('aria-label', title);

      const tooltip = document.createElement('div');
      tooltip.className = 'stats-pie-tooltip hidden';

      const attachSliceTooltip = (el, label, pct, count) => {
        const text = `${label}: ${pct}% (${count})`;
        const updatePos = (ev) => {
          const rect = card.getBoundingClientRect();
          const x = Math.max(4, Math.min(rect.width - 8, ev.clientX - rect.left));
          const y = Math.max(4, ev.clientY - rect.top - 26);
          tooltip.style.left = `${x}px`;
          tooltip.style.top = `${y}px`;
        };
        el.addEventListener('mouseenter', (ev) => {
          tooltip.textContent = text;
          tooltip.classList.remove('hidden');
          updatePos(ev);
        });
        el.addEventListener('mousemove', updatePos);
        el.addEventListener('mouseleave', () => {
          tooltip.classList.add('hidden');
        });
      };

      if (slices.length === 1) {
        const circle = document.createElementNS(svgNS, 'circle');
        circle.setAttribute('cx', '50');
        circle.setAttribute('cy', '50');
        circle.setAttribute('r', '46');
        circle.setAttribute('fill', PIE_COLORS[0]);
        circle.classList.add('stats-pie-slice');
        attachSliceTooltip(circle, slices[0].label, 100, slices[0].value);
        svg.appendChild(circle);
      } else {
        let angle = -Math.PI / 2;
        slices.forEach((slice, idx) => {
          const ratio = slice.value / total;
          const pct = Math.round(ratio * 100);
          const nextAngle = angle + ratio * Math.PI * 2;
          const x1 = 50 + 46 * Math.cos(angle);
          const y1 = 50 + 46 * Math.sin(angle);
          const x2 = 50 + 46 * Math.cos(nextAngle);
          const y2 = 50 + 46 * Math.sin(nextAngle);
          const largeArc = ratio > 0.5 ? 1 : 0;
          const path = document.createElementNS(svgNS, 'path');
          path.setAttribute(
            'd',
            `M 50 50 L ${x1.toFixed(2)} ${y1.toFixed(2)} A 46 46 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`
          );
          path.setAttribute('fill', PIE_COLORS[idx % PIE_COLORS.length]);
          path.classList.add('stats-pie-slice');
          attachSliceTooltip(path, slice.label, pct, slice.value);
          svg.appendChild(path);
          angle = nextAngle;
        });
      }

      body.appendChild(svg);
      card.append(body, tooltip);
      return card;
    };

    const statusPieItems = Object.entries(stats.byStatus || {});
    const typePieItems = Object.entries(stats.byType || {});

    if (statusPieItems.length || typePieItems.length) {
      const piesRow = document.createElement('div');
      piesRow.className = 'stats-pies-row';
      piesRow.append(
        buildPieChartCard('Por Status', statusPieItems),
        buildPieChartCard('Por Tipo', typePieItems)
      );
      statsPanel.appendChild(piesRow);
    }

    if (genreEntries.length) {
      const genreChart = document.createElement('div');
      genreChart.className = 'activity-chart';

      const chartTitle = document.createElement('div');
      chartTitle.className = 'activity-chart-title';
      chartTitle.textContent = 'Por Gênero';
      genreChart.appendChild(chartTitle);

      const barsWrap = document.createElement('div');
      barsWrap.className = 'genre-bars';
      const maxGenreCount = Math.max(
        1,
        ...genreEntries.map(([, info]) => (typeof info === 'object' ? info.count : Number(info) || 0))
      );

      for (const [genreName, info] of genreEntries) {
        const count = typeof info === 'object' ? info.count : Number(info) || 0;
        const chapters = typeof info === 'object' ? info.chapters : 0;

        const col = document.createElement('div');
        col.className = 'genre-bar-col';
        col.title = `${genreName}: ${count} ${count === 1 ? 'obra' : 'obras'} (${chapters} caps)`;

        const track = document.createElement('div');
        track.className = 'activity-bar-track';

        const bar = document.createElement('div');
        bar.className = `genre-bar${count === 0 ? ' is-zero' : ''}`;
        bar.style.height = count > 0 ? `${Math.max(10, Math.round((count / maxGenreCount) * 100))}%` : '4%';

        const lbl = document.createElement('span');
        lbl.className = 'genre-bar-label';
        lbl.textContent = genreName;

        track.appendChild(bar);
        col.append(track, lbl);
        barsWrap.appendChild(col);
      }

      barsWrap.addEventListener(
        'wheel',
        (e) => {
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            e.preventDefault();
            barsWrap.scrollLeft += e.deltaY;
          }
        },
        { passive: false }
      );

      let isDraggingBars = false;
      let dragStartX = 0;
      let dragStartScrollLeft = 0;
      barsWrap.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        isDraggingBars = true;
        dragStartX = e.clientX;
        dragStartScrollLeft = barsWrap.scrollLeft;
        barsWrap.classList.add('is-dragging');
      });
      barsWrap.addEventListener('mousemove', (e) => {
        if (!isDraggingBars) return;
        e.preventDefault();
        barsWrap.scrollLeft = dragStartScrollLeft - (e.clientX - dragStartX);
      });
      const stopBarsDrag = () => {
        if (!isDraggingBars) return;
        isDraggingBars = false;
        barsWrap.classList.remove('is-dragging');
      };
      barsWrap.addEventListener('mouseup', stopBarsDrag);
      barsWrap.addEventListener('mouseleave', stopBarsDrag);

      genreChart.appendChild(barsWrap);
      statsPanel.appendChild(genreChart);
    }

    if (globalThis.ReadingExtras?.generateSummaryCardDataUrl) {
      const exportWrap = document.createElement('div');
      exportWrap.className = 'stats-card-export';

      const actionsRow = document.createElement('div');
      actionsRow.className = 'stats-png-actions';

      const genBtn = document.createElement('button');
      genBtn.type = 'button';
      genBtn.className = 'btn btn-secondary btn-sm';
      genBtn.innerHTML = `${heroIcon('photo', 14)} Gerar Card PNG`;

      const downloadLink = document.createElement('a');
      downloadLink.className = 'btn btn-primary btn-sm stats-png-download hidden';
      downloadLink.download = 'chaptrack-resumo.png';
      downloadLink.innerHTML = `${heroIcon('download', 14)} Baixar PNG`;

      actionsRow.append(genBtn, downloadLink);

      const previewWrap = document.createElement('div');
      previewWrap.className = 'stats-png-preview-wrap hidden';

      const previewImg = document.createElement('img');
      previewImg.className = 'stats-png-preview';
      previewImg.alt = 'Card resumo da biblioteca em PNG';
      previewWrap.appendChild(previewImg);

      genBtn.addEventListener('click', () => {
        const isLightMode = document.documentElement.getAttribute('data-mode') === 'light';
        const accentColor = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#7c5cff';
        const dataUrl = globalThis.ReadingExtras.generateSummaryCardDataUrl(readings, {
          accentColor,
          theme: isLightMode ? 'light' : 'dark'
        });
        if (!dataUrl) {
          showToast('Não foi possível gerar o card PNG.');
          return;
        }
        previewImg.src = dataUrl;
        downloadLink.href = dataUrl;
        previewWrap.classList.remove('hidden');
        downloadLink.classList.remove('hidden');
      });

      exportWrap.append(actionsRow, previewWrap);
      statsPanel.appendChild(exportWrap);
    }
  };

  if (filterFavoriteBtn) {
    filterFavoriteBtn.addEventListener('click', () => {
      filterFavoritesOnly = !filterFavoritesOnly;
      filterFavoriteBtn.classList.toggle('active', filterFavoritesOnly);
      filterFavoriteBtn.setAttribute('aria-pressed', String(filterFavoritesOnly));
      renderList();
    });
  }

  if (filterTodayBtn) {
    filterTodayBtn.addEventListener('click', () => {
      filterTodayOnly = !filterTodayOnly;
      filterTodayBtn.classList.toggle('active', filterTodayOnly);
      filterTodayBtn.setAttribute('aria-pressed', String(filterTodayOnly));
      renderList();
    });
  }

  if (filterStalledBtn) {
    filterStalledBtn.addEventListener('click', () => {
      filterStalledOnly = !filterStalledOnly;
      filterStalledBtn.classList.toggle('active', filterStalledOnly);
      filterStalledBtn.setAttribute('aria-pressed', String(filterStalledOnly));
      renderList();
    });
  }

  if (toggleStatsBtn) {
    toggleStatsBtn.addEventListener('click', () => {
      statsVisible = !statsVisible;
      toggleStatsBtn.classList.toggle('active', statsVisible);
      toggleStatsBtn.setAttribute('aria-expanded', String(statsVisible));
      if (statsPanel) {
        statsPanel.classList.toggle('hidden', !statsVisible);
      }
      if (statsVisible) {
        renderStatsPanel();
      }
    });
  }

  const closeHistoryModal = () => {
    if (historyModal) historyModal.classList.add('hidden');
  };

  const renderGlobalHistory = (query = '') => {
    if (!historyList) return;
    historyList.innerHTML = '';

    const allEntries = [];
    for (const item of readings) {
      const list = Array.isArray(item.history) ? item.history : [];
      for (const h of list) {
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
      const dateStr = e.readAt
        ? new Date(e.readAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
        : '';
      return normalizeText(`${e.title} cap ${e.chapter} ${e.chapter} ${dateStr}`).includes(q);
    });

    if (!filtered.length) {
      const empty = document.createElement('p');
      empty.className = 'sync-text';
      empty.textContent = allEntries.length
        ? 'Nenhum registro encontrado para essa busca.'
        : 'Nenhum capítulo registrado no histórico ainda.';
      historyList.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    for (const h of filtered.slice(0, 200)) {
      const row = document.createElement('div');
      row.className = 'history-item';

      const main = document.createElement('div');
      main.className = 'history-item-main';

      const chapEl = document.createElement('span');
      chapEl.className = 'history-item-chap';
      chapEl.textContent = `${h.title} — Cap. ${h.chapter}`;

      const dateEl = document.createElement('span');
      dateEl.className = 'history-item-date';
      dateEl.textContent = h.readAt
        ? new Date(h.readAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
        : '';

      main.append(chapEl, dateEl);
      row.appendChild(main);

      const host = (() => {
        try {
          return new URL(h.seriesUrl).hostname.replace(/^www\./i, '').toLowerCase();
        } catch {
          return '';
        }
      })();
      const rule = host ? siteRulesCache[host] : null;
      const targetUrl =
        h.url ||
        (globalThis.SiteRules && h.seriesUrl
          ? globalThis.SiteRules.ensureChapterUrl(h.seriesUrl, h.chapter, rule)
          : h.seriesUrl);

      if (targetUrl) {
        const link = document.createElement('a');
        link.className = 'history-item-link';
        link.href = targetUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.innerHTML = `Abrir ${heroIcon('external', 12)}`;
        row.appendChild(link);
      }

      frag.appendChild(row);
    }
    historyList.appendChild(frag);
  };

  const openGlobalHistoryModal = (initialQuery = '') => {
    if (!historyModal || !historyList) return;
    const query = typeof initialQuery === 'string' ? initialQuery.trim() : '';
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
    if (historySearchInput) historySearchInput.focus();
  };

  if (globalHistoryBtn) {
    globalHistoryBtn.addEventListener('click', () => openGlobalHistoryModal(''));
  }

  if (closeHistoryModalBtn) {
    closeHistoryModalBtn.addEventListener('click', closeHistoryModal);
  }
  if (historyModal) {
    historyModal.addEventListener('click', (e) => {
      if (e.target === historyModal) closeHistoryModal();
    });
  }

  // Batch Capture Open Tabs
  const closeBatchCaptureModal = () => {
    if (batchCaptureModal) batchCaptureModal.classList.add('hidden');
    batchCandidates = [];
  };

  const updateBatchToggleBtn = () => {
    if (!batchToggleAllBtn) return;
    if (!batchCandidates.length) {
      batchToggleAllBtn.classList.add('hidden');
      return;
    }
    batchToggleAllBtn.classList.remove('hidden');
    const allChecked = batchCandidates.every((c) => c.checked);
    batchToggleAllBtn.textContent = allChecked ? 'Desmarcar todos' : 'Selecionar todos';
  };

  const renderBatchCaptureList = () => {
    if (!batchCaptureList || !batchCaptureSummary) return;
    batchCaptureList.innerHTML = '';

    if (!batchCandidates.length) {
      batchCaptureSummary.textContent = 'Nenhuma obra de mangá/HQ detectada nas abas abertas.';
      if (confirmBatchCaptureBtn) confirmBatchCaptureBtn.disabled = true;
      updateBatchToggleBtn();
      return;
    }

    batchCaptureSummary.textContent = `${batchCandidates.length} aba(s) detectada(s). Selecione o que deseja salvar/atualizar:`;
    if (confirmBatchCaptureBtn) confirmBatchCaptureBtn.disabled = false;
    updateBatchToggleBtn();

    const frag = document.createDocumentFragment();
    batchCandidates.forEach((cand, idx) => {
      const row = document.createElement('label');
      row.className = 'batch-item';

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = Boolean(cand.checked);
      cb.addEventListener('change', () => {
        batchCandidates[idx].checked = cb.checked;
        updateBatchToggleBtn();
      });

      const info = document.createElement('div');
      info.className = 'batch-item-info';

      const titleEl = document.createElement('span');
      titleEl.className = 'batch-item-title';
      titleEl.textContent = cand.data.title;
      titleEl.title = cand.data.title;

      const metaEl = document.createElement('span');
      metaEl.className = 'batch-item-meta';
      const chapLabel = cand.data.chapter ? `Cap. ${cand.data.chapter}` : 'Sem capítulo';
      metaEl.textContent = [chapLabel, cand.data.publisher || cand.host].filter(Boolean).join(' • ');

      info.append(titleEl, metaEl);

      const badge = document.createElement('span');
      badge.className = `batch-badge ${cand.badgeClass}`;
      badge.textContent = cand.badgeText;

      row.append(cb, info, badge);
      frag.appendChild(row);
    });
    batchCaptureList.appendChild(frag);
  };

  const openBatchCaptureModal = async () => {
    if (!batchCaptureModal || !batchCaptureBtn) return;
    const batchIco = batchCaptureBtn.querySelector('.menu-ico') || batchCaptureBtn;
    const origHtml = batchIco.innerHTML;
    batchCaptureBtn.disabled = true;
    batchIco.innerHTML = heroIcon('clock', 15);

    try {
      const tabs = await chrome.tabs.query({ currentWindow: true });
      const stored = await chrome.storage.local.get(AUTO_DOMAINS_KEY);
      const autoDomains = Array.isArray(stored[AUTO_DOMAINS_KEY]) ? stored[AUTO_DOMAINS_KEY] : [];

      const knownHosts = new Set(autoDomains.map((d) => String(d).toLowerCase()));
      for (const r of readings) {
        try {
          if (r?.url) {
            knownHosts.add(new URL(r.url).hostname.replace(/^www\./i, '').toLowerCase());
          }
        } catch {
          // ignore invalid URLs
        }
      }

      const readerRegex = /\/(?:chapter|capitulo|cap|chap|ch|manga|manhwa|manhua|webtoon|comic|hq|leitor|read)\b/i;
      const candidateTabs = tabs.filter((tab) => {
        if (!tab?.id || !tab.url || !/^https?:\/\//i.test(tab.url)) return false;
        let host = '';
        try {
          host = new URL(tab.url).hostname.replace(/^www\./i, '').toLowerCase();
        } catch {
          return false;
        }
        return (host && knownHosts.has(host)) || readerRegex.test(tab.url);
      });

      const detected = [];
      const failedTabs = [];
      for (const tab of candidateTabs) {
        try {
          if (globalThis.SiteRules) {
            const rule = await globalThis.SiteRules.getRuleForUrl(tab.url);
            if (rule && rule.regex) {
              await chrome.scripting.executeScript({
                target: { tabId: tab.id },
                func: (r) => {
                  globalThis.__MANGA_SITE_RULE__ = r;
                },
                args: [rule.regex]
              });
            }
          }

          const results = await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            files: ['extractor.js']
          });
          const data = results && results[0] && results[0].result;
          if (!data || !data.title || !String(data.title).trim()) {
            failedTabs.push({
              url: tab.url,
              reason: !data ? 'Falha na extração' : 'Título não identificado'
            });
            continue;
          }

          let host = '';
          try {
            host = new URL(data.url || tab.url).hostname.replace(/^www\./i, '').toLowerCase();
          } catch {
            host = '';
          }

          const existing = findExistingMatch(data);
          const extChap = String(data.chapter || '').trim();
          const savChap = String(existing?.chapter || '').trim();
          const extNum = parseFloat(extChap.replace(',', '.'));
          const savNum = parseFloat(savChap.replace(',', '.'));
          const isNew = !existing;
          const isNewer = Boolean(
            existing && !Number.isNaN(extNum) && (Number.isNaN(savNum) || extNum > savNum)
          );

          let badgeText = 'Já salvo';
          let badgeClass = 'batch-badge-same';
          if (isNew) {
            badgeText = 'Novo';
            badgeClass = 'batch-badge-new';
          } else if (isNewer) {
            badgeText = `Atualizar Cap. ${savChap || '—'} → ${extChap}`;
            badgeClass = 'batch-badge-update';
          } else if (extChap && extChap !== savChap) {
            badgeText = `Atualizar Cap. ${savChap || '—'} → ${extChap}`;
            badgeClass = 'batch-badge-update';
          }

          detected.push({
            tab,
            host,
            data: {
              ...data,
              title: String(data.title).trim(),
              chapter: extChap,
              url: data.url || tab.url
            },
            existingId: existing?.id || '',
            checked: isNew || isNewer,
            badgeText,
            badgeClass
          });
        } catch (tabErr) {
          failedTabs.push({
            url: tab.url,
            reason: tabErr?.message || 'Erro ao injetar script ou extrair dados'
          });
        }
      }

      if (failedTabs.length > 0) {
        const preview = failedTabs
          .slice(0, 3)
          .map((f) => `${f.url} (${f.reason})`)
          .join('; ');
        const extra = failedTabs.length > 3 ? ` e mais ${failedTabs.length - 3}` : '';
        await addSystemNotification({
          type: 'error',
          title: 'Erro ao capturar aba(s)',
          message: `${failedTabs.length} aba(s) falharam na extração/injeção: ${preview}${extra}.`,
          url: failedTabs[0]?.url || ''
        });
      }

      batchCandidates = detected;
      renderBatchCaptureList();
      batchCaptureModal.classList.remove('hidden');
    } catch (err) {
      if (globalThis.AppLogger) {
        globalThis.AppLogger.logError('popup:openBatchCaptureModal', err);
      }
      showToast('Erro ao escanear abas abertas.');
      await addSystemNotification({
        type: 'error',
        title: 'Erro ao capturar aba(s)',
        message: err?.message || 'Não foi possível escanear as abas abertas.'
      });
    } finally {
      batchCaptureBtn.disabled = false;
      batchIco.innerHTML = origHtml;
    }
  };

  const confirmBatchCapture = async () => {
    const selected = batchCandidates.filter((c) => c.checked);
    if (!selected.length) {
      showToast('Selecione ao menos uma obra.');
      return;
    }

    const now = Date.now();
    const savedItems = [];
    const newlyCreatedIds = [];
    let anyRuleLearned = false;
    let addedCount = 0;
    let updatedCount = 0;

    for (const cand of selected) {
      const { data, existingId } = cand;
      const rawUrl = data.url || cand.tab.url;
      let seriesUrl = rawUrl;

      if (data.searchTemplate && globalThis.SearchEngines?.registerDiscoveredTemplate) {
        globalThis.SearchEngines.registerDiscoveredTemplate({
          url: rawUrl,
          name: data.siteName || data.publisher || '',
          template: data.searchTemplate
        })
          .then((res) => {
            if (res?.created && res.engine && window.SupabaseSync?.upsertSearchEngine) {
              syncCloudAction(
                () => window.SupabaseSync.upsertSearchEngine(res.engine),
                'popup:engineAutoSync',
                'engines'
              );
            }
            return renderEngines();
          })
          .catch(() => {});
      }

      if (globalThis.SiteRules) {
        if (data.chapter && rawUrl) {
          const learned = await globalThis.SiteRules.learnFromUrl(rawUrl, data.chapter);
          if (learned) anyRuleLearned = true;
        }
        seriesUrl = globalThis.SiteRules.getSeriesUrl(rawUrl);
      }

      const existingIdx = existingId ? readings.findIndex((r) => r.id === existingId) : -1;
      if (existingIdx >= 0) {
        const existing = readings[existingIdx];
        const nextChap = data.chapter || existing.chapter || '';
        const nextHistory = globalThis.ReadingExtras?.recordHistory
          ? globalThis.ReadingExtras.recordHistory(existing.history, nextChap, seriesUrl || existing.url)
          : Array.isArray(existing.history)
          ? existing.history
          : [];

        const updated = {
          ...existing,
          chapter: nextChap,
          url: seriesUrl || existing.url,
          publisher: existing.publisher || data.publisher || '',
          author: existing.author || data.author || '',
          genres: existing.genres || data.genres || '',
          coverUrl: existing.coverUrl || data.coverUrl || '',
          altTitles: mergeAltTitles(
            existing.altTitles,
            existing.title ? [{ title: existing.title, source: 'site' }] : [],
            data.title ? [{ title: data.title, source: 'site' }] : []
          ),
          relations: mergeRelations(existing.relations, data.relations),
          history: nextHistory,
          updatedAt: now
        };

        if (updated.latestChapter) {
          const nextNum = parseFloat(String(nextChap).replace(',', '.'));
          const latNum = parseFloat(String(updated.latestChapter).replace(',', '.'));
          if (!Number.isNaN(nextNum) && !Number.isNaN(latNum) && nextNum > latNum) {
            updated.latestChapter = nextChap;
            updated.latestChapterUrl = data.url || updated.latestChapterUrl || '';
          } else if (data.latestChapter) {
            const dataLatNum = parseFloat(String(data.latestChapter).replace(',', '.'));
            if (!Number.isNaN(dataLatNum) && (Number.isNaN(latNum) || dataLatNum > latNum)) {
              updated.latestChapter = data.latestChapter;
              updated.latestChapterUrl = data.latestChapterUrl || updated.latestChapterUrl || '';
            }
          }
        } else if (data.latestChapter) {
          updated.latestChapter = data.latestChapter;
          updated.latestChapterUrl = data.latestChapterUrl || '';
        }

        readings[existingIdx] = updated;
        savedItems.push(updated);
        updatedCount++;
      } else {
        const nextHistory = globalThis.ReadingExtras?.recordHistory
          ? globalThis.ReadingExtras.recordHistory([], data.chapter, seriesUrl)
          : [];
        const newItem = {
          id: generateId(),
          title: data.title,
          chapter: data.chapter || '',
          ...(data.latestChapter
            ? {
                latestChapter: data.latestChapter,
                latestChapterUrl: data.latestChapterUrl || ''
              }
            : {}),
          type: data.type || 'Mangá',
          url: seriesUrl,
          publisher: data.publisher || '',
          status: 'Lendo',
          siteStatus: data.siteStatus || '',
          author: data.author || '',
          genres: data.genres || '',
          tags: '',
          coverUrl: data.coverUrl || '',
          notes: '',
          releaseDay: '',
          altUrls: [],
          altTitles: data.title ? normalizeAltTitles([{ title: data.title, source: 'site' }]) : [],
          relations: normalizeRelations(data.relations),
          relatedIds: [],
          rating: 0,
          isFavorite: false,
          history: nextHistory,
          createdAt: now,
          updatedAt: now
        };
        readings.unshift(newItem);
        savedItems.push(newItem);
        newlyCreatedIds.push(newItem.id);
        addedCount++;
      }
    }

    if (anyRuleLearned && globalThis.SiteRules) {
      siteRulesCache = await globalThis.SiteRules.getAllRules();
      await pushRulesIfEnabled();
    }

    await saveReadings();
    renderList();
    syncCloudAction(
      async () => {
        for (const it of savedItems) {
          await window.SupabaseSync.upsertReading(it);
        }
      },
      'popup:batchCaptureSync',
      'readings',
      savedItems.map((it) => ({ type: 'upsert', id: it.id, item: it }))
    );

    closeBatchCaptureModal();
    for (const newId of newlyCreatedIds) {
      chrome.runtime.sendMessage({ type: 'ENRICH_READING', id: newId }).catch(() => {});
    }
    showToast(`Lote concluído: ${addedCount} nova(s), ${updatedCount} atualizada(s).`);
    await addSystemNotification({
      type: 'capture',
      title: 'Captura de abas concluída',
      message: `${addedCount} nova(s) leitura(s) salva(s) e ${updatedCount} leitura(s) atualizada(s).`
    });
  };

  if (batchToggleAllBtn) {
    batchToggleAllBtn.addEventListener('click', () => {
      if (!batchCandidates.length) return;
      const allChecked = batchCandidates.every((c) => c.checked);
      batchCandidates.forEach((c) => {
        c.checked = !allChecked;
      });
      renderBatchCaptureList();
    });
  }

  if (batchCaptureBtn) {
    batchCaptureBtn.addEventListener('click', openBatchCaptureModal);
  }
  if (closeBatchCaptureModalBtn) {
    closeBatchCaptureModalBtn.addEventListener('click', closeBatchCaptureModal);
  }
  if (cancelBatchCaptureBtn) {
    cancelBatchCaptureBtn.addEventListener('click', closeBatchCaptureModal);
  }
  if (confirmBatchCaptureBtn) {
    confirmBatchCaptureBtn.addEventListener('click', confirmBatchCapture);
  }
  if (batchCaptureModal) {
    batchCaptureModal.addEventListener('click', (e) => {
      if (e.target === batchCaptureModal) closeBatchCaptureModal();
    });
  }

  // Weekly Release Schedule Modal
  const closeScheduleModal = () => {
    if (scheduleModal) scheduleModal.classList.add('hidden');
  };

  const renderScheduleModal = () => {
    if (!scheduleList) return;
    scheduleList.innerHTML = '';

    const days = Array.isArray(globalThis.ReadingExtras?.RELEASE_DAYS)
      ? globalThis.ReadingExtras.RELEASE_DAYS
      : [
          { value: '0', label: 'Domingo' },
          { value: '1', label: 'Segunda-feira' },
          { value: '2', label: 'Terça-feira' },
          { value: '3', label: 'Quarta-feira' },
          { value: '4', label: 'Quinta-feira' },
          { value: '5', label: 'Sexta-feira' },
          { value: '6', label: 'Sábado' }
        ];

    const grouped = new Map(days.map((d) => [String(d.value), []]));
    const periodicGroups = new Map([
      ['bimonthly', []],
      ['monthly', []],
      ['biweekly', []],
      ['hiatus', []]
    ]);
    for (const item of readings) {
      const itemDays = Array.isArray(item.releaseDays) && item.releaseDays.length
        ? item.releaseDays.map((d) => String(d).trim())
        : item.releaseDay !== undefined && item.releaseDay !== null && String(item.releaseDay).trim() !== ''
        ? [String(item.releaseDay).trim()]
        : [];
      let placed = false;
      for (const dayKey of itemDays) {
        if (grouped.has(dayKey)) {
          grouped.get(dayKey).push(item);
          placed = true;
        }
      }
      if (!placed && item.releasePeriodicity && periodicGroups.has(item.releasePeriodicity)) {
        periodicGroups.get(item.releasePeriodicity).push(item);
      }
    }

    const totalScheduled =
      Array.from(grouped.values()).reduce((sum, list) => sum + list.length, 0) +
      Array.from(periodicGroups.values()).reduce((sum, list) => sum + list.length, 0);
    if (!totalScheduled) {
      const empty = document.createElement('p');
      empty.className = 'sync-text';
      empty.textContent = 'Nenhuma obra com dia de lançamento definido ainda.';
      scheduleList.appendChild(empty);
      return;
    }

    const todayStr = String(new Date().getDay());
    const frag = document.createDocumentFragment();

    for (const day of days) {
      const dayItems = (grouped.get(String(day.value)) || []).sort((a, b) =>
        (a.title || '').localeCompare(b.title || '', 'pt-BR')
      );
      const isToday = String(day.value) === todayStr;
      if (!dayItems.length && !isToday) continue;

      const dayBox = document.createElement('div');
      dayBox.className = `schedule-day${isToday ? ' is-today' : ''}`;

      const header = document.createElement('div');
      header.className = 'schedule-day-header';
      const titleSpan = document.createElement('span');
      titleSpan.textContent = `${day.label} (${dayItems.length})`;
      header.appendChild(titleSpan);
      if (isToday) {
        const todayBadge = document.createElement('span');
        todayBadge.className = 'schedule-today-badge';
        todayBadge.textContent = 'Hoje';
        header.appendChild(todayBadge);
      }
      dayBox.appendChild(header);

      if (!dayItems.length) {
        const emptyDay = document.createElement('span');
        emptyDay.className = 'sync-text';
        emptyDay.textContent = 'Nenhuma obra agendada para hoje.';
        dayBox.appendChild(emptyDay);
      } else {
        const itemsWrap = document.createElement('div');
        itemsWrap.className = 'schedule-items';
        for (const item of dayItems) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'schedule-item';

          const itemTitle = document.createElement('span');
          itemTitle.className = 'schedule-item-title';
          itemTitle.textContent = item.title || 'Sem título';

          const meta = document.createElement('span');
          meta.className = 'schedule-item-meta';
          const chapText = item.chapter ? `Cap. ${item.chapter}` : 'Cap. —';
          const schedExtra = formatReleaseScheduleSafe(item);
          meta.textContent = [chapText, item.status || 'Lendo', schedExtra].filter(Boolean).join(' • ');

          if (item.latestChapter) {
            const newBadge = document.createElement('span');
            newBadge.className = 'schedule-new-badge';
            newBadge.innerHTML = heroIcon('sparkles', 11);
            newBadge.appendChild(document.createTextNode(` Cap. ${item.latestChapter}`));
            meta.appendChild(newBadge);
          }

          btn.append(itemTitle, meta);
          btn.addEventListener('click', () => {
            closeScheduleModal();
            populateForm(item);
            setBanner('update', 'Editando registro salvo.');
            switchTab('save');
          });
          itemsWrap.appendChild(btn);
        }
        dayBox.appendChild(itemsWrap);
      }

      frag.appendChild(dayBox);
    }

    const PERIODIC_SECTIONS = [
      { key: 'biweekly', label: 'Quinzenal' },
      { key: 'monthly', label: 'Mensal' },
      { key: 'bimonthly', label: 'Bimestral' },
      { key: 'hiatus', label: 'Hiato' }
    ];
    for (const sec of PERIODIC_SECTIONS) {
      const secItems = (periodicGroups.get(sec.key) || []).sort((a, b) =>
        (a.title || '').localeCompare(b.title || '', 'pt-BR')
      );
      if (!secItems.length) continue;

      const secBox = document.createElement('div');
      secBox.className = 'schedule-day';

      const header = document.createElement('div');
      header.className = 'schedule-day-header';
      const titleSpan = document.createElement('span');
      titleSpan.textContent = `${sec.label} (${secItems.length})`;
      header.appendChild(titleSpan);
      secBox.appendChild(header);

      const itemsWrap = document.createElement('div');
      itemsWrap.className = 'schedule-items';
      for (const item of secItems) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'schedule-item';

        const itemTitle = document.createElement('span');
        itemTitle.className = 'schedule-item-title';
        itemTitle.textContent = item.title || 'Sem título';

        const meta = document.createElement('span');
        meta.className = 'schedule-item-meta';
        const chapText = item.chapter ? `Cap. ${item.chapter}` : 'Cap. —';
        const schedExtra = formatReleaseScheduleSafe(item);
        meta.textContent = [chapText, item.status || 'Lendo', schedExtra].filter(Boolean).join(' • ');

        if (item.latestChapter) {
          const newBadge = document.createElement('span');
          newBadge.className = 'schedule-new-badge';
          newBadge.innerHTML = heroIcon('sparkles', 11);
          newBadge.appendChild(document.createTextNode(` Cap. ${item.latestChapter}`));
          meta.appendChild(newBadge);
        }

        btn.append(itemTitle, meta);
        btn.addEventListener('click', () => {
          closeScheduleModal();
          populateForm(item);
          setBanner('update', 'Editando registro salvo.');
          switchTab('save');
        });
        itemsWrap.appendChild(btn);
      }
      secBox.appendChild(itemsWrap);
      frag.appendChild(secBox);
    }

    scheduleList.appendChild(frag);
  };

  const openScheduleModal = () => {
    if (!scheduleModal) return;
    renderScheduleModal();
    scheduleModal.classList.remove('hidden');
  };

  if (openScheduleBtn) {
    openScheduleBtn.addEventListener('click', openScheduleModal);
  }
  if (closeScheduleModalBtn) {
    closeScheduleModalBtn.addEventListener('click', closeScheduleModal);
  }
  if (scheduleModal) {
    scheduleModal.addEventListener('click', (e) => {
      if (e.target === scheduleModal) closeScheduleModal();
    });
  }

  // Notifications Bell & Modal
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
    if (markAllNotifsReadBtn) {
      markAllNotifsReadBtn.disabled = unreadCount === 0;
    }
    if (clearAllNotifsBtn) {
      clearAllNotifsBtn.disabled = notifications.length === 0;
    }
  };

  const loadNotifications = async () => {
    try {
      const data = await chrome.storage.local.get(NOTIFICATIONS_KEY);
      notifications = Array.isArray(data[NOTIFICATIONS_KEY]) ? data[NOTIFICATIONS_KEY] : [];
    } catch {
      notifications = [];
    }
    updateNotificationsBadge();
  };

  const saveNotifications = async () => {
    await chrome.storage.local.set({ [NOTIFICATIONS_KEY]: notifications });
  };

  const syncNotificationUpsert = async (notif) => {
    if (!window.SupabaseSync?.upsertNotification) return;
    await syncCloudAction(
      () => window.SupabaseSync.upsertNotification(notif),
      'popup:upsertNotification',
      'notifications'
    );
  };

  const addSystemNotification = async ({ type = 'info', title, message = '', url = '' } = {}) => {
    const now = Date.now();
    const notif = {
      id: generateId(),
      type,
      title: title || 'Notificação',
      message: message || '',
      url: url || '',
      isRead: false,
      createdAt: now,
      updatedAt: now
    };
    notifications = [notif, ...notifications];
    await saveNotifications();
    updateNotificationsBadge();
    if (notificationsModal && !notificationsModal.classList.contains('hidden')) {
      renderNotifications();
    }
    await syncNotificationUpsert(notif);
    return notif;
  };

  const syncNotificationDelete = async (id) => {
    await recordCloudTombstone('notifications', id);
    if (!window.SupabaseSync?.deleteNotification) return;
    await syncCloudAction(
      () => window.SupabaseSync.deleteNotification(id),
      'popup:deleteNotification',
      'notifications'
    );
  };

  const updateSelectNotifsBtnUI = () => {
    if (!selectNotifsBtn) return;
    selectNotifsBtn.textContent = notifSelectMode ? 'Cancelar' : 'Selecionar';
    selectNotifsBtn.classList.toggle('active', notifSelectMode);
    selectNotifsBtn.setAttribute('aria-pressed', String(notifSelectMode));
  };

  const closeNotificationsModal = () => {
    notifSelectMode = false;
    selectedNotifIds.clear();
    updateSelectNotifsBtnUI();
    if (notificationsModal) notificationsModal.classList.add('hidden');
  };

  const renderNotifications = () => {
    if (!notificationsList) return;
    notificationsList.innerHTML = '';

    const activeIds = new Set(notifications.map((n) => n.id));
    for (const sid of Array.from(selectedNotifIds)) {
      if (!activeIds.has(sid)) selectedNotifIds.delete(sid);
    }

    const sorted = [...notifications].sort(
      (a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0)
    );

    if (sorted.length === 0) {
      if (notificationsEmpty) notificationsEmpty.classList.remove('hidden');
      return;
    }
    if (notificationsEmpty) notificationsEmpty.classList.add('hidden');

    const frag = document.createDocumentFragment();

    const resolveNotifKind = (n) => {
      const t = String(n?.type || '').toLowerCase();
      if (t === 'error') return { kind: 'error', label: 'Erro', icon: 'alert' };
      if (t === 'chapter' || t === 'new_chapter') return { kind: 'chapter', label: 'Novo Cap.', icon: 'sparkles' };
      return { kind: 'warn', label: 'Aviso', icon: 'info' };
    };

    for (const notif of sorted) {
      const { kind, label, icon } = resolveNotifKind(notif);
      const card = document.createElement('div');
      card.className = `notif-card notif-kind-${kind}`;
      if (!notif.isRead) card.classList.add('unread');
      if (notif.url || notifSelectMode) card.classList.add('clickable');

      const topBar = document.createElement('div');
      topBar.className = 'notif-card-top';

      const topLeft = document.createElement('div');
      topLeft.className = 'notif-card-top-left';

      if (notifSelectMode) {
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.className = 'notif-select-cb';
        cb.checked = selectedNotifIds.has(notif.id);
        cb.setAttribute('aria-label', `Selecionar ${notif.title || 'notificação'}`);
        cb.addEventListener('click', (e) => e.stopPropagation());
        cb.addEventListener('change', () => {
          if (cb.checked) selectedNotifIds.add(notif.id);
          else selectedNotifIds.delete(notif.id);
        });
        topLeft.appendChild(cb);
      }

      const badgeEl = document.createElement('span');
      badgeEl.className = `notif-type-badge kind-${kind}`;
      badgeEl.innerHTML = `${heroIcon(icon, 11)}<span>${label}</span>`;
      topLeft.appendChild(badgeEl);

      const actions = document.createElement('div');
      actions.className = 'notif-card-actions';

      const toggleReadBtn = document.createElement('button');
      toggleReadBtn.type = 'button';
      toggleReadBtn.className = 'mini-btn';
      toggleReadBtn.textContent = notif.isRead ? 'Marcar não lida' : 'Marcar como lida';
      toggleReadBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const idx = notifications.findIndex((n) => n.id === notif.id);
        if (idx < 0) return;
        const updated = {
          ...notifications[idx],
          isRead: !notifications[idx].isRead,
          updatedAt: Date.now()
        };
        notifications[idx] = updated;
        await saveNotifications();
        updateNotificationsBadge();
        renderNotifications();
        syncNotificationUpsert(updated);
      });

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'mini-btn mini-btn-danger';
      deleteBtn.title = 'Excluir notificação';
      deleteBtn.innerHTML = heroIcon('close', 13);
      deleteBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        notifications = notifications.filter((n) => n.id !== notif.id);
        selectedNotifIds.delete(notif.id);
        await saveNotifications();
        updateNotificationsBadge();
        renderNotifications();
        syncNotificationDelete(notif.id);
      });

      actions.appendChild(toggleReadBtn);
      actions.appendChild(deleteBtn);
      topBar.append(topLeft, actions);

      const main = document.createElement('div');
      main.className = 'notif-card-main';

      const titleEl = document.createElement('div');
      titleEl.className = 'notif-card-title';
      titleEl.textContent = notif.title || 'Notificação';
      main.appendChild(titleEl);

      if (notif.message) {
        const msgEl = document.createElement('div');
        msgEl.className = 'notif-card-msg';
        msgEl.textContent = notif.message;
        main.appendChild(msgEl);
      }

      const metaEl = document.createElement('div');
      metaEl.className = 'notif-card-meta';
      const dateStr = notif.createdAt
        ? new Date(notif.createdAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
        : '';
      metaEl.textContent = notif.url ? `${dateStr ? `${dateStr} • ` : ''}Clique para abrir` : dateStr;
      main.appendChild(metaEl);

      if (notifSelectMode) {
        card.addEventListener('click', () => {
          if (selectedNotifIds.has(notif.id)) selectedNotifIds.delete(notif.id);
          else selectedNotifIds.add(notif.id);
          renderNotifications();
        });
      } else if (notif.url) {
        card.addEventListener('click', async () => {
          chrome.tabs.create({ url: notif.url });
          if (!notif.isRead) {
            const idx = notifications.findIndex((n) => n.id === notif.id);
            if (idx >= 0) {
              const updated = {
                ...notifications[idx],
                isRead: true,
                updatedAt: Date.now()
              };
              notifications[idx] = updated;
              await saveNotifications();
              updateNotificationsBadge();
              renderNotifications();
              syncNotificationUpsert(updated);
            }
          }
        });
      }

      card.append(topBar, main);
      frag.appendChild(card);
    }

    notificationsList.appendChild(frag);
  };

  if (selectNotifsBtn) {
    selectNotifsBtn.addEventListener('click', () => {
      notifSelectMode = !notifSelectMode;
      if (!notifSelectMode) selectedNotifIds.clear();
      updateSelectNotifsBtnUI();
      renderNotifications();
    });
  }

  const openNotificationsModal = () => {
    if (!notificationsModal) return;
    renderNotifications();
    notificationsModal.classList.remove('hidden');
  };

  if (notificationsBtn) {
    notificationsBtn.addEventListener('click', openNotificationsModal);
  }
  if (closeNotificationsBtn) {
    closeNotificationsBtn.addEventListener('click', closeNotificationsModal);
  }
  if (notificationsModal) {
    notificationsModal.addEventListener('click', (e) => {
      if (e.target === notificationsModal) closeNotificationsModal();
    });
  }

  // Cover Recovery Modal
  let coverApiSearchSeq = 0;
  let coverRecoveryPreviewSeq = 0;

  const updateCoverRecoveryPreview = (rawUrl) => {
    if (!coverRecoveryPreviewImg || !coverRecoveryPreviewPlaceholder) return;
    const seq = ++coverRecoveryPreviewSeq;
    const clean = String(rawUrl || '').trim();
    if (!clean || !/^https?:\/\//i.test(clean)) {
      coverRecoveryPreviewImg.src = '';
      coverRecoveryPreviewImg.classList.add('hidden');
      coverRecoveryPreviewPlaceholder.classList.remove('hidden');
      return;
    }
    let triedWarmFallback = false;
    coverRecoveryPreviewImg.referrerPolicy = 'no-referrer';
    coverRecoveryPreviewImg.onload = () => {
      if (seq !== coverRecoveryPreviewSeq) return;
      coverRecoveryPreviewImg.classList.remove('hidden');
      coverRecoveryPreviewPlaceholder.classList.add('hidden');
    };
    coverRecoveryPreviewImg.onerror = async () => {
      if (seq !== coverRecoveryPreviewSeq) return;
      if (!triedWarmFallback) {
        triedWarmFallback = true;
        const fallbackUrl = await warmExtCoverCache(clean, false);
        if (seq !== coverRecoveryPreviewSeq) return;
        if (fallbackUrl) {
          coverRecoveryPreviewImg.src = fallbackUrl;
          return;
        }
      }
      coverRecoveryPreviewImg.classList.add('hidden');
      coverRecoveryPreviewPlaceholder.classList.remove('hidden');
    };
    resolveCachedExtCover(clean, false).then((resolved) => {
      if (seq !== coverRecoveryPreviewSeq) return;
      if (resolved && resolved.startsWith('blob:')) triedWarmFallback = true;
      coverRecoveryPreviewImg.src = resolved;
      coverRecoveryPreviewImg.classList.remove('hidden');
      coverRecoveryPreviewPlaceholder.classList.add('hidden');
    });
  };

  const runCoverApiSearch = async (title) => {
    const cleanTitle = String(title || '').trim();
    if (!cleanTitle || !globalThis.ReadingExtras?.fetchCoversByTitle) return;
    const seq = ++coverApiSearchSeq;
    if (coverRecoveryApiBtn) coverRecoveryApiBtn.disabled = true;
    if (coverRecoveryApiStatus) {
      coverRecoveryApiStatus.textContent = 'Buscando capas nas APIs...';
      coverRecoveryApiStatus.classList.remove('hidden');
    }
    if (coverRecoveryApiGrid) {
      coverRecoveryApiGrid.innerHTML = '';
      coverRecoveryApiGrid.classList.add('hidden');
    }
    try {
      const covers = await globalThis.ReadingExtras.fetchCoversByTitle(cleanTitle);
      if (seq !== coverApiSearchSeq) return;
      if (!covers.length) {
        if (coverRecoveryApiStatus) {
          coverRecoveryApiStatus.textContent = 'Nenhuma capa encontrada nas APIs para este título.';
        }
        return;
      }
      if (coverRecoveryApiStatus) {
        coverRecoveryApiStatus.textContent = `${covers.length} capa(s) encontrada(s) — clique para selecionar:`;
      }
      if (coverRecoveryApiGrid) {
        coverRecoveryApiGrid.innerHTML = '';
        for (const c of covers) {
          const optBtn = document.createElement('button');
          optBtn.type = 'button';
          optBtn.className = 'cover-api-option';
          optBtn.title = `${c.source}: ${c.title || cleanTitle}`;
          const imgEl = document.createElement('img');
          imgEl.src = c.coverUrl;
          imgEl.alt = c.source;
          imgEl.referrerPolicy = 'no-referrer';
          const badge = document.createElement('span');
          badge.className = 'cover-api-source';
          badge.textContent = c.source;
          optBtn.appendChild(imgEl);
          optBtn.appendChild(badge);
          optBtn.addEventListener('click', () => {
            coverRecoveryApiGrid
              .querySelectorAll('.cover-api-option.selected')
              .forEach((el) => el.classList.remove('selected'));
            optBtn.classList.add('selected');
            if (coverRecoveryUrlInput) coverRecoveryUrlInput.value = c.coverUrl;
            updateCoverRecoveryPreview(c.coverUrl);
          });
          coverRecoveryApiGrid.appendChild(optBtn);
        }
        coverRecoveryApiGrid.classList.remove('hidden');
      }
    } catch {
      if (coverRecoveryApiStatus) {
        coverRecoveryApiStatus.textContent = 'Erro ao consultar as APIs de capas.';
      }
    } finally {
      if (coverRecoveryApiBtn) coverRecoveryApiBtn.disabled = false;
    }
  };

  const openCoverRecoveryModal = (item, options = {}) => {
    if (!coverRecoveryModal || !item) return;
    activeCoverRecoveryFormMode = Boolean(options.formMode);
    activeCoverRecoveryId = activeCoverRecoveryFormMode ? null : item.id;
    if (coverRecoveryModalTitle) {
      coverRecoveryModalTitle.textContent = activeCoverRecoveryFormMode
        ? 'Editar Capa da Obra'
        : 'Recuperar Capa';
    }
    if (coverRecoveryTitle) coverRecoveryTitle.textContent = item.title || 'Obra sem título';
    if (coverRecoveryUrlInput) coverRecoveryUrlInput.value = item.coverUrl || '';
    updateCoverRecoveryPreview(item.coverUrl || '');
    if (coverRecoveryRetryBtn) {
      coverRecoveryRetryBtn.classList.toggle('hidden', activeCoverRecoveryFormMode);
    }
    if (coverRecoveryApiGrid) {
      coverRecoveryApiGrid.innerHTML = '';
      coverRecoveryApiGrid.classList.add('hidden');
    }
    if (coverRecoveryApiStatus) {
      coverRecoveryApiStatus.textContent = '';
      coverRecoveryApiStatus.classList.add('hidden');
    }
    coverRecoveryModal.classList.remove('hidden');
  };

  const closeCoverRecoveryModal = () => {
    coverApiSearchSeq++;
    coverRecoveryPreviewSeq++;
    if (coverRecoveryModal) coverRecoveryModal.classList.add('hidden');
    activeCoverRecoveryId = null;
    activeCoverRecoveryFormMode = false;
  };

  if (coverRecoveryUrlInput) {
    coverRecoveryUrlInput.addEventListener('input', () => {
      updateCoverRecoveryPreview(coverRecoveryUrlInput.value.trim());
    });
  }

  if (coverRecoveryApiBtn) {
    coverRecoveryApiBtn.addEventListener('click', () => {
      const modalTitle = coverRecoveryTitle ? coverRecoveryTitle.textContent.trim() : '';
      const fallbackTitle = activeCoverRecoveryFormMode && titleInput ? titleInput.value.trim() : '';
      const title = modalTitle && modalTitle !== 'Obra sem título' ? modalTitle : fallbackTitle;
      if (title) {
        if (coverRecoveryTitle && title !== modalTitle) coverRecoveryTitle.textContent = title;
        runCoverApiSearch(title);
      } else {
        showToast('Título da obra não informado.');
      }
    });
  }

  if (closeCoverRecoveryModalBtn) {
    closeCoverRecoveryModalBtn.addEventListener('click', closeCoverRecoveryModal);
  }
  if (coverRecoveryModal) {
    coverRecoveryModal.addEventListener('click', (e) => {
      if (e.target === coverRecoveryModal) closeCoverRecoveryModal();
    });
  }
  if (coverRecoveryRetryBtn) {
    coverRecoveryRetryBtn.addEventListener('click', async () => {
      const item = readings.find((r) => r.id === activeCoverRecoveryId);
      if (!item) {
        closeCoverRecoveryModal();
        return;
      }
      if (item.coverUrl) {
        await invalidateExtCoverCache(item.coverUrl);
      }
      coverRetryNonces.set(item.id, (coverRetryNonces.get(item.id) || 0) + 1);
      closeCoverRecoveryModal();
      renderList();
      showToast('Recarregando imagem da capa...');
    });
  }
  if (coverRecoverySaveBtn) {
    coverRecoverySaveBtn.addEventListener('click', async () => {
      const newUrl = coverRecoveryUrlInput ? coverRecoveryUrlInput.value.trim() : '';
      if (activeCoverRecoveryFormMode) {
        if (newUrl && !/^https?:\/\//i.test(newUrl)) {
          showToast('Informe uma URL de imagem válida (http/https).');
          return;
        }
        if (coverUrlInput) {
          coverUrlInput.value = newUrl;
          updateCoverPreview(newUrl);
        }
        closeCoverRecoveryModal();
        showToast(newUrl ? 'Capa selecionada no formulário!' : 'Capa removida do formulário.');
        return;
      }
      if (!newUrl || !/^https?:\/\//i.test(newUrl)) {
        showToast('Informe uma URL de imagem válida (http/https).');
        return;
      }
      const item = readings.find((r) => r.id === activeCoverRecoveryId);
      if (!item) {
        closeCoverRecoveryModal();
        return;
      }
      if (item.coverUrl) {
        await invalidateExtCoverCache(item.coverUrl);
      }
      await invalidateExtCoverCache(newUrl);
      item.coverUrl = newUrl;
      item.updatedAt = Date.now();
      coverRetryNonces.delete(item.id);
      await saveReadings();
      syncCloudAction(
        () => window.SupabaseSync.upsertReading(item),
        'popup:coverRecovery',
        'readings',
        { type: 'upsert', id: item.id, item }
      );
      if (entryIdInput && entryIdInput.value === item.id && coverUrlInput) {
        coverUrlInput.value = newUrl;
        updateCoverPreview(newUrl);
      }
      closeCoverRecoveryModal();
      renderList();
      showToast('Nova capa salva!');
    });
  }
  if (markAllNotifsReadBtn) {
    markAllNotifsReadBtn.addEventListener('click', async () => {
      const hasSelected = selectedNotifIds.size > 0;
      const now = Date.now();
      const changed = [];
      notifications = notifications.map((n) => {
        if (!n.isRead && (!hasSelected || selectedNotifIds.has(n.id))) {
          const updated = { ...n, isRead: true, updatedAt: now };
          changed.push(updated);
          return updated;
        }
        return n;
      });
      if (changed.length === 0) return;
      await saveNotifications();
      updateNotificationsBadge();
      renderNotifications();
      for (const item of changed) {
        await syncNotificationUpsert(item);
      }
    });
  }
  if (clearAllNotifsBtn) {
    clearAllNotifsBtn.addEventListener('click', async () => {
      const hasSelected = selectedNotifIds.size > 0;
      const targetList = hasSelected
        ? notifications.filter((n) => selectedNotifIds.has(n.id))
        : notifications;
      if (targetList.length === 0) return;
      const delIds = targetList.map((n) => n.id).filter(Boolean);
      notifications = hasSelected
        ? notifications.filter((n) => !selectedNotifIds.has(n.id))
        : [];
      selectedNotifIds.clear();
      await saveNotifications();
      updateNotificationsBadge();
      renderNotifications();
      for (const id of delIds) {
        await syncNotificationDelete(id);
      }
    });
  }

  // Search Engines Tab & Modal Logic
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
  if (engineModal) {
    engineModal.addEventListener('click', (e) => {
      if (e.target === engineModal) closeEngineModal();
    });
  }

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
      cb.title = 'Incluir nos resultados da busca';
      cb.addEventListener('change', async () => {
        await globalThis.SearchEngines.toggleEngine(eng.id, cb.checked);
        syncCloudAction(
          () => window.SupabaseSync.upsertSearchEngine({ ...eng, enabled: cb.checked, updatedAt: Date.now() }),
          'popup:engineToggleSync',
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
      urlEl.title = eng.template;
      info.appendChild(nameEl);
      info.appendChild(urlEl);
      card.appendChild(info);

      const actions = document.createElement('div');
      actions.className = 'engine-actions';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'small-icon-btn';
      editBtn.title = 'Editar site de busca';
      setAppIconContent(editBtn, 'edit', 'pencil', 14);
      editBtn.addEventListener('click', () => openEngineModal(eng));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'small-icon-btn delete';
      delBtn.title = 'Remover site de busca';
      setAppIconContent(delBtn, 'delete', 'trash', 14);
      delBtn.addEventListener('click', async () => {
        await globalThis.SearchEngines.removeEngine(eng.id);
        syncCloudAction(() => window.SupabaseSync.deleteSearchEngine(eng.id), 'popup:engineDeleteSync', 'engines');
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

  const drawSearchCards = (items, cleanTerm, notFoundNames = []) => {
    searchResultsList.innerHTML = '';
    lastGeneratedUrls = [];

    if (!items.length) {
      searchResultsHeader.classList.add('hidden');
      notFoundSummary.classList.remove('hidden');
      notFoundSummary.textContent = notFoundNames.length
        ? `Sem resultados em: ${notFoundNames.join(', ')}.`
        : 'Nenhum resultado encontrado.';
      return;
    }

    searchResultsHeader.classList.remove('hidden');
    searchResultsCount.textContent = `${items.length} site(s) para "${cleanTerm}"`;

    const frag = document.createDocumentFragment();
    for (const item of items) {
      lastGeneratedUrls.push(item.targetUrl);

      const card = document.createElement('article');
      card.className = 'g-card';

      const siteLine = document.createElement('div');
      siteLine.className = 'g-card-site';
      const siteName = document.createElement('span');
      siteName.textContent = item.eng.name || item.eng.host;
      const dot = document.createElement('span');
      dot.textContent = '•';
      const hostEl = document.createElement('span');
      hostEl.className = 'g-card-host';
      hostEl.textContent = item.eng.host || '';
      siteLine.appendChild(siteName);
      siteLine.appendChild(dot);
      siteLine.appendChild(hostEl);

      const statusBadge = document.createElement('span');
      statusBadge.className = 'g-badge';
      if (item.status === 'checking') {
        statusBadge.innerHTML = `${heroIcon('clock', 12)} Verificando...`;
      } else if (item.status === 'found') {
        statusBadge.classList.add('g-badge-found');
        statusBadge.innerHTML = `${heroIcon('check', 12)} ${item.count ? `Encontrado (${item.count})` : 'Encontrado'}`;
      } else {
        statusBadge.classList.add('g-badge-unknown');
        statusBadge.textContent = item.reason ? `? ${item.reason}` : '? Verificar no site';
      }
      siteLine.appendChild(statusBadge);
      card.appendChild(siteLine);

      const link = document.createElement('a');
      link.className = 'g-card-title';
      link.href = item.targetUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = `Buscar "${cleanTerm}" em ${item.eng.name || item.eng.host}`;
      card.appendChild(link);

      const urlLine = document.createElement('div');
      urlLine.className = 'g-card-url';
      urlLine.textContent = item.targetUrl;
      card.appendChild(urlLine);

      const snippet = document.createElement('div');
      snippet.className = 'g-card-snippet';
      snippet.textContent = `Pesquisa direta no catálogo de ${item.eng.name || item.eng.host}.`;
      card.appendChild(snippet);

      frag.appendChild(card);
    }

    searchResultsList.appendChild(frag);

    if (notFoundNames.length > 0) {
      notFoundSummary.classList.remove('hidden');
      notFoundSummary.textContent = `Ocultado (sem resultados): ${notFoundNames.join(', ')}`;
    } else {
      notFoundSummary.classList.add('hidden');
    }
  };

  const renderSearchResults = async (term) => {
    const cleanTerm = (term || '').trim();
    searchResultsList.innerHTML = '';
    notFoundSummary.classList.add('hidden');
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
      showToast('Marque ou cadastre ao menos um site na aba "Sites".');
      return;
    }

    searchPromptEmpty.classList.add('hidden');

    const initialItems = active
      .map((eng) => ({
        eng,
        targetUrl: globalThis.SearchEngines.buildSearchUrl(eng.template, cleanTerm),
        status: 'checking'
      }))
      .filter((x) => Boolean(x.targetUrl));

    drawSearchCards(initialItems, cleanTerm);

    // Verify in background via service worker
    try {
      const payload = initialItems.map((it) => ({
        id: it.eng.id,
        name: it.eng.name,
        host: it.eng.host,
        template: it.eng.template,
        targetUrl: it.targetUrl
      }));

      const res = await new Promise((resolve) => {
        chrome.runtime.sendMessage(
          { type: 'VERIFY_SEARCH_RESULTS', term: cleanTerm, engines: payload },
          (response) => {
            if (chrome.runtime.lastError) {
              resolve(null);
              return;
            }
            resolve(response);
          }
        );
      });

      if (!res || !res.ok || !Array.isArray(res.results)) return;
      if (multiSearchInput.value.trim() !== cleanTerm) return;

      const statusMap = new Map(res.results.map((r) => [r.id, r]));
      const visibleItems = [];
      const notFoundNames = [];

      for (const item of initialItems) {
        const check = statusMap.get(item.eng.id);
        if (check && check.status === 'not_found') {
          notFoundNames.push(item.eng.name || item.eng.host);
        } else {
          visibleItems.push({
            ...item,
            status: check ? check.status : 'unknown',
            count: check?.count,
            reason: check?.reason
          });
        }
      }

      // Sort confirmed matches ('found') first
      visibleItems.sort((a, b) => (a.status === 'found' ? -1 : b.status === 'found' ? 1 : 0));
      drawSearchCards(visibleItems, cleanTerm, notFoundNames);
    } catch {
      // Keep cards visible if verification fails
    }
  };

  openAllResultsBtn.addEventListener('click', () => {
    for (const u of lastGeneratedUrls) {
      chrome.tabs.create({ url: u, active: false });
    }
  });

  insertPlaceholderBtn.addEventListener('click', () => {
    const ph = globalThis.SearchEngines.PLACEHOLDER;
    const val = engineTemplateInput.value;
    if (!val.includes(ph)) {
      engineTemplateInput.value = val + ph;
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
    syncCloudAction(() => window.SupabaseSync.upsertSearchEngine(savedEng), 'popup:engineUpsertSync', 'engines');
    closeEngineModal();
    await renderEngines();
    if (multiSearchInput.value.trim()) {
      await renderSearchResults(multiSearchInput.value.trim());
    }
    showToast('Site de busca salvo!');
  });

  const getSearchHistory = async () => {
    const res = await chrome.storage.local.get(SEARCH_HISTORY_KEY);
    return Array.isArray(res[SEARCH_HISTORY_KEY]) ? res[SEARCH_HISTORY_KEY] : [];
  };

  const renderSearchHistory = async () => {
    if (!searchHistoryBar || !searchHistoryChips) return;
    const list = await getSearchHistory();
    searchHistoryChips.innerHTML = '';
    if (!list.length) {
      searchHistoryBar.classList.add('hidden');
      return;
    }
    searchHistoryBar.classList.remove('hidden');
    for (const term of list) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'search-history-chip';
      chip.textContent = term;
      chip.title = term;
      chip.addEventListener('click', () => {
        multiSearchInput.value = term;
        renderSearchResults(term);
      });
      searchHistoryChips.appendChild(chip);
    }
  };

  const saveSearchHistory = async (term) => {
    const clean = (term || '').trim();
    if (!clean) return;
    const list = await getSearchHistory();
    const next = [clean, ...list.filter((t) => t.toLowerCase() !== clean.toLowerCase())].slice(0, 15);
    await chrome.storage.local.set({ [SEARCH_HISTORY_KEY]: next });
    await renderSearchHistory();
    await pushRulesIfEnabled();
  };

  if (clearSearchHistoryBtn) {
    clearSearchHistoryBtn.addEventListener('click', async () => {
      await chrome.storage.local.set({ [SEARCH_HISTORY_KEY]: [] });
      await renderSearchHistory();
      await pushRulesIfEnabled();
      showToast('Histórico de buscas limpo.');
    });
  }

  multiSearchForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const term = multiSearchInput.value;
    await saveSearchHistory(term);
    await renderSearchResults(term);
  });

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
    if (readings.length === 0) {
      showToast('Lista vazia.');
      return;
    }
    const date = new Date().toISOString().slice(0, 10);
    const payload = readings.map((r) => ({
      ...r,
      altTitles: normalizeAltTitles(r.altTitles),
      relations: normalizeRelations(r.relations)
    }));
    downloadFile(`chaptrack-${date}.json`, JSON.stringify(payload, null, 2), 'application/json');
    showToast('JSON exportado!');
  });

  exportCsvBtn.addEventListener('click', () => {
    if (readings.length === 0) {
      showToast('Lista vazia.');
      return;
    }
    const headers = ['Nome', 'Capítulo', 'Tipo', 'Status', 'Publicadora', 'Autor', 'Gêneros', 'Link', 'Notas'];
    const esc = (v) => `"${String(v || '').replace(/"/g, '""')}"`;
    const rows = readings.map((r) =>
      [r.title, r.chapter, r.type, r.status, r.publisher, r.author, r.genres, r.url, r.notes].map(esc).join(',')
    );
    const csv = '\uFEFF' + [headers.map(esc).join(','), ...rows].join('\r\n');
    const date = new Date().toISOString().slice(0, 10);
    downloadFile(`chaptrack-${date}.csv`, csv, 'text/csv;charset=utf-8');
    showToast('CSV exportado!');
  });

  if (exportMdBtn) {
    exportMdBtn.addEventListener('click', () => {
      if (readings.length === 0) {
        showToast('Lista vazia.');
        return;
      }
      if (!globalThis.ReadingExtras?.generateMarkdownExport) {
        showToast('Exportador Markdown indisponível.');
        return;
      }
      const md = globalThis.ReadingExtras.generateMarkdownExport(readings);
      const date = new Date().toISOString().slice(0, 10);
      downloadFile(`chaptrack-${date}.md`, md, 'text/markdown;charset=utf-8');
      showToast('Markdown exportado!');
    });
  }

  if (printPdfBtn) {
    printPdfBtn.addEventListener('click', () => {
      if (readings.length === 0) {
        showToast('Lista vazia.');
        return;
      }
      window.print();
    });
  }

  importJsonBtn.addEventListener('click', () => {
    importFileInput.click();
  });

  if (importMalBtn) {
    importMalBtn.addEventListener('click', () => {
      importFileInput.click();
    });
  }

  const mergeImportedReadings = async (imported) => {
    if (readings.length && globalThis.ReadingExtras?.saveAutoBackup) {
      await globalThis.ReadingExtras.saveAutoBackup(readings, 'Pré-importação');
    }
    let added = 0;
    let updated = 0;
    for (const item of imported) {
      if (!item || !item.title || !item.url) continue;
      const idx = readings.findIndex(
        (r) => r.id === item.id || normalizeText(r.title) === normalizeText(item.title)
      );
      const existing = idx >= 0 ? readings[idx] : null;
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
        coverUrl: String(item.coverUrl || ''),
        notes: String(item.notes || ''),
        releaseDay:
          item.releaseDay !== undefined && item.releaseDay !== null ? String(item.releaseDay) : '',
        releaseDays: Array.isArray(item.releaseDays) ? item.releaseDays.map((d) => String(d)) : [],
        releasePeriodicity: String(item.releasePeriodicity || ''),
        siteRating: Number(item.siteRating) > 0 ? Number(item.siteRating) : 0,
        altUrls: Array.isArray(item.altUrls) ? item.altUrls : [],
        altTitles: normalizeAltTitles(item.altTitles),
        relations: normalizeRelations(item.relations),
        rating: Math.max(0, Math.min(5, Number(item.rating) || 0)),
        isFavorite: existing ? Boolean(existing.isFavorite) : Boolean(item.isFavorite),
        history: Array.isArray(existing?.history) && existing.history.length
          ? existing.history
          : Array.isArray(item.history)
          ? item.history
          : [],
        createdAt: item.createdAt || Date.now(),
        updatedAt: item.updatedAt || Date.now()
      };
      if (idx >= 0) {
        readings[idx] = globalThis.ReadingExtras?.mergeImportedReading
          ? globalThis.ReadingExtras.mergeImportedReading(existing, cleanItem)
          : { ...existing, ...cleanItem, id: existing.id };
        updated++;
      } else {
        readings.push(cleanItem);
        added++;
      }
    }

    await saveReadings();
    await runCloudSync(true);
    renderList();
    return { added, updated };
  };

  importFileInput.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const isXml = file.name.toLowerCase().endsWith('.xml') || text.trim().startsWith('<');
      let imported;
      if (isXml) {
        if (!globalThis.ReadingExtras?.parseMalXml) {
          showToast('Importador XML indisponível.');
          return;
        }
        imported = globalThis.ReadingExtras.parseMalXml(text);
      } else {
        imported = JSON.parse(text);
      }
      if (!Array.isArray(imported)) {
        showToast('Arquivo inválido.');
        return;
      }

      const { added, updated } = await mergeImportedReadings(imported);
      showToast(`Importado: ${added} novos, ${updated} atualizados.`);
    } catch {
      showToast('Erro ao ler arquivo de importação.');
    } finally {
      importFileInput.value = '';
    }
  });

  if (importAniListBtn) {
    importAniListBtn.addEventListener('click', async () => {
      const username = (aniListUserInput?.value || '').trim();
      if (!username) {
        showToast('Informe o nome de usuário do AniList.');
        return;
      }
      if (!globalThis.ReadingExtras?.fetchAniListMangaList) {
        showToast('Importador AniList indisponível.');
        return;
      }
      importAniListBtn.disabled = true;
      const origText = importAniListBtn.textContent;
      importAniListBtn.textContent = 'Importando...';
      try {
        const imported = await globalThis.ReadingExtras.fetchAniListMangaList(username);
        const { added, updated } = await mergeImportedReadings(imported);
        showToast(`AniList: ${added} novos, ${updated} atualizados.`);
      } catch (err) {
        if (globalThis.AppLogger) {
          globalThis.AppLogger.logError('popup:importAniList', err);
        }
        showToast(err?.message || 'Erro ao importar do AniList.');
      } finally {
        importAniListBtn.disabled = false;
        importAniListBtn.textContent = origText;
      }
    });
  }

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

  // Init
  const init = async () => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('full') === '1') {
        document.body.classList.add('full-page');
        openFullTabBtn.classList.add('hidden');
        switchTab('list');
      }

      await initTheme();

      let isLockedOnStartup = false;
      if (globalThis.SecuritySync?.getPinConfig) {
        const pinCfg = await globalThis.SecuritySync.getPinConfig();
        if (pinCfg.enabled) {
          if (lockNowBtn) lockNowBtn.classList.remove('hidden');
          if (!globalThis.SecuritySync.isSessionUnlocked()) {
            isLockedOnStartup = true;
            showPinOverlay();
          }
        }
      }

      await loadReadings();
      await loadNotifications();
      if (globalThis.ReadingExtras?.maybeDailyBackup) {
        globalThis.ReadingExtras.maybeDailyBackup(readings);
      }
      await preloadAllCachedCovers();
      renderList();
      await renderEngines();
      await renderSearchHistory();
      await updateSyncUI();
      await refreshOfflineQueueBadge();
      if (!isLockedOnStartup) {
        flushOfflineQueue(false);
      }
      if (syncPrefs.syncOnStartup) {
        runCloudSync(true);
      }
      if (params.get('full') !== '1') {
        await extractFromActiveTab();
      }
    } finally {
      hideExtLoadingOverlay();
    }
  };

  window.addEventListener('error', (e) => {
    if (globalThis.AppLogger) {
      globalThis.AppLogger.logError('popup:windowError', e.error || e.message);
    }
  });

  window.addEventListener('unhandledrejection', (e) => {
    if (globalThis.AppLogger) {
      globalThis.AppLogger.logError('popup:unhandledRejection', e.reason);
    }
  });

  // Global Keyboard Shortcuts & Modal Ergonomics
  document.addEventListener('keydown', (e) => {
    if (pinLockOverlay && !pinLockOverlay.classList.contains('hidden')) return;

    if (e.key === 'Escape') {
      if (isTitleDropdownOpen) {
        closeTitleCombobox();
        return;
      }
      if (headerMenuDropdown && !headerMenuDropdown.classList.contains('hidden')) {
        closeHeaderMenu();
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
      if (batchCaptureModal && !batchCaptureModal.classList.contains('hidden')) {
        closeBatchCaptureModal();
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
      if (coverRecoveryModal && !coverRecoveryModal.classList.contains('hidden')) {
        closeCoverRecoveryModal();
        return;
      }
      if (cloudLoginModal && !cloudLoginModal.classList.contains('hidden')) {
        closeCloudLoginModal();
        return;
      }
      const settingsPanel = $('tab-settings');
      if (settingsPanel && settingsPanel.classList.contains('active')) {
        closeSettingsModal();
      }
      return;
    }

    const active = document.activeElement;
    const tag = active ? active.tagName : '';
    const isTyping =
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      Boolean(active && active.isContentEditable);

    const isSearchShortcut =
      (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !isTyping) ||
      ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !isTyping);

    if (isSearchShortcut && searchInput) {
      e.preventDefault();
      switchTab('list');
      searchInput.focus();
      searchInput.select();
    }
  });

  if (chrome?.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes[STORAGE_KEY]) {
        readings = Array.isArray(changes[STORAGE_KEY].newValue) ? changes[STORAGE_KEY].newValue : [];
        listCountBadge.textContent = String(readings.length);
        renderList();
      }
      if (area === 'local' && changes[NOTIFICATIONS_KEY]) {
        notifications = Array.isArray(changes[NOTIFICATIONS_KEY].newValue)
          ? changes[NOTIFICATIONS_KEY].newValue
          : [];
        updateNotificationsBadge();
        if (notificationsModal && !notificationsModal.classList.contains('hidden')) {
          renderNotifications();
        }
      }
    });
  }

  init();
})();
