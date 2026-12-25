/** Writes sw.js with the current file list and a version made from the files' contents. */
import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, relative } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const FOLDERS = ['css', 'fonts', 'icons', 'js'];
const isServed = (path) => !path.endsWith('.txt');

async function listFiles(folder) {
  const items = await readdir(join(root, folder), { recursive: true, withFileTypes: true });
  return items.filter((item) => item.isFile()).map((item) => relative(root, join(item.parentPath, item.name)));
}

export async function buildServiceWorker() {
  const nested = (await Promise.all(FOLDERS.map(listFiles))).flat().filter(isServed).sort();
  const files = ['index.html', 'manifest.webmanifest', ...nested];
  const template = await readFile(join(root, 'scripts/sw.template.js'), 'utf8');

  const hash = createHash('sha256').update(template);
  for (const file of files) hash.update(file).update(await readFile(join(root, file)));

  const urls = ['./', ...files.slice(1)];
  return template
    .replace('__VERSION__', hash.digest('hex').slice(0, 12))
    .replace('__FILES__', JSON.stringify(urls, null, 2));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await writeFile(join(root, 'sw.js'), await buildServiceWorker());
}
