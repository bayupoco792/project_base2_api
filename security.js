const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const USERS_FILE = path.join(__dirname, 'data', 'users.json');

function loadEnv() {
  const envPath = path.join(__dirname, '.env');
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, 'utf-8').split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const idx = trimmed.indexOf('=');
      if (idx > 0) {
        const key = trimmed.slice(0, idx).trim();
        const val = trimmed.slice(idx + 1).trim();
        if (!process.env[key]) process.env[key] = val;
      }
    }
  }
}

loadEnv();

const API_KEY = process.env.API_KEY || 'jnt-sulteng-k3-apikey-2026';
const TOKEN_SECRET = process.env.TOKEN_SECRET || 'rahasia-hmac-kelompok3-untad-2026';
const TOKEN_TTL_SECONDS = parseInt(process.env.TOKEN_TTL_SECONDS || '3600', 10);

function verifyPassword(plainPassword, storedHash) {
  const [salt, keyHex] = String(storedHash || '').split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(String(plainPassword), salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(keyHex, 'hex'), Buffer.from(derived, 'hex'));
}

function authenticateUser(username, password) {
  const users = JSON.parse(fs.readFileSync(USERS_FILE, 'utf-8'));
  const user = users.find((u) => u.username === String(username || '').trim());
  if (!user) return null;
  if (!verifyPassword(password, user.password_hash)) return null;

  const nowSec = Math.floor(Date.now() / 1000);
  const payload = {
    sub: user.username,
    nama: user.nama,
    role: user.role,
    iat: nowSec,
    exp: nowSec + TOKEN_TTL_SECONDS
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(payloadB64)
    .digest('base64url');

  return {
    token: `${payloadB64}.${signature}`,
    expires_in: TOKEN_TTL_SECONDS,
    user: {
      username: user.username,
      nama: user.nama,
      role: user.role
    }
  };
}

function verifyToken(tokenStr) {
  if (!tokenStr || !tokenStr.includes('.')) {
    return { valid: false, reason: 'Format token tidak valid.' };
  }
  const [payloadB64, sig] = tokenStr.split('.');
  const expectedSig = crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(payloadB64)
    .digest('base64url');

  if (sig !== expectedSig) {
    return { valid: false, reason: 'Tanda tangan token (HMAC signature) tidak sah.' };
  }

  try {
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8'));
    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.exp && nowSec > payload.exp) {
      return { valid: false, reason: 'Token sudah kedaluwarsa (expired).' };
    }
    return { valid: true, payload };
  } catch {
    return { valid: false, reason: 'Payload token rusak.' };
  }
}

function checkApiKey(req) {
  const providedKey = req.headers['x-api-key'];
  return providedKey === API_KEY;
}

function extractBearerUser(req) {
  const auth = req.headers['authorization'] || '';
  if (!auth.startsWith('Bearer ')) {
    return { valid: false, reason: 'Header Authorization: Bearer <token> wajib disertakan.' };
  }
  return verifyToken(auth.slice(7).trim());
}

module.exports = {
  authenticateUser,
  checkApiKey,
  extractBearerUser
};
