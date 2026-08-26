# Notes&Tasks project commands

## Quick rules

- Use these commands before inventing one-off shell checks.
- **After every code edit**, sync the local workspace to the Docker mount target (see **Post-edit sync** below).
- The PHP runtime for this project is available inside the Docker container `php83`.
- The mounted project path in the container is `/var/dev/notes-tasks`.
- Dev URL: **http://notes-tasks.local** (add to Mac `/etc/hosts` — see below).

## Docker environment

- PHP container: `php83`
- Nginx vhost: `notes-tasks.conf` → `notes-tasks.local`
- Local workspace (edit here): `/Users/topnotch/Desktop/SystemOS/Notes&Tasks`
- Docker-mounted project path: `/var/dev/notes-tasks`
- Peach vars: `codnetwork/peach/vars/notes-tasks.yml`

## Mac hosts entry (required once)

`notes-tasks.local` is not a real DNS name — your Mac must map it to localhost, same as `galerie.cod.local` and `erp.cod.local`.

Run this in Terminal (will ask for your password):

```bash
grep -q 'notes-tasks.local' /etc/hosts || echo '127.0.0.1 notes-tasks.local' | sudo tee -a /etc/hosts
```

Verify:

```bash
grep notes-tasks.local /etc/hosts
# should show: 127.0.0.1 notes-tasks.local

curl -sI http://notes-tasks.local/ | head -3
# should show: HTTP/1.1 200 OK
```

Then open **http://notes-tasks.local** in the browser.

## PHP checks

```bash
# Syntax check the main backend file
docker exec php83 php -l "/var/dev/notes-tasks/api.php"

# Syntax check all PHP files in this project (excluding vendor)
docker exec php83 bash -lc 'find "/var/dev/notes-tasks" -name "*.php" ! -path "*/vendor/*" -exec php -l {} \;'

# Quick PHP version check inside the container
docker exec php83 php -v
```

## Post-edit sync (required)

Run this **after finishing any project edit** so `php83` and nginx see the latest code:

```bash
rsync -av --exclude='.venv' --exclude='node_modules' --exclude='.git' --exclude='/vendor/' \
  "/Users/topnotch/Desktop/SystemOS/Notes&Tasks/" \
  "/Users/topnotch/codnetwork/dev/notes-tasks/"
```

`--exclude='/vendor/'` skips only the **root** Composer directory so Workerman stays installed on the Docker mount. Frontend libs live in `assets/vendor/` and **are** synced.

If vendor scripts fail to load (`phosphor.js`, `tailwind.js`, `quill.js`, `alpine.js`), confirm `assets/vendor/` exists in the deploy path:

```bash
ls -la "/Users/topnotch/codnetwork/dev/notes-tasks/assets/vendor/"
docker exec php83 ls -la /var/dev/notes-tasks/assets/vendor/
```

`.env` lives in the Desktop workspace and is synced with the rest of the project.

## Useful project commands

```bash
# Install PHP realtime dependencies (Workerman)
docker exec php83 bash -lc 'cd /var/dev/notes-tasks && composer install --no-dev'

# List project files inside the container
docker exec php83 bash -lc 'ls -la "/var/dev/notes-tasks"'

# Deploy nginx vhost after editing peach/files/config/nginx/notes-tasks.conf
cd /Users/topnotch/codnetwork/peach && sudo ansible-playbook -b peach-playbook.yml -e "project_name=notes-tasks" -t nginx,php
```

## Notes

- If you add a useful new check here, keep it in this file so the workflow stays consistent.
- Agents: always run **Post-edit sync** when finishing edits in this project.

## Realtime server (Workerman)

Run inside the container after `composer install`:

```bash
docker exec php83 bash -lc 'cd /var/dev/notes-tasks && php realtime-server.php start -d'
docker exec php83 bash -lc 'cd /var/dev/notes-tasks && php realtime-server.php restart -d'
docker exec php83 bash -lc 'cd /var/dev/notes-tasks && php realtime-server.php status'
docker exec php83 bash -lc 'cd /var/dev/notes-tasks && php realtime-server.php stop'
docker exec php83 bash -lc 'cd /var/dev/notes-tasks && php bin/test-realtime.php'
```

### Factory reset (wipe all users + data, seed superadmin)

**Deletes everything** in SQLite (`data/app.sqlite`) and legacy `users.json`, then creates one verified superadmin.

```bash
docker exec php83 php /var/dev/notes-tasks/bin/reset-install.php --confirm
```

Optional credentials:

```bash
docker exec php83 php /var/dev/notes-tasks/bin/reset-install.php --confirm \
  --username=admin --email=pratilectron@gmail.com --password='YourPassword'
```

Default after reset: `admin` / `pratilectron@gmail.com` / `Admin2026!` — use login code `246810` before first login attempt, or after login run `--show-code` if email does not arrive.

```bash
docker exec php83 php /var/dev/notes-tasks/bin/reset-install.php --show-code
```

Clear browser localStorage or use **Settings → System cleanup** for a blank local workspace.

WebSocket URL for the browser: `ws://notes-tasks.local/realtime-ws` (proxied by nginx → Workerman on `2346`).

Realtime env keys live in `.env`:
- `REALTIME_SECRET` — shared secret for token signing + internal publish auth
- `REALTIME_WS_PORT` — Workerman port (default `2346`, internal)
- `REALTIME_HTTP_PORT` — internal publish port for `api.php` (default `2347`)
- `REALTIME_PUBLIC_WS_URL` — optional override (usually not needed with nginx proxy)

Fallback sync: if WebSocket is unavailable, the client falls back to heartbeat polling (`get_state_meta` every 5s).
