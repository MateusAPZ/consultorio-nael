import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { initialData } from './seedData.js';
import {
  ACCESS_LEVELS,
  VALID_ACCESS_LEVELS,
  DEFAULT_ADMIN_ID,
  hashPassword,
  verifyPassword,
  generateTemporaryPassword,
  sanitizeUser,
  hasHealthAccess,
  hasFinanceAccess
} from './auth.js';
import dotenv from 'dotenv';
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export function getTodayString() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getDaysDiff(fromDateStr, toDateStr) {
  const [y1, m1, d1] = fromDateStr.split('-').map(Number);
  const [y2, m2, d2] = toDateStr.split('-').map(Number);
  const date1 = new Date(y1, m1 - 1, d1);
  const date2 = new Date(y2, m2 - 1, d2);
  const diffTime = date2.getTime() - date1.getTime();
  return Math.floor(diffTime / (1000 * 60 * 60 * 24));
}

function normalizeCroKey(cro, uf) {
  const cleanCro = String(cro || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const cleanUf = String(uf || '').replace(/[^a-zA-Z]/g, '').toUpperCase();
  return cleanCro && cleanUf ? `${cleanUf}-${cleanCro}` : '';
}

function formatCroDisplay(cro, uf) {
  const cleanCro = String(cro || '').trim();
  const cleanUf = String(uf || '').trim().toUpperCase();
  return cleanCro && cleanUf ? `CRO-${cleanUf} ${cleanCro}` : cleanCro;
}

function getActorAdminId(actor) {
  return actor?.administracao_id || DEFAULT_ADMIN_ID;
}

class Database {
  constructor() {
    this.memoryData = null;
    this.isCloud = false;
    this.cloudType = null; // 'mongodb' | 'postgres' | null
    this.mongoClient = null;
    this.mongoDb = null;
    this.pgPool = null;

    this.init();
  }

  async init() {
    // Check if MongoDB cloud is configured
    if (process.env.MONGODB_URI) {
      try {
        const { MongoClient } = await import('mongodb');
        this.mongoClient = new MongoClient(process.env.MONGODB_URI);
        await this.mongoClient.connect();
        this.mongoDb = this.mongoClient.db(process.env.MONGODB_DB || 'sistema_nael');
        this.isCloud = true;
        this.cloudType = 'mongodb';
        console.log('☁️ [DATABASE] Conectado com sucesso ao MongoDB Atlas na Nuvem!');

        const storeCol = this.mongoDb.collection('clinica_store');
        const doc = await storeCol.findOne({ _id: 'main_data' });
        if (doc && doc.data) {
          this.memoryData = doc.data;
          this.ensureSchemaAndDefaults();
          console.log('☁️ [DATABASE] Dados carregados do MongoDB Atlas com sucesso.');
        } else {
          console.log('☁️ [DATABASE] Inicializando dados padrão no MongoDB Atlas...');
          this.memoryData = JSON.parse(JSON.stringify(initialData));
          this.ensureSchemaAndDefaults();
          await storeCol.updateOne(
            { _id: 'main_data' },
            { $set: { data: this.memoryData, updatedAt: new Date() } },
            { upsert: true }
          );
        }
        return;
      } catch (err) {
        console.error('⚠️ [DATABASE] Falha ao conectar ao MongoDB, usando fallback local:', err.message);
      }
    }

    // Check if PostgreSQL (Supabase / Neon / Render) is configured
    if (process.env.DATABASE_URL) {
      try {
        const { Pool } = await import('pg');
        this.pgPool = new Pool({
          connectionString: process.env.DATABASE_URL,
          ssl: process.env.DATABASE_URL.includes('localhost') ? false : { rejectUnauthorized: false }
        });

        await this.pgPool.query(`
          CREATE TABLE IF NOT EXISTS clinica_store (
            id VARCHAR(50) PRIMARY KEY,
            data JSONB NOT NULL,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          );
        `);

        this.isCloud = true;
        this.cloudType = 'postgres';
        console.log('☁️ [DATABASE] Conectado com sucesso ao PostgreSQL na Nuvem!');

        const res = await this.pgPool.query(`SELECT data FROM clinica_store WHERE id = 'main_data'`);
        if (res.rows.length > 0 && res.rows[0].data) {
          this.memoryData = res.rows[0].data;
          this.ensureSchemaAndDefaults();
          console.log('☁️ [DATABASE] Dados carregados do PostgreSQL com sucesso.');
        } else {
          console.log('☁️ [DATABASE] Inicializando dados padrão no PostgreSQL...');
          this.memoryData = JSON.parse(JSON.stringify(initialData));
          this.ensureSchemaAndDefaults();
          await this.pgPool.query(
            `INSERT INTO clinica_store (id, data, updated_at) VALUES ('main_data', $1, NOW())
             ON CONFLICT (id) DO UPDATE SET data = $1, updated_at = NOW()`,
            [JSON.stringify(this.memoryData)]
          );
        }
        return;
      } catch (err) {
        console.error('⚠️ [DATABASE] Falha ao conectar ao PostgreSQL, usando fallback local:', err.message);
      }
    }

    // Fallback: Local JSON file
    if (!fs.existsSync(DB_FILE)) {
      console.log('💾 [DATABASE] Criando banco de dados local com dados demonstrativos...');
      fs.writeFileSync(DB_FILE, JSON.stringify(initialData, null, 2), 'utf-8');
    }

    try {
      const content = fs.readFileSync(DB_FILE, 'utf-8');
      this.memoryData = JSON.parse(content);
      this.ensureSchemaAndDefaults();
      console.log('💾 [DATABASE] Rodando com armazenamento local (server/data/db.json).');
    } catch (e) {
      this.memoryData = JSON.parse(JSON.stringify(initialData));
      this.ensureSchemaAndDefaults();
      fs.writeFileSync(DB_FILE, JSON.stringify(this.memoryData, null, 2), 'utf-8');
    }
  }

  ensureSchemaAndDefaults() {
    if (!this.memoryData) return;
    let changed = false;

    // Collections
    if (!Array.isArray(this.memoryData.administracoes) || this.memoryData.administracoes.length === 0) {
      this.memoryData.administracoes = [
        {
          id: DEFAULT_ADMIN_ID,
          nome: 'Consultório Dr. Nael',
          criadoEm: getTodayString()
        }
      ];
      changed = true;
    }

    if (!Array.isArray(this.memoryData.dentistas)) {
      this.memoryData.dentistas = [];
      changed = true;
    }

    if (!Array.isArray(this.memoryData.paciente_dentista)) {
      this.memoryData.paciente_dentista = [];
      changed = true;
    }

    if (!Array.isArray(this.memoryData.auditoria_logs)) {
      this.memoryData.auditoria_logs = [];
      changed = true;
    }

    if (!Array.isArray(this.memoryData.pacientes)) {
      this.memoryData.pacientes = [];
      changed = true;
    }

    if (!Array.isArray(this.memoryData.agendamentos)) {
      this.memoryData.agendamentos = [];
      changed = true;
    }

    if (!Array.isArray(this.memoryData.pagamentos)) {
      this.memoryData.pagamentos = [];
      changed = true;
    }

    // Master default user
    if (!Array.isArray(this.memoryData.usuarios) || this.memoryData.usuarios.length === 0) {
      this.memoryData.usuarios = [
        {
          id: 'usr_master_nael',
          nome: 'Dr. Nael Santos',
          usuario: 'Naelsrc',
          email: 'nael@consultorionael.com.br',
          senhaHash: hashPassword('33385458vr'),
          registro: 'CRO-SP 104.921',
          cargo: 'Administrador / Cirurgião-Dentista',
          nivelAcesso: ACCESS_LEVELS.COMPLETO,
          administracao_id: DEFAULT_ADMIN_ID,
          dentista_id: null,
          mustChangePassword: false,
          ativo: true,
          criadoEm: getTodayString()
        }
      ];
      changed = true;
    }

    // One-time test users seed
    if (!this.memoryData.testUsersSeeded) {
      const hasClinico = this.memoryData.usuarios.some(u =>
        ['clinico', 'saude'].includes((u.usuario || '').trim().toLowerCase())
      );
      const hasAdministrativo = this.memoryData.usuarios.some(u =>
        ['administrativo', 'financeiro'].includes((u.usuario || '').trim().toLowerCase())
      );

      if (!hasClinico) {
        this.memoryData.usuarios.push({
          id: 'usr_test_saude',
          nome: 'Dra. Ana (Teste Clínico)',
          usuario: 'clinico',
          email: 'clinico@consultorionael.com.br',
          senhaHash: hashPassword('123456'),
          registro: 'CRO-TESTE',
          cargo: 'Cirurgiã-Dentista (Modo Clínico)',
          nivelAcesso: ACCESS_LEVELS.SAUDE,
          administracao_id: DEFAULT_ADMIN_ID,
          dentista_id: null,
          mustChangePassword: false,
          ativo: true,
          criadoEm: getTodayString()
        });
      }

      if (!hasAdministrativo) {
        this.memoryData.usuarios.push({
          id: 'usr_test_financeiro',
          nome: 'Carlos (Teste Administrativo)',
          usuario: 'administrativo',
          email: 'administrativo@consultorionael.com.br',
          senhaHash: hashPassword('123456'),
          registro: '',
          cargo: 'Administrativo / Financeiro (Teste)',
          nivelAcesso: ACCESS_LEVELS.FINANCEIRO,
          administracao_id: DEFAULT_ADMIN_ID,
          dentista_id: null,
          mustChangePassword: false,
          ativo: true,
          criadoEm: getTodayString()
        });
      }

      this.memoryData.testUsersSeeded = true;
      this.memoryData.testUsersRenamedV2 = true;
      changed = true;
    } else if (!this.memoryData.testUsersRenamedV2) {
      const oldSaude = this.memoryData.usuarios.find(u => u.id === 'usr_test_saude');
      if (oldSaude && (oldSaude.usuario || '').toLowerCase() === 'saude') {
        oldSaude.usuario = 'clinico';
        oldSaude.nome = 'Dra. Ana (Teste Clínico)';
        oldSaude.cargo = 'Cirurgiã-Dentista (Modo Clínico)';
      }
      const oldFin = this.memoryData.usuarios.find(u => u.id === 'usr_test_financeiro');
      if (oldFin && (oldFin.usuario || '').toLowerCase() === 'financeiro') {
        oldFin.usuario = 'administrativo';
        oldFin.nome = 'Carlos (Teste Administrativo)';
        oldFin.cargo = 'Administrativo / Financeiro (Teste)';
      }
      this.memoryData.testUsersRenamedV2 = true;
      changed = true;
    }

    // Backfill administracao_id on all legacy records
    for (const u of this.memoryData.usuarios) {
      if (!u.administracao_id) {
        u.administracao_id = DEFAULT_ADMIN_ID;
        changed = true;
      }
      if (u.mustChangePassword === undefined) {
        u.mustChangePassword = false;
        changed = true;
      }
      if (u.dentista_id === undefined) {
        u.dentista_id = null;
        changed = true;
      }
    }

    for (const p of this.memoryData.pacientes) {
      if (!p.administracao_id) {
        p.administracao_id = DEFAULT_ADMIN_ID;
        changed = true;
      }
    }

    for (const a of this.memoryData.agendamentos) {
      if (!a.administracao_id) {
        a.administracao_id = DEFAULT_ADMIN_ID;
        changed = true;
      }
    }

    for (const pg of this.memoryData.pagamentos) {
      if (!pg.administracao_id) {
        pg.administracao_id = DEFAULT_ADMIN_ID;
        changed = true;
      }
    }

    if (changed) {
      this.saveData(this.memoryData);
    }
  }

  loadData() {
    if (!this.memoryData) {
      if (fs.existsSync(DB_FILE)) {
        try {
          this.memoryData = JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'));
        } catch {
          this.memoryData = JSON.parse(JSON.stringify(initialData));
        }
      } else {
        this.memoryData = JSON.parse(JSON.stringify(initialData));
      }
      this.ensureSchemaAndDefaults();
    }
    return this.memoryData;
  }

  saveData(data) {
    this.memoryData = data;

    if (this.isCloud && this.cloudType === 'mongodb' && this.mongoDb) {
      this.mongoDb
        .collection('clinica_store')
        .updateOne(
          { _id: 'main_data' },
          { $set: { data: this.memoryData, updatedAt: new Date() } },
          { upsert: true }
        )
        .catch(err => console.error('Erro ao sincronizar com MongoDB:', err));
    } else if (this.isCloud && this.cloudType === 'postgres' && this.pgPool) {
      this.pgPool
        .query(
          `INSERT INTO clinica_store (id, data, updated_at) VALUES ('main_data', $1, NOW())
           ON CONFLICT (id) DO UPDATE SET data = $1, updated_at = NOW()`,
          [JSON.stringify(this.memoryData)]
        )
        .catch(err => console.error('Erro ao sincronizar com PostgreSQL:', err));
    }

    try {
      fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf-8');
    } catch {
      // Ignored if in read-only environment
    }
  }

  // --- AUDITORIA ---
  addAuditLog(data, { administracao_id, entidade, entidade_id, acao, actor, detalhes = {} }) {
    if (!Array.isArray(data.auditoria_logs)) data.auditoria_logs = [];
    data.auditoria_logs.unshift({
      id: 'aud_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      administracao_id: administracao_id || getActorAdminId(actor),
      entidade,
      entidade_id,
      acao,
      usuario_id: actor?.id || 'sistema',
      usuario_nome: actor?.nome || 'Sistema',
      detalhes,
      criado_em: new Date().toISOString()
    });
    // Keep reasonable cap
    if (data.auditoria_logs.length > 2000) {
      data.auditoria_logs = data.auditoria_logs.slice(0, 2000);
    }
  }

  getAuditoriaLogs(actor, filtros = {}) {
    const data = this.loadData();
    const adminId = getActorAdminId(actor);
    let logs = (data.auditoria_logs || []).filter(l => l.administracao_id === adminId);
    if (filtros.entidade) {
      logs = logs.filter(l => l.entidade === filtros.entidade);
    }
    if (filtros.entidade_id) {
      logs = logs.filter(l => l.entidade_id === filtros.entidade_id);
    }
    const limit = Math.min(Number(filtros.limit) || 100, 300);
    return logs.slice(0, limit);
  }

  enrichPayment(pagamento) {
    const today = getTodayString();
    const item = { ...pagamento };

    if (item.status === 'pago') {
      item.diasAtraso = 0;
      return item;
    }

    if (item.dataVencimento < today) {
      item.status = 'atrasado';
      item.diasAtraso = Math.max(1, getDaysDiff(item.dataVencimento, today));
    } else {
      item.status = 'pendente';
      item.diasAtraso = 0;
    }

    return item;
  }

  // --- HELPER: ESCOPO DE DENTISTA E VÍNCULOS ---
  getDentistScope(data, actor) {
    if (!actor || !actor.dentista_id) {
      return { restrictedToDentistId: null, dentistId: null };
    }
    const dentist = (data.dentistas || []).find(
      d => d.id === actor.dentista_id && d.administracao_id === getActorAdminId(actor)
    );
    if (actor.nivelAcesso === ACCESS_LEVELS.SAUDE) {
      if (dentist && dentist.verTodosPacientes === true) {
        return { restrictedToDentistId: null, dentistId: dentist.id };
      }
      return { restrictedToDentistId: actor.dentista_id, dentistId: actor.dentista_id };
    }
    return { restrictedToDentistId: null, dentistId: actor.dentista_id };
  }

  getActivePatientIdsForDentist(data, administracao_id, dentista_id) {
    const ids = new Set();
    for (const v of data.paciente_dentista || []) {
      if (
        v.administracao_id === administracao_id &&
        v.dentista_id === dentista_id &&
        v.status === 'ativo'
      ) {
        ids.add(v.paciente_id);
      }
    }
    return ids;
  }

  buildPatientDentistSummary(data, administracao_id, paciente_id) {
    const dentistasMap = new Map(
      (data.dentistas || [])
        .filter(d => d.administracao_id === administracao_id)
        .map(d => [d.id, d])
    );

    const vinculos = (data.paciente_dentista || [])
      .filter(v => v.administracao_id === administracao_id && v.paciente_id === paciente_id)
      .sort((a, b) => (b.criado_em || '').localeCompare(a.criado_em || ''))
      .map(v => {
        const d = dentistasMap.get(v.dentista_id);
        return {
          ...v,
          dentista_nome: d?.nome || v.dentista_nome || 'Dentista',
          dentista_cro: d?.cro_completo || v.dentista_cro || '',
          dentista_especialidade: d?.especialidade || v.dentista_especialidade || '',
          dentista_status: d?.status || 'inativo',
          dentista_foto: d?.foto || ''
        };
      });

    const dentistaResponsavel =
      vinculos.find(v => v.status === 'ativo' && v.tipo === 'responsavel') || null;
    const dentistasSecundarios = vinculos.filter(
      v => v.status === 'ativo' && v.tipo === 'secundario'
    );

    return {
      dentistaResponsavel,
      dentistasSecundarios,
      historicoDentistas: vinculos
    };
  }

  // --- ADMINISTRAÇÕES (MULTI-TENANT) ---
  createAdministracao({ nome, adminNome, adminUsuario, adminEmail, adminSenha, nivelAcesso = ACCESS_LEVELS.FINANCEIRO }) {
    const data = this.loadData();
    const admNome = (nome || '').trim();
    const uNome = (adminNome || '').trim();
    const uLogin = (adminUsuario || adminEmail || '').trim();
    const uEmail = (adminEmail || '').trim().toLowerCase();
    const uSenha = (adminSenha || '').trim();

    if (!admNome) throw new Error('Informe o nome da administração/clínica.');
    if (!uNome || !uLogin || uSenha.length < 4) {
      throw new Error('Informe nome, login e senha (mín. 4 caracteres) do administrador.');
    }

    const dup = (data.usuarios || []).some(
      u =>
        (u.usuario || '').trim().toLowerCase() === uLogin.toLowerCase() ||
        (uEmail && (u.email || '').trim().toLowerCase() === uEmail)
    );
    if (dup) throw new Error('Já existe um usuário com este login ou e-mail.');

    const admId = 'adm_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
    const adm = { id: admId, nome: admNome, criadoEm: getTodayString() };
    data.administracoes.push(adm);

    const adminUser = {
      id: 'usr_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      nome: uNome,
      usuario: uLogin,
      email: uEmail,
      senhaHash: hashPassword(uSenha),
      registro: '',
      cargo: 'Administrador da Clínica',
      nivelAcesso: VALID_ACCESS_LEVELS.includes(nivelAcesso) ? nivelAcesso : ACCESS_LEVELS.FINANCEIRO,
      administracao_id: admId,
      dentista_id: null,
      mustChangePassword: false,
      ativo: true,
      criadoEm: getTodayString()
    };
    data.usuarios.push(adminUser);
    this.saveData(data);
    return { administracao: adm, usuario: sanitizeUser(adminUser) };
  }

  // --- USUÁRIOS & AUTENTICAÇÃO ---
  authenticateUser(usernameOrEmail, password) {
    const data = this.loadData();
    const loginTrim = (usernameOrEmail || '').trim().toLowerCase();
    const passTrim = (password || '').trim();
    if (!loginTrim || !passTrim) return { error: 'Usuário/e-mail e senha são obrigatórios.' };

    const found = (data.usuarios || []).find(
      u =>
        (u.usuario || '').trim().toLowerCase() === loginTrim ||
        (u.email && u.email.trim().toLowerCase() === loginTrim)
    );
    if (!found) {
      return { error: 'Usuário ou senha incorretos.' };
    }
    if (found.ativo === false) {
      return { error: 'Este usuário está desativado. Contate a administração.' };
    }
    if (found.dentista_id) {
      const dent = (data.dentistas || []).find(d => d.id === found.dentista_id);
      if (dent && dent.status !== 'ativo') {
        return { error: 'Este dentista está desativado. Contate a administração.' };
      }
    }
    if (!verifyPassword(passTrim, found.senhaHash)) {
      return { error: 'Usuário ou senha incorretos.' };
    }
    return { user: sanitizeUser(found) };
  }

  changeOwnPassword(userId, currentPassword, newPassword) {
    const data = this.loadData();
    const idx = (data.usuarios || []).findIndex(u => u.id === userId);
    if (idx === -1) throw new Error('Usuário não encontrado.');

    const user = data.usuarios[idx];
    const curr = (currentPassword || '').trim();
    const next = (newPassword || '').trim();

    if (!verifyPassword(curr, user.senhaHash)) {
      throw new Error('A senha atual/temporária informada está incorreta.');
    }
    if (next.length < 6) {
      throw new Error('A nova senha deve ter no mínimo 6 caracteres.');
    }
    if (curr === next) {
      throw new Error('A nova senha deve ser diferente da senha temporária/atual.');
    }

    user.senhaHash = hashPassword(next);
    user.mustChangePassword = false;
    data.usuarios[idx] = user;

    this.addAuditLog(data, {
      administracao_id: user.administracao_id,
      entidade: user.dentista_id ? 'dentista' : 'usuario',
      entidade_id: user.dentista_id || user.id,
      acao: 'trocar_senha',
      actor: sanitizeUser(user),
      detalhes: { mensagem: 'Usuário definiu nova senha pessoal.' }
    });

    this.saveData(data);
    return sanitizeUser(user);
  }

  getUsers(actor) {
    const data = this.loadData();
    const adminId = getActorAdminId(actor);
    return (data.usuarios || [])
      .filter(u => (u.administracao_id || DEFAULT_ADMIN_ID) === adminId)
      .map(sanitizeUser);
  }

  getUserById(id) {
    const data = this.loadData();
    const found = (data.usuarios || []).find(u => u.id === id);
    if (!found) return null;
    if (found.dentista_id) {
      const dent = (data.dentistas || []).find(d => d.id === found.dentista_id);
      if (dent && dent.status !== 'ativo') {
        return { ...sanitizeUser(found), ativo: false };
      }
    }
    return sanitizeUser(found);
  }

  createUser(userData, actor) {
    const data = this.loadData();
    if (!Array.isArray(data.usuarios)) data.usuarios = [];
    const adminId = getActorAdminId(actor);

    const nome = (userData.nome || '').trim();
    const usuario = (userData.usuario || '').trim();
    const email = (userData.email || '').trim().toLowerCase();
    const senha = (userData.senha || '').trim();
    const nivelAcesso = userData.nivelAcesso;

    if (!nome) throw new Error('Informe o nome completo do usuário.');
    if (!usuario || usuario.length < 3) throw new Error('O login do usuário deve ter ao menos 3 caracteres.');
    if (!senha || senha.length < 4) throw new Error('A senha deve ter ao menos 4 caracteres.');
    if (!VALID_ACCESS_LEVELS.includes(nivelAcesso)) {
      throw new Error('Nível de acesso inválido. Escolha: Completo, Clínico ou Administrativo.');
    }

    const exists = data.usuarios.some(
      u =>
        (u.usuario || '').trim().toLowerCase() === usuario.toLowerCase() ||
        (email && (u.email || '').trim().toLowerCase() === email)
    );
    if (exists) {
      throw new Error('Já existe um usuário cadastrado com esse login ou e-mail.');
    }

    const newUser = {
      id: 'usr_' + Date.now(),
      nome,
      usuario,
      email,
      senhaHash: hashPassword(senha),
      registro: (userData.registro || '').trim(),
      cargo: (userData.cargo || '').trim(),
      nivelAcesso,
      administracao_id: adminId,
      dentista_id: null,
      mustChangePassword: false,
      ativo: userData.ativo !== false,
      criadoEm: getTodayString()
    };

    data.usuarios.push(newUser);
    this.addAuditLog(data, {
      administracao_id: adminId,
      entidade: 'usuario',
      entidade_id: newUser.id,
      acao: 'criar',
      actor,
      detalhes: { nome, usuario, nivelAcesso }
    });
    this.saveData(data);
    return sanitizeUser(newUser);
  }

  updateUser(id, updates, actor) {
    const data = this.loadData();
    const adminId = getActorAdminId(actor);
    if (!Array.isArray(data.usuarios)) return null;
    const index = data.usuarios.findIndex(
      u => u.id === id && (u.administracao_id || DEFAULT_ADMIN_ID) === adminId
    );
    if (index === -1) return null;

    const current = data.usuarios[index];
    const nextNivel = updates.nivelAcesso !== undefined ? updates.nivelAcesso : current.nivelAcesso;
    const nextAtivo = updates.ativo !== undefined ? Boolean(updates.ativo) : (current.ativo !== false);

    if (!VALID_ACCESS_LEVELS.includes(nextNivel)) {
      throw new Error('Nível de acesso inválido.');
    }

    const isCurrentlyActiveAdmin =
      current.nivelAcesso === ACCESS_LEVELS.COMPLETO && current.ativo !== false;
    const willRemainActiveAdmin =
      nextNivel === ACCESS_LEVELS.COMPLETO && nextAtivo;

    if (isCurrentlyActiveAdmin && !willRemainActiveAdmin) {
      const otherActiveAdmins = data.usuarios.filter(
        u =>
          u.id !== id &&
          (u.administracao_id || DEFAULT_ADMIN_ID) === adminId &&
          u.nivelAcesso === ACCESS_LEVELS.COMPLETO &&
          u.ativo !== false
      );
      if (otherActiveAdmins.length === 0) {
        throw new Error('Não é possível remover ou desativar o único administrador com acesso completo.');
      }
    }

    if (updates.usuario !== undefined) {
      const nextUsuario = (updates.usuario || '').trim();
      if (!nextUsuario || nextUsuario.length < 3) {
        throw new Error('O login do usuário deve ter ao menos 3 caracteres.');
      }
      const duplicate = data.usuarios.some(
        u => u.id !== id && (u.usuario || '').trim().toLowerCase() === nextUsuario.toLowerCase()
      );
      if (duplicate) {
        throw new Error('Já existe outro usuário com esse login.');
      }
      current.usuario = nextUsuario;
    }

    if (updates.nome !== undefined) {
      const nextNome = (updates.nome || '').trim();
      if (!nextNome) throw new Error('O nome não pode ficar vazio.');
      current.nome = nextNome;
    }

    if (updates.registro !== undefined) current.registro = (updates.registro || '').trim();
    if (updates.cargo !== undefined) current.cargo = (updates.cargo || '').trim();
    current.nivelAcesso = nextNivel;
    current.ativo = nextAtivo;

    if (updates.senha && String(updates.senha).trim().length > 0) {
      const novaSenha = String(updates.senha).trim();
      if (novaSenha.length < 4) {
        throw new Error('A nova senha deve ter ao menos 4 caracteres.');
      }
      current.senhaHash = hashPassword(novaSenha);
    }

    // Sync dentist status if linked
    if (current.dentista_id) {
      const dent = (data.dentistas || []).find(d => d.id === current.dentista_id);
      if (dent) {
        dent.status = nextAtivo ? 'ativo' : 'inativo';
        dent.atualizado_em = new Date().toISOString();
      }
    }

    data.usuarios[index] = current;
    this.saveData(data);
    return sanitizeUser(current);
  }

  deleteUser(id, actor) {
    const data = this.loadData();
    const adminId = getActorAdminId(actor);
    if (!Array.isArray(data.usuarios)) return false;
    const target = data.usuarios.find(
      u => u.id === id && (u.administracao_id || DEFAULT_ADMIN_ID) === adminId
    );
    if (!target) return false;

    if (target.nivelAcesso === ACCESS_LEVELS.COMPLETO && target.ativo !== false) {
      const otherActiveAdmins = data.usuarios.filter(
        u =>
          u.id !== id &&
          (u.administracao_id || DEFAULT_ADMIN_ID) === adminId &&
          u.nivelAcesso === ACCESS_LEVELS.COMPLETO &&
          u.ativo !== false
      );
      if (otherActiveAdmins.length === 0) {
        throw new Error('Não é possível excluir o único administrador com acesso completo.');
      }
    }

    data.usuarios = data.usuarios.filter(u => u.id !== id);
    this.saveData(data);
    return true;
  }

  // --- FUNCIONALIDADE A: DENTISTAS AFILIADOS À ADMINISTRAÇÃO ---
  getDentistas(actor, filtros = {}) {
    const data = this.loadData();
    const adminId = getActorAdminId(actor);
    let lista = (data.dentistas || []).filter(d => d.administracao_id === adminId);

    if (filtros.status && filtros.status !== 'todos') {
      lista = lista.filter(d => d.status === filtros.status);
    }
    if (filtros.especialidade && filtros.especialidade !== 'todas') {
      const esp = filtros.especialidade.toLowerCase();
      lista = lista.filter(d => (d.especialidade || '').toLowerCase() === esp);
    }
    if (filtros.q && filtros.q.trim()) {
      const q = filtros.q.toLowerCase().trim();
      lista = lista.filter(
        d =>
          (d.nome || '').toLowerCase().includes(q) ||
          (d.cpf || '').includes(q) ||
          (d.cro || '').toLowerCase().includes(q) ||
          (d.cro_completo || '').toLowerCase().includes(q) ||
          (d.email || '').toLowerCase().includes(q) ||
          (d.telefone || '').includes(q) ||
          (d.especialidade || '').toLowerCase().includes(q)
      );
    }

    const vinculosAtivos = (data.paciente_dentista || []).filter(
      v => v.administracao_id === adminId && v.status === 'ativo'
    );
    const usuariosMap = new Map((data.usuarios || []).map(u => [u.id, u]));

    return lista
      .map(d => {
        const dVinculos = vinculosAtivos.filter(v => v.dentista_id === d.id);
        const pacientesUnicos = new Set(dVinculos.map(v => v.paciente_id));
        const respCount = dVinculos.filter(v => v.tipo === 'responsavel').length;
        const secCount = dVinculos.filter(v => v.tipo === 'secundario').length;
        const linkedUser = usuariosMap.get(d.usuario_id);

        return {
          ...d,
          pacientesVinculadosCount: pacientesUnicos.size,
          pacientesResponsavelCount: respCount,
          pacientesSecundarioCount: secCount,
          mustChangePassword: Boolean(linkedUser?.mustChangePassword)
        };
      })
      .sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));
  }

  getDentistaById(actor, id) {
    const data = this.loadData();
    const adminId = getActorAdminId(actor);
    const dent = (data.dentistas || []).find(
      d => d.id === id && d.administracao_id === adminId
    );
    if (!dent) return null;

    const vinculosAtivos = (data.paciente_dentista || []).filter(
      v => v.administracao_id === adminId && v.dentista_id === dent.id && v.status === 'ativo'
    );
    const linkedUser = (data.usuarios || []).find(u => u.id === dent.usuario_id);

    return {
      ...dent,
      pacientesVinculadosCount: new Set(vinculosAtivos.map(v => v.paciente_id)).size,
      mustChangePassword: Boolean(linkedUser?.mustChangePassword)
    };
  }

  createDentista(actor, payload) {
    const data = this.loadData();
    const adminId = getActorAdminId(actor);

    const nome = (payload.nome || '').trim();
    const cpf = (payload.cpf || '').trim();
    const cro = (payload.cro || '').trim();
    const cro_uf = (payload.cro_uf || '').trim().toUpperCase();
    const especialidade = (payload.especialidade || '').trim();
    const email = (payload.email || '').trim().toLowerCase();
    const telefone = (payload.telefone || '').trim();
    const status = payload.status === 'inativo' ? 'inativo' : 'ativo';
    const foto = payload.foto || '';
    const verTodosPacientes = Boolean(payload.verTodosPacientes);

    if (!nome) throw new Error('Informe o nome completo do dentista.');
    if (!cpf) throw new Error('Informe o CPF do dentista.');
    if (!cro || !cro_uf) throw new Error('Informe o número do CRO e a UF do CRO.');
    if (!especialidade) throw new Error('Informe a especialidade do dentista.');
    if (!email || !email.includes('@')) throw new Error('Informe um e-mail válido (será o login do dentista).');
    if (!telefone) throw new Error('Informe o telefone / WhatsApp do dentista.');

    // Global uniqueness checks: E-mail and CRO+UF
    const emailExists =
      (data.usuarios || []).some(
        u =>
          (u.email || '').trim().toLowerCase() === email ||
          (u.usuario || '').trim().toLowerCase() === email
      ) ||
      (data.dentistas || []).some(d => (d.email || '').trim().toLowerCase() === email);

    if (emailExists) {
      throw new Error('Já existe um cadastro no sistema utilizando este e-mail.');
    }

    const croKey = normalizeCroKey(cro, cro_uf);
    const croExists = (data.dentistas || []).some(
      d => normalizeCroKey(d.cro, d.cro_uf) === croKey
    );
    if (croExists) {
      throw new Error(`Já existe um dentista cadastrado no sistema com ${formatCroDisplay(cro, cro_uf)}.`);
    }

    const nowIso = new Date().toISOString();
    const uniqueSuffix = Date.now() + '_' + Math.floor(Math.random() * 1000);
    const dentistaId = 'dent_' + uniqueSuffix;
    const usuarioId = 'usr_' + uniqueSuffix;
    const croCompleto = formatCroDisplay(cro, cro_uf);
    const senhaTemporaria = generateTemporaryPassword(10);

    // 1. Automatically create linked Clínico user
    const newUser = {
      id: usuarioId,
      nome,
      usuario: email,
      email,
      senhaHash: hashPassword(senhaTemporaria),
      registro: croCompleto,
      cargo: especialidade,
      nivelAcesso: ACCESS_LEVELS.SAUDE,
      administracao_id: adminId,
      dentista_id: dentistaId,
      mustChangePassword: true,
      ativo: status === 'ativo',
      criadoEm: getTodayString()
    };

    // 2. Create dentista record bound strictly to this administracao_id
    const newDentista = {
      id: dentistaId,
      usuario_id: usuarioId,
      administracao_id: adminId,
      nome,
      cpf,
      cro,
      cro_uf,
      cro_completo: croCompleto,
      especialidade,
      email,
      telefone,
      foto,
      status,
      verTodosPacientes,
      criado_por: actor?.id || 'sistema',
      criado_por_nome: actor?.nome || 'Administração',
      criado_em: nowIso,
      atualizado_em: nowIso
    };

    data.usuarios.push(newUser);
    data.dentistas.push(newDentista);

    this.addAuditLog(data, {
      administracao_id: adminId,
      entidade: 'dentista',
      entidade_id: dentistaId,
      acao: 'criar',
      actor,
      detalhes: {
        nome,
        cro: croCompleto,
        especialidade,
        email,
        status,
        verTodosPacientes
      }
    });

    this.saveData(data);

    return {
      dentista: { ...newDentista, pacientesVinculadosCount: 0, mustChangePassword: true },
      usuario: sanitizeUser(newUser),
      senhaTemporaria
    };
  }

  updateDentista(actor, id, updates) {
    const data = this.loadData();
    const adminId = getActorAdminId(actor);
    const idx = (data.dentistas || []).findIndex(
      d => d.id === id && d.administracao_id === adminId
    );
    if (idx === -1) return null;

    const current = data.dentistas[idx];
    const changes = {};

    const nextNome = updates.nome !== undefined ? String(updates.nome).trim() : current.nome;
    const nextCpf = updates.cpf !== undefined ? String(updates.cpf).trim() : current.cpf;
    const nextCro = updates.cro !== undefined ? String(updates.cro).trim() : current.cro;
    const nextCroUf = updates.cro_uf !== undefined ? String(updates.cro_uf).trim().toUpperCase() : current.cro_uf;
    const nextEsp = updates.especialidade !== undefined ? String(updates.especialidade).trim() : current.especialidade;
    const nextEmail = updates.email !== undefined ? String(updates.email).trim().toLowerCase() : current.email;
    const nextTel = updates.telefone !== undefined ? String(updates.telefone).trim() : current.telefone;
    const nextStatus = updates.status !== undefined ? (updates.status === 'inativo' ? 'inativo' : 'ativo') : current.status;
    const nextFoto = updates.foto !== undefined ? updates.foto : current.foto;
    const nextVerTodos = updates.verTodosPacientes !== undefined ? Boolean(updates.verTodosPacientes) : Boolean(current.verTodosPacientes);

    if (!nextNome) throw new Error('O nome do dentista não pode ficar vazio.');
    if (!nextCro || !nextCroUf) throw new Error('Informe CRO e UF do CRO.');
    if (!nextEmail || !nextEmail.includes('@')) throw new Error('Informe um e-mail válido.');

    // Check global uniqueness if email changed
    if (nextEmail !== (current.email || '').toLowerCase()) {
      const emailDup =
        (data.usuarios || []).some(
          u =>
            u.id !== current.usuario_id &&
            ((u.email || '').toLowerCase() === nextEmail || (u.usuario || '').toLowerCase() === nextEmail)
        ) ||
        (data.dentistas || []).some(d => d.id !== id && (d.email || '').toLowerCase() === nextEmail);
      if (emailDup) throw new Error('Já existe outro cadastro utilizando este e-mail.');
    }

    // Check global uniqueness if CRO+UF changed
    const nextCroKey = normalizeCroKey(nextCro, nextCroUf);
    if (nextCroKey !== normalizeCroKey(current.cro, current.cro_uf)) {
      const croDup = (data.dentistas || []).some(
        d => d.id !== id && normalizeCroKey(d.cro, d.cro_uf) === nextCroKey
      );
      if (croDup) {
        throw new Error(`Já existe outro dentista com ${formatCroDisplay(nextCro, nextCroUf)}.`);
      }
    }

    const nextCroCompleto = formatCroDisplay(nextCro, nextCroUf);

    // Track changes for audit log
    const track = (field, oldVal, newVal) => {
      if (oldVal !== newVal) changes[field] = { de: oldVal, para: newVal };
    };
    track('nome', current.nome, nextNome);
    track('cpf', current.cpf, nextCpf);
    track('cro', current.cro_completo, nextCroCompleto);
    track('especialidade', current.especialidade, nextEsp);
    track('email', current.email, nextEmail);
    track('telefone', current.telefone, nextTel);
    track('status', current.status, nextStatus);
    track('verTodosPacientes', Boolean(current.verTodosPacientes), nextVerTodos);
    if (updates.foto !== undefined && updates.foto !== current.foto) {
      changes.foto = { de: current.foto ? 'foto anterior' : 'sem foto', para: nextFoto ? 'nova foto' : 'sem foto' };
    }

    const updatedDentista = {
      ...current,
      nome: nextNome,
      cpf: nextCpf,
      cro: nextCro,
      cro_uf: nextCroUf,
      cro_completo: nextCroCompleto,
      especialidade: nextEsp,
      email: nextEmail,
      telefone: nextTel,
      foto: nextFoto,
      status: nextStatus,
      verTodosPacientes: nextVerTodos,
      atualizado_em: new Date().toISOString()
    };

    data.dentistas[idx] = updatedDentista;

    // Sync linked user immediately (status change takes effect immediately!)
    const uIdx = (data.usuarios || []).findIndex(u => u.id === current.usuario_id);
    if (uIdx !== -1) {
      data.usuarios[uIdx] = {
        ...data.usuarios[uIdx],
        nome: nextNome,
        usuario: nextEmail,
        email: nextEmail,
        registro: nextCroCompleto,
        cargo: nextEsp,
        ativo: nextStatus === 'ativo'
      };
    }

    const acao =
      Object.keys(changes).length === 1 && changes.status
        ? nextStatus === 'ativo'
          ? 'reativar'
          : 'desativar'
        : 'editar';

    this.addAuditLog(data, {
      administracao_id: adminId,
      entidade: 'dentista',
      entidade_id: id,
      acao,
      actor,
      detalhes: {
        dentista: nextNome,
        alteracoes: changes
      }
    });

    this.saveData(data);
    return this.getDentistaById(actor, id);
  }

  resetDentistaPassword(actor, id) {
    const data = this.loadData();
    const adminId = getActorAdminId(actor);
    const dent = (data.dentistas || []).find(
      d => d.id === id && d.administracao_id === adminId
    );
    if (!dent) return null;

    const uIdx = (data.usuarios || []).findIndex(u => u.id === dent.usuario_id);
    if (uIdx === -1) throw new Error('Usuário vinculado ao dentista não encontrado.');

    const senhaTemporaria = generateTemporaryPassword(10);
    data.usuarios[uIdx].senhaHash = hashPassword(senhaTemporaria);
    data.usuarios[uIdx].mustChangePassword = true;

    this.addAuditLog(data, {
      administracao_id: adminId,
      entidade: 'dentista',
      entidade_id: id,
      acao: 'redefinir_senha',
      actor,
      detalhes: {
        dentista: dent.nome,
        email: dent.email,
        mensagem: 'Nova senha temporária gerada; troca obrigatória no próximo login.'
      }
    });

    this.saveData(data);
    return {
      dentista: this.getDentistaById(actor, id),
      senhaTemporaria
    };
  }

  // --- FUNCIONALIDADE B: VÍNCULOS PACIENTE <-> DENTISTA ---
  atribuirDentistaPaciente(actor, pacienteId, { dentistaId, tipo = 'responsavel', motivo = '', dataInicio }) {
    const data = this.loadData();
    const adminId = getActorAdminId(actor);

    const paciente = (data.pacientes || []).find(
      p => p.id === pacienteId && (p.administracao_id || DEFAULT_ADMIN_ID) === adminId
    );
    if (!paciente) {
      throw new Error('Paciente não encontrado nesta administração.');
    }

    const dentista = (data.dentistas || []).find(
      d => d.id === dentistaId && d.administracao_id === adminId
    );
    if (!dentista) {
      throw new Error('Dentista não encontrado nesta administração.');
    }
    if (dentista.status !== 'ativo') {
      throw new Error('Não é possível atribuir paciente a um dentista inativo.');
    }

    const tipoNormalizado = tipo === 'secundario' ? 'secundario' : 'responsavel';
    const dataInicioFinal = dataInicio || getTodayString();
    const motivoTrim = (motivo || '').trim();
    const nowIso = new Date().toISOString();

    const ativosDoPaciente = (data.paciente_dentista || []).filter(
      v =>
        v.administracao_id === adminId &&
        v.paciente_id === pacienteId &&
        v.status === 'ativo'
    );

    let acaoAudit = 'atribuir';
    let dentistaAnterior = null;

    if (tipoNormalizado === 'responsavel') {
      const atualResp = ativosDoPaciente.find(v => v.tipo === 'responsavel');
      if (atualResp) {
        if (atualResp.dentista_id === dentista.id) {
          throw new Error('Este dentista já é o responsável principal atual deste paciente.');
        }
        // Transfer from previous primary dentist -> preserve full history
        atualResp.status = 'transferido';
        atualResp.data_fim = getTodayString();
        atualResp.encerrado_por = actor?.id || 'sistema';
        atualResp.encerrado_por_nome = actor?.nome || 'Administração';
        atualResp.encerrado_em = nowIso;
        atualResp.transferido_para_dentista_id = dentista.id;
        atualResp.transferido_para_dentista_nome = dentista.nome;
        atualResp.motivo_encerramento = motivoTrim || 'Transferência de dentista responsável';
        dentistaAnterior = atualResp.dentista_nome;
        acaoAudit = 'transferir';
      }

      // If the new primary dentist was previously a secondary on this patient, promote cleanly
      const mesmoComoSec = ativosDoPaciente.find(
        v => v.tipo === 'secundario' && v.dentista_id === dentista.id
      );
      if (mesmoComoSec) {
        mesmoComoSec.status = 'transferido';
        mesmoComoSec.data_fim = getTodayString();
        mesmoComoSec.encerrado_por = actor?.id || 'sistema';
        mesmoComoSec.encerrado_por_nome = actor?.nome || 'Administração';
        mesmoComoSec.encerrado_em = nowIso;
        mesmoComoSec.motivo_encerramento = 'Promovido a Dentista Responsável Principal';
      }
    } else {
      // Secundario: avoid duplicate active link
      const jaVinculado = ativosDoPaciente.find(v => v.dentista_id === dentista.id);
      if (jaVinculado) {
        throw new Error(
          jaVinculado.tipo === 'responsavel'
            ? 'Este dentista já é o responsável principal deste paciente.'
            : 'Este dentista já está vinculado como secundário deste paciente.'
        );
      }
    }

    const novoVinculo = {
      id: 'pd_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      administracao_id: adminId,
      paciente_id: pacienteId,
      dentista_id: dentista.id,
      dentista_nome: dentista.nome,
      dentista_cro: dentista.cro_completo,
      dentista_especialidade: dentista.especialidade,
      tipo: tipoNormalizado,
      status: 'ativo',
      motivo: motivoTrim,
      data_inicio: dataInicioFinal,
      data_fim: null,
      criado_por: actor?.id || 'sistema',
      criado_por_nome: actor?.nome || 'Administração',
      criado_em: nowIso,
      encerrado_por: null,
      encerrado_por_nome: null,
      encerrado_em: null,
      transferido_para_dentista_id: null,
      transferido_para_dentista_nome: null,
      motivo_encerramento: ''
    };

    data.paciente_dentista.push(novoVinculo);

    this.addAuditLog(data, {
      administracao_id: adminId,
      entidade: 'paciente_dentista',
      entidade_id: pacienteId,
      acao: acaoAudit,
      actor,
      detalhes: {
        paciente: paciente.nome,
        dentista: dentista.nome,
        dentistaAnterior,
        tipo: tipoNormalizado,
        dataInicio: dataInicioFinal,
        motivo: motivoTrim
      }
    });

    this.saveData(data);
    return {
      vinculo: novoVinculo,
      resumo: this.buildPatientDentistSummary(data, adminId, pacienteId)
    };
  }

  removerVinculoDentista(actor, vinculoId, { motivo = '' } = {}) {
    const data = this.loadData();
    const adminId = getActorAdminId(actor);
    const vinculo = (data.paciente_dentista || []).find(
      v => v.id === vinculoId && v.administracao_id === adminId
    );
    if (!vinculo) {
      throw new Error('Vínculo não encontrado nesta administração.');
    }
    if (vinculo.status !== 'ativo') {
      throw new Error('Este vínculo já foi encerrado anteriormente.');
    }

    const nowIso = new Date().toISOString();
    const motivoTrim = (motivo || '').trim() || 'Vínculo removido pela administração';

    vinculo.status = 'removido';
    vinculo.data_fim = getTodayString();
    vinculo.encerrado_por = actor?.id || 'sistema';
    vinculo.encerrado_por_nome = actor?.nome || 'Administração';
    vinculo.encerrado_em = nowIso;
    vinculo.motivo_encerramento = motivoTrim;

    const paciente = (data.pacientes || []).find(p => p.id === vinculo.paciente_id);

    this.addAuditLog(data, {
      administracao_id: adminId,
      entidade: 'paciente_dentista',
      entidade_id: vinculo.paciente_id,
      acao: 'remover_vinculo',
      actor,
      detalhes: {
        paciente: paciente?.nome || vinculo.paciente_id,
        dentista: vinculo.dentista_nome,
        tipo: vinculo.tipo,
        motivo: motivoTrim
      }
    });

    this.saveData(data);
    return {
      vinculo,
      resumo: this.buildPatientDentistSummary(data, adminId, vinculo.paciente_id)
    };
  }

  // --- PACIENTES (ISOLADO POR ADMINISTRACAO + ESCOPO DO DENTISTA) ---
  getPacientes(query = '', actor = null, filtros = {}) {
    const data = this.loadData();
    const adminId = getActorAdminId(actor);
    const accessLevel = actor?.nivelAcesso || ACCESS_LEVELS.COMPLETO;
    const canHealth = hasHealthAccess(accessLevel);
    const canFinance = hasFinanceAccess(accessLevel);

    let pacientes = (data.pacientes || []).filter(
      p => (p.administracao_id || DEFAULT_ADMIN_ID) === adminId
    );

    // Dentist visibility enforcement in Modo Clínico
    const { restrictedToDentistId } = this.getDentistScope(data, actor);
    if (restrictedToDentistId) {
      const allowedIds = this.getActivePatientIdsForDentist(data, adminId, restrictedToDentistId);
      pacientes = pacientes.filter(p => allowedIds.has(p.id));
    }

    if (query && query.trim()) {
      const q = query.toLowerCase().trim();
      pacientes = pacientes.filter(
        p =>
          (p.nome || '').toLowerCase().includes(q) ||
          (p.cpf && p.cpf.includes(q)) ||
          (p.telefone && p.telefone.includes(q)) ||
          (p.convenio && p.convenio.toLowerCase().includes(q))
      );
    }

    const agendamentos = canHealth
      ? (data.agendamentos || []).filter(a => (a.administracao_id || DEFAULT_ADMIN_ID) === adminId)
      : [];
    const pagamentos = canFinance
      ? (data.pagamentos || [])
          .filter(p => (p.administracao_id || DEFAULT_ADMIN_ID) === adminId)
          .map(p => this.enrichPayment(p))
      : [];

    let enriched = pacientes.map(paciente => {
      const pacAgendamentos = canHealth
        ? agendamentos.filter(a => a.pacienteId === paciente.id)
        : [];
      const pacPagamentos = canFinance
        ? pagamentos.filter(p => p.pacienteId === paciente.id)
        : [];

      const dentistSummary = this.buildPatientDentistSummary(data, adminId, paciente.id);

      const result = canHealth
        ? { ...paciente }
        : {
            id: paciente.id,
            administracao_id: paciente.administracao_id || adminId,
            nome: paciente.nome,
            cpf: paciente.cpf || '',
            telefone: paciente.telefone || '',
            email: paciente.email || '',
            dataNascimento: paciente.dataNascimento || '',
            convenio: paciente.convenio || 'Particular',
            criadoEm: paciente.criadoEm || ''
          };

      result.dentistaResponsavel = dentistSummary.dentistaResponsavel;
      result.dentistasSecundarios = dentistSummary.dentistasSecundarios;
      result.historicoDentistas = dentistSummary.historicoDentistas;

      if (canHealth) {
        const today = getTodayString();
        const proximos = pacAgendamentos
          .filter(a => a.data >= today && a.status !== 'cancelado')
          .sort((a, b) => (a.data + a.horaInicio).localeCompare(b.data + b.horaInicio));
        result.totalAgendamentos = pacAgendamentos.length;
        result.proximoAgendamento = proximos[0] || null;
      }

      if (canFinance) {
        const temAtraso = pacPagamentos.some(p => p.status === 'atrasado');
        const totalAtrasado = pacPagamentos
          .filter(p => p.status === 'atrasado')
          .reduce((sum, p) => sum + Number(p.valor || 0), 0);
        const totalPendente = pacPagamentos
          .filter(p => p.status === 'pendente')
          .reduce((sum, p) => sum + Number(p.valor || 0), 0);

        result.financeiro = {
          temAtraso,
          totalAtrasado,
          totalPendente,
          totalLancamentos: pacPagamentos.length
        };
      }

      return result;
    });

    // Optional admin filter by dentist: 'todos' | 'sem_dentista' | '<dentista_id>'
    if (!restrictedToDentistId && filtros.dentistaId && filtros.dentistaId !== 'todos') {
      if (filtros.dentistaId === 'sem_dentista') {
        enriched = enriched.filter(p => !p.dentistaResponsavel);
      } else {
        enriched = enriched.filter(
          p =>
            p.dentistaResponsavel?.dentista_id === filtros.dentistaId ||
            (p.dentistasSecundarios || []).some(s => s.dentista_id === filtros.dentistaId)
        );
      }
    }

    return enriched;
  }

  getPacienteById(id, actor = null) {
    const data = this.loadData();
    const adminId = getActorAdminId(actor);
    const accessLevel = actor?.nivelAcesso || ACCESS_LEVELS.COMPLETO;

    const paciente = (data.pacientes || []).find(
      p => p.id === id && (p.administracao_id || DEFAULT_ADMIN_ID) === adminId
    );
    if (!paciente) return null;

    // Enforce dentist patient access
    const { restrictedToDentistId } = this.getDentistScope(data, actor);
    if (restrictedToDentistId) {
      const allowedIds = this.getActivePatientIdsForDentist(data, adminId, restrictedToDentistId);
      if (!allowedIds.has(paciente.id)) {
        return { __forbidden: true };
      }
    }

    const canFinance = hasFinanceAccess(accessLevel);

    const agendamentos = (data.agendamentos || [])
      .filter(a => a.pacienteId === id && (a.administracao_id || DEFAULT_ADMIN_ID) === adminId)
      .sort((a, b) => (b.data + b.horaInicio).localeCompare(a.data + a.horaInicio))
      .map(a => (canFinance ? a : { ...a, valorEstimado: 0 }));

    const pagamentos = canFinance
      ? (data.pagamentos || [])
          .filter(p => p.pacienteId === id && (p.administracao_id || DEFAULT_ADMIN_ID) === adminId)
          .map(p => this.enrichPayment(p))
          .sort((a, b) => b.dataVencimento.localeCompare(a.dataVencimento))
      : [];

    const evolucoes = canFinance
      ? paciente.evolucoes || []
      : (paciente.evolucoes || []).map(ev => ({ ...ev, valor: 0 }));

    const dentistSummary = this.buildPatientDentistSummary(data, adminId, id);

    return {
      ...paciente,
      evolucoes,
      agendamentos,
      pagamentos,
      ...dentistSummary
    };
  }

  createPaciente(pacienteData, actor = null) {
    const data = this.loadData();
    const adminId = getActorAdminId(actor);
    const id = 'pac_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
    const newPaciente = {
      id,
      administracao_id: adminId,
      nome: (pacienteData.nome || 'Sem Nome').trim(),
      cpf: pacienteData.cpf || '',
      telefone: pacienteData.telefone || '',
      email: pacienteData.email || '',
      dataNascimento: pacienteData.dataNascimento || '',
      endereco: pacienteData.endereco || '',
      convenio: pacienteData.convenio || 'Particular',
      anamnese: {
        alergias: pacienteData.anamnese?.alergias || 'Nenhuma',
        doencasSistemicas: pacienteData.anamnese?.doencasSistemicas || 'Nenhuma',
        medicacoesEmUso: pacienteData.anamnese?.medicacoesEmUso || 'Nenhuma',
        fumante: Boolean(pacienteData.anamnese?.fumante),
        sangramentoGengival: Boolean(pacienteData.anamnese?.sangramentoGengival),
        hipertenso: Boolean(pacienteData.anamnese?.hipertenso),
        diabetico: Boolean(pacienteData.anamnese?.diabetico),
        observacoesMedicas: pacienteData.anamnese?.observacoesMedicas || ''
      },
      odontograma: pacienteData.odontograma || {},
      evolucoes: [],
      fotos: [],
      criadoEm: getTodayString()
    };

    data.pacientes.push(newPaciente);
    this.saveData(data);

    // If created by a linked dentist, auto-bind to that dentist so they immediately own it
    if (actor?.dentista_id) {
      try {
        this.atribuirDentistaPaciente(actor, id, {
          dentistaId: actor.dentista_id,
          tipo: 'responsavel',
          motivo: 'Cadastro direto pelo dentista'
        });
      } catch {
        // ignore if dentist inactive
      }
    } else if (pacienteData.dentistaId) {
      // Optional initial assignment by Admin/Reception
      this.atribuirDentistaPaciente(actor, id, {
        dentistaId: pacienteData.dentistaId,
        tipo: 'responsavel',
        motivo: pacienteData.motivoEncaminhamento || 'Atribuição inicial no cadastro'
      });
    }

    return {
      ...newPaciente,
      ...this.buildPatientDentistSummary(this.loadData(), adminId, id)
    };
  }

  updatePaciente(id, updates, actor = null) {
    const data = this.loadData();
    const adminId = getActorAdminId(actor);
    const index = data.pacientes.findIndex(
      p => p.id === id && (p.administracao_id || DEFAULT_ADMIN_ID) === adminId
    );
    if (index === -1) return null;

    const { restrictedToDentistId } = this.getDentistScope(data, actor);
    if (restrictedToDentistId) {
      const allowedIds = this.getActivePatientIdsForDentist(data, adminId, restrictedToDentistId);
      if (!allowedIds.has(id)) return { __forbidden: true };
    }

    const safeUpdates = { ...updates };
    delete safeUpdates.administracao_id; // never allow cross-tenant move

    data.pacientes[index] = {
      ...data.pacientes[index],
      ...safeUpdates,
      anamnese: {
        ...data.pacientes[index].anamnese,
        ...(safeUpdates.anamnese || {})
      },
      odontograma: {
        ...data.pacientes[index].odontograma,
        ...(safeUpdates.odontograma || {})
      }
    };

    if (safeUpdates.nome) {
      data.agendamentos.forEach(a => {
        if (a.pacienteId === id) a.pacienteNome = safeUpdates.nome;
      });
      data.pagamentos.forEach(p => {
        if (p.pacienteId === id) p.pacienteNome = safeUpdates.nome;
      });
    }

    if (safeUpdates.telefone) {
      data.agendamentos.forEach(a => {
        if (a.pacienteId === id) a.pacienteTelefone = safeUpdates.telefone;
      });
    }

    this.saveData(data);
    return data.pacientes[index];
  }

  deletePaciente(id, actor = null) {
    const data = this.loadData();
    const adminId = getActorAdminId(actor);
    const target = data.pacientes.find(
      p => p.id === id && (p.administracao_id || DEFAULT_ADMIN_ID) === adminId
    );
    if (!target) return false;

    const { restrictedToDentistId } = this.getDentistScope(data, actor);
    if (restrictedToDentistId) {
      const allowedIds = this.getActivePatientIdsForDentist(data, adminId, restrictedToDentistId);
      if (!allowedIds.has(id)) return { __forbidden: true };
    }

    data.pacientes = data.pacientes.filter(p => p.id !== id);
    data.agendamentos = (data.agendamentos || []).filter(a => a.pacienteId !== id);
    data.pagamentos = (data.pagamentos || []).filter(p => p.pacienteId !== id);
    data.paciente_dentista = (data.paciente_dentista || []).filter(v => v.paciente_id !== id);
    this.saveData(data);
    return true;
  }

  addEvolucao(pacienteId, evolucaoData, actor = null) {
    const data = this.loadData();
    const adminId = getActorAdminId(actor);
    const accessLevel = actor?.nivelAcesso || ACCESS_LEVELS.COMPLETO;

    const paciente = data.pacientes.find(
      p => p.id === pacienteId && (p.administracao_id || DEFAULT_ADMIN_ID) === adminId
    );
    if (!paciente) return null;

    const { restrictedToDentistId } = this.getDentistScope(data, actor);
    if (restrictedToDentistId) {
      const allowedIds = this.getActivePatientIdsForDentist(data, adminId, restrictedToDentistId);
      if (!allowedIds.has(pacienteId)) return { __forbidden: true };
    }

    if (!paciente.evolucoes) paciente.evolucoes = [];
    const canFinance = hasFinanceAccess(accessLevel);

    const newEvolucao = {
      id: 'evo_' + Date.now(),
      data: evolucaoData.data || getTodayString(),
      hora: evolucaoData.hora || new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
      dente: evolucaoData.dente || 'Geral',
      procedimento: evolucaoData.procedimento || '',
      descricao: evolucaoData.descricao || '',
      profissional: evolucaoData.profissional || actor?.nome || 'Dr. Nael Santos',
      valor: canFinance ? Number(evolucaoData.valor) || 0 : 0
    };

    paciente.evolucoes.unshift(newEvolucao);

    if (canFinance && evolucaoData.gerarCobranca && newEvolucao.valor > 0) {
      const newPagamento = {
        id: 'pag_' + Date.now(),
        administracao_id: adminId,
        pacienteId: paciente.id,
        pacienteNome: paciente.nome,
        agendamentoId: null,
        descricao: `${newEvolucao.procedimento} (${newEvolucao.dente})`,
        valor: newEvolucao.valor,
        dataVencimento: evolucaoData.dataVencimento || getTodayString(),
        dataPagamento: evolucaoData.jaPago ? getTodayString() : null,
        status: evolucaoData.jaPago ? 'pago' : 'pendente',
        formaPagamento: evolucaoData.formaPagamento || (evolucaoData.jaPago ? 'pix' : null),
        observacoes: `Lançamento automático via evolução clínica em ${newEvolucao.data}.`
      };
      data.pagamentos.push(newPagamento);
    }

    this.saveData(data);
    return newEvolucao;
  }

  updateOdontograma(pacienteId, denteNumero, status, nota = '', actor = null) {
    const data = this.loadData();
    const adminId = getActorAdminId(actor);
    const paciente = data.pacientes.find(
      p => p.id === pacienteId && (p.administracao_id || DEFAULT_ADMIN_ID) === adminId
    );
    if (!paciente) return null;

    const { restrictedToDentistId } = this.getDentistScope(data, actor);
    if (restrictedToDentistId) {
      const allowedIds = this.getActivePatientIdsForDentist(data, adminId, restrictedToDentistId);
      if (!allowedIds.has(pacienteId)) return { __forbidden: true };
    }

    if (!paciente.odontograma) paciente.odontograma = {};
    paciente.odontograma[denteNumero] = {
      status,
      nota,
      atualizadoEm: getTodayString()
    };

    this.saveData(data);
    return paciente.odontograma;
  }

  // --- FOTOS DO PACIENTE (PRONTUÁRIO) ---
  addFoto(pacienteId, fotoData, actor = null) {
    const data = this.loadData();
    const adminId = getActorAdminId(actor);
    const paciente = data.pacientes.find(
      p => p.id === pacienteId && (p.administracao_id || DEFAULT_ADMIN_ID) === adminId
    );
    if (!paciente) return null;

    const { restrictedToDentistId } = this.getDentistScope(data, actor);
    if (restrictedToDentistId) {
      const allowedIds = this.getActivePatientIdsForDentist(data, adminId, restrictedToDentistId);
      if (!allowedIds.has(pacienteId)) return { __forbidden: true };
    }

    if (!paciente.fotos) paciente.fotos = [];

    const newFoto = {
      id: 'foto_' + Date.now(),
      imagem: fotoData.imagem,
      titulo: fotoData.titulo || 'Foto Clínica',
      categoria: fotoData.categoria || 'Intraoral',
      data: fotoData.data || getTodayString(),
      hora: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
      notas: fotoData.notas || '',
      profissional: fotoData.profissional || actor?.nome || 'Dr. Nael Santos'
    };

    paciente.fotos.unshift(newFoto);
    this.saveData(data);
    return newFoto;
  }

  deleteFoto(pacienteId, fotoId, actor = null) {
    const data = this.loadData();
    const adminId = getActorAdminId(actor);
    const paciente = data.pacientes.find(
      p => p.id === pacienteId && (p.administracao_id || DEFAULT_ADMIN_ID) === adminId
    );
    if (!paciente || !paciente.fotos) return false;

    const { restrictedToDentistId } = this.getDentistScope(data, actor);
    if (restrictedToDentistId) {
      const allowedIds = this.getActivePatientIdsForDentist(data, adminId, restrictedToDentistId);
      if (!allowedIds.has(pacienteId)) return { __forbidden: true };
    }

    const initialLength = paciente.fotos.length;
    paciente.fotos = paciente.fotos.filter(f => f.id !== fotoId);

    if (paciente.fotos.length !== initialLength) {
      this.saveData(data);
      return true;
    }
    return false;
  }

  // --- AGENDAMENTOS ---
  getAgendamentos(filtros = {}, actor = null) {
    const data = this.loadData();
    const adminId = getActorAdminId(actor);
    const accessLevel = actor?.nivelAcesso || ACCESS_LEVELS.COMPLETO;
    const canFinance = hasFinanceAccess(accessLevel);

    let lista = (data.agendamentos || [])
      .filter(a => (a.administracao_id || DEFAULT_ADMIN_ID) === adminId)
      .map(a => ({ ...a }));

    const { restrictedToDentistId, dentistId } = this.getDentistScope(data, actor);
    const activeDentistPatients = dentistId
      ? this.getActivePatientIdsForDentist(data, adminId, dentistId)
      : null;

    if (restrictedToDentistId && activeDentistPatients) {
      lista = lista.filter(a => activeDentistPatients.has(a.pacienteId));
    }

    const pagamentos = canFinance
      ? (data.pagamentos || [])
          .filter(p => (p.administracao_id || DEFAULT_ADMIN_ID) === adminId)
          .map(p => this.enrichPayment(p))
      : [];

    if (filtros.data) {
      lista = lista.filter(a => a.data === filtros.data);
    }
    if (filtros.pacienteId) {
      lista = lista.filter(a => a.pacienteId === filtros.pacienteId);
    }
    if (filtros.status) {
      lista = lista.filter(a => a.status === filtros.status);
    }

    // Prioritize patients linked to the logged-in dentist, then chronological
    lista.sort((a, b) => {
      if (activeDentistPatients) {
        const aLinked = activeDentistPatients.has(a.pacienteId) ? 0 : 1;
        const bLinked = activeDentistPatients.has(b.pacienteId) ? 0 : 1;
        if (aLinked !== bLinked) return aLinked - bLinked;
      }
      return (a.data + a.horaInicio).localeCompare(b.data + b.horaInicio);
    });

    return lista.map(agendamento => {
      const vinculadoAoDentista = activeDentistPatients
        ? activeDentistPatients.has(agendamento.pacienteId)
        : false;
      const dentistSummary = this.buildPatientDentistSummary(data, adminId, agendamento.pacienteId);

      if (!canFinance) {
        return {
          ...agendamento,
          valorEstimado: 0,
          pagamentoVinculado: null,
          pacienteFinanceiro: null,
          vinculadoAoDentista,
          dentistaResponsavelNome: dentistSummary.dentistaResponsavel?.dentista_nome || null
        };
      }

      const pacPagamentos = pagamentos.filter(p => p.pacienteId === agendamento.pacienteId);
      const temAtraso = pacPagamentos.some(p => p.status === 'atrasado');
      const totalAtrasado = pacPagamentos
        .filter(p => p.status === 'atrasado')
        .reduce((sum, p) => sum + Number(p.valor || 0), 0);

      const pagamentoVinculado = agendamento.id
        ? pagamentos.find(p => p.agendamentoId === agendamento.id)
        : null;

      return {
        ...agendamento,
        pagamentoVinculado,
        vinculadoAoDentista,
        dentistaResponsavelNome: dentistSummary.dentistaResponsavel?.dentista_nome || null,
        pacienteFinanceiro: {
          temAtraso,
          totalAtrasado
        }
      };
    });
  }

  createAgendamento(agendamentoData, actor = null) {
    const data = this.loadData();
    const adminId = getActorAdminId(actor);
    const accessLevel = actor?.nivelAcesso || ACCESS_LEVELS.COMPLETO;
    const id = 'age_' + Date.now();

    const paciente = data.pacientes.find(
      p => p.id === agendamentoData.pacienteId && (p.administracao_id || DEFAULT_ADMIN_ID) === adminId
    );
    if (!paciente) {
      throw new Error('Paciente não encontrado nesta administração.');
    }

    const { restrictedToDentistId } = this.getDentistScope(data, actor);
    if (restrictedToDentistId) {
      const allowedIds = this.getActivePatientIdsForDentist(data, adminId, restrictedToDentistId);
      if (!allowedIds.has(paciente.id)) {
        throw new Error('Você não tem permissão para agendar consultas para este paciente.');
      }
    }

    const canFinance = hasFinanceAccess(accessLevel);

    const newAgendamento = {
      id,
      administracao_id: adminId,
      pacienteId: paciente.id,
      pacienteNome: paciente.nome,
      pacienteTelefone: paciente.telefone || '',
      data: agendamentoData.data || getTodayString(),
      horaInicio: agendamentoData.horaInicio || '09:00',
      horaFim: agendamentoData.horaFim || '10:00',
      procedimento: agendamentoData.procedimento || 'Consulta',
      dentista: agendamentoData.dentista || actor?.nome || 'Dr. Nael Santos',
      dentista_id: actor?.dentista_id || agendamentoData.dentista_id || null,
      status: agendamentoData.status || 'agendado',
      observacoes: agendamentoData.observacoes || '',
      valorEstimado: canFinance ? Number(agendamentoData.valorEstimado) || 0 : 0
    };

    data.agendamentos.push(newAgendamento);

    if (canFinance && agendamentoData.gerarCobranca && newAgendamento.valorEstimado > 0) {
      const newPagamento = {
        id: 'pag_' + Date.now(),
        administracao_id: adminId,
        pacienteId: newAgendamento.pacienteId,
        pacienteNome: newAgendamento.pacienteNome,
        agendamentoId: newAgendamento.id,
        descricao: `${newAgendamento.procedimento} (Consulta ${newAgendamento.data})`,
        valor: newAgendamento.valorEstimado,
        dataVencimento: newAgendamento.data,
        dataPagamento: agendamentoData.jaPago ? getTodayString() : null,
        status: agendamentoData.jaPago ? 'pago' : 'pendente',
        formaPagamento: agendamentoData.formaPagamento || (agendamentoData.jaPago ? 'pix' : null),
        observacoes: `Lançamento gerado pelo agendamento da consulta.`
      };
      data.pagamentos.push(newPagamento);
    }

    this.saveData(data);
    return newAgendamento;
  }

  updateAgendamento(id, updates, actor = null) {
    const data = this.loadData();
    const adminId = getActorAdminId(actor);
    const index = data.agendamentos.findIndex(
      a => a.id === id && (a.administracao_id || DEFAULT_ADMIN_ID) === adminId
    );
    if (index === -1) return null;

    const { restrictedToDentistId } = this.getDentistScope(data, actor);
    if (restrictedToDentistId) {
      const allowedIds = this.getActivePatientIdsForDentist(data, adminId, restrictedToDentistId);
      if (!allowedIds.has(data.agendamentos[index].pacienteId)) return { __forbidden: true };
    }

    const safeUpdates = { ...updates };
    delete safeUpdates.administracao_id;

    data.agendamentos[index] = {
      ...data.agendamentos[index],
      ...safeUpdates
    };

    this.saveData(data);
    return data.agendamentos[index];
  }

  deleteAgendamento(id, actor = null) {
    const data = this.loadData();
    const adminId = getActorAdminId(actor);
    const target = data.agendamentos.find(
      a => a.id === id && (a.administracao_id || DEFAULT_ADMIN_ID) === adminId
    );
    if (!target) return false;

    const { restrictedToDentistId } = this.getDentistScope(data, actor);
    if (restrictedToDentistId) {
      const allowedIds = this.getActivePatientIdsForDentist(data, adminId, restrictedToDentistId);
      if (!allowedIds.has(target.pacienteId)) return { __forbidden: true };
    }

    data.agendamentos = data.agendamentos.filter(a => a.id !== id);
    this.saveData(data);
    return true;
  }

  // --- PAGAMENTOS (ISOLADO POR ADMINISTRACAO) ---
  getPagamentos(filtros = {}, actor = null) {
    const data = this.loadData();
    const adminId = getActorAdminId(actor);
    let lista = (data.pagamentos || [])
      .filter(p => (p.administracao_id || DEFAULT_ADMIN_ID) === adminId)
      .map(p => this.enrichPayment(p));

    if (filtros.status) {
      lista = lista.filter(p => p.status === filtros.status);
    }
    if (filtros.pacienteId) {
      lista = lista.filter(p => p.pacienteId === filtros.pacienteId);
    }

    const priority = { atrasado: 1, pendente: 2, pago: 3 };
    lista.sort((a, b) => {
      const pDiff = (priority[a.status] || 9) - (priority[b.status] || 9);
      if (pDiff !== 0) return pDiff;
      return b.dataVencimento.localeCompare(a.dataVencimento);
    });

    return lista;
  }

  createPagamento(pagamentoData, actor = null) {
    const data = this.loadData();
    const adminId = getActorAdminId(actor);
    const id = 'pag_' + Date.now();
    const paciente = data.pacientes.find(
      p => p.id === pagamentoData.pacienteId && (p.administracao_id || DEFAULT_ADMIN_ID) === adminId
    );
    if (!paciente) {
      throw new Error('Paciente não encontrado nesta administração.');
    }

    const isPago = pagamentoData.status === 'pago';
    const newPagamento = {
      id,
      administracao_id: adminId,
      pacienteId: paciente.id,
      pacienteNome: paciente.nome,
      agendamentoId: pagamentoData.agendamentoId || null,
      descricao: pagamentoData.descricao || 'Procedimento Odontológico',
      valor: Number(pagamentoData.valor) || 0,
      dataVencimento: pagamentoData.dataVencimento || getTodayString(),
      dataPagamento: isPago ? pagamentoData.dataPagamento || getTodayString() : null,
      status: isPago ? 'pago' : 'pendente',
      formaPagamento: isPago ? pagamentoData.formaPagamento || 'pix' : null,
      observacoes: pagamentoData.observacoes || ''
    };

    data.pagamentos.push(newPagamento);
    this.saveData(data);
    return this.enrichPayment(newPagamento);
  }

  marcarComoPago(id, dados = {}, actor = null) {
    const data = this.loadData();
    const adminId = getActorAdminId(actor);
    const index = data.pagamentos.findIndex(
      p => p.id === id && (p.administracao_id || DEFAULT_ADMIN_ID) === adminId
    );
    if (index === -1) return null;

    data.pagamentos[index].status = 'pago';
    data.pagamentos[index].dataPagamento = dados.dataPagamento || getTodayString();
    data.pagamentos[index].formaPagamento = dados.formaPagamento || 'pix';
    if (dados.observacoes) {
      data.pagamentos[index].observacoes = dados.observacoes;
    }

    this.saveData(data);
    return this.enrichPayment(data.pagamentos[index]);
  }

  updatePagamento(id, updates, actor = null) {
    const data = this.loadData();
    const adminId = getActorAdminId(actor);
    const index = data.pagamentos.findIndex(
      p => p.id === id && (p.administracao_id || DEFAULT_ADMIN_ID) === adminId
    );
    if (index === -1) return null;

    const safeUpdates = { ...updates };
    delete safeUpdates.administracao_id;

    data.pagamentos[index] = {
      ...data.pagamentos[index],
      ...safeUpdates
    };

    this.saveData(data);
    return this.enrichPayment(data.pagamentos[index]);
  }

  deletePagamento(id, actor = null) {
    const data = this.loadData();
    const adminId = getActorAdminId(actor);
    const exists = data.pagamentos.some(
      p => p.id === id && (p.administracao_id || DEFAULT_ADMIN_ID) === adminId
    );
    if (!exists) return false;
    data.pagamentos = data.pagamentos.filter(p => p.id !== id);
    this.saveData(data);
    return true;
  }

  // --- DASHBOARD STATS (ISOLADO POR ADMINISTRACAO + ESCOPO DO DENTISTA) ---
  getDashboardStats(actor = null) {
    const data = this.loadData();
    const adminId = getActorAdminId(actor);
    const accessLevel = actor?.nivelAcesso || ACCESS_LEVELS.COMPLETO;
    const today = getTodayString();
    const currentMonth = today.substring(0, 7);

    const canHealth = hasHealthAccess(accessLevel);
    const canFinance = hasFinanceAccess(accessLevel);
    const { restrictedToDentistId, dentistId } = this.getDentistScope(data, actor);
    const activeDentistPatients = dentistId
      ? this.getActivePatientIdsForDentist(data, adminId, dentistId)
      : null;

    let pacientes = (data.pacientes || []).filter(
      p => (p.administracao_id || DEFAULT_ADMIN_ID) === adminId
    );
    if (restrictedToDentistId && activeDentistPatients) {
      pacientes = pacientes.filter(p => activeDentistPatients.has(p.id));
    }

    const pagamentos = canFinance
      ? (data.pagamentos || [])
          .filter(p => (p.administracao_id || DEFAULT_ADMIN_ID) === adminId)
          .map(p => this.enrichPayment(p))
      : [];

    let agendamentos = canHealth
      ? (data.agendamentos || []).filter(a => (a.administracao_id || DEFAULT_ADMIN_ID) === adminId)
      : [];
    if (restrictedToDentistId && activeDentistPatients) {
      agendamentos = agendamentos.filter(a => activeDentistPatients.has(a.pacienteId));
    }

    const dentistasAtivos = canFinance
      ? (data.dentistas || []).filter(d => d.administracao_id === adminId && d.status === 'ativo').length
      : 0;

    const totalRecebidoMes = canFinance
      ? pagamentos
          .filter(p => p.status === 'pago' && (p.dataPagamento || p.dataVencimento).startsWith(currentMonth))
          .reduce((sum, p) => sum + Number(p.valor || 0), 0)
      : 0;

    const totalAtrasado = canFinance
      ? pagamentos
          .filter(p => p.status === 'atrasado')
          .reduce((sum, p) => sum + Number(p.valor || 0), 0)
      : 0;

    const totalPendente = canFinance
      ? pagamentos
          .filter(p => p.status === 'pendente')
          .reduce((sum, p) => sum + Number(p.valor || 0), 0)
      : 0;

    const totalGeralRecebido = canFinance
      ? pagamentos
          .filter(p => p.status === 'pago')
          .reduce((sum, p) => sum + Number(p.valor || 0), 0)
      : 0;

    const agendamentosHoje = canHealth ? agendamentos.filter(a => a.data === today) : [];
    const concluidosHoje = agendamentosHoje.filter(a => a.status === 'concluido').length;
    const confirmadosHoje = agendamentosHoje.filter(a => a.status === 'confirmado').length;

    const proximosAgendamentos = canHealth
      ? agendamentos
          .filter(a => a.data >= today && a.status !== 'cancelado')
          .sort((a, b) => {
            if (activeDentistPatients) {
              const aL = activeDentistPatients.has(a.pacienteId) ? 0 : 1;
              const bL = activeDentistPatients.has(b.pacienteId) ? 0 : 1;
              if (aL !== bL) return aL - bL;
            }
            return (a.data + a.horaInicio).localeCompare(b.data + b.horaInicio);
          })
          .slice(0, 6)
          .map(ag => {
            const vinculadoAoDentista = activeDentistPatients
              ? activeDentistPatients.has(ag.pacienteId)
              : false;
            if (!canFinance) {
              return {
                ...ag,
                valorEstimado: 0,
                temAtraso: false,
                valorAtrasado: 0,
                vinculadoAoDentista
              };
            }
            const pacPagamentos = pagamentos.filter(p => p.pacienteId === ag.pacienteId);
            const temAtraso = pacPagamentos.some(p => p.status === 'atrasado');
            const valorAtrasado = pacPagamentos
              .filter(p => p.status === 'atrasado')
              .reduce((sum, p) => sum + Number(p.valor || 0), 0);

            return {
              ...ag,
              temAtraso,
              valorAtrasado,
              vinculadoAoDentista
            };
          })
      : [];

    const inadimplentesMap = {};
    if (canFinance) {
      pagamentos
        .filter(p => p.status === 'atrasado')
        .forEach(p => {
          if (!inadimplentesMap[p.pacienteId]) {
            inadimplentesMap[p.pacienteId] = {
              pacienteId: p.pacienteId,
              pacienteNome: p.pacienteNome,
              totalAtrasado: 0,
              quantidadeTitulos: 0,
              maiorAtrasoDias: 0,
              titulos: []
            };
          }
          inadimplentesMap[p.pacienteId].totalAtrasado += Number(p.valor || 0);
          inadimplentesMap[p.pacienteId].quantidadeTitulos += 1;
          inadimplentesMap[p.pacienteId].maiorAtrasoDias = Math.max(
            inadimplentesMap[p.pacienteId].maiorAtrasoDias,
            p.diasAtraso || 0
          );
          inadimplentesMap[p.pacienteId].titulos.push(p);
        });
    }

    return {
      nivelAcesso: accessLevel,
      administracao_id: adminId,
      totalPacientes: pacientes.length,
      dentistasAtivos,
      agendamentosHojeTotal: agendamentosHoje.length,
      concluidosHoje,
      confirmadosHoje,
      totalRecebidoMes,
      totalGeralRecebido,
      totalAtrasado,
      totalPendente,
      quantidadeAtrasados: canFinance ? pagamentos.filter(p => p.status === 'atrasado').length : 0,
      quantidadePendentes: canFinance ? pagamentos.filter(p => p.status === 'pendente').length : 0,
      quantidadePagos: canFinance ? pagamentos.filter(p => p.status === 'pago').length : 0,
      proximosAgendamentos,
      inadimplentes: canFinance ? Object.values(inadimplentesMap) : [],
      hoje: today,
      cloudStatus: this.isCloud ? `Nuvem (${this.cloudType})` : 'Local (db.json)'
    };
  }

  // Backup / Export scoped to administration
  exportBackup(actor = null) {
    const data = this.loadData();
    const adminId = getActorAdminId(actor);
    return {
      administracao_id: adminId,
      exportadoEm: new Date().toISOString(),
      pacientes: (data.pacientes || []).filter(p => (p.administracao_id || DEFAULT_ADMIN_ID) === adminId),
      dentistas: (data.dentistas || []).filter(d => d.administracao_id === adminId),
      paciente_dentista: (data.paciente_dentista || []).filter(v => v.administracao_id === adminId),
      agendamentos: (data.agendamentos || []).filter(a => (a.administracao_id || DEFAULT_ADMIN_ID) === adminId),
      pagamentos: (data.pagamentos || []).filter(p => (p.administracao_id || DEFAULT_ADMIN_ID) === adminId),
      auditoria_logs: (data.auditoria_logs || []).filter(l => l.administracao_id === adminId)
    };
  }
}

export const db = new Database();
