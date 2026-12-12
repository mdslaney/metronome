import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [{
    name: 'precache-app-shell',
    apply: 'build',
    async writeBundle({ dir }) {
      const worker = await readFile(new URL('./service-worker.js', import.meta.url), 'utf8');
      const entries = await readdir(dir, { recursive: true, withFileTypes: true });
      const paths = entries
        .filter((entry) => entry.isFile())
        .map((entry) => relative(dir, join(entry.parentPath, entry.name)))
        .filter((path) => path !== 'sw.js')
        .sort();
      const precache = paths.map((path) => path.split(sep).map(encodeURIComponent).join('/'));

      const hash = createHash('sha256').update(worker).update(JSON.stringify(precache));
      for (const path of paths) {
        hash.update(createHash('sha256').update(await readFile(join(dir, path))).digest());
      }

      const build = JSON.stringify({ release: hash.digest('hex'), precache });
      await writeFile(join(dir, 'sw.js'), `const build = ${build};\n${worker}`);
    },
  }],
});
