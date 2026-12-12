(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.ChapTrackCloud = root.ChapTrackCloud || {};
  root.ChapTrackCloud.oauth = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const getCrypto = () => {
    if (typeof globalThis !== 'undefined' && globalThis.crypto) return globalThis.crypto;
    if (typeof crypto !== 'undefined') return crypto;
    return null;
  };

  const base64UrlEncode = (bytes) => {
    let bin = '';
    const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    for (let i = 0; i < arr.length; i++) {
      bin += String.fromCharCode(arr[i]);
    }
    const b64 =
      typeof btoa === 'function'
        ? btoa(bin)
        : Buffer.from(arr).toString('base64');
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };

  const randomString = (byteLength = 32) => {
    const c = getCrypto();
    const buf = new Uint8Array(byteLength);
    if (c && typeof c.getRandomValues === 'function') {
      c.getRandomValues(buf);
    } else {
      for (let i = 0; i < buf.length; i++) buf[i] = Math.floor(Math.random() * 256);
    }
    return base64UrlEncode(buf);
  };

  const generateCodeVerifier = () => randomString(48);

  const generateCodeChallenge = async (verifier) => {
    const c = getCrypto();
    const data = new TextEncoder().encode(verifier);
    if (c && c.subtle && typeof c.subtle.digest === 'function') {
      const digest = await c.subtle.digest('SHA-256', data);
      return base64UrlEncode(new Uint8Array(digest));
    }
    if (typeof globalThis !== 'undefined' && typeof globalThis.__CHAPTRACK_SHA256_BYTES__ === 'function') {
      const digest = await globalThis.__CHAPTRACK_SHA256_BYTES__(data);
      return base64UrlEncode(digest instanceof Uint8Array ? digest : new Uint8Array(digest));
    }
    throw new Error('WebCrypto SubtleCrypto indisponível para gerar PKCE.');
  };

  const getDefaultRedirectUri = () => {
    if (
      typeof chrome !== 'undefined' &&
      chrome.identity &&
      typeof chrome.identity.getRedirectURL === 'function'
    ) {
      return chrome.identity.getRedirectURL('cloud-oauth');
    }
    if (typeof window !== 'undefined' && window.location && /^https?:/i.test(window.location.origin)) {
      const basePath = window.location.pathname.replace(/[^/]*$/, '');
      return `${window.location.origin}${basePath}auth-bridge.html`;
    }
    return 'chaptrack://auth';
  };

  const openPopupAuthFlow = (authUrl, redirectUri) =>
    new Promise((resolve, reject) => {
      if (typeof window === 'undefined' || typeof window.open !== 'function') {
        reject(new Error('Popup OAuth indisponível neste ambiente.'));
        return;
      }
      const w = 520;
      const h = 640;
      const left = Math.max(0, Math.round((window.screen.width - w) / 2));
      const top = Math.max(0, Math.round((window.screen.height - h) / 2));
      const popup = window.open(
        authUrl,
        'chaptrack_cloud_oauth',
        `width=${w},height=${h},left=${left},top=${top},noopener=no`
      );
      if (!popup) {
        reject(new Error('Popup bloqueado pelo navegador. Permita popups para conectar a nuvem.'));
        return;
      }

      let finished = false;
      const cleanup = () => {
        finished = true;
        window.removeEventListener('message', onMessage);
        clearInterval(pollTimer);
        clearTimeout(timeoutTimer);
        try {
          if (!popup.closed) popup.close();
        } catch {
          // Ignore close errors
        }
      };

      const onMessage = (event) => {
        if (event.origin !== window.location.origin) return;
        const data = event.data;
        if (data && data.type === 'CHAPTRACK_OAUTH_CALLBACK' && data.url) {
          cleanup();
          resolve(String(data.url));
        }
      };

      window.addEventListener('message', onMessage);

      const pollTimer = setInterval(() => {
        if (finished) return;
        if (popup.closed) {
          cleanup();
          reject(new Error('Login cancelado pelo usuário.'));
          return;
        }
        try {
          const href = popup.location.href;
          if (href && href.startsWith(redirectUri.split('?')[0])) {
            if (href.includes('code=') || href.includes('error=')) {
              cleanup();
              resolve(href);
            }
          }
        } catch {
          // Cross-origin while user is on OAuth provider page; keep polling
        }
      }, 300);

      const timeoutTimer = setTimeout(() => {
        if (!finished) {
          cleanup();
          reject(new Error('Tempo limite excedido aguardando autenticação OAuth.'));
        }
      }, 180000);
    });

  const launchAuthUrl = async (authUrl, redirectUri, customOpenAuthUrl) => {
    if (typeof customOpenAuthUrl === 'function') {
      return customOpenAuthUrl(authUrl, redirectUri);
    }
    if (
      typeof chrome !== 'undefined' &&
      chrome.identity &&
      typeof chrome.identity.launchWebAuthFlow === 'function'
    ) {
      return new Promise((resolve, reject) => {
        chrome.identity.launchWebAuthFlow({ url: authUrl, interactive: true }, (callbackUrl) => {
          if (chrome.runtime && chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message || 'Falha na autenticação OAuth.'));
            return;
          }
          if (!callbackUrl) {
            reject(new Error('Autenticação cancelada.'));
            return;
          }
          resolve(callbackUrl);
        });
      });
    }
    return openPopupAuthFlow(authUrl, redirectUri);
  };

  const runPkceFlow = async ({
    authEndpoint,
    tokenEndpoint,
    clientId,
    clientSecret = '',
    scope = '',
    extraAuthParams = {},
    redirectUri = '',
    openAuthUrl = null,
    fetchImpl = null
  }) => {
    const cleanClientId = String(clientId || '').trim();
    if (!cleanClientId) {
      const err = new Error('Informe o Client ID antes de conectar.');
      err.code = 'MISSING_CLIENT_ID';
      throw err;
    }
    const finalRedirect = redirectUri || getDefaultRedirectUri();
    const verifier = generateCodeVerifier();
    const challenge = await generateCodeChallenge(verifier);
    const state = randomString(16);

    const authParams = new URLSearchParams({
      response_type: 'code',
      client_id: cleanClientId,
      redirect_uri: finalRedirect,
      code_challenge: challenge,
      code_challenge_method: 'S256',
      state,
      ...(scope ? { scope } : {}),
      ...extraAuthParams
    });

    const callbackUrl = await launchAuthUrl(
      `${authEndpoint}?${authParams.toString()}`,
      finalRedirect,
      openAuthUrl
    );

    const parsed = new URL(callbackUrl);
    const errParam = parsed.searchParams.get('error');
    if (errParam) {
      throw new Error(parsed.searchParams.get('error_description') || `Erro OAuth: ${errParam}`);
    }
    const returnedState = parsed.searchParams.get('state');
    if (returnedState && returnedState !== state) {
      throw new Error('Estado OAuth inválido (possível CSRF). Tente novamente.');
    }
    const code = parsed.searchParams.get('code');
    if (!code) {
      throw new Error('Código de autorização OAuth não recebido.');
    }

    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      client_id: cleanClientId,
      redirect_uri: finalRedirect,
      code_verifier: verifier
    });
    if (clientSecret && String(clientSecret).trim()) {
      body.set('client_secret', String(clientSecret).trim());
    }

    const doFetch = fetchImpl || fetch;
    const res = await doFetch(tokenEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: body.toString()
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      let reason = '';
      try {
        const parsedErr = txt ? JSON.parse(txt) : null;
        reason = parsedErr?.error_description || parsedErr?.error || '';
      } catch {
        reason = '';
      }
      throw new Error(`Falha ao trocar token OAuth (HTTP ${res.status})${reason ? ': ' + String(reason).slice(0, 140) : ''}`);
    }
    const json = await res.json();
    const expiresIn = Number(json.expires_in) || 3600;
    return {
      accessToken: json.access_token || '',
      refreshToken: json.refresh_token || '',
      expiresAt: Date.now() + Math.max(60, expiresIn - 60) * 1000,
      scope: json.scope || scope,
      tokenType: json.token_type || 'Bearer'
    };
  };

  const refreshAccessToken = async ({
    tokenEndpoint,
    clientId,
    clientSecret = '',
    refreshToken,
    scope = '',
    fetchImpl = null
  }) => {
    if (!refreshToken) {
      const err = new Error('Sessão expirada. Reconecte a conta nas configurações.');
      err.code = 'TOKEN_EXPIRED';
      throw err;
    }
    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      client_id: String(clientId || '').trim()
    });
    if (clientSecret && String(clientSecret).trim()) {
      body.set('client_secret', String(clientSecret).trim());
    }

    const doFetch = fetchImpl || fetch;
    const res = await doFetch(tokenEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: body.toString()
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      let reason = '';
      try {
        const parsedErr = txt ? JSON.parse(txt) : null;
        reason = parsedErr?.error_description || parsedErr?.error || '';
      } catch {
        reason = '';
      }
      const err = new Error(`Falha ao renovar token (HTTP ${res.status})${reason ? ': ' + String(reason).slice(0, 140) : ''}`);
      err.status = res.status;
      throw err;
    }
    const json = await res.json();
    const expiresIn = Number(json.expires_in) || 3600;
    return {
      accessToken: json.access_token || '',
      refreshToken: json.refresh_token || refreshToken,
      expiresAt: Date.now() + Math.max(60, expiresIn - 60) * 1000,
      scope: json.scope || scope,
      tokenType: json.token_type || 'Bearer'
    };
  };

  return {
    base64UrlEncode,
    generateCodeVerifier,
    generateCodeChallenge,
    getDefaultRedirectUri,
    runPkceFlow,
    refreshAccessToken
  };
});
