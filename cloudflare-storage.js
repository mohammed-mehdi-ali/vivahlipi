import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';

// Private D1-backed storage. Chunks keep individual rows below D1's row limit.
export function createCloudflareStorage(dataDir, db) {
  const missing = () => Object.assign(new Error('File not found.'), {code:'ENOENT'});
  const keyFor = file => {
    const resolved = path.resolve(String(file));
    if (!resolved.startsWith(dataDir + path.sep)) throw missing();
    return path.relative(dataDir, resolved).split(path.sep).join('/');
  };
  async function read(key) {
    const result = await db.prepare(`SELECT f.version, c.part, c.content FROM storage_files f
      JOIN storage_chunks c ON c.path = f.path AND c.version = f.version
      WHERE f.path = ? ORDER BY c.part`).bind(key).all();
    if (!result.results.length) return null;
    return {version:result.results[0].version, bytes:Buffer.from(result.results.map(r => r.content).join(''), 'base64')};
  }
  async function change(key, update, exclusive = false) {
    for (let attempt=0; attempt<8; attempt++) {
      const previous = await read(key);
      if (exclusive && previous) throw Object.assign(new Error('File exists.'), {code:'EEXIST'});
      const bytes = Buffer.from(await update(previous?.bytes || null));
      const encoded = bytes.toString('base64'), version = randomBytes(16).toString('hex');
      const statements = [previous
        ? db.prepare('UPDATE storage_files SET version = ? WHERE path = ? AND version = ?').bind(version, key, previous.version)
        : db.prepare('INSERT OR IGNORE INTO storage_files (path, version) VALUES (?, ?)').bind(key, version)];
      for (let offset=0, part=0; offset<Math.max(1,encoded.length); offset+=512000, part++) {
        statements.push(db.prepare(`INSERT INTO storage_chunks (path, version, part, content)
          SELECT ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM storage_files WHERE path = ? AND version = ?)`)
          .bind(key, version, part, encoded.slice(offset,offset+512000), key, version));
      }
      if (previous) statements.push(db.prepare(`DELETE FROM storage_chunks WHERE path = ? AND version = ?
        AND EXISTS (SELECT 1 FROM storage_files WHERE path = ? AND version = ?)`)
        .bind(key, previous.version, key, version));
      const results = await db.batch(statements);
      if (results[0].meta.changes) return bytes;
    }
    throw Object.assign(new Error('Please try again.'), {status:503});
  }
  const fs = {
    async mkdir() {},
    async readFile(file, opts) {
      const value = await read(keyFor(file));
      if (!value) throw missing();
      const encoding = typeof opts === 'string' ? opts : opts?.encoding;
      return encoding ? value.bytes.toString(encoding) : value.bytes;
    },
    async writeFile(file, value, opts={}) { await change(keyFor(file), () => value, opts.flag === 'wx'); },
    async appendFile(file, value) { await change(keyFor(file), old => Buffer.concat([old || Buffer.alloc(0), Buffer.from(value)])); },
    async unlink(file) {
      const key = keyFor(file);
      const result = await db.batch([
        db.prepare('DELETE FROM storage_chunks WHERE path = ?').bind(key),
        db.prepare('DELETE FROM storage_files WHERE path = ?').bind(key)
      ]);
      if (!result[1].meta.changes) throw missing();
    },
    async rename(from, to) {
      const value = await fs.readFile(from);
      await fs.writeFile(to, value);
      await fs.unlink(from);
    },
    async updateJson(file, update, fallback) {
      const bytes = await change(keyFor(file), old => Buffer.from(JSON.stringify(update(old ? JSON.parse(old.toString()) : fallback), null, 2)));
      return JSON.parse(bytes.toString());
    }
  };
  async function databaseLimit(key, maximum, duration) {
    const hash = createHash('sha256').update(key).digest('hex');
    const expires = (Math.floor(Date.now()/duration)+1)*duration;
    const row = await db.prepare(`INSERT INTO rate_limits (key, expires, count) VALUES (?, ?, 1)
      ON CONFLICT(key, expires) DO UPDATE SET count = count + 1 RETURNING count`)
      .bind(hash, expires).first();
    return row.count <= maximum;
  }
  return {fs, cloud:true, databaseLimit};
}
