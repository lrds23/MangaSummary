const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn, execSync } = require('child_process');
const {
  ALLOWED_PROXY_METHODS,
  isSafeHttpUrl,
  isSafeProxyUrl,
  resolveSafeStaticPath,
  readRequestBody
} = require('./security');

const APP_DIR = path.join(__dirname, '..');
const DIST_DIR = path.join(APP_DIR, 'dist');
const IMG_CACHE_DIR = path.join(APP_DIR, '.image-cache');
const PREFERRED_PORT = 48723;
let pendingAuthTokens = null;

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

function ensureBuild() {
  if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
    console.log('Build web não encontrado. Gerando APP/dist...');
    execSync('npm run build:web', { cwd: APP_DIR, stdio: 'inherit' });
  }
}


const {
  tryLaunchElectron,
  findDesktopBrowserApp,
  openInDefaultBrowser,
  refreshBrowserFaviconCache
} = require('./pc-launcher-browser');

function startStaticServer() {
  return new Promise((resolve) => {
    let port = PREFERRED_PORT;
    const srv = http.createServer(async (req, res) => {
      const reqUrl = new URL(req.url || '/', `http://127.0.0.1:${port}`);

      if (reqUrl.pathname === '/debug-log' && req.method === 'POST') {
        try {
          const body = await readRequestBody(req, 16 * 1024);
          const { line } = JSON.parse(body || '{}');
          if (line) {
            const cleanLine = String(line).replace(/[\r\n\x00-\x1f\x7f]/g, ' ').slice(0, 2000);
            const logsDir = path.join(APP_DIR, 'logs');
            if (!fs.existsSync(logsDir)) fs.mkdirSync(logsDir, { recursive: true });
            fs.appendFileSync(path.join(logsDir, 'app-debug.log'), cleanLine + '\n', 'utf8');
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end('{"ok":true}');
        } catch {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end('{"ok":false}');
        }
        return;
      }

      if (reqUrl.pathname === '/auth/open' && req.method === 'POST') {
        try {
          const body = await readRequestBody(req, 16 * 1024);
          const { authUrl } = JSON.parse(body || '{}');
          if (isSafeHttpUrl(authUrl)) {
            pendingAuthTokens = null;
            openInDefaultBrowser(authUrl);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end('{"ok":true}');
          } else {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end('{"error":"Invalid authUrl"}');
          }
        } catch {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end('{"error":"Bad request"}');
        }
        return;
      }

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
        try {
          const body = await readRequestBody(req, 64 * 1024);
          const parsed = JSON.parse(body || '{}');
          pendingAuthTokens = parsed.hash || parsed.query || '';
        } catch {
          pendingAuthTokens = '';
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end('{"ok":true}');
        return;
      }

      if (reqUrl.pathname === '/auth/poll') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        if (pendingAuthTokens) {
          const tok = pendingAuthTokens;
          pendingAuthTokens = null;
          res.end(JSON.stringify({ ready: true, tokenUrl: tok }));
        } else {
          res.end(JSON.stringify({ ready: false }));
        }
        return;
      }

      if (reqUrl.pathname === '/cloud-proxy' && req.method === 'POST') {
        try {
          const body = await readRequestBody(req, 50 * 1024 * 1024);
          const parsed = JSON.parse(body || '{}');
          const targetUrl = String(parsed.url || '').trim();
          if (!isSafeProxyUrl(targetUrl)) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Invalid or disallowed URL' }));
            return;
          }
          const method = String(parsed.method || 'GET').toUpperCase();
          if (!ALLOWED_PROXY_METHODS.has(method)) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Method not allowed' }));
            return;
          }
          const headers = parsed.headers && typeof parsed.headers === 'object' ? { ...parsed.headers } : {};
          const init = { method, headers };
          if (parsed.bodyBase64 && method !== 'GET' && method !== 'HEAD') {
            init.body = Buffer.from(String(parsed.bodyBase64), 'base64');
          }
          const proxyRes = await fetch(targetUrl, init);
          const resHeaders = {};
          proxyRes.headers.forEach((value, key) => {
            resHeaders[key] = value;
          });
          let bodyBase64 = '';
          if (method !== 'HEAD') {
            const ab = await proxyRes.arrayBuffer();
            if (ab && ab.byteLength > 0) {
              bodyBase64 = Buffer.from(ab).toString('base64');
            }
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ status: proxyRes.status, headers: resHeaders, bodyBase64 }));
        } catch (err) {
          res.writeHead(502, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: err?.message || 'Cloud proxy error' }));
        }
        return;
      }

      if (reqUrl.pathname === '/img-proxy') {
        const targetUrl = reqUrl.searchParams.get('url') || '';
        const refUrl = reqUrl.searchParams.get('ref') || '';
        const forceRefresh = reqUrl.searchParams.get('refresh') === '1';
        if (!isSafeProxyUrl(targetUrl)) {
          res.writeHead(400);
          res.end('Invalid URL');
          return;
        }
        try {
          if (!fs.existsSync(IMG_CACHE_DIR)) {
            fs.mkdirSync(IMG_CACHE_DIR, { recursive: true });
          }
          const cacheHash = crypto.createHash('sha1').update(targetUrl).digest('hex');
          const dataFile = path.join(IMG_CACHE_DIR, `${cacheHash}.bin`);
          const metaFile = path.join(IMG_CACHE_DIR, `${cacheHash}.json`);

          if (!forceRefresh && fs.existsSync(dataFile) && fs.existsSync(metaFile)) {
            try {
              const meta = JSON.parse(fs.readFileSync(metaFile, 'utf8'));
              const cachedBuf = fs.readFileSync(dataFile);
              res.writeHead(200, {
                'Content-Type': meta.contentType || 'image/jpeg',
                'Cache-Control': 'public, max-age=31536000, immutable',
              });
              res.end(cachedBuf);
              return;
            } catch {
              // Fall through to fresh fetch
            }
          }

          const headers = {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
            Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
          };
          if (isSafeHttpUrl(refUrl)) {
            headers.Referer = new URL(refUrl).origin + '/';
          }
          let imgRes = null;
          try {
            imgRes = await fetch(targetUrl, { headers, redirect: 'follow' });
          } catch {
            imgRes = null;
          }
          if (!imgRes || !imgRes.ok) {
            try {
              const wsrvUrl = `https://wsrv.nl/?url=${encodeURIComponent(targetUrl)}&w=400&output=webp`;
              imgRes = await fetch(wsrvUrl, { redirect: 'follow' });
            } catch {
              imgRes = null;
            }
          }
          if (!imgRes || !imgRes.ok) {
            res.writeHead(imgRes ? imgRes.status : 502);
            res.end();
            return;
          }
          const contentType = imgRes.headers.get('content-type') || 'image/jpeg';
          const buf = Buffer.from(await imgRes.arrayBuffer());
          try {
            fs.writeFileSync(dataFile, buf);
            fs.writeFileSync(metaFile, JSON.stringify({ contentType, url: targetUrl, ts: Date.now() }));
          } catch {
            // Ignore disk cache write errors
          }
          res.writeHead(200, {
            'Content-Type': contentType,
            'Cache-Control': forceRefresh ? 'no-cache' : 'public, max-age=31536000, immutable',
          });
          res.end(buf);
        } catch {
          res.writeHead(502);
          res.end();
        }
        return;
      }

      let relPath = decodeURIComponent(reqUrl.pathname);
      if (relPath === '/') relPath = '/index.html';

      if (relPath === '/pc-icon-256.png' || relPath === '/pc-icon-1024.png') {
        const assetName = relPath === '/pc-icon-1024.png' ? 'icon.png' : 'favicon.png';
        const assetPath = path.join(APP_DIR, 'assets', assetName);
        if (fs.existsSync(assetPath)) {
          res.writeHead(200, {
            'Content-Type': 'image/png',
            'Cache-Control': 'no-store, no-cache, must-revalidate'
          });
          fs.createReadStream(assetPath).pipe(res);
          return;
        }
      }

      const safePath = resolveSafeStaticPath(DIST_DIR, relPath);
      const target =
        fs.existsSync(safePath) && fs.statSync(safePath).isFile()
          ? safePath
          : path.join(DIST_DIR, 'index.html');

      const ext = path.extname(target).toLowerCase();
      const headers = { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' };
      if (ext === '.html' || ext === '.ico' || ext === '.png') {
        headers['Cache-Control'] = 'no-store, no-cache, must-revalidate';
      }
      if (ext === '.html' && path.basename(target) === 'index.html') {
        try {
          let html = fs.readFileSync(target, 'utf8');
          if (!html.includes('/pc-icon-256.png')) {
            const iconTags =
              '<link rel="icon" type="image/png" sizes="256x256" href="/pc-icon-256.png?v=3" />' +
              '<link rel="icon" type="image/png" sizes="1024x1024" href="/pc-icon-1024.png?v=3" />';
            html = html.replace('</head>', `${iconTags}</head>`);
          }
          res.writeHead(200, headers);
          res.end(html);
          return;
        } catch {
          // Fall through to stream
        }
      }
      res.writeHead(200, headers);
      fs.createReadStream(target).pipe(res);
    });

    srv.on('error', () => {
      srv.listen(0, '127.0.0.1', () => {
        port = srv.address().port;
        resolve({ srv, port });
      });
    });

    srv.listen(PREFERRED_PORT, '127.0.0.1', () => {
      port = srv.address().port;
      resolve({ srv, port });
    });
  });
}


async function main() {
  ensureBuild();

  if (process.argv.includes('--check')) {
    console.log('PC_LAUNCHER_OK');
    return;
  }

  if (tryLaunchElectron()) {
    return;
  }

  const { srv, port } = await startStaticServer();
  const appUrl = `http://127.0.0.1:${port}/`;
  console.log(`ChapTrack Desktop rodando em ${appUrl}`);

  const browserExe = findDesktopBrowserApp();
  if (browserExe) {
    const profileDir = path.join(APP_DIR, '.desktop-profile');
    refreshBrowserFaviconCache(profileDir);
    const launchedAt = Date.now();
    const child = spawn(
      browserExe,
      [
        `--app=${appUrl}`,
        `--user-data-dir=${profileDir}`,
        '--new-window',
        '--window-size=1120,760',
        '--no-first-run'
      ],
      { detached: false, stdio: 'ignore' }
    );
    child.on('exit', () => {
      if (Date.now() - launchedAt < 2500) {
        console.log('Servidor mantido ativo para a janela do app (pressione Ctrl+C para encerrar).');
        return;
      }
      srv.close();
      process.exit(0);
    });
  } else {
    console.log(`Abra ${appUrl} no seu navegador.`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

