(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.ChapTrackCloud = root.ChapTrackCloud || {};
  root.ChapTrackCloud.pack = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const MAGIC = new Uint8Array([0x43, 0x54, 0x50, 0x4b]); // "CTPK"
  const FORMAT_VERSION = 1;
  const FLAG_GZIP = 0x01;
  const FLAG_ENCRYPTED = 0x02;
  const PBKDF2_ITERATIONS = 100000;
  const SALT_LEN = 16;
  const IV_LEN = 12;

  const getCrypto = () => {
    if (typeof globalThis !== 'undefined' && globalThis.crypto) return globalThis.crypto;
    if (typeof crypto !== 'undefined') return crypto;
    return null;
  };

  const hasWebStreamsGzip = () =>
    typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';

  const concatBytes = (...arrays) => {
    const total = arrays.reduce((sum, a) => sum + a.length, 0);
    const out = new Uint8Array(total);
    let offset = 0;
    for (const a of arrays) {
      out.set(a, offset);
      offset += a.length;
    }
    return out;
  };

  const hasGzipHook = () =>
    typeof globalThis !== 'undefined' && typeof globalThis.__CHAPTRACK_GZIP__ === 'function';

  const hasGunzipHook = () =>
    typeof globalThis !== 'undefined' && typeof globalThis.__CHAPTRACK_GUNZIP__ === 'function';

  const gzipBytes = async (bytes) => {
    if (typeof CompressionStream === 'function') {
      const cs = new CompressionStream('gzip');
      const writer = cs.writable.getWriter();
      const writePromise = writer.write(bytes).then(() => writer.close());
      const chunks = [];
      const reader = cs.readable.getReader();
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value) chunks.push(value);
      }
      await writePromise;
      return { bytes: concatBytes(...chunks), compressed: true };
    }
    if (hasGzipHook()) {
      const out = await globalThis.__CHAPTRACK_GZIP__(bytes);
      return { bytes: out instanceof Uint8Array ? out : new Uint8Array(out), compressed: true };
    }
    return { bytes, compressed: false };
  };

  const gunzipBytes = async (bytes) => {
    if (typeof DecompressionStream === 'function') {
      const ds = new DecompressionStream('gzip');
      const writer = ds.writable.getWriter();
      const writePromise = writer.write(bytes).then(() => writer.close());
      const chunks = [];
      const reader = ds.readable.getReader();
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value) chunks.push(value);
      }
      await writePromise;
      return concatBytes(...chunks);
    }
    if (hasGunzipHook()) {
      const out = await globalThis.__CHAPTRACK_GUNZIP__(bytes);
      return out instanceof Uint8Array ? out : new Uint8Array(out);
    }
    throw new Error('GZIP_UNSUPPORTED: DecompressionStream unavailable in this runtime.');
  };

  const deriveAesKeyFromPin = async (pin, salt) => {
    const c = getCrypto();
    if (!c || !c.subtle) {
      throw new Error('CRYPTO_UNAVAILABLE: WebCrypto SubtleCrypto is required for encryption.');
    }
    const enc = new TextEncoder();
    const baseKey = await c.subtle.importKey(
      'raw',
      enc.encode(String(pin)),
      { name: 'PBKDF2' },
      false,
      ['deriveKey']
    );
    return c.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt,
        iterations: PBKDF2_ITERATIONS,
        hash: 'SHA-256'
      },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  };

  const createEnvelope = (data = {}) => ({
    format: FORMAT_VERSION,
    writtenAt: Number(data.writtenAt) || Date.now(),
    deviceId: String(data.deviceId || ''),
    readings: Array.isArray(data.readings) ? data.readings : [],
    searchEngines: Array.isArray(data.searchEngines) ? data.searchEngines : [],
    rules: data.rules && typeof data.rules === 'object' ? data.rules : null,
    notifications: Array.isArray(data.notifications) ? data.notifications : []
  });

  const packEnvelope = async (data, options = {}) => {
    const { encrypt = false, pin = null, gzip = true } = options;
    const envelope = createEnvelope(data);
    const jsonBytes = new TextEncoder().encode(JSON.stringify(envelope));

    let payload = jsonBytes;
    let flags = 0;

    if (gzip) {
      const gz = await gzipBytes(jsonBytes);
      payload = gz.bytes;
      if (gz.compressed) flags |= FLAG_GZIP;
    }

    if (encrypt) {
      const cleanPin = String(pin || '').trim();
      if (!cleanPin) {
        const err = new Error('Defina um PIN em Segurança antes de ativar a criptografia na nuvem.');
        err.code = 'PIN_REQUIRED';
        throw err;
      }
      const c = getCrypto();
      if (!c || !c.subtle) {
        const err = new Error('WebCrypto indisponível neste ambiente.');
        err.code = 'CRYPTO_UNAVAILABLE';
        throw err;
      }
      const salt = c.getRandomValues(new Uint8Array(SALT_LEN));
      const iv = c.getRandomValues(new Uint8Array(IV_LEN));
      const key = await deriveAesKeyFromPin(cleanPin, salt);
      const cipherBuf = await c.subtle.encrypt({ name: 'AES-GCM', iv }, key, payload);
      flags |= FLAG_ENCRYPTED;
      const header = new Uint8Array([MAGIC[0], MAGIC[1], MAGIC[2], MAGIC[3], FORMAT_VERSION, flags]);
      return concatBytes(header, salt, iv, new Uint8Array(cipherBuf));
    }

    const header = new Uint8Array([MAGIC[0], MAGIC[1], MAGIC[2], MAGIC[3], FORMAT_VERSION, flags]);
    return concatBytes(header, payload);
  };

  const isCtpackHeader = (bytes) =>
    bytes &&
    bytes.length >= 6 &&
    bytes[0] === MAGIC[0] &&
    bytes[1] === MAGIC[1] &&
    bytes[2] === MAGIC[2] &&
    bytes[3] === MAGIC[3];

  const unpackEnvelope = async (input, options = {}) => {
    const { pin = null } = options;
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input || []);
    if (!bytes.length) return null;

    if (!isCtpackHeader(bytes)) {
      // Fallback: plain JSON envelope
      const txt = new TextDecoder().decode(bytes).trim();
      if (txt.startsWith('{')) {
        return { envelope: createEnvelope(JSON.parse(txt)), encrypted: false, compressed: false };
      }
      const err = new Error('Formato de arquivo de sincronização inválido.');
      err.code = 'INVALID_FORMAT';
      throw err;
    }

    const version = bytes[4];
    if (version !== FORMAT_VERSION) {
      const err = new Error(`Versão do pacote não suportada: ${version}`);
      err.code = 'UNSUPPORTED_VERSION';
      throw err;
    }

    const flags = bytes[5];
    const isCompressed = Boolean(flags & FLAG_GZIP);
    const isEncrypted = Boolean(flags & FLAG_ENCRYPTED);
    let payload = bytes.slice(6);

    if (isEncrypted) {
      const cleanPin = String(pin || '').trim();
      if (!cleanPin) {
        const err = new Error('Este arquivo na nuvem está criptografado. Informe seu PIN para descriptografar.');
        err.code = 'PIN_REQUIRED';
        throw err;
      }
      if (payload.length <= SALT_LEN + IV_LEN) {
        const err = new Error('Arquivo criptografado corrompido.');
        err.code = 'CORRUPTED_DATA';
        throw err;
      }
      const salt = payload.slice(0, SALT_LEN);
      const iv = payload.slice(SALT_LEN, SALT_LEN + IV_LEN);
      const ciphertext = payload.slice(SALT_LEN + IV_LEN);
      try {
        const c = getCrypto();
        const key = await deriveAesKeyFromPin(cleanPin, salt);
        const plainBuf = await c.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
        payload = new Uint8Array(plainBuf);
      } catch {
        const err = new Error('PIN incorreto ou arquivo corrompido.');
        err.code = 'INVALID_PIN';
        throw err;
      }
    }

    if (isCompressed) {
      payload = await gunzipBytes(payload);
    }

    const jsonText = new TextDecoder().decode(payload);
    const parsed = JSON.parse(jsonText);
    return {
      envelope: createEnvelope(parsed),
      encrypted: isEncrypted,
      compressed: isCompressed
    };
  };

  return {
    FORMAT_VERSION,
    FLAG_GZIP,
    FLAG_ENCRYPTED,
    createEnvelope,
    packEnvelope,
    unpackEnvelope,
    isCtpackHeader
  };
});
