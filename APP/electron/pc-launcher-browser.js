const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { isSafeHttpUrl } = require('./security');

const APP_DIR = path.join(__dirname, '..');
const DIST_DIR = path.join(APP_DIR, 'dist');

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

function openInDefaultBrowser(targetUrl) {
  const cleanUrl = String(targetUrl || '').trim();
  if (!isSafeHttpUrl(cleanUrl)) return;
  if (process.platform === 'win32') {
    spawn('rundll32.exe', ['url.dll,FileProtocolHandler', cleanUrl], {
      detached: true,
      stdio: 'ignore'
    }).unref();
  } else if (process.platform === 'darwin') {
    spawn('open', [cleanUrl], { detached: true, stdio: 'ignore' }).unref();
  } else {
    spawn('xdg-open', [cleanUrl], { detached: true, stdio: 'ignore' }).unref();
  }
}


function refreshBrowserFaviconCache(profileDir) {
  try {
    const faviconsDb = path.join(profileDir, 'Default', 'Favicons');
    if (!fs.existsSync(faviconsDb)) return;

    const iconCandidates = [
      path.join(APP_DIR, 'public', 'favicon.ico'),
      path.join(APP_DIR, 'assets', 'icon.png'),
      path.join(APP_DIR, 'assets', 'favicon.png'),
      path.join(__dirname, 'pc-launcher.js'),
      path.join(DIST_DIR, 'favicon.ico')
    ];
    const newestIconMtime = iconCandidates.reduce((latest, iconPath) => {
      if (!fs.existsSync(iconPath)) return latest;
      return Math.max(latest, fs.statSync(iconPath).mtimeMs);
    }, 0);

    if (newestIconMtime > 0 && fs.statSync(faviconsDb).mtimeMs < newestIconMtime) {
      for (const file of [faviconsDb, `${faviconsDb}-journal`]) {
        if (fs.existsSync(file)) {
          fs.unlinkSync(file);
        }
      }
    }
  } catch {
    // Ignore errors if the profile favicon DB is locked or inaccessible
  }
}


module.exports = {
  tryLaunchElectron,
  findDesktopBrowserApp,
  openInDefaultBrowser,
  refreshBrowserFaviconCache
};
