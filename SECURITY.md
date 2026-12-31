# Security

Troia is a portfolio project. Its live demo holds sample data only: please do not enter real personal data or passwords.

## Reporting a vulnerability

Open an [issue](https://github.com/dropeo/Troia/issues) that says which part is affected, without the steps to
exploit it, and ask for a private contact. The details are then shared in private.

Only the latest version on the default branch is maintained.

## In scope

- The web app in `frontend/`, including the site scanner in `frontend/api/scanner/`.
- The API in `backend/`, the AI service in `ai-service/` and the Windows agent in `agent/`.
- The backup scripts in `automation/`.

## What already protects the project

- In production the API refuses to start when a secret is missing.
- Requests are limited per address, and sign-in locks after 5 failures.
- Machines report with a shared key that is compared in constant time; without a key those endpoints are closed.
- Role and status are read again on every request, so removing access ends open sessions at once.
- Restores, policies, users and the on-call rota are ADMIN-only on the server, and each change needs a reason.
- The browser gets a strict Content Security Policy with Trusted Types.
