<?php

/**
 * Shared realtime helpers for api.php and realtime-server.php
 */

if (!defined('NOTES_TASKS_ROOT')) {
    define('NOTES_TASKS_ROOT', dirname(__DIR__));
}

function realtime_load_env()
{
    $env_file = NOTES_TASKS_ROOT . '/.env';
    if (!file_exists($env_file)) {
        return [];
    }

    $lines = file($env_file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    $config = [];
    foreach ($lines as $line) {
        if (strpos(trim($line), '#') === 0) {
            continue;
        }
        $parts = explode('=', $line, 2);
        if (count($parts) !== 2) {
            continue;
        }
        $config[trim($parts[0])] = trim($parts[1], '"\' ');
    }

    return $config;
}

function realtime_config()
{
    static $cfg = null;
    if ($cfg !== null) {
        return $cfg;
    }

    $env = realtime_load_env();
    $cfg = [
        'secret' => $env['REALTIME_SECRET'] ?? 'change-me-realtime-secret',
        'ws_host' => $env['REALTIME_WS_HOST'] ?? '0.0.0.0',
        'ws_port' => max(1, intval($env['REALTIME_WS_PORT'] ?? 2346)),
        'http_host' => $env['REALTIME_HTTP_HOST'] ?? '127.0.0.1',
        'http_port' => max(1, intval($env['REALTIME_HTTP_PORT'] ?? 2347)),
        'public_ws_url' => $env['REALTIME_PUBLIC_WS_URL'] ?? '',
        'token_ttl' => max(60, intval($env['REALTIME_TOKEN_TTL'] ?? 3600))
    ];

    return $cfg;
}

function realtime_public_ws_url()
{
    $cfg = realtime_config();
    if (!empty($cfg['public_ws_url'])) {
        return $cfg['public_ws_url'];
    }

    $host = $_SERVER['HTTP_HOST'] ?? 'localhost';
    $is_https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (isset($_SERVER['HTTP_X_FORWARDED_PROTO']) && $_SERVER['HTTP_X_FORWARDED_PROTO'] === 'https');

    $scheme = $is_https ? 'wss' : 'ws';

    // Same host/port as the PHP app — nginx proxies this path to Workerman internally.
    $script = str_replace('\\', '/', (string)($_SERVER['SCRIPT_NAME'] ?? '/api.php'));
    $base = rtrim(dirname($script), '/');
    if ($base === '.' || $base === '') {
        $base = '';
    }

    return $scheme . '://' . $host . $base . '/realtime-ws';
}

function realtime_issue_token($username)
{
    $username = preg_replace('/[^a-zA-Z0-9_-]/', '', (string)$username);
    if ($username === '') {
        return null;
    }

    $cfg = realtime_config();
    $exp = time() + intval($cfg['token_ttl']);
    $payload = $username . '|' . $exp;
    $sig = hash_hmac('sha256', $payload, $cfg['secret']);
    return base64_encode($payload . '|' . $sig);
}

function realtime_verify_token($token)
{
    $cfg = realtime_config();
    $decoded = base64_decode((string)$token, true);
    if ($decoded === false) {
        return null;
    }

    $parts = explode('|', $decoded);
    if (count($parts) !== 3) {
        return null;
    }

    list($username, $exp, $sig) = $parts;
    $username = preg_replace('/[^a-zA-Z0-9_-]/', '', $username);
    if ($username === '' || !ctype_digit((string)$exp)) {
        return null;
    }

    if (intval($exp) < time()) {
        return null;
    }

    $expected = hash_hmac('sha256', $username . '|' . $exp, $cfg['secret']);
    if (!hash_equals($expected, $sig)) {
        return null;
    }

    return $username;
}

function realtime_notify($username, $event, $payload = [])
{
    $username = preg_replace('/[^a-zA-Z0-9_-]/', '', (string)$username);
    if ($username === '') {
        return false;
    }

    $cfg = realtime_config();
    $body = json_encode([
        'secret' => $cfg['secret'],
        'username' => $username,
        'event' => (string)$event,
        'payload' => is_array($payload) ? $payload : []
    ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);

    $url = 'http://' . $cfg['http_host'] . ':' . intval($cfg['http_port']) . '/publish';
    $ch = curl_init($url);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_POST, true);
    curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
    curl_setopt($ch, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);
    curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 1);
    curl_setopt($ch, CURLOPT_TIMEOUT, 2);

    $response = curl_exec($ch);
    $http_code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    return ($http_code >= 200 && $http_code < 300);
}
