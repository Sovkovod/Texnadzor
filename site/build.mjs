// Сборка лендинга «Технадзор»: фрагменты + CSS + JS -> один самодостаточный index.html
// Запуск:  node build.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, 'src');

// Порядок подключения фиксирован. Новые файлы добавляются ЗДЕСЬ (только лид/art-director).
const CSS_ORDER = [
  '_tokens.css',      // art-director
  '_base.css',        // lead — каркас
  '_components.css',  // art-director
  'house.css',        // house-story
  'blocks.css',       // content-blocks
  'trust.css',        // trust-blocks
  'conversion.css',   // conversion
  '_skin.css',        // lead — связующий слой стиля 2026
  '_polish.css',      // qa-polish
  'hero-plate.css'    // lead — фото объекта на главном экране + анимация
];

const JS_ORDER = ['_core.js', 'header.js', 'misc.js', 'house.js', 'hero-plate.js', 'bitrix.js', 'form.js'];

const read = (p) => {
  try { return fs.readFileSync(p, 'utf8'); } catch { return null; }
};
const kb = (s) => (Buffer.byteLength(s, 'utf8') / 1024).toFixed(1) + ' KB';

// ---------- CSS ----------
const css = CSS_ORDER.map((f) => {
  const t = read(path.join(SRC, 'css', f));
  if (t === null) { console.log('[build] нет CSS (пропуск):', f); return ''; }
  return `/* ============ ${f} ============ */\n${t.trim()}`;
}).join('\n\n');

// ---------- HTML-фрагменты ----------
const secDir = path.join(SRC, 'sections');
const sections = fs.existsSync(secDir)
  ? fs.readdirSync(secDir).filter((f) => f.toLowerCase().endsWith('.html')).sort()
  : [];
if (!sections.length) console.log('[build] ВНИМАНИЕ: нет фрагментов в src/sections');

const content = sections.map((f) => {
  const t = read(path.join(secDir, f));
  if (!t) return '';
  return `<!-- ============ ${f} ============ -->\n${t.trim()}`;
}).join('\n\n');

// ---------- JS ----------
const js = JS_ORDER.map((f) => {
  const t = read(path.join(SRC, 'js', f));
  if (t === null) { console.log('[build] нет JS (пропуск):', f); return ''; }
  return `/* ============ ${f} ============ */\n;(function(){\n'use strict';\n${t.trim()}\n}());`;
}).join('\n\n');

// ---------- склейка ----------
let shell = read(path.join(SRC, 'shell.html'));
if (shell === null) { console.error('[build] ОШИБКА: нет src/shell.html'); process.exit(1); }

const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
const put = (s, token, value) => s.split(token).join(value);

shell = put(shell, '{{BUILD_DATE}}', stamp);
shell = put(shell, '{{STYLES}}', `<style>\n${css}\n</style>`);
shell = put(shell, '{{CONTENT}}', content);
shell = put(shell, '{{SCRIPTS}}', `<script>\n${js}\n</script>`);

fs.writeFileSync(path.join(HERE, 'index.html'), shell, 'utf8');

// ---------- ассеты ----------
copyDir(path.join(SRC, 'assets'), path.join(HERE, 'assets'));

// ---------- публикуемая копия для GitHub Pages ----------
// GitHub Pages отдаёт ветку main, папку /docs — туда и кладём готовую страницу.
// Поэтому готовую страницу и картинки кладём ещё и туда — на сайт уходит именно эта копия.
const PUBLISH = path.join(HERE, '..', 'docs');
fs.mkdirSync(path.join(PUBLISH, 'assets'), { recursive: true });
fs.writeFileSync(path.join(PUBLISH, 'index.html'), shell, 'utf8');
copyDir(path.join(SRC, 'assets'), path.join(PUBLISH, 'assets'));
// .nojekyll — чтобы Pages не пропускал страницу через Jekyll и отдавал файл как есть.
fs.writeFileSync(path.join(PUBLISH, '.nojekyll'), '');

function copyDir(from, to) {
  if (!fs.existsSync(from)) return;
  fs.mkdirSync(to, { recursive: true });
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, e.name);
    const b = path.join(to, e.name);
    if (e.isDirectory()) copyDir(a, b);
    else fs.copyFileSync(a, b);
  }
}

console.log(`[build] index.html — ${kb(shell)} | CSS ${kb(css)} | JS ${kb(js)}`);
console.log(`[build] опубликовано в docs/index.html (+ docs/assets) — это и отдаёт GitHub Pages`);
console.log(`[build] секции (${sections.length}): ${sections.join(' ') || '—'}`);
