<p align="center">
  <img src="icon.svg" width="72" height="72" alt="Notes & Tasks OS" />
</p>

<h1 align="center">Notes & Tasks OS</h1>

<p align="center">
  Self-hosted workspace for Kanban tasks, rich-text notes, and realtime sync — in a calm, tool-first UI.
</p>

<p align="center">
  <a href="https://github.com/Pratilectron/notes-tasks"><img src="https://img.shields.io/github/stars/Pratilectron/notes-tasks?style=flat&logo=github" alt="Stars" /></a>
  <img src="https://img.shields.io/badge/PHP-8.3-777BB4?logo=php&logoColor=white" alt="PHP 8.3" />
  <img src="https://img.shields.io/badge/Alpine.js-3-8BC0D0?logo=alpinedotjs&logoColor=white" alt="Alpine.js" />
  <img src="https://img.shields.io/badge/PWA-installable-5A0FC8?logo=pwa&logoColor=white" alt="PWA" />
  <img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="MIT License" />
</p>

---

## Why this exists

Most note apps are either **too simple** (lists only) or **too heavy** (full Notion clones). Notes & Tasks OS sits in the middle: a **workspace-centric** board for execution, a **Quill-powered** doc editor for thinking, and **multi-device sync** without turning your stack into a SaaS dependency.

- **Own your data** — SQLite by default, MySQL optional
- **Works offline** — service worker + local-first state
- **Feels instant** — WebSocket push with polling fallback
- **Ships lean** — no build step; vendored frontend, plain PHP API

## Features

| Area | What you get |
|------|----------------|
| **Workspaces** | Multiple boards with custom icon, color, and Kanban columns |
| **Tasks** | Drag-and-drop, priorities, due dates, rich descriptions |
| **Notes** | Per-workspace documents with Quill, pin/filter, word count |
| **Themes** | Vercel light/dark + System24 terminal aesthetic |
| **Auth** | Register/login, email verification, trusted devices, roles |
| **Admin** | User management, audit logs, storage driver config |
| **PWA** | Installable app shell, offline asset cache |

## Architecture

```mermaid
flowchart LR
  subgraph client [Browser]
    UI[Alpine.js + Quill]
    SW[Service Worker]
    LS[(localStorage)]
    UI --> LS
    SW --> UI
  end

  subgraph server [PHP stack]
    API[api.php]
    RT[realtime-server.php]
    DB[(SQLite / MySQL)]
    API --> DB
    API -->|publish| RT
  end

  UI -->|REST| API
  UI -->|WebSocket| RT
  RT -->|state_changed| UI
```

**Sync model:** edits debounce to `save_state` → version bump → WebSocket broadcast to other tabs/devices → pull `get_state`. If WS is down, heartbeat polling takes over.

## Quick start

### Requirements

- PHP **8.1+** (8.3 recommended) with PDO SQLite
- Composer (Workerman realtime)
- A web server (nginx/Apache) or `php -S` for local smoke tests
- EmailJS keys in `.env` (for login verification emails)

### 1. Clone & configure

```bash
git clone https://github.com/Pratilectron/notes-tasks.git
cd notes-tasks
cp .env.example .env
# Edit .env — EmailJS + REALTIME_SECRET at minimum
```

### 2. Install PHP dependencies

```bash
composer install --no-dev
```

### 3. Serve

Point your vhost document root at the project folder. Ensure `data/` is writable by PHP.

For a quick local check:

```bash
php -S localhost:8080
```

Open `http://localhost:8080`.

### 4. Start realtime (optional but recommended)

```bash
php realtime-server.php start -d
php realtime-server.php status
```

Proxy `/realtime-ws` to Workerman port `2346` in production (see `commands.md` for nginx example).

### 5. First login

Factory reset + superadmin seed (dev):

```bash
php bin/reset-install.php --confirm
```

Default credentials are printed by the script. Change the password after first login.

## Project layout

```
notes-tasks/
├── index.html            # App shell (Alpine templates) — web root
├── app.js                # Client state, sync, editors
├── api.php               # Auth, admin, state API
├── realtime-server.php   # Workerman WebSocket daemon
├── sw.js / style.css / manifest.json / icons
├── assets/vendor/        # Alpine, Quill, Tailwind, Phosphor (committed)
├── lib/realtime-lib.php  # Tokens + internal publish
├── bin/                  # CLI: reset-install, test-realtime, update_phosphor
├── sql/schema.sql        # MySQL reference schema
├── vendor/               # Composer PHP deps (gitignored; run composer install)
└── data/                 # SQLite DB + logs (runtime, gitignored)
```

## Configuration

| Variable | Purpose |
|----------|---------|
| `EMAILJS_*` | Outbound verification emails |
| `REALTIME_SECRET` | WS token signing + publish auth |
| `REALTIME_WS_PORT` | Workerman listen port (default `2346`) |
| `REALTIME_HTTP_PORT` | Internal publish port (default `2347`) |
| `STORAGE_DRIVER` | `sqlite` (default) or `mysql` |

See `.env.example` for the full list.

## Roles

| Role | Access |
|------|--------|
| `user` | Own workspaces, tasks, notes |
| `admin` | User management |
| `superadmin` | Storage config, audit logs, full admin |

The first account created when no admin exists becomes `superadmin`.

## Security notes

- Sessions are cookie-based (`HttpOnly`, `SameSite=Lax`)
- Passwords use `password_hash()` (bcrypt)
- Trusted devices are capped and revocable
- Never commit `.env` or `data/app.sqlite`

Report issues responsibly — see [SECURITY.md](SECURITY.md).

## Docs for contributors

| File | Contents |
|------|----------|
| [all_data.md](all_data.md) | Feature registry & API surface |
| [commands.md](commands.md) | Dev/deploy/rsync/realtime commands |
| [tasks.md](tasks.md) | Collaboration roadmap (future) |

## Roadmap

- [ ] Shared workspace collaboration (membership tables exist in schema)
- [ ] Tailwind build pipeline (replace CDN/vendor runtime)
- [ ] HTTPS-first local dev template

## License

[MIT](LICENSE) © Pratilectron

---

<p align="center">
  <sub>If this saves you a Sunday of yak-shaving, consider starring the repo.</sub>
</p>
