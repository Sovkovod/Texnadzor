# БРИФ ДЛЯ АГЕНТОВ — лендинг «Технадзор»

Прочитай **полностью** перед любой правкой. Здесь правила, которые нельзя нарушать.

Рабочая папка: корень репозитория `Texnadzor` (на этой машине
`C:\Users\User\Documents\GitHub\Texnadzor`), сайт — в `site/`.

## 0. Обязательное чтение (по порядку)

1. `docs/KONTENT.md` — дословный текст всех секций. Текст берётся оттуда, не придумывается.
2. `docs/ДИЗАЙН-КОНТРАКТ.md` — токены, сетка, классы, правила движения, запреты.
3. `site/src/css/_tokens.css` и `site/src/css/_base.css` — что уже есть.
4. `site/build.mjs` — как собирается сайт.

## 1. Как работает сборка

```
site/src/shell.html          — каркас документа ({{STYLES}} {{CONTENT}} {{SCRIPTS}})
site/src/sections/NN-*.html  — фрагменты страницы, склеиваются по имени (сортировка)
site/src/css/*.css           — склеиваются в фиксированном порядке (см. CSS_ORDER)
site/src/js/*.js             — склеиваются в один <script> как IIFE (см. JS_ORDER)
site/build.mjs               — сборка
site/serve.mjs               — локальный просмотр
```

Собрать:

```powershell
cd site
node build.mjs
```

Результат — `site/index.html` (один файл, CSS и JS встроены). Проверить глазами:

```powershell
node serve.mjs
# http://127.0.0.1:4173
```

Если `node` не в PATH — `C:\Users\User\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe`.
Публикация на GitHub Pages — просто push в `main`: `build.mjs` пишет копию страницы
в `docs/index.html` (+ `docs/assets/`), а Pages отдаёт именно эту папку. Отдельной
сборки на стороне GitHub нет, ничего настраивать не нужно.

**Сборка должна проходить без ошибок после каждого твоего изменения.** Если build ругается —
починить до сдачи задачи.

## 2. Файлы: кто владеет чем

| Владелец | Пишет | Не трогает |
|---|---|---|
| art-director | `src/css/_tokens.css`, `_components.css`, `src/sections/00-header.html`, `01-hero.html`, `src/js/header.js`, `styleguide.html` | чужие секции |
| house-story | `src/sections/02-house.html`, `src/css/house.css`, `src/js/house.js` | всё остальное |
| content-blocks | `src/sections/03-advantages.html` … `06-cases.html`, `src/css/blocks.css` | всё остальное |
| trust-blocks | `src/sections/08-engineer.html` … `11-faq.html`, `src/css/trust.css`, `src/js/misc.js` | всё остальное |
| conversion | `src/sections/07-pricing.html`, `12-form.html`, `13-footer.html`, `src/css/conversion.css`, `src/js/form.js`, `src/js/bitrix.js` | всё остальное |
| qa-polish | всё (финальная полировка), `src/css/_polish.css` | — |

**Общие файлы, которые НИКТО не меняет:** `build.mjs`, `serve.mjs`, `src/shell.html`,
`src/css/_base.css`, `docs/KONTENT.md`, `docs/ДИЗАЙН-КОНТРАКТ.md`, этот файл.
Нужно что-то поменять в них — пиши лиду, не правь сам.

Не создавай новые CSS/JS-файлы вне своего списка: build их не подключит.
Не редактируй `site/index.html` — он генерируется.

## 3. Правила разметки

- Фрагмент — это `<section id="..." class="section ...">…</section>` + комментарий-шапка,
  без `<html>`, `<head>`, `<body>`, без `<style>` и `<script>` внутри.
- Никаких inline-обработчиков (`onclick`) и inline-стилей, кроме CSS-переменной `--i`
  (её ставит JS-стагер) и вычисляемых значений в SVG-анимации.
- Классы — по BEM с префиксом своей секции: `.house__stage`, `.pricing__row`, `.eng__photo`.
  Общие классы (`btn`, `card`, `label`, `stamp`, `badge`, `mono`, `num`, `section-head`,
  `shell`, `g12`, `reveal`) — только из `_components.css`/`_base.css`, не переопределяй их глобально.
- Никаких внешних библиотек, шрифтов (кроме уже подключённых), картинок-растров,
  иконок-эмодзи. Иллюстрации — только inline SVG.
- Все интерактивные элементы — реальные `<a>`/`<button>`; фокус с клавиатуры виден;
  у смысловых SVG — `role="img"` + `<title>` или `aria-hidden="true"` для декоративных.
- Телефон в тексте — `<a href="tel:+78430000000">` с тем же написанием в тексте.

## 4. Правила JS

- Файл — тело IIFE (build сам обернёт). Без `import/export`. Только `var/function` и
  `const/let` — оба допустимы, но не смешивай без нужды.
- Всё внутри `TN.ready(function(){…})`. Общие утилиты — `window.TN`
  (`TN.q`, `TN.reveal`, `TN.stagger`, `TN.onScroll`, `TN.onIntersect`, `TN.progress`,
  `TN.countUp`, `TN.clamp`, `TN.lerp`, `TN.reduce`).
- Свой скролл-обработчик — только через `TN.onScroll` (общий rAF), не через свой `scroll`-листener.
- `TN.reduce === true` → никакой анимации, всё сразу в конечном состоянии.
- JS не обязателен для смысла: без него страница читается целиком.

## 5. Планка качества (проверяется на приёмке)

- 360 / 768 / 1280 / 1920 px: нет горизонтального скролла, нет обрезанного и наложенного текста,
  нет «прыжков» при загрузке.
- Контраст текста ≥ 4.5:1 (на `--paper` и на `--ink`).
- Никаких « lorem ipsum », никаких `TODO`, никаких квадратов-плейсхолдеров вместо текста:
  плейсхолдеры только там, где этого требует контент-спека (фото, логотип, реквизиты) —
  и они должны выглядеть как осознанный элемент дизайна.
- Дизайн «разрывной»: крупная типографика, hairline-рамки, mono-метки, номер секции,
  один acid-акцент на экран. Не «карточки в три колонки» из шаблона — думай о композиции.
- Посмотри на свою секцию глазами клиента: если это выглядит как обычный сайт — переделай.

## 6. Отчёт по задаче

В ответе лиду: что сделано, какие файлы, что проверено (сборка + ширина), что осталось
на потом. Без воды.
