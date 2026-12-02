const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn, execSync } = require('child_process');

const APP_DIR = path.join(__dirname, '..');
const DIST_DIR = path.join(APP_DIR, 'dist');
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

function ensureBuild() {
  if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
    console.log('Build web não encontrado. Gerando APP/dist...');
    execSync('npm run build:web', { cwd: APP_DIR, stdio: 'inherit' });
  }
}

function tryLaunchElectron() {
  try {
    const electronBin = require('electron');
    if (electronBin && fs.existsSync(electronBin)) {
      const child = spawn(electronBin, [path.join(__dirname, 'main.js')], {
        cwd: APP_DIR,
        stdio: 'inherit'
      });
      child.on('exit', (code) => process.exit(code || 0));
      return true;
    }
  } catch {
    // Electron binary unavailable; fall back to native Edge/Chrome app window
  }
  return false;
}

function findDesktopBrowserApp() {
  if (process.platform === 'win32') {
    const candidates = [
      path.join(process.env['ProgramFiles(x86)'] || '', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(process.env.ProgramFiles || '', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(process.env.ProgramFiles || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(process.env['ProgramFiles(x86)'] || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome', 'Application', 'chrome.exe')
    ];
    return candidates.find((p) => p && fs.existsSync(p)) || null;
  }
  return null;
}

function startStaticServer() {
  return new Promise((resolve) => {
    let port = PREFERRED_PORT;
    const srv = http.createServer(async (req, res) => {
      const reqUrl = new URL(req.url || '/', `http://127.0.0.1:${port}`);

      if (reqUrl.pathname === '/img-proxy') {
        const targetUrl = reqUrl.searchParams.get('url') || '';
        const refUrl = reqUrl.searchParams.get('ref') || '';
        if (!/^https?:\/\//i.test(targetUrl)) {
          res.writeHead(400);
          res.end('Invalid URL');
          return;
        }
        try {
          const headers = {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
            Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
          };
          if (refUrl && /^https?:\/\//i.test(refUrl)) {
            headers.Referer = new URL(refUrl).origin + '/';
          }
          const imgRes = await fetch(targetUrl, { headers, redirect: 'follow' });
          if (!imgRes.ok) {
            res.writeHead(imgRes.status);
            res.end();
            return;
          }
          const contentType = imgRes.headers.get('content-type') || 'image/jpeg';
          const buf = Buffer.from(await imgRes.arrayBuffer());
          res.writeHead(200, {
            'Content-Type': contentType,
            'Cache-Control': 'public, max-age=86400',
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
      const filePath = path.join(DIST_DIR, relPath);
      const safePath = filePath.startsWith(DIST_DIR) ? filePath : path.join(DIST_DIR, 'index.html');
      const target =
        fs.existsSync(safePath) && fs.statSync(safePath).isFile()
          ? safePath
          : path.join(DIST_DIR, 'index.html');

      const ext = path.extname(target).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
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
  console.log(`Leituras HQ Desktop rodando em ${appUrl}`);

  const browserExe = findDesktopBrowserApp();
  if (browserExe) {
    const profileDir = path.join(APP_DIR, '.desktop-profile');
    const child = spawn(
      browserExe,
      [
        `--app=${appUrl}`,
        `--user-data-dir=${profileDir}`,
        '--window-size=1120,760',
        '--no-first-run'
      ],
      { detached: false, stdio: 'ignore' }
    );
    child.on('exit', () => {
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
