(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.ChapTrackCloud = root.ChapTrackCloud || {};
  root.ChapTrackCloud.sync = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  const getPack = () => {
    if (root.ChapTrackCloud && root.ChapTrackCloud.pack) return root.ChapTrackCloud.pack;
    if (typeof require === 'function') return require('./pack.js');
    throw new Error('ChapTrackCloud.pack not loaded');
  };

  const getMerge = () => {
    if (root.ChapTrackCloud && root.ChapTrackCloud.merge) return root.ChapTrackCloud.merge;
    if (typeof require === 'function') return require('./merge.js');
    throw new Error('ChapTrackCloud.merge not loaded');
  };

  const MAX_ETAG_RETRIES = 3;

  const isPreconditionError = (err) => {
    if (!err) return false;
    return Number(err.status) === 412 || err.code === 'ETAG_MISMATCH' || err.code === 'CONFLICT';
  };

  /**
   * Executes sync / push / pull against a file-based cloud provider.
   * Provider interface:
   *   - read(): Promise<{ exists: boolean, bytes: Uint8Array | null, etag?: string | null }>
   *   - write(bytes: Uint8Array, { ifMatch?: string | null }): Promise<{ etag?: string | null }>
   */
  const runFileSync = async ({
    provider,
    localData,
    mode = 'sync',
    pin = null,
    encrypt = false,
    deviceId = ''
  }) => {
    if (!provider || typeof provider.read !== 'function' || typeof provider.write !== 'function') {
      throw new Error('Provedor de nuvem inválido.');
    }

    const pack = getPack();
    const merge = getMerge();
    const localEnv = pack.createEnvelope({ ...localData, deviceId });

    let lastError = null;

    for (let attempt = 1; attempt <= MAX_ETAG_RETRIES; attempt++) {
      const remote = await provider.read();
      let remoteEnv = null;

      if (remote && remote.exists && remote.bytes && remote.bytes.length > 0) {
        const unpacked = await pack.unpackEnvelope(remote.bytes, { pin });
        remoteEnv = unpacked ? unpacked.envelope : null;
      }

      const { merged, remoteNeedsWrite, localChanged } = merge.mergeEnvelopes(
        localEnv,
        remoteEnv,
        mode
      );

      const shouldWrite =
        mode === 'push' ? true : !remote || !remote.exists || remoteNeedsWrite;

      if (!shouldWrite) {
        return {
          synced: true,
          mode,
          merged,
          wroteRemote: false,
          localChanged,
          etag: remote?.etag || null,
          attempts: attempt
        };
      }

      const packedBytes = await pack.packEnvelope(merged, { encrypt, pin });

      try {
        const writeRes = await provider.write(packedBytes, {
          ifMatch: remote && remote.exists ? remote.etag || null : null
        });
        return {
          synced: true,
          mode,
          merged,
          wroteRemote: true,
          localChanged,
          etag: writeRes?.etag || null,
          attempts: attempt
        };
      } catch (err) {
        lastError = err;
        if (isPreconditionError(err) && attempt < MAX_ETAG_RETRIES) {
          continue;
        }
        throw err;
      }
    }

    throw lastError || new Error('Falha ao gravar arquivo na nuvem após 3 tentativas (HTTP 412).');
  };

  return {
    MAX_ETAG_RETRIES,
    runFileSync
  };
});
