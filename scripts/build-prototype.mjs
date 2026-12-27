import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { build } from 'vite';

const target = resolve(process.argv[2] || 'dist-prototype/Cenotvor-prototyp.html');
const result = await build({
  mode: 'prototype',
  base: './',
  publicDir: false,
  build: {
    write: false,
    cssCodeSplit: false,
    modulePreload: false,
    rollupOptions: { output: { inlineDynamicImports: true } }
  }
});

const outputs = Array.isArray(result) ? result.flatMap(bundle => bundle.output) : result.output;
const html = outputs.find(file => file.type === 'asset' && file.fileName.endsWith('.html'));
const css = outputs.find(file => file.type === 'asset' && file.fileName.endsWith('.css'));
const chunks = outputs.filter(file => file.type === 'chunk');
if (!html || !css || chunks.length !== 1 || chunks[0].imports.length || chunks[0].dynamicImports.length) {
  throw new Error('The offline prototype requires one self-contained script and one stylesheet.');
}

const script = chunks[0].code.replace(/<\/script/gi, '<\\/script');
const stylesheet = String(css.source).replace(/<\/style/gi, '<\\/style');
const scriptTag = /<script\b[^>]*\bsrc="[^"]+"[^>]*><\/script>/;
const stylesheetTag = /<link\b[^>]*\brel="stylesheet"[^>]*>/;
const template = String(html.source);
if (!scriptTag.test(template) || !stylesheetTag.test(template)) {
  throw new Error('Could not locate the script and stylesheet in the prototype HTML.');
}

const offline = template
  .replace('<html lang="en">', '<html lang="cs">')
  .replace('<title>CENOTVOR</title>', '<title>Cenotvor · zkušební prototyp</title>')
  .replace('<head>', '<head>\n    <meta http-equiv="Content-Security-Policy" content="connect-src \'none\'">')
  .replace(scriptTag, () => `<script type="module">${script}</script>`)
  .replace(stylesheetTag, () => `<style>${stylesheet}</style>`);

await mkdir(dirname(target), { recursive: true });
await writeFile(target, offline, 'utf8');
console.log(`Offline prototype: ${target}`);
