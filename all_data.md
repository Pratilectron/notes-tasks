# Notes & Tasks OS — App Data & Feature Registry

> Living document. Update whenever a feature is added, edited, hidden, commented, or removed.

Last updated: 2026-06-16

## Project overview

**Notes & Tasks OS** is a secure, offline-capable PWA for workspace-based task boards and rich-text notes. Stack:

| Layer | Tech |
|-------|------|
| Frontend | Alpine.js, Tailwind (vendor), Quill.js, Phosphor icons |
| Backend | PHP (`api.php`) session auth + JSON API |
| Storage | SQLite (default) or MySQL — configurable by superadmin |
| Realtime | Workerman WebSocket (`realtime-server.php`) + polling fallback |
| Deploy | Netlify-compatible static + PHP; Docker dev via `php83` container |

**Local path:** `/Users/topnotch/Desktop/SystemOS/Notes&Tasks`  
**Docker path:** `/var/dev/notes-tasks`  
**Dev URL:** `http://notes-tasks.local`  
**Post-edit:** always `rsync` local → `codnetwork/dev/notes-tasks` (see `commands.md`)

---

## Core data model (client state)

Stored in `localStorage` key `notes_os_db` and synced to server `user_states` table.

```json
{
  "workspaces": [{ "id", "name", "icon", "color", "groups": [{ "id", "name", "color" }] }],
  "tasks": [{ "id", "workspaceId", "groupId", "title", "done", "priority", "dueDate", "description" }],
  "notes": [{ "id", "workspaceId", "title", "content", "isPinned", "lastEdited" }],
  "activeWorkspaceId": "ws-..."
}
```

### Workspaces
- Create, edit, delete, duplicate
- Custom emoji icon + accent color
- Column groups (Kanban-style) with reorder (left/right)
- Import/export JSON templates
- Context menu actions per workspace

### Tasks
- Kanban board per workspace with drag-and-drop between columns
- Priority: low / medium / high / urgent
- Due dates with overdue highlighting
- Rich-text descriptions via Quill
- Clone, move to another workspace, complete-all (workspace or column)
- Column-level: rename, delete, clear done tasks

### Notes
- Rich-text editor (Quill) per note
- Pin/unpin, filter tabs (all / pinned / recent)
- Resizable split pane width (`notes_os_pane_width` in localStorage)
- Clone, move to another workspace
- Word count display

---

## Themes & UI

| Theme | ID | Notes |
|-------|-----|-------|
| Vercel Light | `vercel-light` | Light neutral palette |
| Vercel Dark | `vercel-dark` | Default dark mode |
| System24 | `system24` | CRT/terminal aesthetic, custom phosphor colors |

- Responsive layout: sidebar collapse, mobile board/notes toggle
- Global search across tasks + notes
- Context menus (right-click) for workspaces, groups, tasks, notes, global
- Toast notifications
- Onboarding modal (first-time or manual): blank start vs sample data
- PWA: `manifest.json`, service worker (`sw.js`), installable

---

## Authentication & security

### Auth flow
1. **Register** → email verification code (6-digit) via EmailJS
2. **Login** → password + email code (unless trusted device)
3. **Trusted devices** — up to 5 per user; token stored in `notes_os_trusted_devices` localStorage
4. Session via PHP cookies (`SameSite=Lax`, httponly)

### Roles
| Role | Capabilities |
|------|-------------|
| `user` | Own workspace data |
| `admin` | User management panel |
| `superadmin` | Storage config, audit logs, full admin |

First registered user becomes `superadmin` if no admin exists yet.

### Account features
- Profile update (username/email, requires current password)
- Change password (revokes all trusted devices)
- Forget this device / logout all devices
- Account suspended → session revoked immediately

---

## API actions (`api.php`)

### Auth
`register`, `verify_code`, `login`, `check_auth`, `logout`, `get_profile`, `update_profile`, `change_password`, `forget_device`, `logout_all_devices`, `security_trust_reset`

### Admin
`admin_list_users`, `admin_create_user`, `admin_update_user`, `admin_set_user_suspension`, `admin_reset_user_password`, `admin_revoke_user_devices`, `admin_delete_user`

### Superadmin
`superadmin_view_logs`, `superadmin_storage_status`, `superadmin_storage_init`, `superadmin_storage_test`, `superadmin_storage_configure`

### State sync
| Action | Purpose |
|--------|---------|
| `save_state` | Persist full workspace JSON; bumps `state_version`; pushes realtime event |
| `get_state` | Pull full workspace JSON |
| `get_state_meta` | Version + timestamp only (polling fallback) |
| `purge_state` | Delete remote state snapshot |
| `get_realtime_config` | WebSocket URL + signed auth token |

---

## Sync & realtime (current)

### Local-first writes
- Every change writes to `localStorage` immediately (instant UI)
- Cloud save is **debounced 450ms** — coalesces rapid Quill keystrokes into one `save_state` request

### Realtime transport (primary)
1. Client calls `get_realtime_config` after login
2. Connects WebSocket to Workerman (`realtime-server.php`)
3. Authenticates with HMAC-signed token (`realtime-lib.php`)
4. On `save_state`, `api.php` publishes `state_changed` event via internal HTTP (`/publish`)
5. Other tabs/devices receive event → single `get_state` pull
6. Originating tab identified by `tab_id` — skips self-triggered pull

### Fallback (when WebSocket down)
- Heartbeat polling `get_state_meta` every **5 seconds**
- Pulls full state only when `version` increases

### Quill editor protection
- `lastLocalEditAt` timestamp on text-change
- Incoming cloud state preserves active note/task content if edited within last 1.2s (Yjs-like feel without CRDT yet)

### Files
| File | Role |
|------|------|
| `realtime-server.php` | Workerman WS + internal HTTP publish + Channel IPC |
| `realtime-lib.php` | Token issue/verify, notify helper, config |
| `test-realtime.php` | Smoke test: HTTP publish, WS auth/ping, event broadcast |
| `composer.json` | `workerman/workerman`, `workerman/channel` |

### Env vars (`.env`)
`REALTIME_SECRET`, `REALTIME_WS_HOST`, `REALTIME_WS_PORT`, `REALTIME_HTTP_HOST`, `REALTIME_HTTP_PORT`, `REALTIME_PUBLIC_WS_URL`, `REALTIME_TOKEN_TTL`

---

## Storage backend

### Drivers
- **sqlite** (default): `data/app.sqlite` with WAL mode
- **mysql**: configured via superadmin panel or env (`STORAGE_DRIVER`, `DB_*`)

### Tables (both drivers)
`users`, `user_states`, `workspaces`, `workspace_members`, `tasks`, `notes`  
(Collaboration tables exist in schema for future phase — see `tasks.md`)

### Legacy
- `data/users.json` migrated to SQLite on first read
- `payload_json` legacy column still supported in `user_states`

### Audit logs
- `data/logs/audit.YYYY-MM.log` + `audit.log` mirror
- Superadmin can search/filter via UI

---

## Import / export / backup

- Per-workspace JSON export
- Full database backup/restore (local)
- Import templates: workspace, task bundle
- System cleanup modal: clear local and/or remote state

---

## Performance panel (superadmin sidebar)

Tracks: load time, JS heap, DOM node count, resource count

---

## Hidden / commented / deferred

| Item | Status |
|------|--------|
| `tasks.md` collaboration phase | **Deferred** — messaging, co-buddies, workspace invites |
| Yjs CRDT for Quill | **Not implemented** — debounce + WS push used instead |
| SSE fallback | **Not implemented** — WS → polling only |
| Native relational task/note tables | Schema exists; app still uses JSON blob sync |

---

## File map

```
index.html      — UI shell (Alpine x-data)
app.js          — All client logic (~3400 lines)
api.php         — Secure JSON API backend
style.css       — Theme variables + component styles
schema.sql      — MySQL reference schema
sw.js           — Service worker (PWA cache)
manifest.json   — PWA manifest
commands.md     — Dev commands reference (always use this)
all_data.md     — This file
tasks.md        — Next-phase master prompt (collaboration)
realtime-server.php / realtime-lib.php
data/           — SQLite DB, logs, storage config (gitignored content)
vendor/         — Offline JS/CSS + composer packages
```

---

## Changelog

### 2026-06-16 — Standalone dev site
- Moved from `erp/.../custom/bleh/Notes&Tasks` to `codnetwork/dev/notes-tasks`
- Added `notes-tasks.local` nginx vhost + peach `vars/notes-tasks.yml`
- WebSocket proxied at `/realtime-ws` on same host (no port 2346 in browser)
- Reconnect backoff: stops WS spam after 4 failures, uses polling

### 2026-06-16 — Realtime sync fix
- Fixed cross-worker broadcast via `workerman/channel` (HTTP publish → WS clients)
- Added `test-realtime.php` smoke test

### 2026-06-16 — Realtime sync
- Added Workerman WebSocket server
- Debounced cloud saves (450ms)
- WS push on state change with tab_id dedup
- Polling fallback when WS unavailable (5s interval)
- Quill active-editor merge protection on remote pull
- New API action: `get_realtime_config`
