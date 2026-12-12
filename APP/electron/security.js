const path = require('path');

const ALLOWED_PROXY_METHODS = new Set([
  'GET',
  'HEAD',
  'POST',
  'PUT',
  'DELETE',
  'PATCH',
  'PROPFIND',
  'MKCOL',
  'MOVE',
  'COPY',
  'OPTIONS'
]);

function isSafeHttpUrl(rawUrl) {
  const clean = String(rawUrl || '').trim();
  if (!clean) return false;
  try {
    const parsed = new URL(clean);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isLoopbackHost(hostname) {
  const host = String(hostname || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (host === 'localhost' || host === '::1' || host === '0.0.0.0') return true;
  if (host === '127.0.0.1' || host.startsWith('127.')) return true;
  if (host.startsWith('::ffff:127.')) return true;
  return false;
}

function isSafeProxyUrl(rawUrl) {
  if (!isSafeHttpUrl(rawUrl)) return false;
  try {
    const parsed = new URL(String(rawUrl).trim());
    return !isLoopbackHost(parsed.hostname);
  } catch {
    return false;
  }
}

function resolveSafeStaticPath(baseDir, relPath, fallbackFile = 'index.html') {
  const cleanRel = String(relPath || '/').replace(/^\/+/, '');
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, cleanRel);
  if (resolvedTarget === resolvedBase || resolvedTarget.startsWith(resolvedBase + path.sep)) {
    return resolvedTarget;
  }
  return path.join(resolvedBase, fallbackFile);
}

function readRequestBody(req, maxBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        req.destroy();
        reject(new Error('Payload too large'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      resolve(Buffer.concat(chunks).toString('utf8'));
    });
    req.on('error', reject);
  });
}

module.exports = {
  ALLOWED_PROXY_METHODS,
  isSafeHttpUrl,
  isLoopbackHost,
  isSafeProxyUrl,
  resolveSafeStaticPath,
  readRequestBody
};
