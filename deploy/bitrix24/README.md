# Приём заявок в Bitrix24 (серверная часть)

Маленький прокси: браузер → `webhook.php` → Bitrix24 (`crm.lead.add`).
Нужен, чтобы адрес вебхука не лежал в исходном коде страницы.

## Установка на хостинг с PHP 7.4+

1. Скопируйте папку `bitrix24/` на хостинг, например в `https://ваш-сайт.ru/api/bitrix24/`.
2. Рядом с `webhook.php` положите `config.php` (копия `config.sample.php`) и заполните:
   - `webhook` — адрес входящего вебхука Bitrix24 (права: `crm`);
   - `allowed_origins` — домен сайта, например `https://sovkovod.github.io`.
3. Откройте в браузере `https://ваш-сайт.ru/api/bitrix24/webhook.php` — должен вернуться
   JSON `{"ok":false,"error":"Только POST."}`. Значит PHP работает и файл на месте.
4. В `site/src/js/bitrix.js` включите режим:

   ```js
   mode: 'proxy',
   proxy: 'https://ваш-сайт.ru/api/bitrix24/webhook.php',
   ```

5. Пересоберите сайт: `node build.mjs` и задеплойте.

Подробно, с проверкой через curl и разбором полей: `../../docs/BITRIX24.md`.

## Проверка

```bash
curl -s -X POST https://ваш-сайт.ru/api/bitrix24/webhook.php \
  -H 'content-type: application/json' \
  -d '{"lead":{"name":"Тест","phone":"+78430000000","address":"Казань, тест 1","consent":true}}'
```

Ожидаемо: `{"ok":true,"id":123}` и новый лид в CRM.

`config.php` в git не попадает — он в `.gitignore` этой папки.
