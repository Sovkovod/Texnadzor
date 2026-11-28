/* ============================================================================
   form.js — секция 12 «Заявка»: маска телефона, валидация, дропзона фото,
   автоопределение региона по часовому поясу. Плюс появление строк тарифов.
   Владелец: conversion.

   КОНТРАКТ ОТПРАВКИ
   ---------------------------------------------------------------------------
   Доставку заявки делает отдельный модуль bitrix.js (window.TN.bitrix):
     • mode: 'proxy'   — POST на серверный прокси (deploy/bitrix24/), рекомендуется;
     • mode: 'webhook' — прямой crm.lead.add в Bitrix24, только для проверки;
     • mode: 'off'     — сеть не трогаем: заявка проверяется, собирается в объект
                         и складывается в window.__TN_LEAD (плюс история —
                         window.__TN_LEADS). Так сайт работает сразу после сборки.
   Здесь остаются только интерфейс, проверка полей и обратная связь «успех/ошибка».

   Объект заявки:
     {
       name:         "Иван",                 // trim
       phone:        "+78430000000",         // нормализация: +7 и 10 цифр
       phoneDisplay: "+7 (843) 000-00-00",   // как в поле ввода
       email:        "ivan@mail.ru",         // необязательное, trim
       address:      "Казань, ул. ...",      // trim
       comment:      "Этап: кровля",         // необязательное, trim
       website:      "",                     // ловушка для ботов, должно быть пусто
       region:       "Регион определён: Казань (МСК)",
       timezone:     "Europe/Moscow",        // Intl, без сети и без IP
       files:        [{name, size, type}],   // только метаданные, без чтения
       consent:      true,
       page:         location.href,
       startedAt:    "2026-01-01T10:00:00.000Z", // когда открыли страницу
       createdAt:    "2026-01-01T10:00:00.000Z"
     }

   Поля Bitrix24, UTM-метки и настройки — в шапке bitrix.js и в docs/BITRIX24.md.
   Никаких сторонних библиотек и ключей в клиентском коде.
   ============================================================================ */
if (!window.TN) return;

TN.ready(function () {
  'use strict';

  /* ---------- 07 / 13: появление блоков, если другие модули этого не сделали ---------- */
  TN.reveal('.pricing .reveal');
  var rows = document.querySelector('.pricing__rows');
  if (rows) TN.stagger(rows, '.pricing__row');

  /* ---------- элементы ---------- */
  var form = document.getElementById('lead-form');
  if (!form) return;

  var nameEl = document.getElementById('lead-name');
  var phoneEl = document.getElementById('lead-phone');
  var addrEl = document.getElementById('lead-address');
  var emailEl = document.getElementById('lead-email');
  var commentEl = document.getElementById('lead-comment');
  var hpEl = document.getElementById('lead-website');
  var consentEl = document.getElementById('lead-consent');
  var fileInput = document.getElementById('lead-photo');
  var dropzone = document.getElementById('dropzone');
  var fileList = document.getElementById('file-list');
  var regionBox = document.getElementById('region-badge');
  var regionText = document.getElementById('region-text');
  var submitBtn = document.getElementById('lead-submit');
  var statusEl = document.getElementById('send-status');
  var success = document.getElementById('form-success');

  var sending = false;
  var sent = false;
  var startedAt = new Date().toISOString();

  /* ==========================================================================
     Регион: только Intl.DateTimeFormat().resolvedOptions().timeZone.
     Никакой IP-геолокации и никаких запросов к сети.
     ========================================================================== */
  var TZ_CITY = {
    'Europe/Moscow': 'Казань (МСК)',
    'Europe/Kaliningrad': 'Калининград',
    'Europe/Volgograd': 'Волгоград',
    'Europe/Astrakhan': 'Астрахань',
    'Europe/Saratov': 'Саратов',
    'Europe/Ulyanovsk': 'Ульяновск',
    'Europe/Kirov': 'Киров',
    'Europe/Samara': 'Самара',
    'Asia/Yekaterinburg': 'Екатеринбург',
    'Asia/Tyumen': 'Тюмень',
    'Asia/Omsk': 'Омск',
    'Asia/Novosibirsk': 'Новосибирск',
    'Asia/Barnaul': 'Барнаул',
    'Asia/Tomsk': 'Томск',
    'Asia/Krasnoyarsk': 'Красноярск',
    'Asia/Irkutsk': 'Иркутск',
    'Asia/Chita': 'Чита',
    'Asia/Vladivostok': 'Владивосток',
    'Asia/Magadan': 'Магадан',
    'Asia/Kamchatka': 'Петропавловск-Камчатский',
    'Asia/Yerevan': 'Ереван',
    'Asia/Tbilisi': 'Тбилиси',
    'Asia/Almaty': 'Алматы',
    'Asia/Tashkent': 'Ташкент'
  };

  var currentRegion = (function detectRegion() {
    var tz = '';
    try {
      tz = (window.Intl && window.Intl.DateTimeFormat)
        ? (window.Intl.DateTimeFormat().resolvedOptions().timeZone || '')
        : '';
    } catch (err) {
      tz = '';
    }
    var city = tz ? TZ_CITY[tz] : '';
    return {
      region: city ? 'Регион определён: ' + city : 'Регион не определён',
      tz: tz
    };
  }());

  if (regionText) regionText.textContent = currentRegion.region;
  if (regionBox) regionBox.classList.toggle('is-ok', currentRegion.region.indexOf('Регион определён') === 0);

  /* ==========================================================================
     Ошибки полей
     ========================================================================== */
  function errEl(id) {
    return document.getElementById('err-' + id);
  }

  function setErr(id, msg) {
    var box = errEl(id);
    if (box) box.textContent = msg || '';

    var input = document.getElementById('lead-' + id);
    if (!input) return;

    input.setAttribute('aria-invalid', msg ? 'true' : 'false');

    var field = input.closest ? input.closest('.field') : null;
    if (field) field.classList.toggle('field--error', !!msg);

    if (id === 'consent') {
      var row = input.closest ? input.closest('.form__consent-row') : null;
      if (row) row.classList.toggle('form__consent-row--error', !!msg);
    }
  }

  function clearErr(id) {
    setErr(id, '');
  }

  /* ==========================================================================
     Телефон: маска и нормализация
     ========================================================================== */
  function digitsOf(v) {
    return (v || '').replace(/\D+/g, '');
  }

  /* Национальная часть номера — до 11 цифр «как набрали».
     Маска в поле всегда начинается с +7, этот префикс отбрасываем.
     "8 843 000 00 00" → 88430000000, "+7 843 000 00 00" → 8430000000 */
  function natDigits(raw) {
    var d = digitsOf(raw);
    if (!d) return '';

    var compact = (raw || '').replace(/[\s()\-.]/g, '');
    if (compact.indexOf('+7') === 0) {
      if (d.charAt(0) === '7') d = d.slice(1);
      return d.slice(0, 11);
    }

    if (d.length > 11 && (d.charAt(0) === '7' || d.charAt(0) === '8')) d = d.slice(1);
    return d.slice(0, 11);
  }

  /* 10 цифр без кода страны: 88430000000 → 8430000000, 79991234567 → 9991234567 */
  function canonicalNat(raw) {
    var n = natDigits(raw);
    if (n.length === 11) n = (n.charAt(0) === '7' || n.charAt(0) === '8') ? n.slice(1) : n.slice(0, 10);
    return n;
  }

  /* национальные цифры → "+7 (843) 000-00-00" (по мере ввода) */
  function fmtPhone(nat) {
    var d = nat;
    var out = '+7';
    if (d.length) out += ' (' + d.slice(0, 3);
    if (d.length >= 3) out += ')';
    if (d.length > 3) out += ' ' + d.slice(3, 6);
    if (d.length > 6) out += '-' + d.slice(6, 8);
    if (d.length > 8) out += '-' + d.slice(8, 10);
    return out;
  }

  function phoneIsValid() {
    return canonicalNat(phoneEl.value).length === 10;
  }

  /* ==========================================================================
     Валидация
     ========================================================================== */
  function validateName() {
    var v = (nameEl.value || '').trim();
    if (v.length < 2) {
      setErr('name', 'Имя — от 2 символов.');
      return false;
    }
    clearErr('name');
    return true;
  }

  function validatePhone() {
    if (!phoneIsValid()) {
      setErr('phone', 'Телефон — 10 цифр после +7.');
      return false;
    }
    clearErr('phone');
    return true;
  }

  function validateAddress() {
    var v = (addrEl.value || '').trim();
    if (v.length < 5) {
      setErr('address', 'Адрес — от 5 символов.');
      return false;
    }
    clearErr('address');
    return true;
  }

  /* E-mail необязателен: проверяем, только если его начали вводить. */
  function validateEmail() {
    if (!emailEl) return true;
    var v = (emailEl.value || '').trim();
    if (!v) {
      clearErr('email');
      return true;
    }
    if (!/^[^\s@]+@[^\s@]+\.[A-Za-zА-Яа-я]{2,}$/.test(v)) {
      setErr('email', 'Похоже на опечатку в адресе почты.');
      return false;
    }
    clearErr('email');
    return true;
  }

  function validateConsent() {
    if (!consentEl.checked) {
      setErr('consent', 'Без согласия отправить нельзя.');
      return false;
    }
    clearErr('consent');
    return true;
  }

  function validateAll() {
    /* все проверки выполняются, чтобы подсветить сразу все поля */
    var a = validateName();
    var b = validatePhone();
    var c = validateAddress();
    var d = validateEmail();
    var e = validateConsent();
    return a && b && c && d && e;
  }

  /* ==========================================================================
     Файлы: клик + drag&drop, тип и 15 МБ, только имя (без чтения содержимого)
     ========================================================================== */
  var MAX_SIZE = 15 * 1024 * 1024;
  var OK_MIME = { 'image/jpeg': 1, 'image/png': 1, 'image/heic': 1, 'image/heif': 1 };
  var OK_EXT = /\.(jpe?g|png|heic|heif)$/i;
  var picked = [];

  function humanSize(bytes) {
    var mb = bytes / (1024 * 1024);
    if (mb >= 0.1) return String(Math.round(mb * 10) / 10).replace('.', ',') + ' МБ';
    return Math.max(1, Math.round(bytes / 1024)) + ' КБ';
  }

  function renderFiles() {
    if (!fileList) return;
    fileList.innerHTML = '';

    picked.forEach(function (item, index) {
      var li = document.createElement('li');
      li.className = 'form__file';

      var name = document.createElement('span');
      name.className = 'form__file-name';
      name.textContent = item.name;

      var size = document.createElement('span');
      size.className = 'form__file-size';
      size.textContent = humanSize(item.size);

      var kill = document.createElement('button');
      kill.type = 'button';
      kill.className = 'form__file-x';
      kill.setAttribute('aria-label', 'Убрать файл ' + item.name);
      kill.textContent = '×';
      kill.addEventListener('click', function () {
        picked.splice(index, 1);
        clearErr('file');
        renderFiles();
      });

      li.appendChild(name);
      li.appendChild(size);
      li.appendChild(kill);
      fileList.appendChild(li);
    });
  }

  function addFiles(list) {
    var bad = '';
    var i;

    for (i = 0; i < list.length; i++) {
      var f = list[i];
      var type = (f.type || '').toLowerCase();
      var okType = !!OK_MIME[type] || (!type && OK_EXT.test(f.name));

      if (!okType) {
        bad = 'Только JPG, PNG или HEIC.';
        continue;
      }
      if (f.size > MAX_SIZE) {
        bad = 'Файл больше 15 МБ.';
        continue;
      }

      var dup = false;
      for (var k = 0; k < picked.length; k++) {
        if (picked[k].name === f.name && picked[k].size === f.size) dup = true;
      }
      if (dup) continue;

      picked.push({ name: f.name, size: f.size, type: type });
    }

    setErr('file', bad);
    renderFiles();
  }

  if (dropzone && fileInput) {
    dropzone.addEventListener('click', function () {
      fileInput.click();
    });

    fileInput.addEventListener('change', function () {
      if (fileInput.files && fileInput.files.length) addFiles(fileInput.files);
      fileInput.value = '';
    });

    ['dragenter', 'dragover'].forEach(function (type) {
      dropzone.addEventListener(type, function (e) {
        e.preventDefault();
        dropzone.classList.add('is-over');
      });
    });

    ['dragleave', 'dragend'].forEach(function (type) {
      dropzone.addEventListener(type, function () {
        dropzone.classList.remove('is-over');
      });
    });

    dropzone.addEventListener('drop', function (e) {
      e.preventDefault();
      dropzone.classList.remove('is-over');
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
        addFiles(e.dataTransfer.files);
      }
    });

    /* не даём браузеру открыть файл, если картинку бросили мимо зоны */
    window.addEventListener('dragover', function (e) { e.preventDefault(); });
    window.addEventListener('drop', function (e) { e.preventDefault(); });
  }

  /* ==========================================================================
     Живые подсказки полей
     ========================================================================== */
  nameEl.addEventListener('input', function () {
    if ((nameEl.value || '').trim().length >= 2) clearErr('name');
  });

  nameEl.addEventListener('blur', function () {
    if ((nameEl.value || '').trim()) validateName();
  });

  phoneEl.addEventListener('focus', function () {
    if (!phoneEl.value) phoneEl.value = '+7 ';
  });

  phoneEl.addEventListener('input', function () {
    var nat = canonicalNat(phoneEl.value);
    var atEnd = phoneEl.selectionStart === phoneEl.value.length;

    if (!nat) {
      phoneEl.value = '';
    } else {
      phoneEl.value = fmtPhone(nat);
      if (atEnd) {
        try { phoneEl.setSelectionRange(phoneEl.value.length, phoneEl.value.length); } catch (err) {}
      }
    }

    if (phoneIsValid()) clearErr('phone');
  });

  phoneEl.addEventListener('blur', function () {
    if (!canonicalNat(phoneEl.value)) phoneEl.value = '';
    if ((phoneEl.value || '').trim() && phoneEl.value !== '+7 ') validatePhone();
  });

  addrEl.addEventListener('input', function () {
    if ((addrEl.value || '').trim().length >= 5) clearErr('address');
  });

  addrEl.addEventListener('blur', function () {
    if ((addrEl.value || '').trim()) validateAddress();
  });

  if (emailEl) {
    emailEl.addEventListener('input', function () {
      var v = (emailEl.value || '').trim();
      if (!v || /^[^\s@]+@[^\s@]+\.[A-Za-zА-Яа-я]{2,}$/.test(v)) clearErr('email');
    });

    emailEl.addEventListener('blur', function () {
      if ((emailEl.value || '').trim()) validateEmail();
    });
  }

  consentEl.addEventListener('change', function () {
    if (consentEl.checked) clearErr('consent');
  });

  /* ==========================================================================
     Сборка заявки
     ========================================================================== */
  function collectLead() {
    var nat = canonicalNat(phoneEl.value);
    return {
      name: (nameEl.value || '').trim(),
      phone: nat ? '7' + nat : '',
      phoneDisplay: fmtPhone(nat),
      email: (emailEl && emailEl.value ? emailEl.value : '').trim(),
      address: (addrEl.value || '').trim(),
      comment: (commentEl && commentEl.value ? commentEl.value : '').trim(),
      website: (hpEl && hpEl.value ? hpEl.value : '').trim(),
      region: currentRegion.region,
      timezone: currentRegion.tz,
      files: picked.map(function (p) {
        return { name: p.name, size: p.size, type: p.type };
      }),
      consent: !!consentEl.checked,
      page: window.location.href,
      startedAt: startedAt,
      createdAt: new Date().toISOString()
    };
  }

  /* ==========================================================================
     Ссылки «Политика конфиденциальности» → раскрывают документ в футере
     ========================================================================== */
  var policy = document.getElementById('policy');

  if (policy && policy.tagName === 'DETAILS') {
    TN.q('a[href="#policy"]').forEach(function (link) {
      link.addEventListener('click', function () {
        policy.open = true;
      });
    });

    if (window.location.hash === '#policy') policy.open = true;
  }

  /* ==========================================================================
     Отправка: Bitrix24 через TN.bitrix, если интеграция включена;
     иначе — локальный приём (сеть не трогаем, как было).
     ========================================================================== */
  function showSuccess() {
    form.hidden = true;
    if (success) {
      success.hidden = false;
      success.focus();
    }
  }

  function setStatus(message, isError) {
    if (!statusEl) return;
    statusEl.textContent = message || '';
    statusEl.classList.toggle('is-error', !!isError);
  }

  function lockForm(on) {
    form.classList.toggle('is-sending', on);
    if (on) form.setAttribute('aria-busy', 'true');
    else form.removeAttribute('aria-busy');

    if (submitBtn) {
      submitBtn.disabled = !!on;
      submitBtn.setAttribute('aria-disabled', on ? 'true' : 'false');
    }
  }

  /* без настроенного приёма заявка всё равно принимается локально */
  function localAccept() {
    return new Promise(function (resolve) {
      window.setTimeout(function () {
        resolve({ mode: 'local', id: 0 });
      }, 700);
    });
  }

  function deliver(lead) {
    var b24 = window.TN && window.TN.bitrix;
    if (b24 && typeof b24.send === 'function' && b24.enabled()) {
      return b24.send(lead);
    }
    return localAccept();
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();

    if (sending || sent) return;

    /* ловушка для ботов: поле скрыто, человек его не заполнит */
    if (hpEl && hpEl.value) {
      sending = true;
      sent = true;
      showSuccess();
      return;
    }

    if (!validateAll()) {
      if (statusEl) {
        statusEl.textContent = 'Проверьте отмеченные поля.';
        statusEl.classList.add('is-error');
      }
      var firstBad = form.querySelector('.field--error .field__input, .form__consent-row--error .form__check');
      if (firstBad) firstBad.focus();
      return;
    }

    var lead = collectLead();

    /* отладка: данные заявки всегда доступны в консоли */
    window.__TN_LEAD = lead;
    window.__TN_LEADS = window.__TN_LEADS || [];
    window.__TN_LEADS.push(lead);

    sending = true;
    lockForm(true);
    setStatus('Отправляем заявку…', false);

    var request;
    try {
      request = deliver(lead);
    } catch (err) {
      request = Promise.reject(err);
    }

    request.then(function (result) {
      sending = false;
      sent = true;
      lockForm(false);
      setStatus('');
      window.__TN_LEAD_RESULT = result;
      showSuccess();
    }).catch(function (err) {
      sending = false;
      lockForm(false);

      var reason = (err && err.message) ? err.message : 'Сеть недоступна.';
      if (window.console && window.console.warn) {
        window.console.warn('[TN] заявка не ушла:', reason, err);
      }

      setStatus('Не удалось отправить. Проверьте связь или позвоните: +7 843 000-00-00.', true);
      if (submitBtn) submitBtn.focus();
    });
  });

  /* сброс возможной браузерной подсветки при повторном вводе */
  form.addEventListener('input', function () {
    if (statusEl && statusEl.classList.contains('is-error')) {
      statusEl.textContent = '';
      statusEl.classList.remove('is-error');
    }
  });
});
