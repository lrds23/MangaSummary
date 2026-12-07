(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.ChapTrackCloud = root.ChapTrackCloud || {};
  root.ChapTrackCloud.onedrive = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  const FILE_NAME = 'library.ctpack';
  const AUTH_ENDPOINT = 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize';
  const TOKEN_ENDPOINT = 'https://login.microsoftonline.com/common/oauth2/v2.0/token';
  const SCOPE = 'Files.ReadWrite.AppFolder offline_access';
  const ITEM_BASE = `https://graph.microsoft.com/v1.0/me/drive/special/approot:/${FILE_NAME}`;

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
    loginHint = '',
    switchAccount = false
  }) => {
    const oauth = getOAuth();
    const extraAuthParams = {};
    if (switchAccount) extraAuthParams.prompt = 'select_account';
    else if (loginHint) extraAuthParams.login_hint = String(loginHint).trim();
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
      const driveRes = await doFetch('https://graph.microsoft.com/v1.0/me/drive?$select=owner', {
        headers: { Authorization: `Bearer ${token.accessToken}`, Accept: 'application/json' }
      });
      if (driveRes.ok) {
        const driveJson = await driveRes.json();
        const user = driveJson?.owner?.user;
        if (user?.email) token.accountEmail = user.email;
        if (user?.displayName) token.accountName = user.displayName;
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
      const res = await doFetch(`${ITEM_BASE}:`, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }
      });
      if (res.status === 404) return { exists: false, etag: null, size: 0 };
      if (!res.ok) {
        const err = new Error(`OneDrive stat falhou (HTTP ${res.status})`);
        err.status = res.status;
        throw err;
      }
      const json = await res.json();
      return {
        exists: true,
        etag: json.eTag || json.cTag || null,
        size: Number(json.size) || 0
      };
    };

    const read = async () => {
      const token = await getToken();
      const meta = await stat();
      if (!meta.exists) return { exists: false, bytes: null, etag: null };
      const res = await doFetch(`${ITEM_BASE}:/content`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 404) return { exists: false, bytes: null, etag: null };
      if (!res.ok) {
        const err = new Error(`OneDrive download falhou (HTTP ${res.status})`);
        err.status = res.status;
        throw err;
      }
      const buf = await res.arrayBuffer();
      return {
        exists: true,
        bytes: new Uint8Array(buf),
        etag: res.headers.get('ETag') || meta.etag || null
      };
    };

    const write = async (bytes, options = {}) => {
      const { ifMatch = null } = options;
      const token = await getToken();
      const headers = {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/octet-stream'
      };
      if (ifMatch) headers['If-Match'] = String(ifMatch);

      const res = await doFetch(`${ITEM_BASE}:/content`, {
        method: 'PUT',
        headers,
        body: bytes
      });
      if (res.status === 412) {
        const err = new Error('Conflito de versão no OneDrive (HTTP 412).');
        err.status = 412;
        err.code = 'ETAG_MISMATCH';
        throw err;
      }
      if (!res.ok) {
        const txt = await res.text().catch(() => '');
        const err = new Error(`OneDrive upload falhou (HTTP ${res.status})${txt ? ': ' + txt.slice(0, 140) : ''}`);
        err.status = res.status;
        throw err;
      }
      const json = await res.json().catch(() => ({}));
      return { etag: json.eTag || json.cTag || res.headers.get('ETag') || null };
    };

    return { id: 'onedrive', label: 'OneDrive', stat, read, write };
  };

  return {
    id: 'onedrive',
    label: 'OneDrive',
    AUTH_ENDPOINT,
    TOKEN_ENDPOINT,
    SCOPE,
    connect,
    createProvider
  };
});
