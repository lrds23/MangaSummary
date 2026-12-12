const { app, BrowserWindow, ipcMain, shell } = require('electron');
const http = require('http');
const fs = require('fs');
const path = require('path');
const {
  ALLOWED_PROXY_METHODS,
  isSafeHttpUrl,
  isSafeProxyUrl,
  resolveSafeStaticPath,
  readRequestBody
} = require('./security');

const DIST_DIR = path.join(__dirname, '..', 'dist');
const PREFERRED_PORT = 48723;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2'
};

let server = null;
let serverPort = PREFERRED_PORT;
let pendingOAuthResolve = null;
let pendingOAuthReject = null;

function createLocalServer() {
  return new Promise((resolve, reject) => {
    const srv = http.createServer((req, res) => {
      const reqUrl = new URL(req.url || '/', `http://127.0.0.1:${serverPort}`);

      if (reqUrl.pathname === '/auth/callback') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<!doctype html>
<html lang="pt-BR">
<head><meta charset="utf-8"><title>Login ChapTrack</title></head>
<body style="font-family:sans-serif;background:#0f1117;color:#eef1f7;display:flex;align-items:center;justify-content:center;height:100vh;margin:0">
  <div style="text-align:center;max-width:360px;padding:24px;background:#181b24;border:1px solid #2e3446;border-radius:12px">
    <h2 style="margin-top:0">Concluindo login...</h2>
    <p id="msg">Aguarde um instante.</p>
  </div>
  <script>
    (async () => {
      try {
        const hash = window.location.hash || '';
        const query = window.location.search || '';
        await fetch('/auth/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ hash, query })
        });
        document.getElementById('msg').textContent = 'Login concluído! Você já pode voltar para o app ChapTrack e fechar esta aba.';
        setTimeout(() => window.close(), 1200);
      } catch (err) {
        document.getElementById('msg').textContent = 'Erro ao enviar sessão: ' + err.message;
      }
    })();
  </script>
</body>
</html>`);
        return;
      }

      if (reqUrl.pathname === '/auth/token' && req.method === 'POST') {
        readRequestBody(req, 64 * 1024)
          .then((body) => {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end('{"ok":true}');
            try {
              const parsed = JSON.parse(body || '{}');
              if (pendingOAuthResolve) {
                const fn = pendingOAuthResolve;
                pendingOAuthResolve = null;
                pendingOAuthReject = null;
                fn(parsed.hash || parsed.query || '');
              }
            } catch (e) {
              if (pendingOAuthReject) {
                const fn = pendingOAuthReject;
                pendingOAuthResolve = null;
                pendingOAuthReject = null;
                fn(e);
              }
            }
          })
          .catch(() => {
            res.writeHead(413, { 'Content-Type': 'application/json' });
            res.end('{"error":"Payload too large"}');
          });
        return;
      }

      // Serve exported Expo Web build from APP/dist
      let relPath = decodeURIComponent(reqUrl.pathname);
      if (relPath === '/') relPath = '/index.html';
      const safePath = resolveSafeStaticPath(DIST_DIR, relPath);

      const target = fs.existsSync(safePath) && fs.statSync(safePath).isFile()
        ? safePath
        : path.join(DIST_DIR, 'index.html');

      if (!fs.existsSync(target)) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Build web não encontrado. Execute "npm run build:web" dentro da pasta APP.');
        return;
      }

      const ext = path.extname(target).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(target).pipe(res);
    });

    srv.on('error', () => {
      srv.listen(0, '127.0.0.1', () => {
        serverPort = srv.address().port;
        resolve(srv);
      });
    });

    srv.listen(PREFERRED_PORT, '127.0.0.1', () => {
      serverPort = srv.address().port;
      resolve(srv);
    });
  });
}

function createWindow() {
  const publicFavicon = path.join(__dirname, '..', 'public', 'favicon.ico');
  const fallbackIcon = path.join(__dirname, '..', 'assets', 'icon.png');
  const windowIcon = fs.existsSync(publicFavicon) ? publicFavicon : fallbackIcon;

  const win = new BrowserWindow({
    width: 1120,
    height: 760,
    minWidth: 380,
    minHeight: 580,
    title: 'ChapTrack',
    icon: windowIcon,
    backgroundColor: '#0f1117',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  win.setMenuBarVisibility(false);
  win.loadURL(`http://127.0.0.1:${serverPort}/`);

  win.webContents.on('will-navigate', (event, navUrl) => {
    const allowedOrigin = `http://127.0.0.1:${serverPort}`;
    if (!String(navUrl || '').startsWith(allowedOrigin)) {
      event.preventDefault();
    }
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeHttpUrl(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });
}

ipcMain.handle('open-external', async (_event, url) => {
  const cleanUrl = String(url || '').trim();
  if (isSafeHttpUrl(cleanUrl)) {
    await shell.openExternal(cleanUrl);
  }
});

ipcMain.handle('google-oauth', async (_event, supabaseUrlOrAuthUrl) => {
  const raw = String(supabaseUrlOrAuthUrl || '').trim().replace(/\/+$/, '');
  if (!isSafeHttpUrl(raw)) throw new Error('URL do Supabase não configurada ou inválida.');
  const redirectTo = `http://127.0.0.1:${serverPort}/auth/callback`;
  let authUrl;
  if (/\/auth\/v1\/authorize\b/i.test(raw)) {
    const parsed = new URL(raw);
    parsed.searchParams.set('redirect_to', redirectTo);
    authUrl = parsed.toString();
  } else {
    authUrl = `${raw}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(redirectTo)}`;
  }
  if (!isSafeHttpUrl(authUrl)) {
    throw new Error('URL de autenticação Google inválida.');
  }

  return new Promise((resolve, reject) => {
    if (pendingOAuthReject) {
      pendingOAuthReject(new Error('Novo login iniciado.'));
    }
    pendingOAuthResolve = resolve;
    pendingOAuthReject = reject;

    shell.openExternal(authUrl).catch((err) => {
      pendingOAuthResolve = null;
      pendingOAuthReject = null;
      reject(err);
    });

    setTimeout(() => {
      if (pendingOAuthReject) {
        const fn = pendingOAuthReject;
        pendingOAuthResolve = null;
        pendingOAuthReject = null;
        fn(new Error('Tempo limite do login Google expirado.'));
      }
    }, 180000);
  });
});

ipcMain.handle('cloud-oauth', async (_event, authUrl) => {
  const cleanAuthUrl = String(authUrl || '').trim();
  if (!isSafeHttpUrl(cleanAuthUrl)) {
    throw new Error('URL de autenticação OAuth inválida.');
  }

  return new Promise((resolve, reject) => {
    if (pendingOAuthReject) {
      pendingOAuthReject(new Error('Novo login iniciado.'));
    }
    pendingOAuthResolve = resolve;
    pendingOAuthReject = reject;

    shell.openExternal(cleanAuthUrl).catch((err) => {
      pendingOAuthResolve = null;
      pendingOAuthReject = null;
      reject(err);
    });

    setTimeout(() => {
      if (pendingOAuthReject) {
        const fn = pendingOAuthReject;
        pendingOAuthResolve = null;
        pendingOAuthReject = null;
        fn(new Error('Tempo limite da autenticação OAuth expirado.'));
      }
    }, 180000);
  });
});

ipcMain.handle('cloud-fetch', async (_event, payload) => {
  const url = String(payload?.url || '').trim();
  if (!isSafeProxyUrl(url)) {
    throw new Error('URL inválida ou não permitida para cloud-fetch.');
  }
  const options = payload?.options || {};
  const method = String(options.method || 'GET').toUpperCase();
  if (!ALLOWED_PROXY_METHODS.has(method)) {
    throw new Error('Método HTTP não permitido para cloud-fetch.');
  }
  const headers = options.headers && typeof options.headers === 'object' ? { ...options.headers } : {};
  const init = { method, headers };

  if (options.bodyBase64 && method !== 'GET' && method !== 'HEAD') {
    init.body = Buffer.from(String(options.bodyBase64), 'base64');
  }

  const res = await fetch(url, init);
  const resHeaders = {};
  res.headers.forEach((value, key) => {
    resHeaders[key] = value;
  });

  let bodyBase64 = '';
  if (method !== 'HEAD') {
    const ab = await res.arrayBuffer();
    if (ab && ab.byteLength > 0) {
      bodyBase64 = Buffer.from(ab).toString('base64');
    }
  }

  return {
    status: res.status,
    headers: resHeaders,
    bodyBase64
  };
});

app.whenReady().then(async () => {
  server = await createLocalServer();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (server) {
    server.close();
    server = null;
  }
  if (process.platform !== 'darwin') app.quit();
});
