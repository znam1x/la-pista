// Usage:  node reset-admin.js <email> <password>
// Creates the admin account or resets its password. Other data is left untouched.
// Stop the server first, then start it again afterwards.
const { resetAdmin } = require('./api');
const [email, password] = process.argv.slice(2);
if (!email || !password) { console.error('Usage: node reset-admin.js <email> <password>'); process.exit(1); }
try {
  const e = resetAdmin(email, password);
  if (password.length < 12) console.warn('Warning: use 12+ characters for a public site.');
  console.log('Admin ready: ' + e);
} catch (err) { console.error('Error: ' + err.message); process.exit(1); }
