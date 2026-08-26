-- ============================================================
-- Notes & Tasks OS — MySQL Schema
-- ============================================================
-- Compatible with MySQL 5.7+ and MariaDB 10.3+
-- Charset: utf8mb4 (full Unicode incl. emoji)
-- Run this once against your database before switching the
-- storage driver to MySQL from the Superadmin panel.
-- ============================================================

-- Create the database (optional — skip if DB already exists)
-- CREATE DATABASE IF NOT EXISTS notes_os CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
-- USE notes_os;

-- ============================================================
-- TABLE: users
-- Stores all user accounts, roles, auth state and device trust
-- ============================================================
CREATE TABLE IF NOT EXISTS users (
    -- Primary identity
    username       VARCHAR(64)   NOT NULL,
    email          VARCHAR(255)  NOT NULL,

    -- Auth credentials
    password       VARCHAR(255)  NOT NULL,

    -- Role: 'superadmin' | 'admin' | 'user'
    role           VARCHAR(20)   NOT NULL DEFAULT 'user',

    -- Email verification
    email_verified TINYINT(1)    NOT NULL DEFAULT 0,

    -- Suspension state
    suspended      TINYINT(1)    NOT NULL DEFAULT 0,
    suspended_at   VARCHAR(64)   NULL,

    -- Two-factor / login verification code (transient)
    temp_code        VARCHAR(16)   NULL,
    temp_code_expiry BIGINT        NULL,

    -- Trusted devices (stored as JSON array)
    -- Each entry: { token_hash, ua_hash, created_at, last_used }
    trusted_devices_json LONGTEXT NULL,

    -- Account creation timestamp (ISO 8601)
    created_at     VARCHAR(64)   NOT NULL,

    PRIMARY KEY (username),
    UNIQUE KEY uq_users_email (email),
    INDEX idx_users_role (role),
    INDEX idx_users_suspended (suspended)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ============================================================
-- TABLE: user_states
-- Per-user workspace state snapshot (workspaces, tasks, notes)
-- One row per user; updated on every save_state call
-- ============================================================
CREATE TABLE IF NOT EXISTS user_states (
    -- Matches users.username (FK cascade deletes on user removal)
    username     VARCHAR(64)   NOT NULL,

    -- Legacy compatibility payload for older rows
    payload_json LONGTEXT      NOT NULL,

    -- Native per-user workspace state columns for instant reads/writes
    workspaces_json LONGTEXT NOT NULL DEFAULT '[]',
    tasks_json      LONGTEXT NOT NULL DEFAULT '[]',
    notes_json      LONGTEXT NOT NULL DEFAULT '[]',
    active_workspace_id VARCHAR(128) NULL,
    state_version BIGINT NOT NULL DEFAULT 1,

    -- Last updated timestamp (ISO 8601)
    updated_at   VARCHAR(64)   NOT NULL,

    PRIMARY KEY (username),
    CONSTRAINT fk_user_states_user
        FOREIGN KEY (username) REFERENCES users(username)
        ON DELETE CASCADE
        ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- TABLE: workspaces
-- Shared workspace shells for collaboration
-- ============================================================
CREATE TABLE IF NOT EXISTS workspaces (
    id VARCHAR(128) NOT NULL,
    owner_username VARCHAR(64) NOT NULL,
    name VARCHAR(255) NOT NULL,
    icon VARCHAR(16) NOT NULL DEFAULT '🗂️',
    color VARCHAR(32) NOT NULL DEFAULT '#3b82f6',
    groups_json LONGTEXT NOT NULL DEFAULT '[]',
    created_at VARCHAR(64) NOT NULL,
    updated_at VARCHAR(64) NOT NULL,

    PRIMARY KEY (id),
    CONSTRAINT fk_workspaces_owner
        FOREIGN KEY (owner_username) REFERENCES users(username)
        ON DELETE CASCADE
        ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- TABLE: workspace_members
-- Membership and role grants for collaboration
-- ============================================================
CREATE TABLE IF NOT EXISTS workspace_members (
    workspace_id VARCHAR(128) NOT NULL,
    username VARCHAR(64) NOT NULL,
    role VARCHAR(32) NOT NULL DEFAULT 'member',
    joined_at VARCHAR(64) NOT NULL,

    PRIMARY KEY (workspace_id, username),
    CONSTRAINT fk_workspace_members_workspace
        FOREIGN KEY (workspace_id) REFERENCES workspaces(id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,
    CONSTRAINT fk_workspace_members_user
        FOREIGN KEY (username) REFERENCES users(username)
        ON DELETE CASCADE
        ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- TABLE: tasks
-- Native task records per workspace and group
-- ============================================================
CREATE TABLE IF NOT EXISTS tasks (
    id VARCHAR(128) NOT NULL,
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

    PRIMARY KEY (id),
    CONSTRAINT fk_tasks_workspace
        FOREIGN KEY (workspace_id) REFERENCES workspaces(id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,
    CONSTRAINT fk_tasks_creator
        FOREIGN KEY (created_by) REFERENCES users(username)
        ON DELETE CASCADE
        ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- TABLE: notes
-- Native note records per workspace
-- ============================================================
CREATE TABLE IF NOT EXISTS notes (
    id VARCHAR(128) NOT NULL,
    workspace_id VARCHAR(128) NOT NULL,
    title VARCHAR(255) NOT NULL,
    content LONGTEXT NOT NULL DEFAULT '',
    is_pinned TINYINT(1) NOT NULL DEFAULT 0,
    last_edited VARCHAR(64) NOT NULL,
    created_by VARCHAR(64) NOT NULL,

    PRIMARY KEY (id),
    CONSTRAINT fk_notes_workspace
        FOREIGN KEY (workspace_id) REFERENCES workspaces(id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,
    CONSTRAINT fk_notes_creator
        FOREIGN KEY (created_by) REFERENCES users(username)
        ON DELETE CASCADE
        ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- Useful collaboration queries
-- ============================================================
-- SELECT w.id, w.name, m.role FROM workspaces w JOIN workspace_members m ON m.workspace_id = w.id WHERE m.username = 'alice';

-- ============================================================
-- Useful admin queries
-- ============================================================

-- List all users with roles and status
-- SELECT username, email, role, email_verified, suspended, created_at FROM users ORDER BY created_at DESC;

-- List users with active workspace state
-- SELECT u.username, u.role, s.updated_at FROM users u LEFT JOIN user_states s ON s.username = u.username;

-- Hard delete a user and cascade their state
-- DELETE FROM users WHERE username = 'someuser';

-- Suspend a user immediately
-- UPDATE users SET suspended = 1, suspended_at = NOW() WHERE username = 'someuser';

-- Unsuspend
-- UPDATE users SET suspended = 0, suspended_at = NULL WHERE username = 'someuser';

-- Revoke all trusted devices for a user (wipe JSON column)
-- UPDATE users SET trusted_devices_json = '[]' WHERE username = 'someuser';

-- Promote user to superadmin
-- UPDATE users SET role = 'superadmin' WHERE username = 'someuser';
