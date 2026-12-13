import { copyFile, cp, mkdir, readFile, writeFile } from 'node:fs/promises';

const sdk = 'node_modules/@supabase/supabase-js/dist/umd/supabase.js';
await mkdir('dist', { recursive: true });
for (const path of ['css', 'js', 'icons', 'logo.jpg', 'ccis.jpg']) {
  await cp(path, 'dist/' + path, { recursive: true });
}
await copyFile(sdk, 'dist/js/supabase.js');
const html = await readFile('index.html', 'utf8');
await writeFile('dist/index.html', html.replace(sdk, 'js/supabase.js'));
