import { promises as disk } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createCloudflareStorage } from './cloudflare-storage.js';

export async function createStorage(dataDir) {
  const cloudflare = globalThis[Symbol.for('vivahlipi.cloudflare')];
  if (cloudflare) return createCloudflareStorage(dataDir, cloudflare.DB);
  if (process.env.VERCEL !== '1' && !process.env.BLOB_READ_WRITE_TOKEN && !process.env.BLOB_STORE_ID)
    return {fs:disk, cloud:false, databaseLimit:null};
  const {get, put, del, BlobNotFoundError} = await import('@vercel/blob');
  const namespace = process.env.STORAGE_NAMESPACE || (process.env.VERCEL_ENV === 'production' ? 'production' : 'preview');
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(namespace)) throw new Error('Invalid STORAGE_NAMESPACE.');
  const isData = file => {
    const resolved = path.resolve(String(file));
    return resolved === dataDir || resolved.startsWith(dataDir + path.sep);
  };
  const keyFor = file => namespace + '/files/' + path.relative(dataDir, path.resolve(String(file))).split(path.sep).join('/');
  const missing = () => Object.assign(new Error('File not found.'), {code:'ENOENT'});
  const options = {access:'private', contentType:'application/octet-stream', addRandomSuffix:false};
  async function readBlob(key) {
    try {
      const result = await get(key, {access:'private', useCache:false});
      if (!result) return null;
      return {bytes:Buffer.from(await new Response(result.stream).arrayBuffer()), etag:result.blob.etag};
    } catch (error) {
      if (error instanceof BlobNotFoundError) return null;
      throw error;
    }
  }
  async function updateBlob(key, change, ttlDays) {
    for (let attempt=0; attempt<8; attempt++) {
      const previous = await readBlob(key);
      const next = await change(previous?.bytes || null);
      try {
        await put(key, next, {...options, ...(previous ? {ifMatch:previous.etag} : {}), ...(ttlDays ? {ttlDays} : {})});
        return next;
      } catch (error) {
        const latest = await readBlob(key);
        if ((!previous && latest) || (previous && latest && previous.etag !== latest.etag)) continue;
        throw error;
      }
    }
    throw Object.assign(new Error('Please try again.'), {status:503});
  }
  const fs = {
    async mkdir(file, opts) { if (!isData(file)) return disk.mkdir(file, opts); },
    async readFile(file, opts) {
      if (!isData(file)) return disk.readFile(file, opts);
      const result = await readBlob(keyFor(file));
      if (!result) throw missing();
      const encoding = typeof opts === 'string' ? opts : opts?.encoding;
      return encoding ? result.bytes.toString(encoding) : result.bytes;
    },
    async writeFile(file, value, opts = {}) {
      if (!isData(file)) return disk.writeFile(file, value, opts);
      await put(keyFor(file), Buffer.isBuffer(value) ? value : Buffer.from(value), {...options, allowOverwrite:opts.flag !== 'wx'});
    },
    async appendFile(file, value, opts) {
      if (!isData(file)) return disk.appendFile(file, value, opts);
      const bytes = Buffer.isBuffer(value) ? value : Buffer.from(value);
      await updateBlob(keyFor(file), previous => Buffer.concat([previous || Buffer.alloc(0), bytes]));
    },
    async unlink(file) {
      if (!isData(file)) return disk.unlink(file);
      try { await del(keyFor(file)); }
      catch (error) { if (error instanceof BlobNotFoundError) throw missing(); throw error; }
    },
    async updateJson(file, change, fallback) {
      const result = await updateBlob(keyFor(file), previous => {
        const next = change(previous ? JSON.parse(previous.toString('utf8')) : fallback);
        return Buffer.from(JSON.stringify(next, null, 2));
      });
      return JSON.parse(result.toString('utf8'));
    },
    async rename(from, to) {
      if (!isData(from) || !isData(to)) return disk.rename(from, to);
      const result = await readBlob(keyFor(from));
      if (!result) throw missing();
      await put(keyFor(to), result.bytes, {...options, allowOverwrite:true});
      await del(keyFor(from));
    }
  };
  async function databaseLimit(key, maximum, duration) {
    const hash = createHash('sha256').update(key).digest('hex');
    const window = Math.floor(Date.now()/duration);
    const result = await updateBlob(namespace + '/limits/' + hash + '-' + window, previous =>
      Buffer.from(String((previous ? Number(previous.toString()) : 0) + 1)), 1);
    return Number(result.toString()) <= maximum;
  }
  return {fs, cloud:true, databaseLimit};
}
