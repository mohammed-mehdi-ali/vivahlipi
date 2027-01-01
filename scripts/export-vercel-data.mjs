import { list, get } from '@vercel/blob';
import { randomBytes } from 'node:crypto';
import { writeFile } from 'node:fs/promises';

if (!process.env.BLOB_READ_WRITE_TOKEN) throw new Error('Production Blob access is unavailable.');
const statements = [];
let cursor, count = 0;
const quote = value => "'" + value.replaceAll("'", "''") + "'";
do {
  const page = await list({prefix:'production/files/', ...(cursor ? {cursor} : {})});
  for (const blob of page.blobs) {
    const path = blob.pathname.slice('production/files/'.length);
    if (!path || path.includes('..') || path.startsWith('/')) throw new Error('Unexpected storage path.');
    const result = await get(blob.pathname, {access:'private', useCache:false});
    if (!result) throw new Error('Could not read a stored file.');
    let bytes = Buffer.from(await new Response(result.stream).arrayBuffer());
    if (path === 'site-settings.json') {
      const settings = JSON.parse(bytes.toString('utf8'));
      if (settings.brand === 'Ritovelle') settings.brand = 'VivahLipi';
      bytes = Buffer.from(JSON.stringify(settings, null, 2));
    }
    const version = randomBytes(16).toString('hex'), encoded = bytes.toString('base64');
    statements.push(`INSERT INTO storage_files (path,version) VALUES (${quote(path)},${quote(version)});`);
    for (let offset=0, part=0; offset<Math.max(1,encoded.length); offset+=64000,part++) {
      statements.push(`INSERT INTO storage_chunks (path,version,part,content) VALUES (${quote(path)},${quote(version)},${part},${quote(encoded.slice(offset,offset+64000))});`);
    }
    count++;
  }
  cursor = page.hasMore ? page.cursor : undefined;
} while (cursor);
await writeFile('.secrets/vivahlipi-migration.sql', statements.join('\n') + '\n', {mode:0o600});
console.log(`Exported ${count} private files for migration.`);
