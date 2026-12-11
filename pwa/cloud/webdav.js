(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.ChapTrackCloud = root.ChapTrackCloud || {};
  root.ChapTrackCloud.webdav = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const FOLDER_NAME = 'ChapTrack';
  const FILE_NAME = 'library.ctpack';

  const encodeBasic = (user, pass) => {
    const raw = `${user || ''}:${pass || ''}`;
    if (typeof btoa === 'function') {
      return btoa(unescape(encodeURIComponent(raw)));
    }
    return Buffer.from(raw, 'utf8').toString('base64');
  };

  const normalizeBaseUrl = (rawUrl) => {
    const clean = String(rawUrl || '').trim().replace(/\/+$/, '');
    if (!/^https?:\/\//i.test(clean)) {
      throw new Error('Informe uma URL WebDAV válida (http:// ou https://).');
    }
    return clean;
  };

  const getDefaultFetch = () => {
    if (
      typeof window !== 'undefined' &&
      window.electronAPI &&
      typeof window.electronAPI.cloudFetch === 'function'
    ) {
      return async (url, init = {}) => {
        let bodyBase64 = null;
        if (init.body instanceof Uint8Array) {
          let bin = '';
          for (let i = 0; i < init.body.length; i++) bin += String.fromCharCode(init.body[i]);
          bodyBase64 = btoa(bin);
        } else if (typeof init.body === 'string') {
          bodyBase64 = btoa(unescape(encodeURIComponent(init.body)));
        }
        const res = await window.electronAPI.cloudFetch(url, {
          method: init.method || 'GET',
          headers: init.headers || {},
          bodyBase64
        });
        const binStr = res.bodyBase64 ? atob(res.bodyBase64) : '';
        const bytes = new Uint8Array(binStr.length);
        for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
        const headerMap = new Map(
          Object.entries(res.headers || {}).map(([k, v]) => [k.toLowerCase(), String(v)])
        );
        return {
          ok: res.status >= 200 && res.status < 300,
          status: res.status,
          headers: { get: (k) => headerMap.get(String(k).toLowerCase()) || null },
          arrayBuffer: async () => bytes.buffer,
          text: async () => new TextDecoder().decode(bytes)
        };
      };
    }
    return fetch;
  };

  const wrapFetch = async (doFetch, url, init) => {
    try {
      return await doFetch(url, init);
    } catch (err) {
      if (err && (err.name === 'TypeError' || /failed to fetch|networkerror|cors/i.test(String(err.message)))) {
        const corsErr = new Error(
          'Falha de conexão/CORS no servidor WebDAV. No navegador (PWA), o servidor precisa liberar CORS para esta origem; na Extensão ou no App PC o acesso funciona direto.'
        );
        corsErr.code = 'CORS_OR_NETWORK';
        throw corsErr;
      }
      throw err;
    }
  };

  const createProvider = ({ url, username = '', password = '', fetchImpl = null }) => {
    const base = normalizeBaseUrl(url);
    const folderUrl = `${base}/${FOLDER_NAME}/`;
    const fileUrl = `${base}/${FOLDER_NAME}/${FILE_NAME}`;
    const authHeader = `Basic ${encodeBasic(username, password)}`;
    const doFetch = fetchImpl || getDefaultFetch();

    const ensureFolder = async () => {
      const res = await wrapFetch(doFetch, folderUrl, {
        method: 'MKCOL',
        headers: { Authorization: authHeader }
      });
      if (res.status === 200 || res.status === 201 || res.status === 301 || res.status === 405) {
        return;
      }
      if (res.status === 401 || res.status === 403) {
        const err = new Error(`Autenticação WebDAV recusada (HTTP ${res.status}). Verifique usuário e senha de aplicativo.`);
        err.status = res.status;
        throw err;
      }
      const err = new Error(`Falha ao criar/verificar pasta WebDAV (HTTP ${res.status}).`);
      err.status = res.status;
      throw err;
    };

    const stat = async () => {
      const res = await wrapFetch(doFetch, fileUrl, {
        method: 'HEAD',
        headers: { Authorization: authHeader }
      });
      if (res.status === 404) return { exists: false, etag: null, size: 0 };
      if (!res.ok) {
        const err = new Error(`WebDAV HEAD falhou (HTTP ${res.status})`);
        err.status = res.status;
        throw err;
      }
      return {
        exists: true,
        etag: res.headers.get('ETag') || null,
        size: Number(res.headers.get('Content-Length')) || 0
      };
    };

    const read = async () => {
      const res = await wrapFetch(doFetch, fileUrl, {
        method: 'GET',
        headers: { Authorization: authHeader }
      });
      if (res.status === 404) return { exists: false, bytes: null, etag: null };
      if (res.status === 401 || res.status === 403) {
        const err = new Error(`Autenticação WebDAV recusada (HTTP ${res.status}).`);
        err.status = res.status;
        throw err;
      }
      if (!res.ok) {
        const err = new Error(`WebDAV download falhou (HTTP ${res.status})`);
        err.status = res.status;
        throw err;
      }
      const buf = await res.arrayBuffer();
      return {
        exists: true,
        bytes: new Uint8Array(buf),
        etag: res.headers.get('ETag') || null
      };
    };

    const write = async (bytes, options = {}) => {
      const { ifMatch = null } = options;
      await ensureFolder();
      const headers = {
        Authorization: authHeader,
        'Content-Type': 'application/octet-stream'
      };
      if (ifMatch) headers['If-Match'] = String(ifMatch);

      const res = await wrapFetch(doFetch, fileUrl, {
        method: 'PUT',
        headers,
        body: bytes
      });
      if (res.status === 412) {
        const err = new Error('Conflito de ETag no servidor WebDAV (HTTP 412).');
        err.status = 412;
        err.code = 'ETAG_MISMATCH';
        throw err;
      }
      if (!res.ok) {
        const err = new Error(`WebDAV upload falhou (HTTP ${res.status})`);
        err.status = res.status;
        throw err;
      }
      return { etag: res.headers.get('ETag') || null };
    };

    return { id: 'webdav', label: 'WebDAV', stat, read, write, ensureFolder };
  };

  return {
    id: 'webdav',
    label: 'WebDAV',
    createProvider
  };
});
