<?php

/**
 * One-off realtime smoke test. Run inside php83:
 * php bin/test-realtime.php
 */

require_once dirname(__DIR__) . '/lib/realtime-lib.php';

function ws_send_masked($fp, string $payload): void
{
    $len = strlen($payload);
    $mask = random_bytes(4);
    $masked = '';
    for ($i = 0; $i < $len; $i++) {
        $masked .= $payload[$i] ^ $mask[$i % 4];
    }

    if ($len <= 125) {
        fwrite($fp, chr(0x81) . chr(0x80 | $len) . $mask . $masked);
        return;
    }

    if ($len <= 65535) {
        fwrite($fp, chr(0x81) . chr(0x80 | 126) . pack('n', $len) . $mask . $masked);
        return;
    }

    fwrite($fp, chr(0x81) . chr(0x80 | 127) . pack('J', $len) . $mask . $masked);
}

function ws_read_text($fp): string
{
    $header = fread($fp, 2);
    if (strlen($header) < 2) {
        return '';
    }

    $len = ord($header[1]) & 127;
    if ($len === 126) {
        $ext = fread($fp, 2);
        $len = unpack('n', $ext)[1];
    } elseif ($len === 127) {
        $ext = fread($fp, 8);
        $len = unpack('J', $ext)[1];
    }

    return (string)fread($fp, $len);
}

function ws_connect(string $host, int $port)
{
    $fp = @stream_socket_client("tcp://{$host}:{$port}", $errno, $errstr, 3);
    if (!$fp) {
        throw new RuntimeException("Connect failed: {$errstr} ({$errno})");
    }

    $key = base64_encode(random_bytes(16));
    fwrite($fp, "GET / HTTP/1.1\r\nHost: {$host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: {$key}\r\nSec-WebSocket-Version: 13\r\n\r\n");

    while (!feof($fp)) {
        $line = fgets($fp);
        if ($line === "\r\n") {
            break;
        }
    }

    return $fp;
}

$cfg = realtime_config();
$token = realtime_issue_token('testuser');
if ($token === null) {
    fwrite(STDERR, "FAIL: could not issue token\n");
    exit(1);
}

// HTTP publish endpoint
$publishBody = json_encode([
    'secret' => $cfg['secret'],
    'username' => 'testuser',
    'event' => 'state_changed',
    'payload' => ['version' => 101, 'tab_id' => 'smoke-test']
]);
$ch = curl_init('http://127.0.0.1:' . $cfg['http_port'] . '/publish');
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_POST => true,
    CURLOPT_POSTFIELDS => $publishBody,
    CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
    CURLOPT_TIMEOUT => 3,
]);
$publishResponse = curl_exec($ch);
$publishCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

echo "publish_http={$publishCode} body={$publishResponse}\n";

// WebSocket auth + ping
$fp = ws_connect('127.0.0.1', (int)$cfg['ws_port']);
ws_send_masked($fp, json_encode(['type' => 'auth', 'token' => $token]));
stream_set_timeout($fp, 2);
$auth = ws_read_text($fp);
echo "auth={$auth}\n";

ws_send_masked($fp, json_encode(['type' => 'ping']));
$pong = ws_read_text($fp);
echo "pong={$pong}\n";
fclose($fp);

// Listener + broadcast
$listener = ws_connect('127.0.0.1', (int)$cfg['ws_port']);
ws_send_masked($listener, json_encode(['type' => 'auth', 'token' => $token]));
stream_set_timeout($listener, 2);
$listenerAuth = ws_read_text($listener);
echo "listener_auth={$listenerAuth}\n";

$publishBody2 = json_encode([
    'secret' => $cfg['secret'],
    'username' => 'testuser',
    'event' => 'state_changed',
    'payload' => ['version' => 102]
]);
$ch = curl_init('http://127.0.0.1:' . $cfg['http_port'] . '/publish');
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_POST => true,
    CURLOPT_POSTFIELDS => $publishBody2,
    CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
    CURLOPT_TIMEOUT => 3,
]);
curl_exec($ch);
curl_close($ch);

$event = ws_read_text($listener);
if ($event === '') {
    usleep(200000);
    $event = ws_read_text($listener);
}
echo "event={$event}\n";
fclose($listener);

$ok = ($publishCode === 200)
    && str_contains($auth, 'auth_ok')
    && str_contains($pong, 'pong')
    && str_contains($event, 'state_changed');

echo $ok ? "RESULT=PASS\n" : "RESULT=FAIL\n";
exit($ok ? 0 : 1);
