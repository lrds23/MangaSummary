(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.ChapTrackCloud = root.ChapTrackCloud || {};
  root.ChapTrackCloud.dropbox = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  const FILE_PATH = '/library.ctpack';
  const AUTH_ENDPOINT = 'https://www.dropbox.com/oauth2/authorize';
  const TOKEN_ENDPOINT = 'https://api.dropboxapi.com/oauth2/token';
  const SCOPE = 'files.content.read files.content.write account_info.read';

  const getOAuth = () => {
    if (root.ChapTrackCloud && root.ChapTrackCloud.oauth) return root.ChapTrackCloud.oauth;
    if (typeof require === 'function') return require('./oauth.js');
    throw new Error('ChapTrackCloud.oauth not loaded');
  };

  const connect = async ({
    clientId,
    clientSecret = '',
    redirectUri = '',
    openAuthUrl = null,
    fetchImpl = null,
    switchAccount = false
  }) => {
    const oauth = getOAuth();
    const extraAuthParams = { token_access_type: 'offline' };
    if (switchAccount) extraAuthParams.force_reapprove = 'true';
    const token = await oauth.runPkceFlow({
      authEndpoint: AUTH_ENDPOINT,
      tokenEndpoint: TOKEN_ENDPOINT,
      clientId,
      clientSecret,
      scope: SCOPE,
      extraAuthParams,
      redirectUri,
      openAuthUrl,
      fetchImpl
    });
    try {
      const doFetch = fetchImpl || fetch;
      const accRes = await doFetch('https://api.dropboxapi.com/2/users/get_current_account', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token.accessToken}` }
      });
      if (accRes.ok) {
        const accJson = await accRes.json();
        if (accJson?.email) token.accountEmail = accJson.email;
        if (accJson?.name?.display_name) token.accountName = accJson.name.display_name;
      }
    } catch {
      // Optional account label
    }
    return token;
  };

  const createProvider = ({ getToken, fetchImpl = null }) => {
    const doFetch = fetchImpl || fetch;

    const stat = async () => {
      const token = await getToken();
      const res = await doFetch('https://api.dropboxapi.com/2/files/get_metadata', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ path: FILE_PATH })
      });
      if (res.status === 409) {
        const txt = await res.text().catch(() => '');
        if (txt.includes('not_found')) return { exists: false, etag: null, size: 0 };
      }
      if (!res.ok) {
        const err = new Error(`Dropbox stat falhou (HTTP ${res.status})`);
        err.status = res.status;
        throw err;
      }
      const json = await res.json();
      return { exists: true, etag: json.rev || null, size: Number(json.size) || 0 };
    };

    const read = async () => {
      const token = await getToken();
      const res = await doFetch('https://content.dropboxapi.com/2/files/download', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Dropbox-API-Arg': JSON.stringify({ path: FILE_PATH })
        }
      });
      if (res.status === 409) {
        const txt = await res.text().catch(() => '');
        if (txt.includes('not_found')) return { exists: false, bytes: null, etag: null };
      }
      if (!res.ok) {
        const err = new Error(`Dropbox download falhou (HTTP ${res.status})`);
        err.status = res.status;
        throw err;
      }
      let rev = null;
      try {
        const metaHeader = res.headers.get('dropbox-api-result');
        if (metaHeader) rev = JSON.parse(metaHeader).rev || null;
      } catch {
        // Ignore malformed header
      }
      const buf = await res.arrayBuffer();
      return { exists: true, bytes: new Uint8Array(buf), etag: rev };
    };

    const write = async (bytes, options = {}) => {
      const { ifMatch = null } = options;
      const token = await getToken();
      const mode = ifMatch ? { '.tag': 'update', update: String(ifMatch) } : 'overwrite';

      const res = await doFetch('https://content.dropboxapi.com/2/files/upload', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/octet-stream',
          'Dropbox-API-Arg': JSON.stringify({
            path: FILE_PATH,
            mode,
            autorename: false,
            mute: true
          })
        },
        body: bytes
      });
      if (res.status === 409) {
        const txt = await res.text().catch(() => '');
        if (txt.includes('conflict')) {
          const err = new Error('Conflito de revisão no Dropbox.');
          err.status = 412;
          err.code = 'ETAG_MISMATCH';
          throw err;
        }
        const err = new Error(`Dropbox upload falhou (HTTP 409): ${txt.slice(0, 140)}`);
        err.status = 409;
        throw err;
      }
      if (!res.ok) {
        const txt = await res.text().catch(() => '');
        const err = new Error(`Dropbox upload falhou (HTTP ${res.status})${txt ? ': ' + txt.slice(0, 140) : ''}`);
        err.status = res.status;
        throw err;
      }
      const json = await res.json().catch(() => ({}));
      return { etag: json.rev || null };
    };

    return { id: 'dropbox', label: 'Dropbox', stat, read, write };
  };

  return {
    id: 'dropbox',
    label: 'Dropbox',
    AUTH_ENDPOINT,
    TOKEN_ENDPOINT,
    SCOPE,
    connect,
    createProvider
  };
});
