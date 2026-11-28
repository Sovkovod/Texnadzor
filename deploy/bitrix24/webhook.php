<?php
declare(strict_types=1);

/**
 * Приёмник заявок с сайта «Технадзор»: браузер → этот файл → Bitrix24.
 *
 * Зачем прокси: адрес вебхука Bitrix24 содержит секрет. Если вызывать Bitrix24
 * прямо из браузера, секрет виден в исходном коде страницы. Здесь он лежит
 * в config.php на сервере и наружу не попадает.
 *
 * Вход:  POST {"lead": {"name": "...", "phone": "+7...", "email": "...",
 *               "address": "...", "comment": "...", "consent": true,
 *               "website": "", "region": "...", "timezone": "...",
 *               "page": "...", "referrer": "...", "ts": "...",
 *               "utm": {"utm_source": "..."}, "files": [{"name": "..."}]}}
 * Выход: {"ok": true, "id": 123}  либо  {"ok": false, "error": "..."}
 *
 * Требования хостинга: PHP 7.4+ с расширениями curl и json.
 * Подробная инструкция: docs/BITRIX24.md
 */

$configFile = __DIR__ . '/config.php';

if (!is_file($configFile)) {
    respond(500, ['ok' => false, 'error' => 'Сервер не настроен: нет config.php.']);
}

$cfg = require $configFile;

if (!is_array($cfg) || empty($cfg['webhook'])) {
    respond(500, ['ok' => false, 'error' => 'Сервер не настроен: в config.php не указан webhook.']);
}

/* ---------------------------------------------------------------- CORS --- */
$origin = isset($_SERVER['HTTP_ORIGIN']) ? (string) $_SERVER['HTTP_ORIGIN'] : '';
$allowed = (isset($cfg['allowed_origins']) && is_array($cfg['allowed_origins']))
    ? $cfg['allowed_origins']
    : [];

if ($origin !== '') {
    if (!in_array($origin, $allowed, true)) {
        respond(403, ['ok' => false, 'error' => 'Источник запроса не разрешён.']);
    }
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Vary: Origin');
}

header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');
header('Access-Control-Max-Age: 86400');

$method = isset($_SERVER['REQUEST_METHOD']) ? strtoupper((string) $_SERVER['REQUEST_METHOD']) : '';

if ($method === 'OPTIONS') {
    http_response_code(204);
    exit;
}

if ($method !== 'POST') {
    respond(405, ['ok' => false, 'error' => 'Только POST.']);
}

/* ----------------------------------------------------------- rate limit --- */
$ip = isset($_SERVER['REMOTE_ADDR']) ? (string) $_SERVER['REMOTE_ADDR'] : '0.0.0.0';

$rl = (isset($cfg['rate_limit']) && is_array($cfg['rate_limit'])) ? $cfg['rate_limit'] : [];
$rlMax = isset($rl['max']) ? max(1, (int) $rl['max']) : 5;
$rlWindow = isset($rl['window']) ? max(10, (int) $rl['window']) : 600;

if (!allow_request($ip, $rlMax, $rlWindow)) {
    respond(429, [
        'ok' => false,
        'error' => 'Слишком много заявок с этого адреса. Позвоните нам: +7 843 000-00-00.',
    ]);
}

/* --------------------------------------------------------------- ввод --- */
$rawBody = file_get_contents('php://input', false, null, 0, 65536);
$data = json_decode((string) $rawBody, true);

if (!is_array($data)) {
    respond(400, ['ok' => false, 'error' => 'Некорректный запрос.']);
}

$lead = (isset($data['lead']) && is_array($data['lead'])) ? $data['lead'] : null;

if ($lead === null) {
    respond(400, ['ok' => false, 'error' => 'Нет данных заявки.']);
}

/* --------------------------------------------------------- нормализация --- */
$name = cut(field($lead, 'name'), 120);
$phoneRaw = field($lead, 'phone');
$email = cut(field($lead, 'email'), 120);
$address = cut(field($lead, 'address'), 300);
$comment = cut(field($lead, 'comment'), 2000);
$website = cut(field($lead, 'website'), 40);
$region = cut(field($lead, 'region'), 120);
$timezone = cut(field($lead, 'timezone'), 60);
$page = cut(field($lead, 'page'), 500);
$referrer = cut(field($lead, 'referrer'), 500);
$ts = cut(field($lead, 'ts'), 40);

$consent = !empty($lead['consent']) && $lead['consent'] !== 'false';

/* ловушка для ботов: отвечаем «принято», но заявку не создаём */
if ($website !== '') {
    respond(200, ['ok' => true, 'id' => 0]);
}

if (text_len($name) < 2) {
    respond(422, ['ok' => false, 'error' => 'Укажите имя (от 2 символов).']);
}

$phone = normalise_phone($phoneRaw);

if ($phone === '') {
    respond(422, ['ok' => false, 'error' => 'Проверьте телефон: нужен номер из 10 цифр после +7.']);
}

if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    respond(422, ['ok' => false, 'error' => 'Похоже на опечатку в адресе почты.']);
}

if (text_len($address) < 5) {
    respond(422, ['ok' => false, 'error' => 'Укажите адрес объекта (от 5 символов).']);
}

if (!$consent) {
    respond(422, ['ok' => false, 'error' => 'Без согласия на обработку данных отправить нельзя.']);
}

/* --------------------------------------------------------------- поля --- */
$utm = (isset($lead['utm']) && is_array($lead['utm'])) ? $lead['utm'] : [];

$lines = [];
if ($comment !== '') $lines[] = 'Комментарий клиента: ' . $comment;
$lines[] = 'Адрес объекта: ' . $address;
if ($region !== '') $lines[] = $region;
if ($timezone !== '') $lines[] = 'Часовой пояс: ' . $timezone;

$utmMap = [
    'utm_source' => 'UTM_SOURCE',
    'utm_medium' => 'UTM_MEDIUM',
    'utm_campaign' => 'UTM_CAMPAIGN',
    'utm_term' => 'UTM_TERM',
    'utm_content' => 'UTM_CONTENT',
];

$utmLine = [];
foreach ($utmMap as $key => $bitrixField) {
    if (!empty($utm[$key])) {
        $utmLine[] = $key . '=' . cut((string) $utm[$key], 200);
    }
}
if ($utmLine) $lines[] = 'UTM: ' . implode(', ', $utmLine);

if ($referrer !== '') $lines[] = 'Откуда пришёл: ' . $referrer;
if ($page !== '') $lines[] = 'Страница: ' . $page;

$files = (isset($lead['files']) && is_array($lead['files'])) ? $lead['files'] : [];
$names = [];
foreach ($files as $file) {
    $fileName = is_array($file) ? cut(field($file, 'name'), 200) : cut((string) $file, 200);
    if ($fileName !== '' && count($names) < 10) $names[] = $fileName;
}
if ($names) $lines[] = 'Фото выбраны на сайте, не переданы: ' . implode(', ', $names);

$lines[] = 'IP: ' . $ip;
$lines[] = 'Отправлено: ' . ($ts !== '' ? $ts : gmdate('c'));

$title = 'Заявка с сайта: ' . ($name !== '' ? $name : 'без имени');
if ($address !== '') $title .= ' — ' . cut($address, 60);

$fields = [
    'TITLE' => $title,
    'NAME' => $name,
    'PHONE' => [['VALUE' => $phone, 'VALUE_TYPE' => 'WORK']],
    'ADDRESS' => $address,
    'COMMENTS' => implode("\n", $lines),
    'SOURCE_ID' => (string) (isset($cfg['source_id']) ? $cfg['source_id'] : 'WEB'),
    'SOURCE_DESCRIPTION' => (string) (isset($cfg['source_description']) ? $cfg['source_description'] : 'Форма на сайте'),
    'OPENED' => 'Y',
];

if ($email !== '') {
    $fields['EMAIL'] = [['VALUE' => $email, 'VALUE_TYPE' => 'WORK']];
}

foreach ($utmMap as $key => $bitrixField) {
    if (!empty($utm[$key])) {
        $fields[$bitrixField] = cut((string) $utm[$key], 200);
    }
}

if (!empty($cfg['assigned_by_id'])) {
    $fields['ASSIGNED_BY_ID'] = (int) $cfg['assigned_by_id'];
}

/* ------------------------------------------------------------- Bitrix24 --- */
$url = rtrim((string) $cfg['webhook'], '/');

if (!preg_match('/\.json(\?|$)/i', $url)) {
    $url .= '/crm.lead.add.json';
}

$verifySsl = !isset($cfg['verify_ssl']) || $cfg['verify_ssl'];

$ch = curl_init($url);

if ($ch === false) {
    respond(500, ['ok' => false, 'error' => 'На сервере нет cURL.']);
}

curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_POSTFIELDS => json_encode(['fields' => $fields], JSON_UNESCAPED_UNICODE),
    CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Accept: application/json'],
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_CONNECTTIMEOUT => 5,
    CURLOPT_TIMEOUT => 15,
    CURLOPT_SSL_VERIFYPEER => (bool) $verifySsl,
    CURLOPT_SSL_VERIFYHOST => $verifySsl ? 2 : 0,
    CURLOPT_FOLLOWLOCATION => false,
]);

$answer = curl_exec($ch);
$curlError = curl_error($ch);
curl_close($ch);

if ($answer === false || $curlError !== '') {
    error_log('[bitrix24] cURL: ' . $curlError);
    respond(502, ['ok' => false, 'error' => 'Bitrix24 не отвечает. Позвоните нам: +7 843 000-00-00.']);
}

$json = json_decode((string) $answer, true);

if (!is_array($json)) {
    error_log('[bitrix24] ответ не JSON: ' . substr((string) $answer, 0, 500));
    respond(502, ['ok' => false, 'error' => 'Bitrix24 вернул непонятный ответ. Позвоните нам.']);
}

if (isset($json['error'])) {
    $why = isset($json['error_description']) ? $json['error_description'] : $json['error'];
    error_log('[bitrix24] ошибка: ' . $why);
    respond(502, ['ok' => false, 'error' => 'Bitrix24 отклонил заявку. Позвоните нам: +7 843 000-00-00.']);
}

if (empty($json['result'])) {
    error_log('[bitrix24] нет result в ответе: ' . substr((string) $answer, 0, 500));
    respond(502, ['ok' => false, 'error' => 'Bitrix24 не создал лид. Позвоните нам.']);
}

respond(200, ['ok' => true, 'id' => (int) $json['result']]);

/* ============================================================ helpers === */

function respond(int $status, array $payload): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

function field(array $source, string $key): string
{
    if (!isset($source[$key]) || !is_scalar($source[$key])) {
        return '';
    }
    return (string) $source[$key];
}

function cut(string $value, int $max): string
{
    $s = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F]+/u', ' ', $value);
    $s = preg_replace('/\s+/u', ' ', (string) $s);
    $s = trim((string) $s);
    return text_cut($s, $max);
}

function text_len(string $value): int
{
    return function_exists('mb_strlen') ? mb_strlen($value) : strlen($value);
}

function text_cut(string $value, int $max): string
{
    if (function_exists('mb_substr')) {
        return mb_substr($value, 0, $max);
    }
    return substr($value, 0, $max);
}

/* "+7 (843) 000-00-00" → "+78430000000"; мусор → "" */
function normalise_phone(string $raw): string
{
    $digits = preg_replace('/\D+/', '', $raw);

    if (!is_string($digits)) {
        return '';
    }

    if (strlen($digits) === 11 && ($digits[0] === '8' || $digits[0] === '7')) {
        $digits = substr($digits, 1);
    }

    if (strlen($digits) !== 10) {
        return '';
    }

    return '+7' . $digits;
}

/* Простое ограничение частоты: файл на IP во временной папке. */
function allow_request(string $ip, int $max, int $window): bool
{
    $file = sys_get_temp_dir() . '/tn_b24_' . md5($ip) . '.json';
    $fp = @fopen($file, 'c+');

    if ($fp === false) {
        return true; // нет прав на временную папку — форму не блокируем
    }

    if (!flock($fp, LOCK_EX)) {
        fclose($fp);
        return true;
    }

    $raw = stream_get_contents($fp);
    $hits = is_string($raw) && $raw !== '' ? json_decode($raw, true) : [];
    if (!is_array($hits)) {
        $hits = [];
    }

    $now = time();
    $fresh = [];
    foreach ($hits as $hit) {
        if (is_int($hit) && ($now - $hit) < $window) {
            $fresh[] = $hit;
        }
    }

    if (count($fresh) >= $max) {
        flock($fp, LOCK_UN);
        fclose($fp);
        return false;
    }

    $fresh[] = $now;

    ftruncate($fp, 0);
    rewind($fp);
    fwrite($fp, (string) json_encode($fresh));
    fflush($fp);
    flock($fp, LOCK_UN);
    fclose($fp);

    return true;
}
