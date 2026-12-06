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
      error: 'Usuário inválido ou desativado. Contate a administração.'
    });
  }

  req.user = user;
  next();
}

function requirePasswordChanged(req, res, next) {
  if (req.user?.mustChangePassword) {
    return res.status(403).json({
      code: 'PASSWORD_CHANGE_REQUIRED',
      error: 'Você precisa trocar sua senha temporária antes de acessar o sistema.'
    });
  }
  next();
}

function requireHealth(req, res, next) {
  if (!hasHealthAccess(req.user.nivelAcesso)) {
    return res.status(403).json({
      error: 'Acesso negado: este recurso exige permissão do Modo Clínico ou Modo Completo.'
    });
  }
  next();
}

function requireAdministrativo(req, res, next) {
  if (!hasFinanceAccess(req.user.nivelAcesso)) {
    return res.status(403).json({
      error: 'Acesso negado: este recurso exige permissão do Modo Administrativo ou Modo Completo.'
    });
  }
  next();
}

function requireCompleto(req, res, next) {
  if (!isAdminAccess(req.user.nivelAcesso)) {
    return res.status(403).json({
      error: 'Acesso negado: recurso exclusivo para usuários do Modo Completo.'
    });
  }
  next();
}

// --- PUBLIC API ROUTES ---

// Login multi-usuário (aceita login ou e-mail)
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
    nivelAcesso: result.user.nivelAcesso,
    administracao_id: result.user.administracao_id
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
    versao: '3.0.0',
    niveisAcesso: Object.values(ACCESS_LEVELS),
    timestamp: new Date().toISOString()
  });
});

// --- AUTHENTICATED ROUTES (ALLOWED EVEN BEFORE PASSWORD CHANGE) ---

app.get('/api/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

app.post('/api/auth/change-password', requireAuth, (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    const updatedUser = db.changeOwnPassword(req.user.id, currentPassword, newPassword);
    res.json({
      success: true,
      user: updatedUser
    });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Erro ao alterar senha.' });
  }
});

// --- PROTECTED ROUTES (REQUIRE PASSWORD CHANGED) ---

// Dashboard (filtrado automaticamente conforme nível de acesso, administração e dentista)
app.get('/api/dashboard', requireAuth, requirePasswordChanged, (req, res) => {
  try {
    const stats = db.getDashboardStats(req.user);
    res.json(stats);
  } catch (err) {
    console.error('Erro no dashboard:', err);
    res.status(500).json({ error: 'Erro ao carregar estatísticas do dashboard' });
  }
});

// Auditoria (Modo Administrativo ou Modo Completo — isolado por administracao_id)
app.get('/api/auditoria', requireAuth, requirePasswordChanged, requireAdministrativo, (req, res) => {
  try {
    const logs = db.getAuditoriaLogs(req.user, req.query);
    res.json(logs);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao carregar logs de auditoria' });
  }
});

// Backup completo da administração (Exclusivo Modo Completo)
app.get('/api/backup', requireAuth, requirePasswordChanged, requireCompleto, (req, res) => {
  try {
    const data = db.exportBackup(req.user);
    res.setHeader(
      'Content-disposition',
      `attachment; filename=backup-consultorio-${new Date().toISOString().slice(0, 10)}.json`
    );
    res.setHeader('Content-type', 'application/json');
    res.send(JSON.stringify(data, null, 2));
  } catch (err) {
    res.status(500).json({ error: 'Erro ao gerar backup' });
  }
});

// --- FUNCIONALIDADE A: DENTISTAS AFILIADOS (Modo Administrativo ou Modo Completo) ---
app.get('/api/dentistas', requireAuth, requirePasswordChanged, requireAdministrativo, (req, res) => {
  try {
    const dentistas = db.getDentistas(req.user, req.query);
    res.json(dentistas);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao listar dentistas' });
  }
});

app.get('/api/dentistas/:id', requireAuth, requirePasswordChanged, requireAdministrativo, (req, res) => {
  try {
    const dent = db.getDentistaById(req.user, req.params.id);
    if (!dent) {
      return res.status(404).json({ error: 'Dentista não encontrado nesta administração.' });
    }
    res.json(dent);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao buscar dentista' });
  }
});

app.post('/api/dentistas', requireAuth, requirePasswordChanged, requireAdministrativo, (req, res) => {
  try {
    const created = db.createDentista(req.user, req.body || {});
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Erro ao cadastrar dentista' });
  }
});

app.put('/api/dentistas/:id', requireAuth, requirePasswordChanged, requireAdministrativo, (req, res) => {
  try {
    const updated = db.updateDentista(req.user, req.params.id, req.body || {});
    if (!updated) {
      return res.status(404).json({ error: 'Dentista não encontrado nesta administração.' });
    }
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Erro ao atualizar dentista' });
  }
});

app.post('/api/dentistas/:id/redefinir-senha', requireAuth, requirePasswordChanged, requireAdministrativo, (req, res) => {
  try {
    const result = db.resetDentistaPassword(req.user, req.params.id);
    if (!result) {
      return res.status(404).json({ error: 'Dentista não encontrado nesta administração.' });
    }
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Erro ao redefinir senha do dentista' });
  }
});

// --- FUNCIONALIDADE B: VÍNCULOS PACIENTE <-> DENTISTA (Modo Administrativo ou Modo Completo) ---
app.post('/api/pacientes/:id/dentistas', requireAuth, requirePasswordChanged, requireAdministrativo, (req, res) => {
  try {
    const result = db.atribuirDentistaPaciente(req.user, req.params.id, req.body || {});
    res.status(201).json(result);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Erro ao vincular dentista ao paciente' });
  }
});

app.delete('/api/paciente-dentista/:vinculoId', requireAuth, requirePasswordChanged, requireAdministrativo, (req, res) => {
  try {
    const motivo = (req.body && req.body.motivo) || (req.query && req.query.motivo) || '';
    const result = db.removerVinculoDentista(req.user, req.params.vinculoId, { motivo });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Erro ao remover vínculo do dentista' });
  }
});

// --- GESTÃO DE USUÁRIOS & NÍVEIS DE ACESSO (Exclusivo Modo Completo) ---
app.get('/api/usuarios', requireAuth, requirePasswordChanged, requireCompleto, (req, res) => {
  try {
    res.json(db.getUsers(req.user));
  } catch (err) {
    res.status(500).json({ error: 'Erro ao listar usuários' });
  }
});

app.post('/api/usuarios', requireAuth, requirePasswordChanged, requireCompleto, (req, res) => {
  try {
    const novo = db.createUser(req.body || {}, req.user);
    res.status(201).json(novo);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Erro ao criar usuário' });
  }
});

app.put('/api/usuarios/:id', requireAuth, requirePasswordChanged, requireCompleto, (req, res) => {
  try {
    const atualizado = db.updateUser(req.params.id, req.body || {}, req.user);
    if (!atualizado) {
      return res.status(404).json({ error: 'Usuário não encontrado' });
    }
    res.json(atualizado);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Erro ao atualizar usuário' });
  }
});

app.delete('/api/usuarios/:id', requireAuth, requirePasswordChanged, requireCompleto, (req, res) => {
  try {
    if (req.params.id === req.user.id) {
      return res.status(400).json({ error: 'Você não pode excluir o próprio usuário enquanto estiver logado.' });
    }
    const ok = db.deleteUser(req.params.id, req.user);
    if (!ok) {
      return res.status(404).json({ error: 'Usuário não encontrado' });
    }
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Erro ao excluir usuário' });
  }
});

// --- PACIENTES ---
app.get('/api/pacientes', requireAuth, requirePasswordChanged, (req, res) => {
  try {
    const { q, dentistaId } = req.query;
    const pacientes = db.getPacientes(q, req.user, { dentistaId });
    res.json(pacientes);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao listar pacientes' });
  }
});

// Prontuário clínico completo: exclusivo Modo Clínico ou Modo Completo (e dentista só acessa seus vinculados!)
app.get('/api/pacientes/:id', requireAuth, requirePasswordChanged, requireHealth, (req, res) => {
  try {
    const paciente = db.getPacienteById(req.params.id, req.user);
    if (!paciente) {
      return res.status(404).json({ error: 'Paciente não encontrado' });
    }
    if (paciente.__forbidden) {
      return res.status(403).json({
        error: 'Acesso negado: este paciente não está vinculado a você.'
      });
    }
    res.json(paciente);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao buscar paciente' });
  }
});

// Cadastro de paciente: permitido tanto na recepção/Administrativo quanto no Clínico/Completo
app.post('/api/pacientes', requireAuth, requirePasswordChanged, (req, res) => {
  try {
    const novo = db.createPaciente(req.body || {}, req.user);
    res.status(201).json(novo);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Erro ao cadastrar paciente' });
  }
});

app.put('/api/pacientes/:id', requireAuth, requirePasswordChanged, requireHealth, (req, res) => {
  try {
    const atualizado = db.updatePaciente(req.params.id, req.body, req.user);
    if (!atualizado) {
      return res.status(404).json({ error: 'Paciente não encontrado' });
    }
    if (atualizado.__forbidden) {
      return res.status(403).json({ error: 'Acesso negado a este paciente.' });
    }
    res.json(atualizado);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao atualizar paciente' });
  }
});

app.delete('/api/pacientes/:id', requireAuth, requirePasswordChanged, requireHealth, (req, res) => {
  try {
    const ok = db.deletePaciente(req.params.id, req.user);
    if (ok && ok.__forbidden) {
      return res.status(403).json({ error: 'Acesso negado a este paciente.' });
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao remover paciente' });
  }
});

// Evolução Clínica (Modo Clínico ou Completo)
app.post('/api/pacientes/:id/evolucoes', requireAuth, requirePasswordChanged, requireHealth, (req, res) => {
  try {
    const evolucao = db.addEvolucao(req.params.id, req.body, req.user);
    if (!evolucao) {
      return res.status(404).json({ error: 'Paciente não encontrado' });
    }
    if (evolucao.__forbidden) {
      return res.status(403).json({ error: 'Acesso negado a este paciente.' });
    }
    res.status(201).json(evolucao);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao registrar evolução clínica' });
  }
});

// Odontograma (Modo Clínico ou Completo)
app.post('/api/pacientes/:id/odontograma', requireAuth, requirePasswordChanged, requireHealth, (req, res) => {
  try {
    const { dente, status, nota } = req.body;
    const odontograma = db.updateOdontograma(req.params.id, dente, status, nota, req.user);
    if (!odontograma) {
      return res.status(404).json({ error: 'Paciente não encontrado' });
    }
    if (odontograma.__forbidden) {
      return res.status(403).json({ error: 'Acesso negado a este paciente.' });
    }
    res.json(odontograma);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao atualizar odontograma' });
  }
});

// Fotos e Exames Clínicos (Modo Clínico ou Completo)
app.post('/api/pacientes/:id/fotos', requireAuth, requirePasswordChanged, requireHealth, (req, res) => {
  try {
    const { imagem, titulo, categoria, notas, data } = req.body || {};
    if (!imagem) {
      return res.status(400).json({ error: 'Nenhuma imagem foi informada.' });
    }
    const foto = db.addFoto(
      req.params.id,
      { imagem, titulo, categoria, notas, data, profissional: req.user.nome },
      req.user
    );
    if (!foto) {
      return res.status(404).json({ error: 'Paciente não encontrado.' });
    }
    if (foto.__forbidden) {
      return res.status(403).json({ error: 'Acesso negado a este paciente.' });
    }
    res.status(201).json(foto);
  } catch (err) {
    console.error('Erro ao salvar foto:', err);
    res.status(500).json({ error: 'Erro ao salvar foto no prontuário' });
  }
});

app.delete('/api/pacientes/:id/fotos/:fotoId', requireAuth, requirePasswordChanged, requireHealth, (req, res) => {
  try {
    const ok = db.deleteFoto(req.params.id, req.params.fotoId, req.user);
    if (ok && ok.__forbidden) {
      return res.status(403).json({ error: 'Acesso negado a este paciente.' });
    }
    if (!ok) {
      return res.status(404).json({ error: 'Foto não encontrada.' });
    }
    res.json({ success: true });
  } catch (err) {
    console.error('Erro ao excluir foto:', err);
    res.status(500).json({ error: 'Erro ao excluir foto' });
  }
});

// --- AGENDAMENTOS (Modo Clínico ou Completo) ---
app.get('/api/agendamentos', requireAuth, requirePasswordChanged, requireHealth, (req, res) => {
  try {
    const agendamentos = db.getAgendamentos(req.query, req.user);
    res.json(agendamentos);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao buscar agendamentos' });
  }
});

app.post('/api/agendamentos', requireAuth, requirePasswordChanged, requireHealth, (req, res) => {
  try {
    const novo = db.createAgendamento(req.body, req.user);
    res.status(201).json(novo);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Erro ao criar agendamento' });
  }
});

app.put('/api/agendamentos/:id', requireAuth, requirePasswordChanged, requireHealth, (req, res) => {
  try {
    const atualizado = db.updateAgendamento(req.params.id, req.body, req.user);
    if (!atualizado) {
      return res.status(404).json({ error: 'Agendamento não encontrado' });
    }
    if (atualizado.__forbidden) {
      return res.status(403).json({ error: 'Acesso negado a este agendamento.' });
    }
    res.json(atualizado);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao atualizar agendamento' });
  }
});

app.delete('/api/agendamentos/:id', requireAuth, requirePasswordChanged, requireHealth, (req, res) => {
  try {
    const ok = db.deleteAgendamento(req.params.id, req.user);
    if (ok && ok.__forbidden) {
      return res.status(403).json({ error: 'Acesso negado a este agendamento.' });
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao excluir agendamento' });
  }
});

// --- FINANCEIRO / PAGAMENTOS (Modo Administrativo ou Completo) ---
app.get('/api/pagamentos', requireAuth, requirePasswordChanged, requireAdministrativo, (req, res) => {
  try {
    const pagamentos = db.getPagamentos(req.query, req.user);
    res.json(pagamentos);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao listar pagamentos' });
  }
});

app.post('/api/pagamentos', requireAuth, requirePasswordChanged, requireAdministrativo, (req, res) => {
  try {
    const novo = db.createPagamento(req.body, req.user);
    res.status(201).json(novo);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Erro ao lançar pagamento' });
  }
});

app.put('/api/pagamentos/:id', requireAuth, requirePasswordChanged, requireAdministrativo, (req, res) => {
  try {
    const atualizado = db.updatePagamento(req.params.id, req.body, req.user);
    if (!atualizado) {
      return res.status(404).json({ error: 'Pagamento não encontrado' });
    }
    res.json(atualizado);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao atualizar pagamento' });
  }
});

app.put('/api/pagamentos/:id/pagar', requireAuth, requirePasswordChanged, requireAdministrativo, (req, res) => {
  try {
    const pago = db.marcarComoPago(req.params.id, req.body, req.user);
    if (!pago) {
      return res.status(404).json({ error: 'Pagamento não encontrado' });
    }
    res.json(pago);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao dar baixa no pagamento' });
  }
});

app.delete('/api/pagamentos/:id', requireAuth, requirePasswordChanged, requireAdministrativo, (req, res) => {
  try {
    db.deletePagamento(req.params.id, req.user);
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
