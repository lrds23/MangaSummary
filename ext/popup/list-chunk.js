// Chunked List Rendering & Precomputed Search Index
const LIST_INITIAL_CHUNK_SIZE = 24;
const LIST_NEXT_CHUNK_SIZE = 20;

const readingSearchIndexCache = new Map();

const getReadingSearchMeta = (item, totalCount = 0) => {
  const key = item?.id || item;
  const altLen = Array.isArray(item?.altTitles) ? item.altTitles.length : 0;
  const sig = `${item?.updatedAt || 0}|${item?.title || ''}|${item?.author || ''}|${item?.tags || ''}|${item?.genres || ''}|${item?.siteStatus || ''}|${altLen}`;
  const cached = readingSearchIndexCache.get(key);
  if (cached && cached.sig === sig) {
    return cached;
  }

  const altStr = altLen
    ? item.altTitles.map((a) => a?.title || '').filter(Boolean).join(' ')
    : '';
  const hay = normalizeSearch(
    `${item?.title || ''} ${altStr} ${item?.author || ''} ${item?.publisher || ''} ${item?.genres || ''} ${item?.tags || ''} ${item?.notes || ''} ${item?.siteStatus || ''}`
  );
  const firstLetter = String(item?.title || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .charAt(0);
  const normAuthor = normalizeText(item?.author || '');

  const entry = { sig, hay, firstLetter, normAuthor };
  if (totalCount > 0 && readingSearchIndexCache.size > totalCount + 120) {
    readingSearchIndexCache.clear();
  }
  readingSearchIndexCache.set(key, entry);
  return entry;
};

let chunkedItems = [];
let chunkedRenderedCount = 0;
let chunkedBuildCard = null;
let chunkedContainer = null;
let chunkObserver = null;
let chunkSentinel = null;
let chunkScrollBound = false;
let chunkScrollRaf = 0;

const disconnectChunkObserver = () => {
  if (chunkObserver) {
    chunkObserver.disconnect();
    chunkObserver = null;
  }
  if (chunkSentinel && chunkSentinel.parentNode) {
    chunkSentinel.remove();
  }
  chunkSentinel = null;
};

const resetChunkedList = () => {
  disconnectChunkObserver();
  chunkedItems = [];
  chunkedRenderedCount = 0;
  chunkedBuildCard = null;
  chunkedContainer = null;
};

const isSentinelNearViewport = () => {
  if (!chunkSentinel || !chunkedContainer) return false;
  const tabPanel = chunkedContainer.closest('.tab-panel');
  const isFullPage = document.body.classList.contains('full-page');
  const rect = chunkSentinel.getBoundingClientRect();
  if (!isFullPage && tabPanel) {
    const panelRect = tabPanel.getBoundingClientRect();
    return rect.top <= panelRect.bottom + 260;
  }
  return rect.top <= (window.innerHeight || 600) + 260;
};

const appendNextReadingChunk = (count = LIST_NEXT_CHUNK_SIZE) => {
  if (!chunkedContainer || !chunkedBuildCard || chunkedRenderedCount >= chunkedItems.length) {
    disconnectChunkObserver();
    return false;
  }

  const end = Math.min(chunkedRenderedCount + count, chunkedItems.length);
  const frag = document.createDocumentFragment();
  for (let i = chunkedRenderedCount; i < end; i++) {
    frag.appendChild(chunkedBuildCard(chunkedItems[i]));
  }

  if (chunkSentinel && chunkSentinel.parentNode === chunkedContainer) {
    chunkedContainer.insertBefore(frag, chunkSentinel);
  } else {
    chunkedContainer.appendChild(frag);
  }
  chunkedRenderedCount = end;

  if (chunkedRenderedCount >= chunkedItems.length) {
    disconnectChunkObserver();
  }
  return true;
};

const ensureReadingCardRendered = (targetId) => {
  if (!targetId || !chunkedContainer || chunkedRenderedCount >= chunkedItems.length) return false;
  const idx = chunkedItems.findIndex((item) => item.id === targetId);
  if (idx === -1 || idx < chunkedRenderedCount) return false;
  return appendNextReadingChunk(idx - chunkedRenderedCount + 4);
};

const handleChunkScrollFallback = () => {
  if (chunkScrollRaf || !chunkSentinel || chunkedRenderedCount >= chunkedItems.length) return;
  chunkScrollRaf = requestAnimationFrame(() => {
    chunkScrollRaf = 0;
    if (isSentinelNearViewport()) {
      appendNextReadingChunk(LIST_NEXT_CHUNK_SIZE);
    }
  });
};

const setupChunkObserver = (container) => {
  const tabPanel = container.closest('.tab-panel');
  if (!chunkScrollBound) {
    chunkScrollBound = true;
    if (tabPanel) {
      tabPanel.addEventListener('scroll', handleChunkScrollFallback, { passive: true });
    }
    window.addEventListener('scroll', handleChunkScrollFallback, { passive: true });
  }

  chunkSentinel = document.createElement('div');
  chunkSentinel.className = 'list-chunk-sentinel';
  chunkSentinel.setAttribute('aria-hidden', 'true');
  chunkSentinel.style.height = '1px';
  container.appendChild(chunkSentinel);

  if (typeof IntersectionObserver === 'function') {
    const isFullPage = document.body.classList.contains('full-page');
    chunkObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          appendNextReadingChunk(LIST_NEXT_CHUNK_SIZE);
          if (chunkSentinel && isSentinelNearViewport()) {
            requestAnimationFrame(() => {
              if (isSentinelNearViewport()) {
                appendNextReadingChunk(LIST_NEXT_CHUNK_SIZE);
              }
            });
          }
        }
      },
      {
        root: isFullPage ? null : tabPanel,
        rootMargin: '250px',
        threshold: 0
      }
    );
    chunkObserver.observe(chunkSentinel);
  }
};

const startChunkedReadingList = (container, items, buildCardFn) => {
  resetChunkedList();
  container.innerHTML = '';
  chunkedContainer = container;
  chunkedItems = items;
  chunkedBuildCard = buildCardFn;

  appendNextReadingChunk(LIST_INITIAL_CHUNK_SIZE);
  if (chunkedRenderedCount < chunkedItems.length) {
    setupChunkObserver(container);
  }
};
