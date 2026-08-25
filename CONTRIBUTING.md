# Contributing

Thanks for helping improve Notes & Tasks OS.

## Before you open a PR

1. **Search existing issues** — avoid duplicate work
2. **Keep scope small** — one feature or fix per PR
3. **Match the codebase style** — read surrounding code before editing
4. **Don't commit secrets** — `.env`, SQLite files, logs

## Development setup

```bash
git clone https://github.com/Pratilectron/notes-tasks.git
cd notes-tasks
cp .env.example .env
composer install --no-dev
php -S localhost:8080
```

See [commands.md](commands.md) for realtime server and Docker/nginx notes.

## Pull request checklist

- [ ] Changes are tested locally (auth, save/load, note + task editors)
- [ ] No unrelated refactors bundled in
- [ ] `all_data.md` updated if you changed features or API actions
- [ ] `commands.md` updated if you changed deploy/dev workflow

## Code of conduct

Be direct, be kind, review ideas on merit. This is a personal productivity tool — keep discussions practical.
