<?php

/**
 * Notes & Tasks OS — Workerman realtime WebSocket server
 *
 * Start:   php realtime-server.php start -d
 * Restart: php realtime-server.php restart -d
 * Status:  php realtime-server.php status
 * Stop:    php realtime-server.php stop
 */

require_once __DIR__ . '/vendor/autoload.php';
require_once __DIR__ . '/lib/realtime-lib.php';

use Channel\Client as ChannelClient;
use Channel\Server as ChannelServer;
use Workerman\Connection\TcpConnection;
use Workerman\Protocols\Http\Request;
use Workerman\Protocols\Http\Response;
use Workerman\Worker;

$cfg = realtime_config();

// In-memory room registry lives only in the WebSocket worker process.
$rooms = [];

$room_key = static function ($username) {
    return 'user:' . $username;
};

$broadcast_to_room = static function ($room, $message, $except = null) use (&$rooms) {
    if (!isset($rooms[$room])) {
        return;
    }

    foreach ($rooms[$room] as $conn) {
        if ($except !== null && $conn === $except) {
            continue;
        }
        $conn->send($message);
    }
};

// IPC bus so the HTTP publish worker can reach WebSocket connections.
$channel_server = new ChannelServer('127.0.0.1', 2206);

$ws_worker = new Worker('websocket://' . $cfg['ws_host'] . ':' . $cfg['ws_port']);
$ws_worker->name = 'notes-tasks-ws';
$ws_worker->count = 1;

$ws_worker->onWorkerStart = static function () use (&$rooms, $broadcast_to_room) {
    ChannelClient::connect('127.0.0.1', 2206);

    ChannelClient::on('notes_publish', static function ($data) use (&$rooms, $broadcast_to_room) {
        if (!is_array($data)) {
            return;
        }

        $room = (string)($data['room'] ?? '');
        $message = (string)($data['message'] ?? '');
        if ($room === '' || $message === '') {
            return;
        }

        $broadcast_to_room($room, $message);
    });
};

$ws_worker->onConnect = static function (TcpConnection $connection) {
    $connection->authenticated = false;
    $connection->username = null;
    $connection->room = null;
};

$ws_worker->onMessage = static function (TcpConnection $connection, $data) use (&$rooms, $room_key, $broadcast_to_room) {
    $message = json_decode((string)$data, true);
    if (!is_array($message)) {
        $connection->send(json_encode(['type' => 'error', 'error' => 'Invalid JSON payload.']));
        return;
    }

    $type = strtolower(trim((string)($message['type'] ?? '')));

    if ($type === 'ping') {
        $connection->send(json_encode(['type' => 'pong', 'ts' => time()]));
        return;
    }

    if ($type === 'auth') {
        $username = realtime_verify_token($message['token'] ?? '');
        if ($username === null) {
            $connection->send(json_encode(['type' => 'auth_error', 'error' => 'Invalid or expired realtime token.']));
            $connection->close();
            return;
        }

        $connection->authenticated = true;
        $connection->username = $username;
        $connection->room = $room_key($username);
        $rooms[$connection->room][$connection->id] = $connection;

        $connection->send(json_encode([
            'type' => 'auth_ok',
            'username' => $username,
            'transport' => 'websocket'
        ]));
        return;
    }

    if (!$connection->authenticated) {
        $connection->send(json_encode(['type' => 'error', 'error' => 'Authenticate before sending events.']));
        return;
    }

    if ($type === 'presence') {
        $broadcast_to_room(
            $connection->room,
            json_encode([
                'type' => 'presence',
                'username' => $connection->username,
                'status' => (string)($message['status'] ?? 'online'),
                'ts' => time()
            ]),
            $connection
        );
        return;
    }

    $connection->send(json_encode(['type' => 'error', 'error' => 'Unsupported client message type.']));
};

$ws_worker->onClose = static function (TcpConnection $connection) use (&$rooms) {
    if (!empty($connection->room) && isset($rooms[$connection->room][$connection->id])) {
        unset($rooms[$connection->room][$connection->id]);
        if ($rooms[$connection->room] === []) {
            unset($rooms[$connection->room]);
        }
    }
};

$http_worker = new Worker('http://' . $cfg['http_host'] . ':' . $cfg['http_port']);
$http_worker->name = 'notes-tasks-realtime-http';
$http_worker->count = 1;

$http_worker->onWorkerStart = static function () {
    ChannelClient::connect('127.0.0.1', 2206);
};

$http_worker->onMessage = static function (TcpConnection $connection, Request $request) use ($cfg, $room_key) {
    $path = $request->path();
    if ($path !== '/publish') {
        $connection->send(new Response(404, ['Content-Type' => 'application/json'], json_encode(['error' => 'Not found'])));
        return;
    }

    $body = json_decode($request->rawBody(), true);
    if (!is_array($body)) {
        $connection->send(new Response(400, ['Content-Type' => 'application/json'], json_encode(['error' => 'Invalid JSON body.'])));
        return;
    }

    $secret = (string)($body['secret'] ?? '');
    if (!hash_equals($cfg['secret'], $secret)) {
        $connection->send(new Response(403, ['Content-Type' => 'application/json'], json_encode(['error' => 'Forbidden.'])));
        return;
    }

    $username = preg_replace('/[^a-zA-Z0-9_-]/', '', (string)($body['username'] ?? ''));
    $event = trim((string)($body['event'] ?? ''));
    $payload = is_array($body['payload'] ?? null) ? $body['payload'] : [];

    if ($username === '' || $event === '') {
        $connection->send(new Response(400, ['Content-Type' => 'application/json'], json_encode(['error' => 'Missing username or event.'])));
        return;
    }

    $room = $room_key($username);
    $message = json_encode([
        'type' => 'event',
        'event' => $event,
        'payload' => $payload,
        'ts' => time()
    ]);

    ChannelClient::publish('notes_publish', [
        'room' => $room,
        'message' => $message
    ]);

    $connection->send(new Response(200, ['Content-Type' => 'application/json'], json_encode(['success' => true])));
};

Worker::runAll();
