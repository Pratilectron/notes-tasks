<?php

/**
 * Notes & Tasks OS - Secure API Backend
 * Handles Auth, Two-Factor Email Verification via EmailJS REST, and JSON Sync Services
 */

// Establish standard session properties
$is_https = isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] === 'on';
session_set_cookie_params([
    'lifetime' => 0,
    'path' => '/',
    'secure' => $is_https,
    'httponly' => true,
    'samesite' => 'Lax'
]);
session_start();

header('Content-Type: application/json');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');
header('Expires: 0');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: no-referrer');
header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'; base-uri 'none';");

// Simple .env parser Helper
function load_env()
{
    $env_file = __DIR__ . '/.env';
    if (!file_exists($env_file)) {
        return [];
    }
    $lines = file($env_file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    $config = [];
    foreach ($lines as $line) {
        if (strpos(trim($line), '#') === 0) continue;
        list($name, $value) = explode('=', $line, 2);
        $config[trim($name)] = trim($value, '"\' ');
    }
    return $config;
}

$env = load_env();
require_once __DIR__ . '/lib/realtime-lib.php';

// Paths config
define('DATA_DIR', __DIR__ . '/data');
define('USERS_FILE', DATA_DIR . '/users.json');
define('STORAGE_CONFIG_FILE', DATA_DIR . '/storage.config.json');
define('SQLITE_DB_FILE', DATA_DIR . '/app.sqlite');
define('LOG_DIR', DATA_DIR . '/logs');
define('AUDIT_LOG_FILE', LOG_DIR . '/audit.log');

function audit_log_file_for($timestamp = null)
{
    $ts = $timestamp ? intval($timestamp) : time();
    return LOG_DIR . '/audit.' . date('Y-m', $ts) . '.log';
}
define('MAX_TRUSTED_DEVICES', 5);

// Ensure database directory layout is clean
if (!file_exists(DATA_DIR)) {
    mkdir(DATA_DIR, 0755, true);
}
if (!file_exists(LOG_DIR)) {
    mkdir(LOG_DIR, 0755, true);
}

// Read body input
$input = json_decode(file_get_contents('php://input'), true) ?? [];

function resolve_api_action($input)
{
    $from_input = strtolower(trim((string)($input['action'] ?? '')));
    if ($from_input !== '') {
        return $from_input;
    }

    $from_post = strtolower(trim((string)($_POST['action'] ?? '')));
    if ($from_post !== '') {
        return $from_post;
    }

    // Duplicate query params can overwrite each other in $_GET, so parse raw query and use the first action value.
    $query = (string)($_SERVER['QUERY_STRING'] ?? '');
    if ($query !== '') {
        foreach (explode('&', $query) as $pair) {
            if ($pair === '') {
                continue;
            }
            $parts = explode('=', $pair, 2);
            $key = urldecode($parts[0] ?? '');
            if ($key !== 'action') {
                continue;
            }
            $value = urldecode($parts[1] ?? '');
            $value = strtolower(trim((string)$value));
            if ($value !== '') {
                return $value;
            }
        }
    }

    return strtolower(trim((string)($_GET['action'] ?? '')));
}

$action = resolve_api_action($input);

/**
 * Send 6-digit confirmation code via EmailJS Secure Server API
 */
function send_email_code($email, $username, $code, $env)
{
    if (empty($env['EMAILJS_SERVICE_ID']) || empty($env['EMAILJS_TEMPLATE_ID']) || empty($env['EMAILJS_PUBLIC_KEY'])) {
        // Fallback for debugging, if .env isn't filled by user yet, we log the code locally
        file_put_contents(DATA_DIR . '/email_logs.txt', "[" . date('Y-m-d H:i:s') . "] Send to $email ($username): Code is $code\n", FILE_APPEND);
        return true;
    }

    $payload = [
        'service_id' => $env['EMAILJS_SERVICE_ID'],
        'template_id' => $env['EMAILJS_TEMPLATE_ID'],
        'user_id' => $env['EMAILJS_PUBLIC_KEY'],
        'accessToken' => isset($env['EMAILJS_PRIVATE_KEY']) ? $env['EMAILJS_PRIVATE_KEY'] : '',
        'template_params' => [
            'to_name' => $username,
            'to_email' => $email,
            'verification_code' => $code,
            'verification-code' => $code, // Map both formats to ensure EmailJS catches it
            'subject' => 'Notes & Tasks OS Verification Code'
        ]
    ];

    $ch = curl_init('https://api.emailjs.com/api/v1.0/email/send');
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_POST, true);
    curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($payload));
    curl_setopt($ch, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);

    $response = curl_exec($ch);
    $http_code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    return ($http_code === 200);
}

function append_audit_log($level, $action, $message, $context = [], $username = null)
{
    if (!file_exists(LOG_DIR)) {
        mkdir(LOG_DIR, 0755, true);
    }

    $entry = [
        'timestamp' => date('c'),
        'level' => strtoupper((string)$level),
        'action' => (string)$action,
        'message' => (string)$message,
        'username' => $username ?: ($_SESSION['username'] ?? null),
        'ip' => $_SERVER['REMOTE_ADDR'] ?? null,
        'user_agent' => $_SERVER['HTTP_USER_AGENT'] ?? null,
        'context' => is_array($context) ? $context : ['value' => $context]
    ];

    $log_file = audit_log_file_for();
    file_put_contents($log_file, json_encode($entry, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . PHP_EOL, FILE_APPEND);
    if (file_exists(AUDIT_LOG_FILE) && realpath($log_file) !== realpath(AUDIT_LOG_FILE)) {
        @file_put_contents(AUDIT_LOG_FILE, json_encode($entry, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . PHP_EOL, FILE_APPEND);
    }
    return $entry;
}

function read_audit_logs($filters = [])
{
    $log_files = [];
    $base = LOG_DIR . '/audit*.log';
    foreach (glob($base) ?: [] as $file) {
        $log_files[] = $file;
    }

    sort($log_files, SORT_NATURAL | SORT_FLAG_CASE);
    $entries = [];
    foreach ($log_files as $file) {
        if (!is_file($file)) {
            continue;
        }

        $lines = file($file, FILE_IGNORE_NEW_LINES);
        foreach ($lines as $line) {
            $line = trim($line);
            if ($line === '') {
                continue;
            }
            $entry = json_decode($line, true);
            if (!is_array($entry)) {
                continue;
            }
            $entries[] = $entry;
        }
    }

    $search = strtolower(trim((string)($filters['search'] ?? '')));
    $level = strtolower(trim((string)($filters['level'] ?? '')));
    $action = strtolower(trim((string)($filters['action'] ?? '')));
    $username = strtolower(trim((string)($filters['username'] ?? '')));
    $limit = max(1, min(200, intval($filters['limit'] ?? 100)));

    $filtered = array_values(array_filter($entries, function ($entry) use ($search, $level, $action, $username) {
        if ($search !== '') {
            $haystack = strtolower(json_encode($entry, JSON_UNESCAPED_SLASHES));
            if (strpos($haystack, $search) === false) {
                return false;
            }
        }
        if ($level !== '' && strtolower((string)($entry['level'] ?? '')) !== $level) {
            return false;
        }
        if ($action !== '' && strtolower((string)($entry['action'] ?? '')) !== $action) {
            return false;
        }
        if ($username !== '' && strtolower((string)($entry['username'] ?? '')) !== $username) {
            return false;
        }
        return true;
    }));

    usort($filtered, function ($a, $b) {
        return strcmp(($b['timestamp'] ?? ''), ($a['timestamp'] ?? ''));
    });

    return array_slice($filtered, 0, $limit);
}

function find_user_conflict($users, $username, $email, $ignore_index = -1)
{
    foreach ($users as $idx => $u) {
        if ($idx === $ignore_index) {
            continue;
        }
        if (strtolower((string)($u['username'] ?? '')) === strtolower($username)) {
            return ['field' => 'username', 'message' => 'Username already registered.'];
        }
        if (strtolower((string)($u['email'] ?? '')) === strtolower($email)) {
            return ['field' => 'email', 'message' => 'Email address already registered.'];
        }
    }

    return ['field' => null, 'message' => null];
}

function storage_query($sql, $params = [], $options = [])
{
    if (get_storage_driver() !== 'mysql') {
        throw new Exception('Storage query helper currently supports MySQL only.');
    }

    $pdo = get_mysql_pdo($options['mysql'] ?? null);
    $stmt = $pdo->prepare($sql);
    foreach ($params as $name => $value) {
        $stmt->bindValue($name, $value);
    }
    $stmt->execute();

    $is_select = stripos(trim($sql), 'SELECT') === 0;
    if ($is_select) {
        return $stmt->fetchAll();
    }

    return ['affected_rows' => $stmt->rowCount()];
}

function default_storage_config()
{
    return [
        'driver' => 'sqlite',
        'mysql' => [
            'host' => '127.0.0.1',
            'port' => 3306,
            'database' => '',
            'username' => '',
            'password' => '',
            'charset' => 'utf8mb4'
        ]
    ];
}

function normalize_storage_config($config)
{
    $default = default_storage_config();
    if (!is_array($config)) {
        $config = [];
    }

    $driver = strtolower(trim($config['driver'] ?? $default['driver']));
    if (!in_array($driver, ['sqlite', 'mysql'], true)) {
        $driver = 'sqlite';
    }

    $mysql = $config['mysql'] ?? [];
    if (!is_array($mysql)) {
        $mysql = [];
    }

    return [
        'driver' => $driver,
        'mysql' => [
            'host' => trim($mysql['host'] ?? $default['mysql']['host']),
            'port' => max(1, intval($mysql['port'] ?? $default['mysql']['port'])),
            'database' => trim($mysql['database'] ?? ''),
            'username' => trim($mysql['username'] ?? ''),
            'password' => (string)($mysql['password'] ?? ''),
            'charset' => trim($mysql['charset'] ?? $default['mysql']['charset'])
        ]
    ];
}

function load_storage_config()
{
    $env_driver_raw = $_ENV['STORAGE_DRIVER'] ?? getenv('STORAGE_DRIVER');
    $env_driver = strtolower(trim((string)($env_driver_raw !== false ? $env_driver_raw : 'sqlite')));

    $env_mysql = [
        'host' => $_ENV['DB_HOST'] ?? getenv('DB_HOST'),
        'port' => $_ENV['DB_PORT'] ?? getenv('DB_PORT'),
        'database' => $_ENV['DB_NAME'] ?? getenv('DB_NAME'),
        'username' => $_ENV['DB_USER'] ?? getenv('DB_USER'),
        'password' => $_ENV['DB_PASS'] ?? getenv('DB_PASS'),
        'charset' => $_ENV['DB_CHARSET'] ?? getenv('DB_CHARSET')
    ];

    $has_env_override = ($env_driver_raw !== false && $env_driver_raw !== '')
        || array_key_exists('DB_HOST', $_ENV) || getenv('DB_HOST') !== false
        || array_key_exists('DB_PORT', $_ENV) || getenv('DB_PORT') !== false
        || array_key_exists('DB_NAME', $_ENV) || getenv('DB_NAME') !== false
        || array_key_exists('DB_USER', $_ENV) || getenv('DB_USER') !== false
        || array_key_exists('DB_PASS', $_ENV) || getenv('DB_PASS') !== false
        || array_key_exists('DB_CHARSET', $_ENV) || getenv('DB_CHARSET') !== false;

    if (!isset($env_mysql['host']) || $env_mysql['host'] === null || $env_mysql['host'] === '') {
        $env_mysql['host'] = '127.0.0.1';
    }
    if (!isset($env_mysql['port']) || $env_mysql['port'] === null || $env_mysql['port'] === '') {
        $env_mysql['port'] = 3306;
    }
    if (!isset($env_mysql['database']) || $env_mysql['database'] === null || $env_mysql['database'] === '') {
        $env_mysql['database'] = '';
    }
    if (!isset($env_mysql['username']) || $env_mysql['username'] === null || $env_mysql['username'] === '') {
        $env_mysql['username'] = '';
    }
    if (!isset($env_mysql['password']) || $env_mysql['password'] === null || $env_mysql['password'] === '') {
        $env_mysql['password'] = '';
    }
    if (!isset($env_mysql['charset']) || $env_mysql['charset'] === null || $env_mysql['charset'] === '') {
        $env_mysql['charset'] = 'utf8mb4';
    }

    if ($has_env_override) {
        return normalize_storage_config([
            'driver' => $env_driver,
            'mysql' => $env_mysql
        ]);
    }

    $raw = null;
    if (file_exists(STORAGE_CONFIG_FILE)) {
        $raw = json_decode(file_get_contents(STORAGE_CONFIG_FILE), true);
    }

    if (!is_array($raw) || empty($raw)) {
        $raw = [
            'driver' => $env_driver,
            'mysql' => $env_mysql
        ];
    }

    return normalize_storage_config($raw);
}

function save_storage_config($config)
{
    $normalized = normalize_storage_config($config);
    file_put_contents(STORAGE_CONFIG_FILE, json_encode($normalized, JSON_PRETTY_PRINT));
}

function get_storage_driver()
{
    $config = load_storage_config();
    return $config['driver'] ?? 'sqlite';
}

function storage_config_public_view($config)
{
    $cfg = normalize_storage_config($config);
    $cfg['mysql']['password'] = !empty($cfg['mysql']['password']) ? '********' : '';
    $cfg['sqlite_file_exists'] = file_exists(SQLITE_DB_FILE);
    return $cfg;
}

function mysql_dsn_from_config($cfg)
{
    $charset = !empty($cfg['charset']) ? $cfg['charset'] : 'utf8mb4';
    return 'mysql:host=' . $cfg['host'] . ';port=' . intval($cfg['port']) . ';dbname=' . $cfg['database'] . ';charset=' . $charset;
}

function ensure_user_state_columns(PDO $pdo, $driver)
{
    if ($driver === 'sqlite') {
        $cols = $pdo->query('PRAGMA table_info(user_states)')->fetchAll(PDO::FETCH_ASSOC);
        $existing = array_column($cols, 'name');

        if (!in_array('workspaces_json', $existing, true)) {
            $pdo->exec("ALTER TABLE user_states ADD COLUMN workspaces_json TEXT NOT NULL DEFAULT '[]'");
        }
        if (!in_array('tasks_json', $existing, true)) {
            $pdo->exec("ALTER TABLE user_states ADD COLUMN tasks_json TEXT NOT NULL DEFAULT '[]'");
        }
        if (!in_array('notes_json', $existing, true)) {
            $pdo->exec("ALTER TABLE user_states ADD COLUMN notes_json TEXT NOT NULL DEFAULT '[]'");
        }
        if (!in_array('active_workspace_id', $existing, true)) {
            $pdo->exec("ALTER TABLE user_states ADD COLUMN active_workspace_id TEXT NULL");
        }
        if (!in_array('state_version', $existing, true)) {
            $pdo->exec("ALTER TABLE user_states ADD COLUMN state_version INTEGER NOT NULL DEFAULT 1");
        }
        return;
    }

    $cols = $pdo->query('SHOW COLUMNS FROM user_states')->fetchAll(PDO::FETCH_ASSOC);
    $existing = array_column($cols, 'Field');

    if (!in_array('workspaces_json', $existing, true)) {
        $pdo->exec("ALTER TABLE user_states ADD COLUMN workspaces_json LONGTEXT NOT NULL DEFAULT '[]'");
    }
    if (!in_array('tasks_json', $existing, true)) {
        $pdo->exec("ALTER TABLE user_states ADD COLUMN tasks_json LONGTEXT NOT NULL DEFAULT '[]'");
    }
    if (!in_array('notes_json', $existing, true)) {
        $pdo->exec("ALTER TABLE user_states ADD COLUMN notes_json LONGTEXT NOT NULL DEFAULT '[]'");
    }
    if (!in_array('active_workspace_id', $existing, true)) {
        $pdo->exec('ALTER TABLE user_states ADD COLUMN active_workspace_id VARCHAR(128) NULL');
    }
    if (!in_array('state_version', $existing, true)) {
        $pdo->exec('ALTER TABLE user_states ADD COLUMN state_version BIGINT NOT NULL DEFAULT 1');
    }
}

function get_sqlite_pdo()
{
    static $pdo = null;
    if ($pdo !== null) {
        return $pdo;
    }

    if (!file_exists(DATA_DIR)) {
        mkdir(DATA_DIR, 0755, true);
    }

    $pdo = new PDO('sqlite:' . SQLITE_DB_FILE, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false
    ]);

    $pdo->exec("PRAGMA journal_mode = WAL;");
    $pdo->exec("CREATE TABLE IF NOT EXISTS users (
        username TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        password TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'user',
        email_verified INTEGER NOT NULL DEFAULT 0,
        suspended INTEGER NOT NULL DEFAULT 0,
        suspended_at TEXT,
        temp_code TEXT,
        temp_code_expiry INTEGER,
        trusted_devices_json TEXT,
        created_at TEXT NOT NULL
    );");
    $pdo->exec("CREATE TABLE IF NOT EXISTS user_states (
        username TEXT PRIMARY KEY,
        payload_json TEXT NOT NULL,
        workspaces_json TEXT NOT NULL DEFAULT '[]',
        tasks_json TEXT NOT NULL DEFAULT '[]',
        notes_json TEXT NOT NULL DEFAULT '[]',
        active_workspace_id TEXT NULL,
        state_version INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE
    );");
    $pdo->exec("CREATE TABLE IF NOT EXISTS workspaces (
        id TEXT PRIMARY KEY,
        owner_username TEXT NOT NULL,
        name TEXT NOT NULL,
        icon TEXT NOT NULL DEFAULT '🗂️',
        color TEXT NOT NULL DEFAULT '#3b82f6',
        groups_json TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (owner_username) REFERENCES users(username) ON DELETE CASCADE
    );");
    $pdo->exec("CREATE TABLE IF NOT EXISTS workspace_members (
        workspace_id TEXT NOT NULL,
        username TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'member',
        joined_at TEXT NOT NULL,
        PRIMARY KEY (workspace_id, username),
        FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
        FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE
    );");
    $pdo->exec("CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY,
        workspace_id TEXT NOT NULL,
        group_id TEXT NOT NULL,
        title TEXT NOT NULL,
        done INTEGER NOT NULL DEFAULT 0,
        priority TEXT NOT NULL DEFAULT 'medium',
        due_date TEXT NULL,
        description TEXT NOT NULL DEFAULT '',
        created_by TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
        FOREIGN KEY (created_by) REFERENCES users(username) ON DELETE CASCADE
    );");
    $pdo->exec("CREATE TABLE IF NOT EXISTS notes (
        id TEXT PRIMARY KEY,
        workspace_id TEXT NOT NULL,
        title TEXT NOT NULL,
        content TEXT NOT NULL DEFAULT '',
        is_pinned INTEGER NOT NULL DEFAULT 0,
        last_edited TEXT NOT NULL,
        created_by TEXT NOT NULL,
        FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
        FOREIGN KEY (created_by) REFERENCES users(username) ON DELETE CASCADE
    );");
    ensure_user_state_columns($pdo, 'sqlite');
    return $pdo;
}

function ensure_mysql_schema($pdo)
{
    $pdo->exec("CREATE TABLE IF NOT EXISTS users (
        username VARCHAR(64) PRIMARY KEY,
        email VARCHAR(255) NOT NULL UNIQUE,
        password VARCHAR(255) NOT NULL,
        role VARCHAR(20) NOT NULL,
        email_verified TINYINT(1) NOT NULL DEFAULT 0,
        suspended TINYINT(1) NOT NULL DEFAULT 0,
        suspended_at VARCHAR(64) NULL,
        temp_code VARCHAR(16) NULL,
        temp_code_expiry BIGINT NULL,
        trusted_devices_json LONGTEXT NULL,
        created_at VARCHAR(64) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    $pdo->exec("CREATE TABLE IF NOT EXISTS user_states (
        username VARCHAR(64) PRIMARY KEY,
        payload_json LONGTEXT NOT NULL,
        workspaces_json LONGTEXT NOT NULL DEFAULT '[]',
        tasks_json LONGTEXT NOT NULL DEFAULT '[]',
        notes_json LONGTEXT NOT NULL DEFAULT '[]',
        active_workspace_id VARCHAR(128) NULL,
        state_version BIGINT NOT NULL DEFAULT 1,
        updated_at VARCHAR(64) NOT NULL,
        CONSTRAINT fk_user_states_user FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $pdo->exec("CREATE TABLE IF NOT EXISTS workspaces (
        id VARCHAR(128) PRIMARY KEY,
        owner_username VARCHAR(64) NOT NULL,
        name VARCHAR(255) NOT NULL,
        icon VARCHAR(16) NOT NULL DEFAULT '🗂️',
        color VARCHAR(32) NOT NULL DEFAULT '#3b82f6',
        groups_json LONGTEXT NOT NULL DEFAULT '[]',
        created_at VARCHAR(64) NOT NULL,
        updated_at VARCHAR(64) NOT NULL,
        CONSTRAINT fk_workspaces_owner FOREIGN KEY (owner_username) REFERENCES users(username) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $pdo->exec("CREATE TABLE IF NOT EXISTS workspace_members (
        workspace_id VARCHAR(128) NOT NULL,
        username VARCHAR(64) NOT NULL,
        role VARCHAR(32) NOT NULL DEFAULT 'member',
        joined_at VARCHAR(64) NOT NULL,
        PRIMARY KEY (workspace_id, username),
        CONSTRAINT fk_workspace_members_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
        CONSTRAINT fk_workspace_members_user FOREIGN KEY (username) REFERENCES users(username) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $pdo->exec("CREATE TABLE IF NOT EXISTS tasks (
        id VARCHAR(128) PRIMARY KEY,
        workspace_id VARCHAR(128) NOT NULL,
        group_id VARCHAR(128) NOT NULL,
        title VARCHAR(255) NOT NULL,
        done TINYINT(1) NOT NULL DEFAULT 0,
        priority VARCHAR(16) NOT NULL DEFAULT 'medium',
        due_date VARCHAR(32) NULL,
        description LONGTEXT NOT NULL DEFAULT '',
        created_by VARCHAR(64) NOT NULL,
        created_at VARCHAR(64) NOT NULL,
        updated_at VARCHAR(64) NOT NULL,
        CONSTRAINT fk_tasks_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
        CONSTRAINT fk_tasks_creator FOREIGN KEY (created_by) REFERENCES users(username) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $pdo->exec("CREATE TABLE IF NOT EXISTS notes (
        id VARCHAR(128) PRIMARY KEY,
        workspace_id VARCHAR(128) NOT NULL,
        title VARCHAR(255) NOT NULL,
        content LONGTEXT NOT NULL DEFAULT '',
        is_pinned TINYINT(1) NOT NULL DEFAULT 0,
        last_edited VARCHAR(64) NOT NULL,
        created_by VARCHAR(64) NOT NULL,
        CONSTRAINT fk_notes_workspace FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
        CONSTRAINT fk_notes_creator FOREIGN KEY (created_by) REFERENCES users(username) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    ensure_user_state_columns($pdo, 'mysql');
}

function get_mysql_pdo($override_mysql = null)
{
    static $pdo = null;
    static $hash = '';

    $cfg = $override_mysql;
    if (!is_array($cfg)) {
        $storage = load_storage_config();
        $cfg = $storage['mysql'] ?? [];
    }

    $cfg = [
        'host' => trim($cfg['host'] ?? ''),
        'port' => intval($cfg['port'] ?? 3306),
        'database' => trim($cfg['database'] ?? ''),
        'username' => trim($cfg['username'] ?? ''),
        'password' => (string)($cfg['password'] ?? ''),
        'charset' => trim($cfg['charset'] ?? 'utf8mb4')
    ];

    if (empty($cfg['host']) || empty($cfg['database']) || empty($cfg['username'])) {
        throw new Exception('MySQL configuration is incomplete.');
    }

    $cfg_hash = md5(json_encode([$cfg['host'], $cfg['port'], $cfg['database'], $cfg['username'], $cfg['charset']]));
    if ($pdo !== null && $hash === $cfg_hash) {
        return $pdo;
    }

    $dsn = mysql_dsn_from_config($cfg);
    $pdo = new PDO($dsn, $cfg['username'], $cfg['password'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false
    ]);
    $hash = $cfg_hash;
    ensure_mysql_schema($pdo);
    return $pdo;
}

function sqlite_row_to_user($row)
{
    $trusted_devices = json_decode($row['trusted_devices_json'] ?? '[]', true);
    if (!is_array($trusted_devices)) {
        $trusted_devices = [];
    }

    return [
        'username' => $row['username'],
        'email' => $row['email'],
        'password' => $row['password'],
        'role' => $row['role'],
        'email_verified' => (bool)($row['email_verified'] ?? false),
        'suspended' => (bool)($row['suspended'] ?? false),
        'suspended_at' => $row['suspended_at'] ?: null,
        'temp_code' => $row['temp_code'] ?? null,
        'temp_code_expiry' => !empty($row['temp_code_expiry']) ? intval($row['temp_code_expiry']) : null,
        'trusted_devices' => $trusted_devices,
        'created_at' => $row['created_at']
    ];
}

function mysql_row_to_user($row)
{
    $trusted_devices = json_decode($row['trusted_devices_json'] ?? '[]', true);
    if (!is_array($trusted_devices)) {
        $trusted_devices = [];
    }

    return [
        'username' => $row['username'],
        'email' => $row['email'],
        'password' => $row['password'],
        'role' => $row['role'],
        'email_verified' => (bool)($row['email_verified'] ?? false),
        'suspended' => (bool)($row['suspended'] ?? false),
        'suspended_at' => $row['suspended_at'] ?: null,
        'temp_code' => $row['temp_code'] ?? null,
        'temp_code_expiry' => !empty($row['temp_code_expiry']) ? intval($row['temp_code_expiry']) : null,
        'trusted_devices' => $trusted_devices,
        'created_at' => $row['created_at']
    ];
}

/**
 * Handle Auth states & Database routines
 */
function migrate_legacy_users_to_sqlite()
{
    if (get_storage_driver() !== 'sqlite') {
        return;
    }
    if (!file_exists(USERS_FILE)) {
        return;
    }

    $pdo = get_sqlite_pdo();
    $count = (int)$pdo->query('SELECT COUNT(*) FROM users')->fetchColumn();
    if ($count > 0) {
        return;
    }

    $legacy = json_decode(file_get_contents(USERS_FILE), true);
    if (!is_array($legacy) || $legacy === []) {
        return;
    }

    save_users($legacy);
}

function get_users()
{
    $driver = get_storage_driver();
    try {
        if ($driver === 'sqlite') {
            migrate_legacy_users_to_sqlite();
        }
        if ($driver === 'mysql') {
            $pdo = get_mysql_pdo();
            $rows = $pdo->query('SELECT * FROM users ORDER BY username ASC')->fetchAll();
            return array_map('mysql_row_to_user', $rows);
        }

        if ($driver === 'sqlite') {
            $pdo = get_sqlite_pdo();
            $rows = $pdo->query('SELECT * FROM users ORDER BY username ASC')->fetchAll();
            return array_map('sqlite_row_to_user', $rows);
        }
    } catch (Throwable $e) {
        append_audit_log('error', 'storage_read', 'Failed to load users', ['driver' => $driver, 'error' => $e->getMessage()]);
    }

    return [];
}

function save_users($users)
{
    $driver = get_storage_driver();

    if ($driver === 'mysql') {
        $pdo = get_mysql_pdo();
        $pdo->beginTransaction();
        try {
            $existing_stmt = $pdo->query('SELECT username FROM users');
            $existing_rows = $existing_stmt->fetchAll();
            $existing_usernames = [];
            foreach ($existing_rows as $row) {
                $existing_usernames[] = strtolower($row['username'] ?? '');
            }

            $incoming_usernames = [];
            $stmt = $pdo->prepare('INSERT INTO users (username, email, password, role, email_verified, suspended, suspended_at, temp_code, temp_code_expiry, trusted_devices_json, created_at) VALUES (:username, :email, :password, :role, :email_verified, :suspended, :suspended_at, :temp_code, :temp_code_expiry, :trusted_devices_json, :created_at) ON DUPLICATE KEY UPDATE email = VALUES(email), password = VALUES(password), role = VALUES(role), email_verified = VALUES(email_verified), suspended = VALUES(suspended), suspended_at = VALUES(suspended_at), temp_code = VALUES(temp_code), temp_code_expiry = VALUES(temp_code_expiry), trusted_devices_json = VALUES(trusted_devices_json), created_at = VALUES(created_at)');
            foreach ($users as $u) {
                apply_user_defaults($u);
                $incoming_usernames[] = strtolower($u['username']);
                $stmt->execute([
                    ':username' => $u['username'],
                    ':email' => $u['email'],
                    ':password' => $u['password'],
                    ':role' => $u['role'] ?? 'user',
                    ':email_verified' => !empty($u['email_verified']) ? 1 : 0,
                    ':suspended' => !empty($u['suspended']) ? 1 : 0,
                    ':suspended_at' => $u['suspended_at'] ?? null,
                    ':temp_code' => $u['temp_code'] ?? null,
                    ':temp_code_expiry' => isset($u['temp_code_expiry']) ? intval($u['temp_code_expiry']) : null,
                    ':trusted_devices_json' => json_encode($u['trusted_devices'] ?? []),
                    ':created_at' => $u['created_at'] ?? date('c')
                ]);
            }

            $to_delete = array_values(array_diff($existing_usernames, $incoming_usernames));
            if (!empty($to_delete)) {
                $placeholders = implode(',', array_fill(0, count($to_delete), '?'));
                $delete_stmt = $pdo->prepare("DELETE FROM users WHERE LOWER(username) IN ($placeholders)");
                $delete_stmt->execute($to_delete);
            }

            $pdo->commit();
            return;
        } catch (Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }
    }

    if ($driver === 'sqlite') {
        $pdo = get_sqlite_pdo();
        $pdo->beginTransaction();
        try {
            $existing = $pdo->query('SELECT username FROM users')->fetchAll();
            $existing_usernames = array_map(static fn($row) => strtolower((string)($row['username'] ?? '')), $existing);
            $incoming_usernames = [];
            $stmt = $pdo->prepare('INSERT INTO users (username, email, password, role, email_verified, suspended, suspended_at, temp_code, temp_code_expiry, trusted_devices_json, created_at) VALUES (:username, :email, :password, :role, :email_verified, :suspended, :suspended_at, :temp_code, :temp_code_expiry, :trusted_devices_json, :created_at) ON CONFLICT(username) DO UPDATE SET email=excluded.email, password=excluded.password, role=excluded.role, email_verified=excluded.email_verified, suspended=excluded.suspended, suspended_at=excluded.suspended_at, temp_code=excluded.temp_code, temp_code_expiry=excluded.temp_code_expiry, trusted_devices_json=excluded.trusted_devices_json, created_at=excluded.created_at');
            foreach ($users as $u) {
                apply_user_defaults($u);
                $incoming_usernames[] = strtolower($u['username']);
                $stmt->execute([
                    ':username' => $u['username'],
                    ':email' => $u['email'],
                    ':password' => $u['password'],
                    ':role' => $u['role'] ?? 'user',
                    ':email_verified' => !empty($u['email_verified']) ? 1 : 0,
                    ':suspended' => !empty($u['suspended']) ? 1 : 0,
                    ':suspended_at' => $u['suspended_at'] ?? null,
                    ':temp_code' => $u['temp_code'] ?? null,
                    ':temp_code_expiry' => isset($u['temp_code_expiry']) ? intval($u['temp_code_expiry']) : null,
                    ':trusted_devices_json' => json_encode($u['trusted_devices'] ?? []),
                    ':created_at' => $u['created_at'] ?? date('c')
                ]);
            }
            $to_delete = array_values(array_diff($existing_usernames, $incoming_usernames));
            if (!empty($to_delete)) {
                $placeholders = implode(',', array_fill(0, count($to_delete), '?'));
                $delete_stmt = $pdo->prepare("DELETE FROM users WHERE LOWER(username) IN ($placeholders)");
                $delete_stmt->execute($to_delete);
            }
            $pdo->commit();
            return;
        } catch (Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }
    }

    throw new Exception('Unsupported storage driver: ' . $driver);
}

function safe_username($username)
{
    return preg_replace('/[^a-zA-Z0-9_-]/', '', $username);
}

function apply_user_defaults(&$user)
{
    if (!isset($user['role']) || !in_array($user['role'], ['superadmin', 'admin', 'user'], true)) {
        $user['role'] = 'user';
    }
    if (!isset($user['created_at'])) {
        $user['created_at'] = date('c');
    }
    if (!isset($user['email_verified'])) {
        $user['email_verified'] = false;
    }
    if (!isset($user['suspended'])) {
        $user['suspended'] = false;
    }
    if (!isset($user['suspended_at'])) {
        $user['suspended_at'] = null;
    }
    ensure_trusted_devices($user);
}

function is_user_suspended($user)
{
    return (bool)($user['suspended'] ?? false);
}

function clear_auth_session_and_cookie()
{
    $_SESSION = [];
    if (ini_get("session.use_cookies")) {
        $params = session_get_cookie_params();
        setcookie(
            session_name(),
            '',
            time() - 42000,
            $params["path"],
            $params["domain"],
            $params["secure"],
            $params["httponly"]
        );
    }
    session_destroy();
}

function find_user_index_by_username($users, $username)
{
    foreach ($users as $idx => $u) {
        if (strtolower($u['username'] ?? '') === strtolower($username)) {
            return $idx;
        }
    }
    return -1;
}

function is_session_admin($users)
{
    $session_user = $_SESSION['username'] ?? '';
    if (empty($session_user)) {
        return false;
    }
    $idx = find_user_index_by_username($users, $session_user);
    if ($idx === -1) {
        return false;
    }
    apply_user_defaults($users[$idx]);
    if (is_user_suspended($users[$idx])) {
        return false;
    }
    return in_array(($users[$idx]['role'] ?? 'user'), ['admin', 'superadmin'], true);
}

function is_session_superadmin($users)
{
    $session_user = $_SESSION['username'] ?? '';
    if (empty($session_user)) {
        return false;
    }
    $idx = find_user_index_by_username($users, $session_user);
    if ($idx === -1) {
        return false;
    }
    apply_user_defaults($users[$idx]);
    if (is_user_suspended($users[$idx])) {
        return false;
    }
    return (($users[$idx]['role'] ?? 'user') === 'superadmin');
}

function require_auth()
{
    if (!isset($_SESSION['authenticated']) || $_SESSION['authenticated'] !== true) {
        echo json_encode(['error' => 'Unauthorized access.']);
        exit;
    }

    $users = get_users();
    $idx = find_user_index_by_username($users, $_SESSION['username'] ?? '');
    if ($idx === -1) {
        clear_auth_session_and_cookie();
        echo json_encode(['error' => 'User identity not found.']);
        exit;
    }

    apply_user_defaults($users[$idx]);
    if (is_user_suspended($users[$idx])) {
        save_users($users);
        clear_auth_session_and_cookie();
        echo json_encode(['error' => 'Account suspended. Session has been revoked.']);
        exit;
    }

    $_SESSION['role'] = $users[$idx]['role'] ?? 'user';
    save_users($users);
}

function require_admin($users)
{
    if (!is_session_admin($users)) {
        echo json_encode(['error' => 'Admin privileges required.']);
        exit;
    }
}

function require_superadmin($users)
{
    if (!is_session_superadmin($users) && !can_bootstrap_superadmin_for_session($users)) {
        echo json_encode(['error' => 'Superadmin privileges required.']);
        exit;
    }
}

function has_any_superadmin($users)
{
    foreach ($users as $u) {
        if (($u['role'] ?? 'user') === 'superadmin') {
            return true;
        }
    }
    return false;
}

function can_bootstrap_superadmin_for_username($users, $username)
{
    $idx = find_user_index_by_username($users, $username);
    if ($idx === -1) {
        return false;
    }
    apply_user_defaults($users[$idx]);
    if (is_user_suspended($users[$idx])) {
        return false;
    }
    $role = $users[$idx]['role'] ?? 'user';
    if ($role !== 'admin') {
        return false;
    }
    return !has_any_superadmin($users);
}

function can_bootstrap_superadmin_for_session($users)
{
    return can_bootstrap_superadmin_for_username($users, $_SESSION['username'] ?? '');
}

function migrate_user_directory($old_username, $new_username)
{
    $old_safe = safe_username($old_username);
    $new_safe = safe_username($new_username);

    if (empty($old_safe) || empty($new_safe) || $old_safe === $new_safe) {
        return [true, null];
    }

    $old_dir = DATA_DIR . '/' . $old_safe;
    $new_dir = DATA_DIR . '/' . $new_safe;

    if (get_storage_driver() === 'mysql') {
        try {
            $pdo = get_mysql_pdo();
            $stmt = $pdo->prepare('UPDATE user_states SET username = :new_username WHERE username = :old_username');
            $stmt->execute([
                ':new_username' => $new_safe,
                ':old_username' => $old_safe
            ]);
            return [true, null];
        } catch (Throwable $e) {
            return [false, 'Failed to migrate user state records.'];
        }
    }

    if (!file_exists($old_dir)) {
        return [true, null];
    }

    if (file_exists($new_dir)) {
        return [false, 'Target user data directory already exists.'];
    }

    if (!@rename($old_dir, $new_dir)) {
        return [false, 'Failed to migrate user data directory.'];
    }

    return [true, null];
}

function save_user_state($username, $data)
{
    $safe_username = safe_username($username);
    if (empty($safe_username)) {
        throw new Exception('Invalid username context.');
    }

    $payload = is_array($data) ? $data : ['value' => $data];
    $payload_json = json_encode($payload, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    $updated_at = date('c');

    $workspaces_json = json_encode($payload['workspaces'] ?? [], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    $tasks_json = json_encode($payload['tasks'] ?? [], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    $notes_json = json_encode($payload['notes'] ?? [], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    $active_workspace_id = $payload['activeWorkspaceId'] ?? null;

    if (get_storage_driver() === 'mysql') {
        $pdo = get_mysql_pdo();
        $stmt = $pdo->prepare('INSERT INTO user_states (username, payload_json, workspaces_json, tasks_json, notes_json, active_workspace_id, state_version, updated_at) VALUES (:username, :payload_json, :workspaces_json, :tasks_json, :notes_json, :active_workspace_id, 1, :updated_at) ON DUPLICATE KEY UPDATE payload_json = VALUES(payload_json), workspaces_json = VALUES(workspaces_json), tasks_json = VALUES(tasks_json), notes_json = VALUES(notes_json), active_workspace_id = VALUES(active_workspace_id), state_version = state_version + 1, updated_at = VALUES(updated_at)');
        $stmt->execute([
            ':username' => $safe_username,
            ':payload_json' => $payload_json,
            ':workspaces_json' => $workspaces_json,
            ':tasks_json' => $tasks_json,
            ':notes_json' => $notes_json,
            ':active_workspace_id' => $active_workspace_id,
            ':updated_at' => $updated_at
        ]);
        return;
    }

    if (get_storage_driver() === 'sqlite') {
        $pdo = get_sqlite_pdo();
        $stmt = $pdo->prepare('INSERT INTO user_states (username, payload_json, workspaces_json, tasks_json, notes_json, active_workspace_id, state_version, updated_at) VALUES (:username, :payload_json, :workspaces_json, :tasks_json, :notes_json, :active_workspace_id, 1, :updated_at) ON CONFLICT(username) DO UPDATE SET payload_json=excluded.payload_json, workspaces_json=excluded.workspaces_json, tasks_json=excluded.tasks_json, notes_json=excluded.notes_json, active_workspace_id=excluded.active_workspace_id, state_version=user_states.state_version + 1, updated_at=excluded.updated_at');
        $stmt->execute([
            ':username' => $safe_username,
            ':payload_json' => $payload_json,
            ':workspaces_json' => $workspaces_json,
            ':tasks_json' => $tasks_json,
            ':notes_json' => $notes_json,
            ':active_workspace_id' => $active_workspace_id,
            ':updated_at' => $updated_at
        ]);
        return;
    }

    throw new Exception('Unsupported storage driver for state persistence.');
}

function get_user_state($username)
{
    $safe_username = safe_username($username);
    if (empty($safe_username)) {
        return null;
    }

    if (get_storage_driver() === 'mysql') {
        $pdo = get_mysql_pdo();
        $stmt = $pdo->prepare('SELECT payload_json, workspaces_json, tasks_json, notes_json, active_workspace_id, state_version, updated_at FROM user_states WHERE username = :username LIMIT 1');
        $stmt->execute([':username' => $safe_username]);
        $row = $stmt->fetch();
        if (!$row) {
            return null;
        }

        $legacy = json_decode($row['payload_json'] ?? '{}', true);
        if (!is_array($legacy)) {
            $legacy = [];
        }

        $db = $legacy['db'] ?? null;
        if (is_array($db) && !empty($db)) {
            return [
                'db' => $db,
                'timestamp' => $legacy['timestamp'] ?? ($row['updated_at'] ?? null),
                'version' => max(1, intval($row['state_version'] ?? 1))
            ];
        }

        return [
            'db' => [
                'workspaces' => json_decode($row['workspaces_json'] ?? '[]', true),
                'tasks' => json_decode($row['tasks_json'] ?? '[]', true),
                'notes' => json_decode($row['notes_json'] ?? '[]', true),
                'activeWorkspaceId' => $row['active_workspace_id'] ?? null
            ],
            'timestamp' => $row['updated_at'] ?? null,
            'version' => max(1, intval($row['state_version'] ?? 1))
        ];
    }

    if (get_storage_driver() === 'sqlite') {
        $pdo = get_sqlite_pdo();
        $stmt = $pdo->prepare('SELECT payload_json, workspaces_json, tasks_json, notes_json, active_workspace_id, state_version, updated_at FROM user_states WHERE username = :username LIMIT 1');
        $stmt->execute([':username' => $safe_username]);
        $row = $stmt->fetch();
        if (!$row) {
            return null;
        }

        $legacy = json_decode($row['payload_json'] ?? '{}', true);
        if (!is_array($legacy)) {
            $legacy = [];
        }

        $db = $legacy['db'] ?? null;
        if (is_array($db) && !empty($db)) {
            return [
                'db' => $db,
                'timestamp' => $legacy['timestamp'] ?? ($row['updated_at'] ?? null),
                'version' => max(1, intval($row['state_version'] ?? 1))
            ];
        }

        return [
            'db' => [
                'workspaces' => json_decode($row['workspaces_json'] ?? '[]', true),
                'tasks' => json_decode($row['tasks_json'] ?? '[]', true),
                'notes' => json_decode($row['notes_json'] ?? '[]', true),
                'activeWorkspaceId' => $row['active_workspace_id'] ?? null
            ],
            'timestamp' => $row['updated_at'] ?? null,
            'version' => max(1, intval($row['state_version'] ?? 1))
        ];
    }

    return null;
}

function purge_user_state($username)
{
    $safe_username = safe_username($username);
    if (empty($safe_username) || strlen($safe_username) < 3) {
        return false;
    }

    if (get_storage_driver() === 'mysql') {
        $pdo = get_mysql_pdo();
        $stmt = $pdo->prepare('DELETE FROM user_states WHERE username = :username');
        $stmt->execute([':username' => $safe_username]);
        return true;
    }

    if (get_storage_driver() === 'sqlite') {
        $pdo = get_sqlite_pdo();
        $stmt = $pdo->prepare('DELETE FROM user_states WHERE username = :username');
        $stmt->execute([':username' => $safe_username]);
        return true;
    }

    return true;
}

function get_request_ua_hash()
{
    return hash('sha256', $_SERVER['HTTP_USER_AGENT'] ?? 'unknown');
}

function get_device_token_from_input($input)
{
    $token = trim($input['device_token'] ?? '');
    if (!preg_match('/^[a-f0-9]{64}$/', $token)) {
        return '';
    }
    return $token;
}

function ensure_trusted_devices(&$user)
{
    if (!isset($user['trusted_devices']) || !is_array($user['trusted_devices'])) {
        $user['trusted_devices'] = [];
    }
}

function prune_trusted_devices(&$user)
{
    ensure_trusted_devices($user);
    usort($user['trusted_devices'], function ($a, $b) {
        return ($b['last_used'] ?? 0) <=> ($a['last_used'] ?? 0);
    });
    if (count($user['trusted_devices']) > MAX_TRUSTED_DEVICES) {
        $user['trusted_devices'] = array_slice($user['trusted_devices'], 0, MAX_TRUSTED_DEVICES);
    }
}

function issue_trusted_device_token(&$user)
{
    ensure_trusted_devices($user);
    $token = bin2hex(random_bytes(32));
    $user['trusted_devices'][] = [
        'token_hash' => hash('sha256', $token),
        'ua_hash' => get_request_ua_hash(),
        'created_at' => time(),
        'last_used' => time()
    ];
    prune_trusted_devices($user);
    return $token;
}

function is_trusted_device(&$user, $token)
{
    if (empty($token)) {
        return false;
    }

    ensure_trusted_devices($user);
    $token_hash = hash('sha256', $token);
    $ua_hash = get_request_ua_hash();

    foreach ($user['trusted_devices'] as &$device) {
        $stored_token_hash = $device['token_hash'] ?? '';
        $stored_ua_hash = $device['ua_hash'] ?? '';
        if (hash_equals($stored_token_hash, $token_hash) && hash_equals($stored_ua_hash, $ua_hash)) {
            $device['last_used'] = time();
            return true;
        }
    }

    return false;
}

function revoke_trusted_device(&$user, $token)
{
    if (empty($token)) {
        return;
    }

    ensure_trusted_devices($user);
    $token_hash = hash('sha256', $token);
    $user['trusted_devices'] = array_values(array_filter($user['trusted_devices'], function ($device) use ($token_hash) {
        $stored_token_hash = $device['token_hash'] ?? '';
        return !hash_equals($stored_token_hash, $token_hash);
    }));
}

function revoke_all_trusted_devices(&$user)
{
    $user['trusted_devices'] = [];
}

/**
 * Recursively deletes a file or directory content safely
 */
function delete_dir($path)
{
    if (is_dir($path)) {
        $files = array_diff(scandir($path), array('.', '..'));
        foreach ($files as $file) {
            delete_dir($path . '/' . $file);
        }
        return rmdir($path);
    } else if (file_exists($path)) {
        return unlink($path);
    }
    return false;
}

switch ($action) {
    case 'register':
        $username = trim($input['username'] ?? '');
        $email = trim($input['email'] ?? '');
        $password = $input['password'] ?? '';

        if (empty($username) || empty($email) || empty($password)) {
            echo json_encode(['error' => 'All fields must be completed.']);
            exit;
        }

        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            echo json_encode(['error' => 'Invalid email address.']);
            exit;
        }

        if (!preg_match('/^[a-zA-Z0-9_]{3,20}$/', $username)) {
            echo json_encode(['error' => 'Username must be 3-20 alphanumeric characters (or underscores).']);
            exit;
        }

        $users = get_users();

        $conflict = find_user_conflict($users, $username, $email);
        if ($conflict['message']) {
            append_audit_log('warning', 'register', 'Registration blocked by duplicate user data', ['field' => $conflict['field'], 'username' => $username, 'email' => $email]);
            echo json_encode(['error' => $conflict['message']]);
            exit;
        }

        $has_admin = false;
        foreach ($users as $existing) {
            if (in_array(($existing['role'] ?? 'user'), ['admin', 'superadmin'], true)) {
                $has_admin = true;
                break;
            }
        }

        // Register user structure (unverified, requires code verification).
        $code = strval(rand(100000, 999999));
        $users[] = [
            'username' => $username,
            'email' => $email,
            'password' => password_hash($password, PASSWORD_DEFAULT),
            'email_verified' => false,
            'suspended' => false,
            'suspended_at' => null,
            'temp_code' => $code,
            'temp_code_expiry' => time() + 600, // 10 minute code duration
            'trusted_devices' => [],
            'role' => $has_admin ? 'user' : 'superadmin',
            'created_at' => date('c')
        ];

        try {
            save_users($users);
        } catch (Throwable $e) {
            echo json_encode(['error' => 'Failed to save user: ' . $e->getMessage()]);
            exit;
        }

        $mailer = send_email_code($email, $username, $code, $env);
        append_audit_log('info', 'register', 'Registration initialized', ['username' => $username, 'email' => $email, 'email_sent' => $mailer ? 1 : 0]);

        echo json_encode([
            'success' => true,
            'message' => 'Registration initialized. Please confirm using the 6-digit code sent to your inbox.',
            'verify_required' => true,
            'username' => $username
        ]);
        break;

    case 'verify_code':
        $username = trim($input['username'] ?? '');
        $code = trim($input['code'] ?? '');

        if (empty($username) || empty($code)) {
            echo json_encode(['error' => 'Missing username or verification code.']);
            exit;
        }

        $users = get_users();
        $user_found = false;

        foreach ($users as &$u) {
            if (strtolower($u['username']) === strtolower($username)) {
                $user_found = true;
                apply_user_defaults($u);
                if (is_user_suspended($u)) {
                    echo json_encode(['error' => 'This account is suspended. Contact an administrator.']);
                    exit;
                }
                if (!isset($u['temp_code']) || $u['temp_code'] !== $code || time() > ($u['temp_code_expiry'] ?? 0)) {
                    echo json_encode(['error' => 'Invalid, matching, or expired verification code.']);
                    exit;
                }

                // Set verified, clean out temp code parameters
                $u['email_verified'] = true;
                unset($u['temp_code']);
                unset($u['temp_code_expiry']);

                $device_token = issue_trusted_device_token($u);

                save_users($users);

                // Start active secure session
                session_regenerate_id(true);
                $_SESSION['authenticated'] = true;
                $_SESSION['username'] = $u['username'];
                $_SESSION['email'] = $u['email'];
                $_SESSION['role'] = $u['role'] ?? 'user';

                echo json_encode([
                    'success' => true,
                    'message' => 'Session authorized successfully.',
                    'username' => $u['username'],
                    'email' => $u['email'],
                    'role' => $u['role'] ?? 'user',
                    'can_bootstrap_superadmin' => can_bootstrap_superadmin_for_username($users, $u['username']),
                    'device_token' => $device_token
                ]);
                exit;
            }
        }

        if (!$user_found) {
            echo json_encode(['error' => 'User identity not found.']);
        }
        break;

    case 'login':
        $identity = trim($input['identity'] ?? ''); // Can be username or email
        $password = $input['password'] ?? '';
        $device_token = get_device_token_from_input($input);

        if (empty($identity) || empty($password)) {
            echo json_encode(['error' => 'Please provide credentials.']);
            exit;
        }

        $users = get_users();
        foreach ($users as &$u) {
            if (strtolower($u['username']) === strtolower($identity) || strtolower($u['email']) === strtolower($identity)) {
                apply_user_defaults($u);
                if (is_user_suspended($u)) {
                    save_users($users);
                    echo json_encode(['error' => 'This account is suspended. Contact an administrator.']);
                    exit;
                }
                if (password_verify($password, $u['password'])) {
                    if (is_trusted_device($u, $device_token)) {
                        append_audit_log('info', 'login', 'Trusted-device login accepted', ['username' => $u['username']]);
                        save_users($users);

                        session_regenerate_id(true);
                        $_SESSION['authenticated'] = true;
                        $_SESSION['username'] = $u['username'];
                        $_SESSION['email'] = $u['email'];
                        $_SESSION['role'] = $u['role'] ?? 'user';

                        echo json_encode([
                            'success' => true,
                            'message' => 'Trusted device recognized. Session unlocked without email code.',
                            'username' => $u['username'],
                            'email' => $u['email'],
                            'role' => $u['role'] ?? 'user',
                            'can_bootstrap_superadmin' => can_bootstrap_superadmin_for_username($users, $u['username'])
                        ]);
                        exit;
                    }

                    // Always generate and send verification code on login request
                    $code = strval(rand(100000, 999999));
                    $u['temp_code'] = $code;
                    $u['temp_code_expiry'] = time() + 600; // 10 minutes limit

                    save_users($users);
                    send_email_code($u['email'], $u['username'], $code, $env);
                    append_audit_log('info', 'login', 'Verification code issued for login', ['username' => $u['username'], 'email' => $u['email']]);

                    echo json_encode([
                        'success' => true,
                        'message' => 'Credentials verified. Verification code has been sent to your email.',
                        'verify_required' => true,
                        'username' => $u['username']
                    ]);
                    exit;
                } else {
                    append_audit_log('warning', 'login', 'Failed login attempt', ['identity' => $identity]);
                    echo json_encode(['error' => 'Incorrect password provided.']);
                    exit;
                }
            }
        }

        echo json_encode(['error' => 'Username or email not registered.']);
        break;

    case 'check_auth':
        if (isset($_SESSION['authenticated']) && $_SESSION['authenticated'] === true) {
            $users = get_users();
            $idx = find_user_index_by_username($users, $_SESSION['username'] ?? '');
            $role = $_SESSION['role'] ?? 'user';
            if ($idx !== -1) {
                apply_user_defaults($users[$idx]);
                if (is_user_suspended($users[$idx])) {
                    save_users($users);
                    clear_auth_session_and_cookie();
                    echo json_encode([
                        'authenticated' => false,
                        'error' => 'Account suspended. Session has been revoked.'
                    ]);
                    exit;
                }
                $role = $users[$idx]['role'];
                save_users($users);
                $_SESSION['role'] = $role;
            }

            echo json_encode([
                'authenticated' => true,
                'username' => $_SESSION['username'],
                'email' => $_SESSION['email'],
                'role' => $role,
                'can_bootstrap_superadmin' => can_bootstrap_superadmin_for_session($users)
            ]);
        } else {
            echo json_encode(['authenticated' => false]);
        }
        break;

    case 'get_profile':
        require_auth();
        $users = get_users();
        $idx = find_user_index_by_username($users, $_SESSION['username']);
        if ($idx === -1) {
            echo json_encode(['error' => 'User identity not found.']);
            exit;
        }

        apply_user_defaults($users[$idx]);
        if (is_user_suspended($users[$idx])) {
            save_users($users);
            clear_auth_session_and_cookie();
            echo json_encode(['error' => 'Account suspended. Session has been revoked.']);
            exit;
        }
        save_users($users);

        echo json_encode([
            'success' => true,
            'profile' => [
                'username' => $users[$idx]['username'],
                'email' => $users[$idx]['email'],
                'role' => $users[$idx]['role'],
                'can_bootstrap_superadmin' => can_bootstrap_superadmin_for_session($users),
                'email_verified' => (bool)($users[$idx]['email_verified'] ?? false),
                'created_at' => $users[$idx]['created_at'],
                'suspended' => (bool)($users[$idx]['suspended'] ?? false),
                'suspended_at' => $users[$idx]['suspended_at'] ?? null
            ]
        ]);
        break;

    case 'update_profile':
        require_auth();
        $users = get_users();
        $idx = find_user_index_by_username($users, $_SESSION['username']);
        if ($idx === -1) {
            echo json_encode(['error' => 'User identity not found.']);
            exit;
        }

        apply_user_defaults($users[$idx]);
        if (is_user_suspended($users[$idx])) {
            save_users($users);
            clear_auth_session_and_cookie();
            echo json_encode(['error' => 'Account suspended. Session has been revoked.']);
            exit;
        }
        $current_password = $input['current_password'] ?? '';
        $new_username = trim($input['username'] ?? $users[$idx]['username']);
        $new_email = trim($input['email'] ?? $users[$idx]['email']);

        if (empty($current_password) || !password_verify($current_password, $users[$idx]['password'])) {
            echo json_encode(['error' => 'Current password is incorrect.']);
            exit;
        }

        if (!preg_match('/^[a-zA-Z0-9_]{3,20}$/', $new_username)) {
            echo json_encode(['error' => 'Username must be 3-20 alphanumeric characters (or underscores).']);
            exit;
        }

        if (!filter_var($new_email, FILTER_VALIDATE_EMAIL)) {
            echo json_encode(['error' => 'Invalid email address.']);
            exit;
        }

        foreach ($users as $i => $u) {
            if ($i === $idx) continue;
            if (strtolower($u['username']) === strtolower($new_username)) {
                echo json_encode(['error' => 'Username already registered.']);
                exit;
            }
            if (strtolower($u['email']) === strtolower($new_email)) {
                echo json_encode(['error' => 'Email address already registered.']);
                exit;
            }
        }

        $old_username = $users[$idx]['username'];
        $old_email = $users[$idx]['email'];
        $users[$idx]['username'] = $new_username;
        $users[$idx]['email'] = $new_email;

        list($migration_ok, $migration_error) = migrate_user_directory($old_username, $new_username);
        if (!$migration_ok) {
            echo json_encode(['error' => $migration_error]);
            exit;
        }

        save_users($users);

        $_SESSION['username'] = $new_username;
        $_SESSION['email'] = $new_email;
        $_SESSION['role'] = $users[$idx]['role'] ?? 'user';

        echo json_encode([
            'success' => true,
            'message' => 'Profile updated successfully.',
            'previous_username' => $old_username,
            'previous_email' => $old_email,
            'profile' => [
                'username' => $new_username,
                'email' => $new_email,
                'role' => $users[$idx]['role'] ?? 'user',
                'can_bootstrap_superadmin' => can_bootstrap_superadmin_for_session($users),
                'email_verified' => (bool)($users[$idx]['email_verified'] ?? false),
                'created_at' => $users[$idx]['created_at'] ?? date('c'),
                'suspended' => (bool)($users[$idx]['suspended'] ?? false),
                'suspended_at' => $users[$idx]['suspended_at'] ?? null
            ]
        ]);
        break;

    case 'logout':
        clear_auth_session_and_cookie();
        echo json_encode(['success' => true, 'message' => 'Logged out successfully.']);
        break;

    case 'forget_device':
        if (!isset($_SESSION['authenticated']) || $_SESSION['authenticated'] !== true) {
            echo json_encode(['error' => 'Unauthorized access.']);
            exit;
        }

        $username = $_SESSION['username'];
        $device_token = get_device_token_from_input($input);
        if (empty($device_token)) {
            echo json_encode(['error' => 'Missing or invalid device token.']);
            exit;
        }

        $users = get_users();
        foreach ($users as &$u) {
            if (strtolower($u['username']) === strtolower($username)) {
                revoke_trusted_device($u, $device_token);
                save_users($users);
                echo json_encode(['success' => true, 'message' => 'This device has been removed from trusted devices.']);
                exit;
            }
        }

        echo json_encode(['error' => 'User identity not found.']);
        break;

    case 'logout_all_devices':
        require_auth();

        $username = $_SESSION['username'];
        $users = get_users();
        foreach ($users as &$u) {
            if (strtolower($u['username']) === strtolower($username)) {
                revoke_all_trusted_devices($u);
                save_users($users);
                echo json_encode(['success' => true, 'message' => 'All trusted devices have been revoked for this account.']);
                exit;
            }
        }

        echo json_encode(['error' => 'User identity not found.']);
        break;

    case 'change_password':
        require_auth();

        $username = $_SESSION['username'];
        $current_password = $input['current_password'] ?? '';
        $new_password = $input['new_password'] ?? '';

        if (empty($current_password) || empty($new_password)) {
            echo json_encode(['error' => 'Missing password fields.']);
            exit;
        }

        if (strlen($new_password) < 6) {
            echo json_encode(['error' => 'New password must be at least 6 characters.']);
            exit;
        }

        $users = get_users();
        foreach ($users as &$u) {
            if (strtolower($u['username']) === strtolower($username)) {
                if (!password_verify($current_password, $u['password'])) {
                    echo json_encode(['error' => 'Current password is incorrect.']);
                    exit;
                }

                $u['password'] = password_hash($new_password, PASSWORD_DEFAULT);
                revoke_all_trusted_devices($u);
                save_users($users);

                echo json_encode([
                    'success' => true,
                    'message' => 'Password changed. Trusted devices have been reset for security.'
                ]);
                exit;
            }
        }

        echo json_encode(['error' => 'User identity not found.']);
        break;

    case 'security_trust_reset':
        require_auth();

        $username = $_SESSION['username'];
        $users = get_users();
        foreach ($users as &$u) {
            if (strtolower($u['username']) === strtolower($username)) {
                revoke_all_trusted_devices($u);
                save_users($users);
                echo json_encode(['success' => true, 'message' => 'Security trust reset completed.']);
                exit;
            }
        }

        echo json_encode(['error' => 'User identity not found.']);
        break;

    case 'admin_list_users':
        require_auth();
        $users = get_users();
        require_admin($users);

        $search = strtolower(trim($_GET['search'] ?? ''));
        $role_filter = trim($_GET['role'] ?? 'all');
        $status_filter = trim($_GET['status'] ?? 'all'); // all | active | suspended
        $verified_filter = trim($_GET['verified'] ?? 'all'); // all | verified | unverified
        $sort = trim($_GET['sort'] ?? 'username_asc');
        $offset = max(0, intval($_GET['offset'] ?? 0));
        $limit = intval($_GET['limit'] ?? 25);
        if ($limit < 1) {
            $limit = 25;
        }
        if ($limit > 100) {
            $limit = 100;
        }

        $normalized_users = [];
        foreach ($users as &$u) {
            apply_user_defaults($u);
            $normalized_users[] = [
                'username' => $u['username'],
                'email' => $u['email'],
                'role' => $u['role'],
                'email_verified' => (bool)$u['email_verified'],
                'created_at' => $u['created_at'],
                'trusted_devices_count' => count($u['trusted_devices']),
                'suspended' => (bool)($u['suspended'] ?? false),
                'suspended_at' => $u['suspended_at'] ?? null
            ];
        }

        $filtered = array_values(array_filter($normalized_users, function ($u) use ($search, $role_filter, $status_filter, $verified_filter) {
            if ($search !== '') {
                $hay = strtolower(($u['username'] ?? '') . ' ' . ($u['email'] ?? ''));
                if (strpos($hay, $search) === false) {
                    return false;
                }
            }

            if ($role_filter !== 'all' && ($u['role'] ?? 'user') !== $role_filter) {
                return false;
            }

            if ($status_filter === 'active' && ($u['suspended'] ?? false)) {
                return false;
            }
            if ($status_filter === 'suspended' && !($u['suspended'] ?? false)) {
                return false;
            }

            if ($verified_filter === 'verified' && !($u['email_verified'] ?? false)) {
                return false;
            }
            if ($verified_filter === 'unverified' && ($u['email_verified'] ?? false)) {
                return false;
            }

            return true;
        }));

        usort($filtered, function ($a, $b) use ($sort) {
            if ($sort === 'created_desc') {
                return strcmp($b['created_at'] ?? '', $a['created_at'] ?? '');
            }
            if ($sort === 'created_asc') {
                return strcmp($a['created_at'] ?? '', $b['created_at'] ?? '');
            }
            if ($sort === 'role_asc') {
                return strcmp(($a['role'] ?? 'user') . ($a['username'] ?? ''), ($b['role'] ?? 'user') . ($b['username'] ?? ''));
            }
            if ($sort === 'role_desc') {
                return strcmp(($b['role'] ?? 'user') . ($b['username'] ?? ''), ($a['role'] ?? 'user') . ($a['username'] ?? ''));
            }
            if ($sort === 'username_desc') {
                return strcasecmp($b['username'] ?? '', $a['username'] ?? '');
            }
            return strcasecmp($a['username'] ?? '', $b['username'] ?? '');
        });

        $total = count($filtered);
        $paged = array_slice($filtered, $offset, $limit);
        $next_offset = $offset + count($paged);
        $has_more = $next_offset < $total;

        save_users($users);

        echo json_encode([
            'success' => true,
            'users' => $paged,
            'total' => $total,
            'offset' => $offset,
            'next_offset' => $next_offset,
            'limit' => $limit,
            'has_more' => $has_more,
            'filters' => [
                'search' => $search,
                'role' => $role_filter,
                'status' => $status_filter,
                'verified' => $verified_filter,
                'sort' => $sort
            ]
        ]);
        break;

    case 'admin_create_user':
        require_auth();
        $users = get_users();
        require_admin($users);

        $username = trim($input['username'] ?? '');
        $email = trim($input['email'] ?? '');
        $password = $input['password'] ?? '';
        $role = trim($input['role'] ?? 'user');

        if (empty($username) || empty($email) || empty($password)) {
            echo json_encode(['error' => 'All fields must be completed.']);
            exit;
        }

        if (!preg_match('/^[a-zA-Z0-9_]{3,20}$/', $username)) {
            echo json_encode(['error' => 'Username must be 3-20 alphanumeric characters (or underscores).']);
            exit;
        }
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            echo json_encode(['error' => 'Invalid email address.']);
            exit;
        }
        if (strlen($password) < 6) {
            echo json_encode(['error' => 'Password must be at least 6 characters.']);
            exit;
        }
        if (!in_array($role, ['superadmin', 'admin', 'user'], true)) {
            $role = 'user';
        }

        if ($role === 'superadmin') {
            if (!is_session_superadmin($users)) {
                echo json_encode(['error' => 'Only superadmin can create a superadmin account.']);
                exit;
            }
        }

        foreach ($users as $u) {
            if (strtolower($u['username']) === strtolower($username)) {
                echo json_encode(['error' => 'Username already registered.']);
                exit;
            }
            if (strtolower($u['email']) === strtolower($email)) {
                echo json_encode(['error' => 'Email address already registered.']);
                exit;
            }
        }

        $users[] = [
            'username' => $username,
            'email' => $email,
            'password' => password_hash($password, PASSWORD_DEFAULT),
            'email_verified' => true,
            'suspended' => false,
            'suspended_at' => null,
            'trusted_devices' => [],
            'role' => $role,
            'created_at' => date('c')
        ];
        save_users($users);
        append_audit_log('info', 'admin_create_user', 'Admin created user', ['actor' => $_SESSION['username'] ?? null, 'target' => $username, 'role' => $role]);
        echo json_encode(['success' => true, 'message' => 'User created successfully.']);
        break;

    case 'admin_update_user':
        require_auth();
        $users = get_users();
        require_admin($users);

        $target_username = trim($input['target_username'] ?? '');
        if (empty($target_username)) {
            echo json_encode(['error' => 'Missing target username.']);
            exit;
        }

        $idx = find_user_index_by_username($users, $target_username);
        if ($idx === -1) {
            echo json_encode(['error' => 'Target user not found.']);
            exit;
        }

        apply_user_defaults($users[$idx]);

        $new_username = trim($input['username'] ?? $users[$idx]['username']);
        $new_email = trim($input['email'] ?? $users[$idx]['email']);
        $new_role = trim($input['role'] ?? $users[$idx]['role']);
        $new_verified = isset($input['email_verified']) ? (bool)$input['email_verified'] : (bool)$users[$idx]['email_verified'];
        $new_suspended = isset($input['suspended']) ? (bool)$input['suspended'] : (bool)($users[$idx]['suspended'] ?? false);

        if (!preg_match('/^[a-zA-Z0-9_]{3,20}$/', $new_username)) {
            echo json_encode(['error' => 'Username must be 3-20 alphanumeric characters (or underscores).']);
            exit;
        }
        if (!filter_var($new_email, FILTER_VALIDATE_EMAIL)) {
            echo json_encode(['error' => 'Invalid email address.']);
            exit;
        }
        if (!in_array($new_role, ['superadmin', 'admin', 'user'], true)) {
            echo json_encode(['error' => 'Invalid role.']);
            exit;
        }

        if (($users[$idx]['role'] ?? 'user') === 'superadmin' && !is_session_superadmin($users)) {
            echo json_encode(['error' => 'Only superadmin can modify another superadmin account.']);
            exit;
        }
        if ($new_role === 'superadmin' && !is_session_superadmin($users)) {
            echo json_encode(['error' => 'Only superadmin can assign superadmin role.']);
            exit;
        }

        if (strtolower($users[$idx]['username']) === strtolower($_SESSION['username'] ?? '') && $new_suspended) {
            echo json_encode(['error' => 'You cannot suspend your own account.']);
            exit;
        }

        if ($new_suspended && in_array($new_role, ['admin', 'superadmin'], true)) {
            $active_admin_count = 0;
            foreach ($users as $i => $u) {
                apply_user_defaults($u);
                $is_target = ($i === $idx);
                $effective_role = $is_target ? $new_role : ($u['role'] ?? 'user');
                $effective_suspended = $is_target ? $new_suspended : (bool)($u['suspended'] ?? false);
                if (in_array($effective_role, ['admin', 'superadmin'], true) && !$effective_suspended) {
                    $active_admin_count += 1;
                }
            }
            if ($active_admin_count < 1) {
                echo json_encode(['error' => 'Cannot suspend the last active admin account.']);
                exit;
            }
        }

        foreach ($users as $i => $u) {
            if ($i === $idx) continue;
            if (strtolower($u['username']) === strtolower($new_username)) {
                echo json_encode(['error' => 'Username already registered.']);
                exit;
            }
            if (strtolower($u['email']) === strtolower($new_email)) {
                echo json_encode(['error' => 'Email address already registered.']);
                exit;
            }
        }

        $old_username = $users[$idx]['username'];
        $users[$idx]['username'] = $new_username;
        $users[$idx]['email'] = $new_email;
        $users[$idx]['role'] = $new_role;
        $users[$idx]['email_verified'] = $new_verified;
        $users[$idx]['suspended'] = $new_suspended;
        $users[$idx]['suspended_at'] = $new_suspended ? date('c') : null;
        if ($new_suspended) {
            revoke_all_trusted_devices($users[$idx]);
        }

        list($migration_ok, $migration_error) = migrate_user_directory($old_username, $new_username);
        if (!$migration_ok) {
            echo json_encode(['error' => $migration_error]);
            exit;
        }

        save_users($users);
        append_audit_log('info', 'admin_update_user', 'Admin updated user', ['actor' => $_SESSION['username'] ?? null, 'target' => $old_username, 'new_username' => $new_username, 'new_role' => $new_role]);

        if (strtolower($_SESSION['username'] ?? '') === strtolower($old_username)) {
            $_SESSION['username'] = $new_username;
            $_SESSION['email'] = $new_email;
            $_SESSION['role'] = $new_role;
        }

        echo json_encode(['success' => true, 'message' => 'User updated successfully.']);
        break;

    case 'admin_set_user_suspension':
        require_auth();
        $users = get_users();
        require_admin($users);

        $target_username = trim($input['target_username'] ?? '');
        $suspend = isset($input['suspend']) ? (bool)$input['suspend'] : false;

        if (empty($target_username)) {
            echo json_encode(['error' => 'Missing target username.']);
            exit;
        }

        if (strtolower($target_username) === strtolower($_SESSION['username'] ?? '')) {
            echo json_encode(['error' => 'You cannot suspend your own account.']);
            exit;
        }

        $idx = find_user_index_by_username($users, $target_username);
        if ($idx === -1) {
            echo json_encode(['error' => 'Target user not found.']);
            exit;
        }

        apply_user_defaults($users[$idx]);
        $target_role = $users[$idx]['role'] ?? 'user';

        if ($target_role === 'superadmin' && !is_session_superadmin($users)) {
            echo json_encode(['error' => 'Only superadmin can suspend a superadmin account.']);
            exit;
        }

        if ($suspend && in_array($target_role, ['admin', 'superadmin'], true)) {
            $active_admin_count = 0;
            foreach ($users as $i => $u) {
                apply_user_defaults($u);
                $is_target = ($i === $idx);
                $effective_suspended = $is_target ? true : (bool)($u['suspended'] ?? false);
                if (in_array(($u['role'] ?? 'user'), ['admin', 'superadmin'], true) && !$effective_suspended) {
                    $active_admin_count += 1;
                }
            }
            if ($active_admin_count < 1) {
                echo json_encode(['error' => 'Cannot suspend the last active admin account.']);
                exit;
            }
        }

        $users[$idx]['suspended'] = $suspend;
        $users[$idx]['suspended_at'] = $suspend ? date('c') : null;
        if ($suspend) {
            revoke_all_trusted_devices($users[$idx]);
        }

        save_users($users);
        echo json_encode([
            'success' => true,
            'message' => $suspend ? 'User suspended and trusted devices revoked.' : 'User suspension removed.',
            'user' => [
                'username' => $users[$idx]['username'],
                'suspended' => (bool)$users[$idx]['suspended'],
                'suspended_at' => $users[$idx]['suspended_at']
            ]
        ]);
        break;

    case 'admin_reset_user_password':
        require_auth();
        $users = get_users();
        require_admin($users);

        $target_username = trim($input['target_username'] ?? '');
        $new_password = $input['new_password'] ?? '';

        if (empty($target_username) || empty($new_password)) {
            echo json_encode(['error' => 'Missing fields.']);
            exit;
        }
        if (strlen($new_password) < 6) {
            echo json_encode(['error' => 'New password must be at least 6 characters.']);
            exit;
        }

        $idx = find_user_index_by_username($users, $target_username);
        if ($idx === -1) {
            echo json_encode(['error' => 'Target user not found.']);
            exit;
        }

        $users[$idx]['password'] = password_hash($new_password, PASSWORD_DEFAULT);
        revoke_all_trusted_devices($users[$idx]);
        save_users($users);

        echo json_encode(['success' => true, 'message' => 'User password reset and trusted devices revoked.']);
        break;

    case 'admin_revoke_user_devices':
        require_auth();
        $users = get_users();
        require_admin($users);

        $target_username = trim($input['target_username'] ?? '');
        if (empty($target_username)) {
            echo json_encode(['error' => 'Missing target username.']);
            exit;
        }

        $idx = find_user_index_by_username($users, $target_username);
        if ($idx === -1) {
            echo json_encode(['error' => 'Target user not found.']);
            exit;
        }

        revoke_all_trusted_devices($users[$idx]);
        save_users($users);
        echo json_encode(['success' => true, 'message' => 'Trusted devices revoked for target user.']);
        break;

    case 'admin_delete_user':
        require_auth();
        $users = get_users();
        require_admin($users);

        $target_username = trim($input['target_username'] ?? '');
        if (empty($target_username)) {
            echo json_encode(['error' => 'Missing target username.']);
            exit;
        }

        if (strtolower($target_username) === strtolower($_SESSION['username'] ?? '')) {
            echo json_encode(['error' => 'You cannot delete your own account.']);
            exit;
        }

        $idx = find_user_index_by_username($users, $target_username);
        if ($idx === -1) {
            echo json_encode(['error' => 'Target user not found.']);
            exit;
        }

        $target_role = $users[$idx]['role'] ?? 'user';
        if ($target_role === 'superadmin' && !is_session_superadmin($users)) {
            echo json_encode(['error' => 'Only superadmin can delete a superadmin account.']);
            exit;
        }
        if (in_array($target_role, ['admin', 'superadmin'], true)) {
            $admin_count = 0;
            foreach ($users as $u) {
                if (in_array(($u['role'] ?? 'user'), ['admin', 'superadmin'], true)) {
                    $admin_count += 1;
                }
            }
            if ($admin_count <= 1) {
                echo json_encode(['error' => 'Cannot delete the last admin account.']);
                exit;
            }
        }

        $safe_target = safe_username($users[$idx]['username']);
        if (!empty($safe_target)) {
            $user_dir = DATA_DIR . '/' . $safe_target;
            if (file_exists($user_dir) && is_dir($user_dir)) {
                delete_dir($user_dir);
            }
        }

        array_splice($users, $idx, 1);
        save_users($users);
        echo json_encode(['success' => true, 'message' => 'User deleted successfully.']);
        break;

    case 'superadmin_view_logs':
        require_auth();
        $users = get_users();
        require_superadmin($users);

        echo json_encode([
            'success' => true,
            'logs' => read_audit_logs([
                'search' => $_GET['search'] ?? '',
                'level' => $_GET['level'] ?? '',
                'action' => $_GET['log_action'] ?? ($_GET['action_filter'] ?? ''),
                'username' => $_GET['username'] ?? '',
                'limit' => $_GET['limit'] ?? 100,
            ])
        ]);
        break;

    case 'superadmin_storage_status':
        require_auth();
        $users = get_users();
        require_superadmin($users);

        $cfg = load_storage_config();
        echo json_encode([
            'success' => true,
            'storage' => storage_config_public_view($cfg)
        ]);
        break;

    case 'superadmin_storage_init':
        require_auth();
        $users = get_users();
        require_superadmin($users);

        try {
            $pdo = get_sqlite_pdo();
            $pdo->query('SELECT 1');
            echo json_encode([
                'success' => true,
                'message' => 'SQLite database file is ready.',
                'storage' => storage_config_public_view(load_storage_config())
            ]);
        } catch (Throwable $e) {
            echo json_encode(['error' => 'SQLite initialization failed: ' . $e->getMessage()]);
        }
        break;

    case 'superadmin_storage_test':
        require_auth();
        $users = get_users();
        require_superadmin($users);

        $driver = strtolower(trim($input['driver'] ?? ''));
        $current_cfg = load_storage_config();
        $incoming_mysql = $input['mysql'] ?? [];
        if (!is_array($incoming_mysql)) {
            $incoming_mysql = [];
        }
        if (empty($incoming_mysql['password'] ?? '')) {
            $incoming_mysql['password'] = $current_cfg['mysql']['password'] ?? '';
        }
        $cfg = normalize_storage_config([
            'driver' => $driver,
            'mysql' => $incoming_mysql
        ]);

        if ($cfg['driver'] === 'sqlite') {
            try {
                $pdo = get_sqlite_pdo();
                $pdo->query('SELECT 1');
                echo json_encode([
                    'success' => true,
                    'message' => 'SQLite connection successful.',
                    'storage' => storage_config_public_view($cfg)
                ]);
                exit;
            } catch (Throwable $e) {
                echo json_encode(['error' => 'SQLite test failed: ' . $e->getMessage()]);
                exit;
            }
        }

        try {
            $pdo = get_mysql_pdo($cfg['mysql']);
            $pdo->query('SELECT 1');
            echo json_encode([
                'success' => true,
                'message' => 'MySQL connection successful.',
                'storage' => storage_config_public_view($cfg)
            ]);
        } catch (Throwable $e) {
            echo json_encode(['error' => 'MySQL test failed: ' . $e->getMessage()]);
        }
        break;

    case 'superadmin_storage_configure':
        require_auth();
        $users = get_users();
        require_superadmin($users);

        $current_cfg = load_storage_config();
        $current_driver = $current_cfg['driver'] ?? 'sqlite';
        $driver = strtolower(trim($input['driver'] ?? ''));
        $incoming_mysql = $input['mysql'] ?? [];
        if (!is_array($incoming_mysql)) {
            $incoming_mysql = [];
        }
        if (empty($incoming_mysql['password'] ?? '')) {
            $incoming_mysql['password'] = $current_cfg['mysql']['password'] ?? '';
        }
        $cfg = normalize_storage_config([
            'driver' => $driver,
            'mysql' => $incoming_mysql
        ]);

        if ($cfg['driver'] === 'mysql') {
            try {
                $pdo = get_mysql_pdo($cfg['mysql']);
                $pdo->query('SELECT 1');
            } catch (Throwable $e) {
                echo json_encode(['error' => 'Cannot enable MySQL: ' . $e->getMessage()]);
                exit;
            }
        }

        $should_migrate = ($current_driver !== $cfg['driver']);
        $snapshot_users = [];
        $snapshot_states = [];
        if ($should_migrate) {
            $snapshot_users = get_users();
            foreach ($snapshot_users as $u) {
                $uname = $u['username'] ?? '';
                if (empty($uname)) {
                    continue;
                }
                $state = get_user_state($uname);
                if ($state && isset($state['db'])) {
                    $snapshot_states[$uname] = $state['db'];
                }
            }
        }

        save_storage_config($cfg);
        append_audit_log('info', 'superadmin_storage_configure', 'Storage configuration updated', ['driver' => $cfg['driver'], 'mysql' => ['host' => $cfg['mysql']['host'], 'database' => $cfg['mysql']['database']], 'actor' => $_SESSION['username'] ?? null]);
        if ($should_migrate) {
            try {
                save_users($snapshot_users);
                foreach ($snapshot_states as $uname => $db) {
                    save_user_state($uname, $db);
                }
            } catch (Throwable $e) {
                // Revert on migration failure to avoid lockout/corruption.
                save_storage_config($current_cfg);
                echo json_encode(['error' => 'Storage switch failed during migration: ' . $e->getMessage()]);
                exit;
            }
        }

        echo json_encode([
            'success' => true,
            'message' => $should_migrate ? 'Storage configuration updated and data migrated.' : 'Storage configuration updated.',
            'storage' => storage_config_public_view($cfg)
        ]);
        break;

    case 'save_state':
        require_auth();

        $username = $_SESSION['username'];
        $data = $input['data'] ?? null;

        if (!$data) {
            echo json_encode(['error' => 'No state data received.']);
            exit;
        }

        try {
            save_user_state($username, $data);
        } catch (Throwable $e) {
            echo json_encode(['error' => 'Failed to persist state: ' . $e->getMessage()]);
            exit;
        }

        $saved_state = get_user_state($username);
        $saved_version = $saved_state['version'] ?? 1;
        $tab_id = trim((string)($input['tab_id'] ?? ''));
        realtime_notify($username, 'state_changed', [
            'version' => $saved_version,
            'timestamp' => $saved_state['timestamp'] ?? date('c'),
            'tab_id' => $tab_id !== '' ? $tab_id : null
        ]);
        echo json_encode([
            'success' => true,
            'message' => 'Workspace state synced securely.',
            'version' => $saved_version
        ]);
        break;

    case 'get_realtime_config':
        require_auth();

        $username = $_SESSION['username'];
        $token = realtime_issue_token($username);
        if ($token === null) {
            echo json_encode(['error' => 'Unable to issue realtime token.']);
            exit;
        }

        echo json_encode([
            'success' => true,
            'ws_url' => realtime_public_ws_url(),
            'token' => $token,
            'token_ttl' => realtime_config()['token_ttl']
        ]);
        break;

    case 'get_state_meta':
        require_auth();

        $username = $_SESSION['username'];
        $state = get_user_state($username);

        echo json_encode([
            'success' => true,
            'version' => $state['version'] ?? 0,
            'timestamp' => $state['timestamp'] ?? null
        ]);
        break;

    case 'get_state':
        require_auth();

        $username = $_SESSION['username'];

        $state = get_user_state($username);
        if ($state && isset($state['db'])) {
            echo json_encode([
                'success' => true,
                'data' => $state['db'],
                'timestamp' => $state['timestamp'] ?? null,
                'version' => $state['version'] ?? 1
            ]);
        } else {
            // New user, let them start with seeds or default client-side db
            echo json_encode([
                'success' => true,
                'data' => null,
                'version' => 0,
                'message' => 'No sync records found, initializing fresh workspace.'
            ]);
        }
        break;

    case 'purge_state':
        require_auth();

        $username = $_SESSION['username'];

        if (empty(safe_username($username)) || strlen(safe_username($username)) < 3) {
            echo json_encode(['error' => 'Invalid username context.']);
            exit;
        }

        try {
            purge_user_state($username);
            echo json_encode([
                'success' => true,
                'message' => 'All remote cloud snapshots and history have been permanently deleted.'
            ]);
        } catch (Throwable $e) {
            echo json_encode(['error' => 'Failed to purge state: ' . $e->getMessage()]);
        }
        break;

    default:
        echo json_encode(['error' => 'API command not understood.']);
        break;
}
