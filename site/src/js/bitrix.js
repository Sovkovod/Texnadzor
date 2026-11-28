/* ============================================================================
   bitrix.js — отправка заявки из формы в Bitrix24 CRM (crm.lead.add.json).

   Зачем отдельный файл: form.js отвечает за интерфейс (маска, валидация,
   дропзона), а этот модуль — только за доставку. Поменять CRM или способ
   доставки можно, не трогая интерфейс.

   ---------------------------------------------------------------------------
   НАСТРОЙКА (единственное, что нужно сделать перед публикацией)
   ---------------------------------------------------------------------------
   Ниже в CONFIG выберите режим:

   mode: 'off'      — отправки нет: заявка проверяется и уходит в консоль
                      (window.__TN_LEAD). Так сайт работает сразу после сборки.
   mode: 'proxy'    — РЕКОМЕНДУЕТСЯ. POST на свой маленький серверный прокси
                      (файлы в deploy/bitrix24/), прокси сам вызывает Bitrix24.
                      Вебхук остаётся на сервере и не виден посетителям.
   mode: 'webhook'  — POST прямо в Bitrix24 с адреса портала. Годится только для
                      быстрой проверки на своём компьютере: URL вебхука виден в
                      исходном коде страницы, и любой желающий сможет создавать
                      лиды от вашего имени. Для боевого сайта — не использовать.

   Примеры:
     mode: 'proxy',   proxy:   '/api/bitrix24/webhook.php'
     mode: 'webhook', webhook: 'https://mycompany.bitrix24.ru/rest/1/abc123def456/'

   Остальные поля CONFIG:
     sourceId            — код источника в CRM ('WEB' есть в Bitrix24 по умолчанию);
     sourceDescription   — подпись источника, видна менеджеру в карточке лида;
     assignedById        — ID ответственного сотрудника (0 — по правилам портала);
     requestTimeout      — сколько ждать ответ, мс;
     utmTtlDays          — сколько помнить UTM-метки первого визита, дней.

   Что уходит в лид:
     TITLE / NAME / PHONE / EMAIL / ADDRESS / COMMENTS / SOURCE_ID /
     SOURCE_DESCRIPTION / UTM_* / ASSIGNED_BY_ID.
   Фото объекта не передаются: crm.lead.add не принимает бинарные файлы.
   Имена выбранных файлов попадают в COMMENTS, чтобы менеджер их запросил.
   Как включить реальную загрузку — docs/BITRIX24.md, раздел «Фото объекта».

   Конфиг можно переопределить снаружи страницы, не пересобирая сайт:
     window.TN_BITRIX = { mode: 'proxy', proxy: '/api/bitrix24/webhook.php' };
   (объект читается в момент отправки).
   ============================================================================ */
if (!window.TN) return;

window.TN.bitrix = (function () {
  'use strict';

  var CONFIG = {
    mode: 'off',
    proxy: '',
    webhook: '',
    sourceId: 'WEB',
    sourceDescription: 'Сайт «Технадзор» — форма заявки',
    assignedById: 0,
    requestTimeout: 20000,
    utmTtlDays: 90
  };

  var UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];
  var STORE = 'tn_utm_v1';

  function own(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  /* действующий конфиг: DEFAULTS + необязательный window.TN_BITRIX */
  function cfg() {
    var out = {};
    var key;
    for (key in CONFIG) {
      if (own(CONFIG, key)) out[key] = CONFIG[key];
    }

    var ext = window.TN_BITRIX;
    if (ext && typeof ext === 'object') {
      for (key in ext) {
        if (own(ext, key) && own(out, key)) out[key] = ext[key];
      }
    }

    out.mode = String(out.mode || 'off').toLowerCase();
    out.assignedById = parseInt(out.assignedById, 10) || 0;
    out.requestTimeout = parseInt(out.requestTimeout, 10) || 20000;
    if (out.mode === 'proxy' && !out.proxy) out.mode = 'off';
    if (out.mode === 'webhook' && !out.webhook) out.mode = 'off';
    return out;
  }

  function mkError(code, message) {
    var err = new Error(message || code);
    err.code = code;
    return err;
  }

  function text(value, max) {
    var s = String(value === undefined || value === null ? '' : value)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return max && s.length > max ? s.slice(0, max) : s;
  }

  function names(list) {
    var out = [];
    if (!list || !list.length) return out;
    for (var i = 0; i < list.length && out.length < 10; i++) {
      var n = text(list[i] && list[i].name ? list[i].name : list[i], 200);
      if (n) out.push(n);
    }
    return out;
  }

  /* ==========================================================================
     UTM: из адреса страницы, иначе — сохранённые при первом заходе
     ========================================================================== */
  function fromQuery() {
    var search = String(window.location.search || '');
    if (!search) return null;

    var out = {};
    var found = false;
    var pairs = search.replace(/^\?/, '').split('&');

    for (var i = 0; i < pairs.length; i++) {
      var eq = pairs[i].indexOf('=');
      if (eq < 0) continue;

      var k, v;
      try {
        k = decodeURIComponent(pairs[i].slice(0, eq).replace(/\+/g, ' '));
        v = decodeURIComponent(pairs[i].slice(eq + 1).replace(/\+/g, ' '));
      } catch (err) {
        continue;
      }

      if (UTM_KEYS.indexOf(k) >= 0 && v) {
        out[k] = v.slice(0, 200);
        found = true;
      }
    }

    return found ? out : null;
  }

  function readStored() {
    try {
      var raw = window.localStorage.getItem(STORE);
      if (!raw) return null;
      var obj = JSON.parse(raw);
      var ts = obj && obj.ts ? Number(obj.ts) : 0;
      if (!ts || (Date.now() - ts) > (CONFIG.utmTtlDays * 864e5)) return null;
      return obj.v && typeof obj.v === 'object' ? obj.v : null;
    } catch (err) {
      return null;
    }
  }

  function writeStored(value) {
    try {
      window.localStorage.setItem(STORE, JSON.stringify({ v: value, ts: Date.now() }));
    } catch (err) {
      /* приватный режим / запрет хранилища — просто не запоминаем */
    }
  }

  function utm() {
    var fresh = fromQuery();
    if (fresh) {
      writeStored(fresh);
      return fresh;
    }
    var saved = readStored();
    return saved || {};
  }

  /* ==========================================================================
     Тело заявки: одинаковое для прокси и для вебхука
     ========================================================================== */
  function payload(lead) {
    lead = lead || {};
    return {
      name: text(lead.name, 120),
      phone: text(lead.phone, 20),
      phoneDisplay: text(lead.phoneDisplay, 32),
      email: text(lead.email, 120),
      address: text(lead.address, 300),
      comment: text(lead.comment, 2000),
      website: text(lead.website, 40),
      consent: lead.consent === true,
      files: names(lead.files),
      region: text(lead.region, 120),
      timezone: text(lead.timezone, 60),
      page: text(lead.page || window.location.href, 500),
      referrer: text(document.referrer, 500),
      startedAt: text(lead.startedAt, 40),
      utm: utm(),
      ts: new Date().toISOString()
    };
  }

  function comments(p) {
    var lines = [];
    var u = p.utm || {};

    if (p.comment) lines.push('Комментарий клиента: ' + p.comment);
    if (p.address) lines.push('Адрес объекта: ' + p.address);
    if (p.region) lines.push(p.region);
    if (p.timezone) lines.push('Часовой пояс: ' + p.timezone);

    var utmLine = [];
    for (var i = 0; i < UTM_KEYS.length; i++) {
      if (u[UTM_KEYS[i]]) utmLine.push(UTM_KEYS[i] + '=' + u[UTM_KEYS[i]]);
    }
    if (utmLine.length) lines.push('UTM: ' + utmLine.join(', '));

    if (p.referrer) lines.push('Откуда пришёл: ' + p.referrer);
    if (p.page) lines.push('Страница: ' + p.page);
    if (p.files && p.files.length) {
      lines.push('Фото выбраны на сайте, не переданы: ' + p.files.join(', '));
    }
    lines.push('Отправлено: ' + p.ts);

    return lines.join('\n');
  }

  function short(value, max) {
    var s = text(value, max + 1);
    return s.length > max ? s.slice(0, max - 1).replace(/\s+\S*$/, '') + '…' : s;
  }

  /* поля для crm.lead.add */
  function fields(c, p) {
    var f = {
      TITLE: 'Заявка с сайта: ' + (p.name || 'без имени') +
        (p.address ? ' — ' + short(p.address, 60) : ''),
      NAME: p.name || '',
      SOURCE_ID: c.sourceId || 'WEB',
      SOURCE_DESCRIPTION: c.sourceDescription || 'Форма заявки на сайте',
      OPENED: 'Y',
      COMMENTS: comments(p)
    };

    if (p.phone) f.PHONE = [{ VALUE: p.phone, VALUE_TYPE: 'WORK' }];
    if (p.email) f.EMAIL = [{ VALUE: p.email, VALUE_TYPE: 'WORK' }];
    if (p.address) f.ADDRESS = p.address;

    var u = p.utm || {};
    if (u.utm_source) f.UTM_SOURCE = u.utm_source;
    if (u.utm_medium) f.UTM_MEDIUM = u.utm_medium;
    if (u.utm_campaign) f.UTM_CAMPAIGN = u.utm_campaign;
    if (u.utm_term) f.UTM_TERM = u.utm_term;
    if (u.utm_content) f.UTM_CONTENT = u.utm_content;

    if (c.assignedById > 0) f.ASSIGNED_BY_ID = c.assignedById;

    return f;
  }

  /* ==========================================================================
     POST с таймаутом и разбором ответа
     ========================================================================== */
  function post(url, body, headers, timeoutMs) {
    if (typeof window.fetch !== 'function') {
      return Promise.reject(mkError('NO_FETCH', 'Браузер не поддерживает fetch.'));
    }

    var opts = {
      method: 'POST',
      body: body,
      headers: headers || {},
      credentials: 'omit',
      mode: 'cors',
      cache: 'no-store'
    };

    var ctrl = null;
    var timer = 0;

    if (typeof window.AbortController === 'function') {
      ctrl = new window.AbortController();
      opts.signal = ctrl.signal;
      timer = window.setTimeout(function () {
        try { ctrl.abort(); } catch (err) {}
      }, timeoutMs || 20000);
    }

    return window.fetch(url, opts).then(function (res) {
      if (timer) window.clearTimeout(timer);

      return res.text().then(function (raw) {
        var data = null;
        try {
          data = raw ? JSON.parse(raw) : null;
        } catch (err) {
          data = null;
        }

        if (!res.ok) {
          var msg = (data && (data.error_description || data.error || data.message)) || ('HTTP ' + res.status);
          throw mkError('HTTP_' + res.status, msg);
        }
        return data;
      });
    }).catch(function (err) {
      if (timer) window.clearTimeout(timer);
      if (err && err.code) throw err;

      var reason = (err && err.name === 'AbortError')
        ? 'Сервер не ответил за ' + Math.round((timeoutMs || 20000) / 1000) + ' с.'
        : 'Сеть недоступна или запрос заблокирован (CORS).';
      throw mkError('NETWORK', reason);
    });
  }

  /* ---------- режим proxy: всё делает серверный прокси ---------- */
  function viaProxy(c, p) {
    return post(
      c.proxy,
      JSON.stringify({ lead: p }),
      { 'content-type': 'application/json;charset=UTF-8' },
      c.requestTimeout
    ).then(function (data) {
      if (!data || data.ok !== true) {
        throw mkError('PROXY_FAIL', (data && (data.error || data.message)) || 'Сервер не принял заявку.');
      }
      return { mode: 'proxy', id: data.id || 0 };
    });
  }

  /* ---------- режим webhook: прямой вызов REST Bitrix24 ---------- */
  function webhookUrl(c) {
    var url = String(c.webhook || '');
    if (/\.json(\?|$)/i.test(url)) return url;
    return url.replace(/\/+$/, '') + '/crm.lead.add.json';
  }

  function viaWebhook(c, p) {
    var body = JSON.stringify({ fields: fields(c, p) });

    /* text/plain — «простой» запрос без предварительного OPTIONS:
       так он не упирается в CORS-предпроверку. Bitrix24 читает JSON из тела. */
    return post(
      webhookUrl(c),
      body,
      { 'content-type': 'text/plain;charset=UTF-8' },
      c.requestTimeout
    ).then(function (data) {
      if (data && data.error) {
        throw mkError('BITRIX_ERROR', data.error_description || String(data.error));
      }
      if (!data || data.result === undefined || data.result === null) {
        throw mkError('BITRIX_EMPTY', 'Bitrix24 не вернул номер лида. Проверьте вебхук и право «CRM».');
      }
      return { mode: 'webhook', id: data.result };
    });
  }

  /* ==========================================================================
     Публичный интерфейс
     ========================================================================== */
  function send(lead) {
    var c = cfg();

    if (c.mode === 'off') {
      return Promise.reject(mkError('BITRIX_OFF',
        'Приём заявок не настроен: включите mode в site/src/js/bitrix.js.'));
    }

    var p = payload(lead);
    window.__TN_BITRIX_LAST = { mode: c.mode, payload: p };

    if (p.website) {
      return Promise.reject(mkError('BITRIX_SPAM', 'Заявка отфильтрована как спам.'));
    }
    if (!p.phone) {
      return Promise.reject(mkError('BITRIX_NO_PHONE', 'Нет телефона — заявку некуда отправить.'));
    }

    var request = c.mode === 'webhook' ? viaWebhook(c, p) : viaProxy(c, p);

    return request.then(function (res) {
      window.__TN_BITRIX_LAST.result = res;
      return res;
    }, function (err) {
      window.__TN_BITRIX_LAST.error = String((err && err.message) || err);
      throw err;
    });
  }

  return {
    version: '1.0',
    config: cfg,
    enabled: function () { return cfg().mode !== 'off'; },
    utm: utm,
    send: send
  };
}());
