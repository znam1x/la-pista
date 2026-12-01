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

## Run it
(Architecture diagram, Docker image and hosting notes: see [DEPLOY.md](DEPLOY.md).)

```
npm start            # http://localhost:8123  (Node >= 22.5)
```
The first start creates an admin account; set `ADMIN_EMAIL` / `ADMIN_PASSWORD` to choose it, otherwise a random password is printed once in the console. `node reset-admin.js <email> <password>` changes it later.

## Quality and security
- Security headers and a strict CSP, HttpOnly + SameSite cookies, hashed passwords and tokens, parameterised SQL, per-IP rate limits, same-origin checks, output escaping.
- `node security-test.js <port> <data-dir>` runs an attack battery (SQL injection, XSS, CSRF, IDOR, brute force, headers, exposed files) against a test server.
- Static files are served with brotli/gzip and ETag; the home page transfers about 75 KB.

## Honest notes
- **Payment is simulated** (only the last 4 digits are stored) – `simulatedCharge` in `api.js` is where a real provider would plug in.
- Court occupancy bars are partly decorative (`SIMULATED_OCCUPANCY` in `app.js`).
- Names, phone number, e-mail addresses and legal details are fictional placeholders. Photos are linked from external sources for this concept; replace them with your own before real use.

---

# LA PISTA – sitio web del club de tenis

Web estática + API Node sin dependencias (`node:sqlite`). Requiere **Node ≥ 22.5**.

## Arrancar
```
npm start            # http://localhost:8123
```
Variables opcionales: `PORT`, `DATA_DIR` (carpeta de la base de datos), `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `COOKIE_SECURE=1` (detrás de https).
Si no defines `ADMIN_PASSWORD`, al primer arranque se genera una contraseña aleatoria y se imprime **una sola vez** en la consola.

## Correo
Sin configuración, los correos (confirmación de cuenta, restablecer contraseña, confirmación y cancelación de reservas, aviso al entrenador) se guardan en `data/outbox/`.
Para enviarlos de verdad define `SMTP_HOST`, `SMTP_PORT` (465 = TLS, 587 = STARTTLS), `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` y `PUBLIC_URL` (la URL pública, para los enlaces).
Los correos de los entrenadores (`nombre.apellido@lapista.es`) están en `catalog.js`: sustitúyelos por los reales.

## Membresías
Los descuentos (Essential −15% pistas · Club −20% pistas/−20% entrenamiento · Performance −25%/−30%) están en `catalog.js` y los aplica el servidor a los socios aprobados desde el panel de administración.

## Qué es real y qué es simulado
- Reservas, cuentas, sesiones, mensajes y panel de administración: reales (SQLite, precios y solapamientos validados en el servidor).
- **Pago: simulado.** `simulatedCharge` en `api.js` es el punto donde conectar Stripe u otro proveedor. Solo se guarda `last4`. Tarjeta de rechazo de prueba: `4000 0000 0000 0002`.
- **Ocupación decorativa:** `SIMULATED_OCCUPANCY` en `app.js` (ponla en `false` para ver solo reservas reales).

## Antes de publicar, sustituye
- Datos legales (razón social, CIF, domicilio) en `privacy.html`, `terms.html`, `cookies.html`.
- Teléfono `+34 96 100 47 00` y correo `hola@lapista.es` (marcadores de posición).
- Imagen de portada `assets/hero.svg` por fotos propias; añade dominio, `canonical` y `sitemap.xml`.
- Pasarela de pago real y servicio de correo para confirmaciones.


## Seguridad / Security

- Producción: define `PUBLIC_URL=https://tu-dominio` (los enlaces de los correos nunca se construyen con la cabecera Host) y, detrás de un proxy inverso, `TRUST_PROXY=1` (límites de peticiones por IP real, cookie `Secure`, HSTS). Sirve siempre por HTTPS.
- `node security-test.js <puerto> <carpeta-datos>` ejecuta la batería de ataques (inyección SQL, XSS, CSRF, IDOR, fuerza bruta, cabeceras, ficheros expuestos…) contra un servidor de pruebas.
