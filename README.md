# LA PISTA – tennis club website (concept project)

A bilingual (ES/EN) website for a fictional premium tennis club in Godella, Valencia, with a working booking system.
Vanilla JavaScript front end + a small zero-dependency Node.js / SQLite back end. No framework, no build step.

## Screenshots

| | |
|---|---|
| ![Quick booking](docs/screenshots/01.jpg)<br>**Quick booking** | ![Coaches](docs/screenshots/02.jpg)<br>**Coaches** |
| ![Membership calculator](docs/screenshots/03.jpg)<br>**Membership calculator** | ![Occupancy by day](docs/screenshots/04.jpg)<br>**Occupancy by day** |

## What it does
- 27 courts in 6 types (outdoor/indoor clay and hard, premium indoor, centre court) with live availability and server-side price and overlap validation.
- Court booking and coach booking (training type, per-hour coaching discount), accounts, sessions, password reset, e-mail confirmations.
- Membership plans with price calculator, reviews, events, contact form, admin panel (bookings, courts status, members, messages).
- Cookie consent, privacy / terms / cookie pages in two languages. Responsive from 320 px to 2560 px.

## Quality and security
- Security headers and a strict CSP, HttpOnly + SameSite cookies, hashed passwords and tokens, parameterised SQL, per-IP rate limits, same-origin checks, output escaping.
- `node security-test.js <port> <data-dir>` runs an attack battery (SQL injection, XSS, CSRF, IDOR, brute force, headers, exposed files) against a test server.
- Static files are served with brotli/gzip and ETag; the home page transfers about 75 KB.

## Honest notes
- **Payment is simulated** (only the last 4 digits are stored) – `simulatedCharge` in `api.js` is where a real provider would plug in.
- Court occupancy bars are partly decorative (`SIMULATED_OCCUPANCY` in `app.js`).
- Names, phone number, e-mail addresses and legal details are fictional placeholders. Photos are linked from external sources for this concept; replace them with your own before real use.

---

---

Setup, running and deployment notes: [docs/SETUP.md](docs/SETUP.md) and [DEPLOY.md](DEPLOY.md).
