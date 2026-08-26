<?php

/**
 * CLI-only factory reset: wipe all users/workspace data and seed one superadmin.
 *
 * Usage:
 *   php bin/reset-install.php --confirm
 *   php bin/reset-install.php --confirm --username=admin --email=admin@local.test --password='YourPass123'
 */

if (PHP_SAPI !== 'cli') {
    fwrite(STDERR, "reset-install.php is CLI-only.\n");
    exit(1);
}

define('DATA_DIR', dirname(__DIR__) . '/data');
define('SQLITE_DB_FILE', DATA_DIR . '/app.sqlite');
define('USERS_FILE', DATA_DIR . '/users.json');

$options = getopt('', ['confirm', 'show-code', 'username::', 'email::', 'password::']);

if (isset($options['show-code'])) {
    if (!is_file(SQLITE_DB_FILE)) {
        fwrite(STDERR, "No database found at " . SQLITE_DB_FILE . "\n");
        exit(1);
    }
    $lookup = trim((string)($options['username'] ?? 'admin'));
    $pdo = new PDO('sqlite:' . SQLITE_DB_FILE, null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    $stmt = $pdo->prepare('SELECT username, temp_code, temp_code_expiry FROM users WHERE username = :username LIMIT 1');
    $stmt->execute([':username' => $lookup]);
    $row = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$row) {
        fwrite(STDERR, "User not found: {$lookup}\n");
        exit(1);
    }
    $expires = !empty($row['temp_code_expiry']) ? date('c', (int)$row['temp_code_expiry']) : 'n/a';
    echo "username: {$row['username']}\n";
    echo "temp_code: " . ($row['temp_code'] ?? '(none — log in again to generate)') . "\n";
    echo "expires: {$expires}\n";
    exit(0);
}

if (!isset($options['confirm'])) {
    fwrite(STDERR, "Refusing to run without --confirm (this deletes all users and workspace data).\n");
    fwrite(STDERR, "Usage: php bin/reset-install.php --confirm [--username=admin] [--email=pratilectron@gmail.com] [--password=Admin2026!]\n");
    fwrite(STDERR, "       php bin/reset-install.php --show-code [--username=admin]\n");
    exit(1);
}

$username = trim((string)($options['username'] ?? 'admin'));
$email = trim((string)($options['email'] ?? 'pratilectron@gmail.com'));
$password = (string)($options['password'] ?? 'Admin2026!');

if (!preg_match('/^[a-zA-Z0-9_]{3,20}$/', $username)) {
    fwrite(STDERR, "Invalid username (3-20 alphanumeric/underscore).\n");
    exit(1);
}
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    fwrite(STDERR, "Invalid email address.\n");
    exit(1);
}
if (strlen($password) < 6) {
    fwrite(STDERR, "Password must be at least 6 characters.\n");
    exit(1);
}

function remove_sqlite_files(): void
{
    foreach ([SQLITE_DB_FILE, SQLITE_DB_FILE . '-wal', SQLITE_DB_FILE . '-shm'] as $path) {
        if (is_file($path)) {
            unlink($path);
        }
    }
}

function init_sqlite_schema(PDO $pdo): void
{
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
}

if (!is_dir(DATA_DIR)) {
    mkdir(DATA_DIR, 0755, true);
}

remove_sqlite_files();
if (is_file(USERS_FILE)) {
    unlink(USERS_FILE);
}

$pdo = new PDO('sqlite:' . SQLITE_DB_FILE, null, null, [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
]);
init_sqlite_schema($pdo);

$hash = password_hash($password, PASSWORD_DEFAULT);
$createdAt = date('c');
$loginCode = '246810';
$loginCodeExpiry = time() + 86400;

$stmt = $pdo->prepare('INSERT INTO users (username, email, password, role, email_verified, suspended, suspended_at, temp_code, temp_code_expiry, trusted_devices_json, created_at) VALUES (:username, :email, :password, :role, 1, 0, NULL, :temp_code, :temp_code_expiry, :trusted_devices_json, :created_at)');
$stmt->execute([
    ':username' => $username,
    ':email' => $email,
    ':password' => $hash,
    ':role' => 'superadmin',
    ':temp_code' => $loginCode,
    ':temp_code_expiry' => $loginCodeExpiry,
    ':trusted_devices_json' => '[]',
    ':created_at' => $createdAt,
]);

echo "Reset complete.\n";
echo "Superadmin created:\n";
echo "  username: {$username}\n";
echo "  email:    {$email}\n";
echo "  password: {$password}\n";
echo "  login verification code (valid 24h): {$loginCode}\n";
echo "All users, workspace snapshots, and legacy users.json were removed.\n";
echo "Clear browser localStorage (or use Settings cleanup) for a blank local canvas.\n";
