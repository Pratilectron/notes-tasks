# Notes & Tasks OS — local_note.md

AI/dev codebase reference. Document **what is implemented**. Feature-level detail: `all_data.md`. Backlog: `tasks.md`. UI tokens: `design.md`. Commands: `commands.md`.

*Last updated: 2026-08-26*

---

## Purpose

Self-hosted PWA for per-user Kanban workspaces and Quill notes. PHP session auth, SQLite (default) or MySQL, Workerman WebSocket + polling fallback.

Not a Netlify-primary app. Runtime is PHP + nginx in Docker (`php83`).

---

## Project root

| Role | Path |
|------|------|
| Edit (canonical) | `/Users/topnotch/Desktop/SystemOS/Notes&Tasks` |
| Docker mount | `/Users/topnotch/codnetwork/dev/notes-tasks` → `/var/dev/notes-tasks` |
| Dev URL | `http://notes-tasks.local` |
| Git | `git@github-personal:Pratilectron/notes-tasks.git` (`main`) |

Post-edit: rsync Desktop → Docker mount (`commands.md`). Exclude **root** `/vendor/` only so Composer/Workerman on the mount is not wiped. Frontend lives in `assets/vendor/` and **is** synced.

---

## Stack

| Layer | Implementation |
|-------|----------------|
| UI | `index.html` Alpine templates + `app.js` store `notesTasksApp()` |
| CSS | `style.css` tokens + Tailwind Play (`assets/vendor/tailwind.js`) |
| Editors | Quill (`assets/vendor/quill.js`), mounts `#note-rt-editor-mount`, `#task-rt-editor` |
| API | `api.php` JSON, session cookie |
| Storage | SQLite `data/app.sqlite` or MySQL |
| Realtime | `realtime-server.php` WS `:2346`, HTTP publish `:2347`, Channel `:2206` |
| PWA | `manifest.json`, `sw.js` cache `notes-tasks-os-v7` |

---

## Quick commands

```bash
# Sync to Docker (required after edits)
rsync -av --exclude='.venv' --exclude='node_modules' --exclude='.git' --exclude='/vendor/' \
  "/Users/topnotch/Desktop/SystemOS/Notes&Tasks/" \
  "/Users/topnotch/codnetwork/dev/notes-tasks/"

docker exec php83 php -l /var/dev/notes-tasks/api.php
docker exec php83 bash -lc 'cd /var/dev/notes-tasks && composer install --no-dev'
docker exec php83 bash -lc 'cd /var/dev/notes-tasks && php realtime-server.php restart -d'
docker exec php83 php /var/dev/notes-tasks/bin/test-realtime.php
docker exec php83 php /var/dev/notes-tasks/bin/reset-install.php --show-code
```

Factory reset (destructive): `php bin/reset-install.php --confirm`

---

## Directory map

```
index.html, app.js, api.php, style.css, sw.js, manifest.json, icon*.svg
realtime-server.php          Workerman daemon (keep at web-root cwd)
lib/realtime-lib.php         HMAC tokens, notify, NOTES_TASKS_ROOT
bin/                         reset-install.php, test-realtime.php, update_phosphor.sh
sql/schema.sql               MySQL reference (includes unused collab tables)
assets/vendor/               alpine, quill, tailwind, phosphor (committed)
vendor/                      Composer PHP only (gitignored)
data/                        SQLite, logs, storage.config.json (runtime)
.env                         Secrets; copy .env.example
```

Web root stays the project root (nginx `root /var/dev/notes-tasks`). Do not move `index.html` / `api.php` without changing the vhost.

---

## Architecture summary

1. Browser Alpine store writes `localStorage` key `notes_os_db` immediately.
2. If authenticated, `saveData()` debounces 450ms then `POST api.php?action=save_state` with `{ data, tab_id }`.
3. PHP upserts `user_states` JSON columns, bumps `state_version`, `realtime_notify(..., 'state_changed')`.
4. Other tabs/browsers: WS event → `getCloudState()` → `applyIncomingCloudState` → `syncAllRichTextEditors`.
5. WS down after 4 reconnects: poll `get_state_meta` every 5s.

Live workspace data is **JSON in SQLite `user_states`**, not rows in `workspaces` / `tasks` / `notes` (those tables exist, unused).

---

## Config / env

File: `.env` (blocked by `.htaccess`). Parser: `load_env()` in `api.php` and `realtime_load_env()` in `lib/realtime-lib.php`.

| Variable | Role |
|----------|------|
| `EMAILJS_*` | Verification emails; missing keys log to `data/email_logs.txt` |
| `REALTIME_SECRET` | Token HMAC + HTTP `/publish` auth |
| `REALTIME_WS_HOST` / `REALTIME_WS_PORT` | WS bind (default `0.0.0.0:2346`) |
| `REALTIME_HTTP_HOST` / `REALTIME_HTTP_PORT` | Publish bind (default `127.0.0.1:2347`) |
| `REALTIME_PUBLIC_WS_URL` | Optional; else same-origin `/realtime-ws` |
| `REALTIME_TOKEN_TTL` | Seconds (min 60, default 3600) |
| `STORAGE_DRIVER` | `sqlite` (default) or `mysql` |

MySQL host/db/user also via superadmin panel → `data/storage.config.json`.

Public WS URL: nginx proxies `location = /realtime-ws` → `php83:2346`.

---

## API surface

Entry: `api.php?action=...` (query, POST body, or JSON `action`). Session cookie. JSON `{ success, error?, ... }`.

**Auth:** `register`, `verify_code`, `login` (`identity` + `password`), `check_auth`, `logout`, `get_profile`, `update_profile`, `change_password`, `forget_device`, `logout_all_devices`, `security_trust_reset`

**Admin:** `admin_list_users`, `admin_create_user`, `admin_update_user`, `admin_set_user_suspension`, `admin_reset_user_password`, `admin_revoke_user_devices`, `admin_delete_user`

**Superadmin:** `superadmin_view_logs`, `superadmin_storage_status`, `superadmin_storage_init`, `superadmin_storage_test`, `superadmin_storage_configure`

**State:** `save_state`, `get_state`, `get_state_meta`, `purge_state`, `get_realtime_config`

Full field notes: `all_data.md`.

Client fetches: `credentials: 'same-origin'`, relative `api.php?...`.

---

## DB schema summary

SQLite file: `data/app.sqlite` (WAL). Created by `get_sqlite_pdo()` in `api.php`.

| Table | Used by app today |
|-------|-------------------|
| `users` | Yes — accounts, roles, trusted devices JSON, temp codes |
| `user_states` | Yes — `payload_json` + `workspaces_json` / `tasks_json` / `notes_json` + `state_version` |
| `workspaces`, `workspace_members`, `tasks`, `notes` | Created, **not written** |

MySQL mirror: `sql/schema.sql`. Native `notes` SQL has no `group_id`; client notes have `groupId`.

---

## Auth / roles

- Session: `HttpOnly`, `SameSite=Lax`, `Secure` only on HTTPS.
- Register: 6-digit EmailJS code, 10 min. First account with no admin/superadmin → `superadmin`.
- Login: trusted device (max 5) skips code; otherwise **always** issues a new email code.
- Roles: `user` (own JSON state), `admin` (user CRUD), `superadmin` (storage + audit logs).
- CLI seed: `bin/reset-install.php` (verified superadmin). Login still mints a new code.

---

## Common dev tasks

| Task | How |
|------|-----|
| Sync code to php83 | rsync (above); never `--exclude=vendor/` unanchored (that skipped `assets/vendor/`) |
| PHP deps | `composer install --no-dev` in project root; lockfile `composer.lock` |
| Realtime | `php realtime-server.php start\|restart\|status\|stop -d` inside container |
| Wipe users + seed admin | `php bin/reset-install.php --confirm` |
| Read login PIN after login | `php bin/reset-install.php --show-code` |
| SW stale JS | cache `notes-tasks-os-v7`; hard refresh |

---

## Business rules (implemented)

- Cloud save skipped while `isLoadingData`.
- Incoming cloud state preserves active note/task fields if edited in last **1200ms**.
- Self `tab_id` ignores own `state_changed` events.
- Last remaining admin/superadmin cannot be deleted/fully suspended (API guards).
- `data/.htaccess` Deny all; root `.htaccess` blocks `.env` and most `.json` except `manifest.json`.
