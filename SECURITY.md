# Security Policy

## Supported versions

| Version | Supported |
|---------|-----------|
| `main`  | Yes       |

## Reporting a vulnerability

Please **do not** open public issues for security bugs.

1. Email the maintainer via GitHub (profile contact) or open a **private security advisory** on this repository.
2. Include steps to reproduce, impact, and any suggested fix.
3. Expect an initial response within **72 hours**.

## Hardening checklist (self-hosters)

- Change `REALTIME_SECRET` and all EmailJS keys in production
- Serve over HTTPS
- Restrict write access to `data/` to the PHP user only
- Keep PHP and Composer dependencies updated (`composer update`)
- Disable directory listing; keep `.htaccess` / nginx rules in place
