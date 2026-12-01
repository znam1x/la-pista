# Deploying LA PISTA

LA PISTA is one Node.js process (no dependencies) with an embedded SQLite database (`node:sqlite`).
That has one hard consequence: **the host must give the process a persistent disk.** On a platform with an
ephemeral filesystem (Vercel, Netlify, Render free web services, Heroku dynos) the database, accounts and
bookings would be erased on every deploy or restart.

## Architecture

```mermaid
flowchart LR
    B[Browser: static HTML/CSS/JS] -->|HTTPS| P[Reverse proxy / platform TLS]
    P -->|HTTP, X-Forwarded-*| N[server.js: static files + /api]
    N --> A[api.js: routes, validation, rate limits, sessions]
    A --> D[(SQLite lapista.db in DATA_DIR volume)]
    A --> M[mailer.js]
    M -->|SMTP_HOST set| S[SMTP server]
    M -->|not set| O[DATA_DIR/outbox files]
```

## Recommended hosting

| Option | Persistent disk | Notes |
|---|---|---|
| Small VPS (Docker + Caddy) | yes | Cheapest predictable option; you maintain the server. |
| Fly.io (one machine + one volume) | yes | Volume lives in one region, one machine only; account needs a payment method. |
| Railway (service + volume) | yes | Paid usage; check current pricing. |

Prices and free tiers change; check them before choosing. Nothing here has been registered or paid for.
Run exactly **one** instance: SQLite is a single-writer file and two instances would not share it safely.

## Environment variables

See `.env.example`. In production set at least:

- `DATA_DIR=/data` (the mounted volume; the Docker image already sets it)
- `PUBLIC_URL=https://your-domain` (https marks cookies `Secure` and builds e-mail links)
- `TRUST_PROXY=1` (only because a proxy sets `X-Forwarded-For` / `-Proto`; never set it when the app is reachable directly, clients could then spoof their IP and dodge rate limits)
- `ADMIN_EMAIL`, `ADMIN_PASSWORD` for the first start (or read the one-time password from the log)
- `SMTP_*`, `MAIL_FROM` for real e-mail

## Docker (any host)

```bash
docker build -t lapista .
docker run -d --name lapista --restart unless-stopped \
  -p 127.0.0.1:8123:8123 -v lapista-data:/data \
  -e PUBLIC_URL=https://your-domain -e ADMIN_EMAIL=you@example.com -e ADMIN_PASSWORD='long-random-password' \
  lapista
```

Put Caddy or nginx in front for HTTPS, for example `Caddyfile`: `your-domain { reverse_proxy 127.0.0.1:8123 }`.

## Fly.io sketch

```bash
fly launch --no-deploy          # accept the Dockerfile, set internal port 8123
fly volumes create lapista_data --size 1
# in fly.toml: [mounts] source="lapista_data" destination="/data"  and  [http_service] internal_port = 8123
fly secrets set ADMIN_PASSWORD=... PUBLIC_URL=https://your-app.fly.dev
fly deploy
```

## Verify after deploy

1. `GET /api/health` returns `{"ok":true}`.
2. Open the site, register an account, make a booking, then restart the service. The account and booking must still exist.
3. Check the response headers (CSP, `Strict-Transport-Security`) with `curl -I https://your-domain`.
4. Optional: run the attack battery against a **throwaway** copy, never the live data:
   `TRUST_PROXY=1 PORT=8300 DATA_DIR=./tmp-sec-data npm start` and `node security-test.js 8300 ./tmp-sec-data`.

## Updating and backups

- Update: `git pull`, rebuild the image, restart. The schema is created and migrated by `db.js` on start.
- Back up the volume: `sqlite3 /data/lapista.db ".backup '/backup/lapista.db'"` (safe while running). Copying only the `.db` file while the app is running can miss the `-wal` file.
- Change the admin password: stop the service, run `node reset-admin.js <email> <new-password>` against the same `DATA_DIR`, start it again.

## Known limits

- Payment is simulated (`simulatedCharge` in `api.js`); occupancy bars are partly simulated.
- Photos are hot-linked from an external source; replace them before real use.
- Names, phone, e-mail and legal text are fictional placeholders.
