'use strict';
// Minimal dependency-free mailer.
//  - SMTP configured (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM): messages are delivered over SMTP
//    (port 465 = implicit TLS, 587 = STARTTLS; SMTP_SECURE=none disables TLS for local testing).
//  - Not configured: every message is written to DATA_DIR/outbox/*.txt and logged, so the flows still work locally.
const fs = require('fs');
const net = require('net');
const tls = require('tls');
const path = require('path');
const { DATA_DIR } = require('./db');

const cfg = () => ({
  host: process.env.SMTP_HOST || '',
  port: Number(process.env.SMTP_PORT || 587),
  user: process.env.SMTP_USER || '',
  pass: process.env.SMTP_PASS || '',
  secure: process.env.SMTP_SECURE || (Number(process.env.SMTP_PORT) === 465 ? 'tls' : 'starttls'),
  from: process.env.MAIL_FROM || 'LA PISTA <no-reply@lapista.es>'
});

const enc = (s) => '=?UTF-8?B?' + Buffer.from(s, 'utf8').toString('base64') + '?=';
const addrOf = (s) => (String(s).match(/<([^>]+)>/) || [null, String(s)])[1].trim();
const clean = (s) => String(s).replace(/[\r\n]+/g, ' ');

function buildMessage({ from, to, subject, text, replyTo }) {
  const body = Buffer.from(text, 'utf8').toString('base64').replace(/.{1,76}/g, '$&\r\n');
  return [
    `From: ${clean(from)}`, `To: ${clean(to)}`, replyTo ? `Reply-To: ${clean(replyTo)}` : null,
    `Subject: ${enc(clean(subject))}`, `Date: ${new Date().toUTCString()}`, 'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', body
  ].filter((x) => x !== null).join('\r\n');
}

function smtpSend(c, msg, to) {
  return new Promise((resolve, reject) => {
    let sock = c.secure === 'tls' ? tls.connect(c.port, c.host, { servername: c.host }) : net.connect(c.port, c.host);
    let buf = '', waiter = null, done = false;
    const fail = (e) => { if (!done) { done = true; try { sock.destroy(); } catch { /* */ } reject(e); } };
    const attach = () => {
      sock.setEncoding('utf8'); sock.setTimeout(15000, () => fail(new Error('smtp timeout')));
      sock.on('error', fail);
      sock.on('data', (d) => {
        buf += d;
        const lines = buf.split('\r\n');
        if (lines.length > 1 && /^\d{3} /.test(lines[lines.length - 2])) {
          const reply = buf; buf = '';
          if (waiter) { const w = waiter; waiter = null; w(reply); }
        }
      });
    };
    const read = () => new Promise((r) => { waiter = r; });
    const cmd = async (line, ok) => {
      if (line !== null) sock.write(line + '\r\n');
      const r = await read();
      if (!ok.some((p) => r.startsWith(p))) throw new Error('smtp: ' + r.trim().slice(0, 120));
      return r;
    };
    attach();
    (async () => {
      await cmd(null, ['220']);
      let ehlo = await cmd('EHLO lapista.local', ['250']);
      if (c.secure === 'starttls') {
        await cmd('STARTTLS', ['220']);
        sock.removeAllListeners('data');
        sock = tls.connect({ socket: sock, servername: c.host });
        buf = ''; attach();
        ehlo = await cmd('EHLO lapista.local', ['250']);
      }
      if (c.user) {
        const plain = Buffer.from('\0' + c.user + '\0' + c.pass).toString('base64');
        await cmd('AUTH PLAIN ' + plain, ['235']);
      }
      await cmd('MAIL FROM:<' + addrOf(c.from) + '>', ['250']);
      await cmd('RCPT TO:<' + addrOf(to) + '>', ['250', '251']);
      await cmd('DATA', ['354']);
      await cmd(msg.replace(/\r\n\./g, '\r\n..') + '\r\n.', ['250']);
      await cmd('QUIT', ['221']).catch(() => {});
      done = true; sock.end(); resolve();
    })().catch(fail);
  });
}

/** Sends a message; never throws (a mail failure must not break a booking or sign-up). Returns true when handed to SMTP. */
async function sendMail({ to, subject, text, replyTo }) {
  const c = cfg();
  const message = buildMessage({ from: c.from, to, subject, text, replyTo });
  if (c.host) {
    try { await smtpSend(c, message, to); return true; }
    catch (e) { console.error('[mail] SMTP delivery failed:', e.message); }
  }
  try {
    const dir = path.join(DATA_DIR, 'outbox');
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const file = path.join(dir, Date.now() + '-' + addrOf(to).replace(/[^\w.@-]/g, '_') + '.txt');
    fs.writeFileSync(file, `To: ${to}\nSubject: ${subject}\n\n${text}\n`, { mode: 0o600 }); // contains one-time links: owner-only
    if (!c.host) console.log(`[mail] (no SMTP configured) saved to ${file}\n       Subject: ${subject}`);
  } catch (e) { console.error('[mail] could not write outbox:', e.message); }
  return false;
}

module.exports = { sendMail, buildMessage };
