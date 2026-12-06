import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';
import { db } from './database.js';
import {
  ACCESS_LEVELS,
  signToken,
  verifyToken,
  hasHealthAccess,
  hasFinanceAccess,
  isAdminAccess
} from './auth.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5000;

// Middlewares
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use(morgan('dev'));

// Static files for client (if built)
const clientDistPath = path.join(__dirname, '..', 'client', 'dist');
app.use(express.static(clientDistPath));

// --- AUTH & RBAC MIDDLEWARES ---
function extractToken(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (req.query && typeof req.query.token === 'string') {
    return req.query.token.trim();
  }
  return null;
}

function requireAuth(req, res, next) {
  const token = extractToken(req);
  const payload = verifyToken(token);
  if (!payload || !payload.userId) {
    return res.status(401).json({
      error: 'Sessão expirada ou não autenticada. Faça login novamente.'
    });
  }

  const user = db.getUserById(payload.userId);
  if (!user || user.ativo === false) {
    return res.status(401).json({
      error: 'Usuário inválido ou desativado. Faça login novamente.'
    });
  }

  req.user = user;
  next();
}

function requireHealth(req, res, next) {
  if (!hasHealthAccess(req.user.nivelAcesso)) {
    return res.status(403).json({
      error: 'Acesso negado: este recurso exige permissão do módulo Saúde ou Acesso Completo.'
    });
  }
  next();
}

function requireFinance(req, res, next) {
  if (!hasFinanceAccess(req.user.nivelAcesso)) {
    return res.status(403).json({
      error: 'Acesso negado: este recurso exige permissão do módulo Financeiro ou Acesso Completo.'
    });
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!isAdminAccess(req.user.nivelAcesso)) {
    return res.status(403).json({
      error: 'Acesso negado: recurso exclusivo para usuários com Acesso Completo (Administrador).'
    });
  }
  next();
}

// --- PUBLIC API ROUTES ---

// Login multi-usuário por nível de acesso (Completo, Saúde ou Financeiro)
app.post('/api/login', (req, res) => {
  const { username, password } = req.body || {};
  const result = db.authenticateUser(username, password);

  if (result.error) {
    return res.status(401).json({
      success: false,
      error: result.error
    });
  }

  const token = signToken({
    userId: result.user.id,
    usuario: result.user.usuario,
    nivelAcesso: result.user.nivelAcesso
  });

  return res.json({
    success: true,
    token,
    user: result.user
  });
});

// Health & System Info
app.get('/api/status', (req, res) => {
  res.json({
    status: 'ok',
    sistema: 'Dr. Nael Odontologia',
    versao: '2.0.0',
    niveisAcesso: Object.values(ACCESS_LEVELS),
    timestamp: new Date().toISOString()
  });
});

// --- PROTECTED API ROUTES ---

// Usuário logado (valida sessão e atualiza permissões)
app.get('/api/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

// Dashboard (filtrado automaticamente conforme o nível de acesso)
app.get('/api/dashboard', requireAuth, (req, res) => {
  try {
    const stats = db.getDashboardStats(req.user.nivelAcesso);
    res.json(stats);
  } catch (err) {
    console.error('Erro no dashboard:', err);
    res.status(500).json({ error: 'Erro ao carregar estatísticas do dashboard' });
  }
});

// Backup completo do banco de dados (Exclusivo Acesso Completo)
app.get('/api/backup', requireAuth, requireAdmin, (req, res) => {
  try {
    const data = db.exportBackup();
    res.setHeader(
      'Content-disposition',
      `attachment; filename=backup-consultorio-nael-${new Date().toISOString().slice(0, 10)}.json`
    );
    res.setHeader('Content-type', 'application/json');
    res.send(JSON.stringify(data, null, 2));
  } catch (err) {
    res.status(500).json({ error: 'Erro ao gerar backup' });
  }
});

// --- GESTÃO DE USUÁRIOS & NÍVEIS DE ACESSO (Exclusivo Acesso Completo) ---
app.get('/api/usuarios', requireAuth, requireAdmin, (req, res) => {
  try {
    res.json(db.getUsers());
  } catch (err) {
    res.status(500).json({ error: 'Erro ao listar usuários' });
  }
});

app.post('/api/usuarios', requireAuth, requireAdmin, (req, res) => {
  try {
    const novo = db.createUser(req.body || {});
    res.status(201).json(novo);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Erro ao criar usuário' });
  }
});

app.put('/api/usuarios/:id', requireAuth, requireAdmin, (req, res) => {
  try {
    const atualizado = db.updateUser(req.params.id, req.body || {});
    if (!atualizado) {
      return res.status(404).json({ error: 'Usuário não encontrado' });
    }
    res.json(atualizado);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Erro ao atualizar usuário' });
  }
});

app.delete('/api/usuarios/:id', requireAuth, requireAdmin, (req, res) => {
  try {
    if (req.params.id === req.user.id) {
      return res.status(400).json({ error: 'Você não pode excluir o próprio usuário enquanto estiver logado.' });
    }
    const ok = db.deleteUser(req.params.id);
    if (!ok) {
      return res.status(404).json({ error: 'Usuário não encontrado' });
    }
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Erro ao excluir usuário' });
  }
});

// --- PACIENTES ---
// Listagem: Financeiro recebe apenas dados cadastrais básicos (sem prontuário/anamnese/odontograma);
// Saúde recebe dados clínicos sem resumo financeiro; Completo recebe tudo.
app.get('/api/pacientes', requireAuth, (req, res) => {
  try {
    const { q } = req.query;
    const pacientes = db.getPacientes(q, req.user.nivelAcesso);
    res.json(pacientes);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao listar pacientes' });
  }
});

// Prontuário completo: exclusivo Saúde ou Completo
app.get('/api/pacientes/:id', requireAuth, requireHealth, (req, res) => {
  try {
    const paciente = db.getPacienteById(req.params.id, req.user.nivelAcesso);
    if (!paciente) {
      return res.status(404).json({ error: 'Paciente não encontrado' });
    }
    res.json(paciente);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao buscar paciente' });
  }
});

app.post('/api/pacientes', requireAuth, requireHealth, (req, res) => {
  try {
    const novo = db.createPaciente(req.body);
    res.status(201).json(novo);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao cadastrar paciente' });
  }
});

app.put('/api/pacientes/:id', requireAuth, requireHealth, (req, res) => {
  try {
    const atualizado = db.updatePaciente(req.params.id, req.body);
    if (!atualizado) {
      return res.status(404).json({ error: 'Paciente não encontrado' });
    }
    res.json(atualizado);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao atualizar paciente' });
  }
});

app.delete('/api/pacientes/:id', requireAuth, requireHealth, (req, res) => {
  try {
    db.deletePaciente(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao remover paciente' });
  }
});

// Evolução Clínica (Saúde ou Completo)
app.post('/api/pacientes/:id/evolucoes', requireAuth, requireHealth, (req, res) => {
  try {
    const evolucao = db.addEvolucao(req.params.id, req.body, req.user.nivelAcesso);
    if (!evolucao) {
      return res.status(404).json({ error: 'Paciente não encontrado' });
    }
    res.status(201).json(evolucao);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao registrar evolução clínica' });
  }
});

// Odontograma (Saúde ou Completo)
app.post('/api/pacientes/:id/odontograma', requireAuth, requireHealth, (req, res) => {
  try {
    const { dente, status, nota } = req.body;
    const odontograma = db.updateOdontograma(req.params.id, dente, status, nota);
    if (!odontograma) {
      return res.status(404).json({ error: 'Paciente não encontrado' });
    }
    res.json(odontograma);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao atualizar odontograma' });
  }
});

// Fotos e Exames Clínicos do Paciente (Saúde ou Completo)
app.post('/api/pacientes/:id/fotos', requireAuth, requireHealth, (req, res) => {
  try {
    const { imagem, titulo, categoria, notas, data } = req.body || {};
    if (!imagem) {
      return res.status(400).json({ error: 'Nenhuma imagem foi informada.' });
    }
    const foto = db.addFoto(req.params.id, {
      imagem,
      titulo,
      categoria,
      notas,
      data,
      profissional: req.user.nome
    });
    if (!foto) {
      return res.status(404).json({ error: 'Paciente não encontrado.' });
    }
    res.status(201).json(foto);
  } catch (err) {
    console.error('Erro ao salvar foto:', err);
    res.status(500).json({ error: 'Erro ao salvar foto no prontuário' });
  }
});

app.delete('/api/pacientes/:id/fotos/:fotoId', requireAuth, requireHealth, (req, res) => {
  try {
    const ok = db.deleteFoto(req.params.id, req.params.fotoId);
    if (!ok) {
      return res.status(404).json({ error: 'Foto não encontrada.' });
    }
    res.json({ success: true });
  } catch (err) {
    console.error('Erro ao excluir foto:', err);
    res.status(500).json({ error: 'Erro ao excluir foto' });
  }
});

// --- AGENDAMENTOS (Saúde ou Completo) ---
app.get('/api/agendamentos', requireAuth, requireHealth, (req, res) => {
  try {
    const agendamentos = db.getAgendamentos(req.query, req.user.nivelAcesso);
    res.json(agendamentos);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao buscar agendamentos' });
  }
});

app.post('/api/agendamentos', requireAuth, requireHealth, (req, res) => {
  try {
    const novo = db.createAgendamento(req.body, req.user.nivelAcesso);
    res.status(201).json(novo);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao criar agendamento' });
  }
});

app.put('/api/agendamentos/:id', requireAuth, requireHealth, (req, res) => {
  try {
    const atualizado = db.updateAgendamento(req.params.id, req.body);
    if (!atualizado) {
      return res.status(404).json({ error: 'Agendamento não encontrado' });
    }
    res.json(atualizado);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao atualizar agendamento' });
  }
});

app.delete('/api/agendamentos/:id', requireAuth, requireHealth, (req, res) => {
  try {
    db.deleteAgendamento(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao excluir agendamento' });
  }
});

// --- FINANCEIRO / PAGAMENTOS (Financeiro ou Completo) ---
app.get('/api/pagamentos', requireAuth, requireFinance, (req, res) => {
  try {
    const pagamentos = db.getPagamentos(req.query);
    res.json(pagamentos);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao listar pagamentos' });
  }
});

app.post('/api/pagamentos', requireAuth, requireFinance, (req, res) => {
  try {
    const novo = db.createPagamento(req.body);
    res.status(201).json(novo);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao lançar pagamento' });
  }
});

app.put('/api/pagamentos/:id', requireAuth, requireFinance, (req, res) => {
  try {
    const atualizado = db.updatePagamento(req.params.id, req.body);
    if (!atualizado) {
      return res.status(404).json({ error: 'Pagamento não encontrado' });
    }
    res.json(atualizado);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao atualizar pagamento' });
  }
});

app.put('/api/pagamentos/:id/pagar', requireAuth, requireFinance, (req, res) => {
  try {
    const pago = db.marcarComoPago(req.params.id, req.body);
    if (!pago) {
      return res.status(404).json({ error: 'Pagamento não encontrado' });
    }
    res.json(pago);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao dar baixa no pagamento' });
  }
});

app.delete('/api/pagamentos/:id', requireAuth, requireFinance, (req, res) => {
  try {
    db.deletePagamento(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao excluir pagamento' });
  }
});

// Fallback to client SPA in production
app.use((req, res, next) => {
  if (req.method === 'GET' && !req.path.startsWith('/api')) {
    const indexPath = path.join(clientDistPath, 'index.html');
    return res.sendFile(indexPath, (err) => {
      if (err) {
        res.status(404).send('Servidor Dr. Nael Odontologia rodando.');
      }
    });
  }
  next();
});

function getLocalIp() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    if (
      name.toLowerCase().includes('wsl') ||
      name.toLowerCase().includes('vethernet') ||
      name.toLowerCase().includes('radmin') ||
      name.toLowerCase().includes('virtual')
    ) {
      continue;
    }
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return '192.168.100.179';
}

const localIp = getLocalIp();

app.listen(PORT, '0.0.0.0', () => {
  console.log(`=======================================================`);
  console.log(`🦷 Dr. Nael Odontologia - Servidor Ativo`);
  console.log(`💻 No Computador: http://localhost:${PORT}`);
  console.log(`📱 No Smartphone (mesmo Wi-Fi): http://${localIp}:${PORT}`);
  console.log(`=======================================================`);
});
