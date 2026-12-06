import crypto from 'crypto';

export const ACCESS_LEVELS = {
  COMPLETO: 'completo',
  SAUDE: 'saude',
  FINANCEIRO: 'financeiro'
};

export const VALID_ACCESS_LEVELS = Object.values(ACCESS_LEVELS);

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
    registro: user.registro || '',
    cargo: user.cargo || '',
    nivelAcesso: user.nivelAcesso || ACCESS_LEVELS.SAUDE,
    ativo: user.ativo !== false,
    criadoEm: user.criadoEm || ''
  };
}
