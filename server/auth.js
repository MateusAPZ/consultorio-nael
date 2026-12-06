import crypto from 'crypto';

export const ACCESS_LEVELS = {
  COMPLETO: 'completo',
  SAUDE: 'saude',
  FINANCEIRO: 'financeiro'
};

export const VALID_ACCESS_LEVELS = Object.values(ACCESS_LEVELS);
export const DEFAULT_ADMIN_ID = 'adm_principal';

export function hasHealthAccess(level) {
  return level === ACCESS_LEVELS.COMPLETO || level === ACCESS_LEVELS.SAUDE;
}

export function hasFinanceAccess(level) {
  return level === ACCESS_LEVELS.COMPLETO || level === ACCESS_LEVELS.FINANCEIRO;
}

export function isAdminAccess(level) {
  return level === ACCESS_LEVELS.COMPLETO;
}

const TOKEN_SECRET =
  process.env.AUTH_SECRET ||
  crypto
    .createHash('sha256')
    .update('sistema-nael-odontologia-rbac-secret-v2')
    .digest('hex');

const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string' || !storedHash.includes(':')) {
    return false;
  }
  const [salt, keyHex] = storedHash.split(':');
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(String(password), salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function generateTemporaryPassword(length = 10) {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '@#$!';
  const all = upper + lower + digits + symbols;

  // Ensure strong mix
  const chars = [
    upper[crypto.randomInt(upper.length)],
    upper[crypto.randomInt(upper.length)],
    lower[crypto.randomInt(lower.length)],
    lower[crypto.randomInt(lower.length)],
    digits[crypto.randomInt(digits.length)],
    digits[crypto.randomInt(digits.length)],
    symbols[crypto.randomInt(symbols.length)]
  ];

  while (chars.length < length) {
    chars.push(all[crypto.randomInt(all.length)]);
  }

  // Fisher-Yates shuffle with crypto.randomInt
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  return chars.join('');
}

export function signToken(payload) {
  const body = {
    ...payload,
    iat: Date.now(),
    exp: Date.now() + TOKEN_TTL_MS
  };
  const encoded = Buffer.from(JSON.stringify(body), 'utf-8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

export function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;

  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [encoded, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(providedSig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8'));
    if (!payload.exp || Date.now() > payload.exp) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function sanitizeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    nome: user.nome,
    usuario: user.usuario,
    email: user.email || '',
    registro: user.registro || '',
    cargo: user.cargo || '',
    nivelAcesso: user.nivelAcesso || ACCESS_LEVELS.SAUDE,
    administracao_id: user.administracao_id || DEFAULT_ADMIN_ID,
    dentista_id: user.dentista_id || null,
    mustChangePassword: Boolean(user.mustChangePassword),
    ativo: user.ativo !== false,
    criadoEm: user.criadoEm || ''
  };
}
