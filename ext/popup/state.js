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
const activeNotifKindFilters = new Set();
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
const notificationsEnabledInput = $('notificationsEnabledInput');
const marinateDaysInput = $('marinateDaysInput');
const marinateMinChaptersInput = $('marinateMinChaptersInput');
const marinateStatusHint = $('marinateStatusHint');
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
const refreshCoverBtn = $('refreshCoverBtn');

const decChapterBtn = $('decChapterBtn');
const incChapterBtn = $('incChapterBtn');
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
const filterUnreadChaptersBtn = $('filterUnreadChaptersBtn');
const quickNewChaptersBtn = $('quickNewChaptersBtn');
const openScheduleBtn = $('openScheduleBtn');
const toggleStatsBtn = $('toggleStatsBtn');
const checkChaptersBtn = $('checkChaptersBtn');
const refreshAllMetaBtn = $('refreshAllMetaBtn');
const bulkSelectBtn = $('bulkSelectBtn');
const toggleCompleted100Btn = $('toggleCompleted100Btn');
const completed100CountBadge = $('completed100CountBadge');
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
const notifColorFilterBar = $('notifColorFilterBar');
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
let filterUnreadChaptersOnly = false;
let showCompleted100Only = false;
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
const GLOBAL_MARINATE_KEY = 'chaptrack_global_marinate_rule_v1';
const globalNotificationsEnabledInput = $('globalNotificationsEnabledInput');
const globalMarinateDaysInput = $('globalMarinateDaysInput');
const globalMarinateMinChaptersInput = $('globalMarinateMinChaptersInput');
const globalMarinateStatusHint = $('globalMarinateStatusHint');
const backupsCount = $('backupsCount');
const autoBackupsList = $('autoBackupsList');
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

