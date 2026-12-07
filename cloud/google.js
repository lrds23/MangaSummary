(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.ChapTrackCloud = root.ChapTrackCloud || {};
  root.ChapTrackCloud.google = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  const FILE_NAME = 'library.ctpack';
  const AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
  const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
  const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';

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
    const extraAuthParams = {
      access_type: 'offline',
      prompt: switchAccount ? 'select_account consent' : 'consent'
    };
    if (loginHint && !switchAccount) {
      extraAuthParams.login_hint = String(loginHint).trim();
    }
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
    // Fetch connected Google Drive user info (works with drive.appdata scope)
    try {
      const doFetch = fetchImpl || fetch;
      const aboutRes = await doFetch(
        'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress,displayName)',
        { headers: { Authorization: `Bearer ${token.accessToken}`, Accept: 'application/json' } }
      );
      if (aboutRes.ok) {
        const aboutJson = await aboutRes.json();
        if (aboutJson?.user?.emailAddress) token.accountEmail = aboutJson.user.emailAddress;
        if (aboutJson?.user?.displayName) token.accountName = aboutJson.user.displayName;
      }
    } catch {
      // Optional account label; ignore errors
    }
    return token;
  };

  const createProvider = ({ getToken, fetchImpl = null }) => {
    const doFetch = fetchImpl || fetch;

    const findFileMeta = async (token) => {
      const q = encodeURIComponent(`name='${FILE_NAME}' and trashed=false`);
      const url = `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id,name,md5Checksum,version,modifiedTime,size)&pageSize=1`;
      const res = await doFetch(url, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }
      });
      if (!res.ok) {
        const txt = await res.text().catch(() => '');
        const err = new Error(`Google Drive stat falhou (HTTP ${res.status})${txt ? ': ' + txt.slice(0, 140) : ''}`);
        err.status = res.status;
        throw err;
      }
      const json = await res.json();
      const file = Array.isArray(json.files) && json.files.length ? json.files[0] : null;
      if (!file) return { exists: false, fileId: null, etag: null, size: 0 };
      return {
        exists: true,
        fileId: file.id,
        etag: String(file.version || file.md5Checksum || file.modifiedTime || ''),
        size: Number(file.size) || 0
      };
    };

    const stat = async () => {
      const token = await getToken();
      return findFileMeta(token);
    };

    const read = async () => {
      const token = await getToken();
      const meta = await findFileMeta(token);
      if (!meta.exists || !meta.fileId) {
        return { exists: false, bytes: null, etag: null };
      }
      const res = await doFetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(meta.fileId)}?alt=media`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.status === 404) {
        return { exists: false, bytes: null, etag: null };
      }
      if (!res.ok) {
        const err = new Error(`Google Drive download falhou (HTTP ${res.status})`);
        err.status = res.status;
        throw err;
      }
      const buf = await res.arrayBuffer();
      return {
        exists: true,
        bytes: new Uint8Array(buf),
        etag: meta.etag,
        fileId: meta.fileId
      };
    };

    const write = async (bytes, options = {}) => {
      const { ifMatch = null } = options;
      const token = await getToken();
      const meta = await findFileMeta(token);

      if (meta.exists && meta.fileId) {
        if (ifMatch && meta.etag && String(ifMatch) !== String(meta.etag)) {
          const err = new Error('Arquivo modificado em outro aparelho (conflito de versão).');
          err.status = 412;
          err.code = 'ETAG_MISMATCH';
          throw err;
        }
        const res = await doFetch(
          `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(meta.fileId)}?uploadType=media&fields=id,md5Checksum,version,modifiedTime`,
          {
            method: 'PATCH',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/octet-stream'
            },
            body: bytes
          }
        );
        if (!res.ok) {
          const txt = await res.text().catch(() => '');
          const err = new Error(`Google Drive upload falhou (HTTP ${res.status})${txt ? ': ' + txt.slice(0, 140) : ''}`);
          err.status = res.status;
          throw err;
        }
        const updated = await res.json();
        return { etag: String(updated.version || updated.md5Checksum || updated.modifiedTime || '') };
      }

      // Create new file in appDataFolder using multipart/related
      const boundary = `chaptrack_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const enc = new TextEncoder();
      const metaPart = enc.encode(
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({
          name: FILE_NAME,
          parents: ['appDataFolder']
        })}\r\n--${boundary}\r\nContent-Type: application/octet-stream\r\n\r\n`
      );
      const closePart = enc.encode(`\r\n--${boundary}--`);
      const body = new Uint8Array(metaPart.length + bytes.length + closePart.length);
      body.set(metaPart, 0);
      body.set(bytes, metaPart.length);
      body.set(closePart, metaPart.length + bytes.length);

      const res = await doFetch(
        'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,md5Checksum,version,modifiedTime',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': `multipart/related; boundary=${boundary}`
          },
          body
        }
      );
      if (!res.ok) {
        const txt = await res.text().catch(() => '');
        const err = new Error(`Google Drive create falhou (HTTP ${res.status})${txt ? ': ' + txt.slice(0, 140) : ''}`);
        err.status = res.status;
        throw err;
      }
      const created = await res.json();
      return { etag: String(created.version || created.md5Checksum || created.modifiedTime || '') };
    };

    return { id: 'google', label: 'Google Drive', stat, read, write };
  };

  return {
    id: 'google',
    label: 'Google Drive',
    AUTH_ENDPOINT,
    TOKEN_ENDPOINT,
    SCOPE,
    connect,
    createProvider
  };
});
