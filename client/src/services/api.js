const API_BASE = '/api';

let onUnauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  onUnauthorizedHandler = handler;
}

function getToken() {
  try {
    return localStorage.getItem('drnael_auth_token') || '';
  } catch {
    return '';
  }
}

async function authFetch(url, options = {}) {
  const token = getToken();
  const headers = {
    ...(options.headers || {})
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, { ...options, headers });

  if (res.status === 401 && onUnauthorizedHandler) {
    onUnauthorizedHandler();
  }

  return res;
}

async function parseJsonOrThrow(res, fallbackMessage) {
  let data = null;
  try {
    data = await res.json();
  } catch {
    // ignore non-json
  }
  if (!res.ok) {
    const err = new Error(data?.error || fallbackMessage);
    if (data?.code) err.code = data.code;
    throw err;
  }
  return data;
}

export const api = {
  // Autenticação
  login: async (username, password) => {
    const res = await fetch(`${API_BASE}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    return parseJsonOrThrow(res, 'Falha ao autenticar.');
  },

  getMe: async () => {
    const res = await authFetch(`${API_BASE}/me`);
    return parseJsonOrThrow(res, 'Sessão inválida.');
  },

  changePassword: async (currentPassword, newPassword) => {
    const res = await authFetch(`${API_BASE}/auth/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword, newPassword })
    });
    return parseJsonOrThrow(res, 'Falha ao alterar senha.');
  },

  getBackupDownloadUrl: () => {
    const token = getToken();
    return `${API_BASE}/backup?token=${encodeURIComponent(token)}`;
  },

  // Auditoria (Modo Administrativo / Completo)
  getAuditoria: async (filtros = {}) => {
    const params = new URLSearchParams();
    if (filtros.entidade) params.append('entidade', filtros.entidade);
    if (filtros.entidade_id) params.append('entidade_id', filtros.entidade_id);
    if (filtros.limit) params.append('limit', filtros.limit);
    const qs = params.toString();
    const res = await authFetch(qs ? `${API_BASE}/auditoria?${qs}` : `${API_BASE}/auditoria`);
    return parseJsonOrThrow(res, 'Falha ao carregar histórico de auditoria');
  },

  // Funcionalidade A: Dentistas Afiliados (Modo Administrativo / Completo)
  getDentistas: async (filtros = {}) => {
    const params = new URLSearchParams();
    if (filtros.q) params.append('q', filtros.q);
    if (filtros.status) params.append('status', filtros.status);
    if (filtros.especialidade) params.append('especialidade', filtros.especialidade);
    const qs = params.toString();
    const res = await authFetch(qs ? `${API_BASE}/dentistas?${qs}` : `${API_BASE}/dentistas`);
    return parseJsonOrThrow(res, 'Falha ao carregar dentistas');
  },

  createDentista: async (data) => {
    const res = await authFetch(`${API_BASE}/dentistas`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    return parseJsonOrThrow(res, 'Falha ao cadastrar dentista');
  },

  updateDentista: async (id, data) => {
    const res = await authFetch(`${API_BASE}/dentistas/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    return parseJsonOrThrow(res, 'Falha ao atualizar dentista');
  },

  resetDentistaPassword: async (id) => {
    const res = await authFetch(`${API_BASE}/dentistas/${id}/redefinir-senha`, {
      method: 'POST'
    });
    return parseJsonOrThrow(res, 'Falha ao redefinir senha do dentista');
  },

  // Funcionalidade B: Vínculos Paciente <-> Dentista (Modo Administrativo / Completo)
  atribuirDentistaPaciente: async (pacienteId, data) => {
    const res = await authFetch(`${API_BASE}/pacientes/${pacienteId}/dentistas`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    return parseJsonOrThrow(res, 'Falha ao atribuir/transferir dentista');
  },

  removerVinculoDentista: async (vinculoId, motivo = '') => {
    const res = await authFetch(`${API_BASE}/paciente-dentista/${vinculoId}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ motivo })
    });
    return parseJsonOrThrow(res, 'Falha ao remover vínculo');
  },

  // Gestão de Usuários & Acessos (Exclusivo Modo Completo)
  getUsuarios: async () => {
    const res = await authFetch(`${API_BASE}/usuarios`);
    return parseJsonOrThrow(res, 'Falha ao carregar usuários');
  },

  createUsuario: async (data) => {
    const res = await authFetch(`${API_BASE}/usuarios`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    return parseJsonOrThrow(res, 'Falha ao cadastrar usuário');
  },

  updateUsuario: async (id, data) => {
    const res = await authFetch(`${API_BASE}/usuarios/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    return parseJsonOrThrow(res, 'Falha ao atualizar usuário');
  },

  deleteUsuario: async (id) => {
    const res = await authFetch(`${API_BASE}/usuarios/${id}`, {
      method: 'DELETE'
    });
    return parseJsonOrThrow(res, 'Falha ao excluir usuário');
  },

  // Dashboard
  getDashboard: async () => {
    const res = await authFetch(`${API_BASE}/dashboard`);
    return parseJsonOrThrow(res, 'Falha ao carregar dashboard');
  },

  // Pacientes
  getPacientes: async (qOrFiltros = '') => {
    const params = new URLSearchParams();
    if (typeof qOrFiltros === 'string') {
      if (qOrFiltros) params.append('q', qOrFiltros);
    } else if (qOrFiltros && typeof qOrFiltros === 'object') {
      if (qOrFiltros.q) params.append('q', qOrFiltros.q);
      if (qOrFiltros.dentistaId) params.append('dentistaId', qOrFiltros.dentistaId);
    }
    const qs = params.toString();
    const url = qs ? `${API_BASE}/pacientes?${qs}` : `${API_BASE}/pacientes`;
    const res = await authFetch(url);
    return parseJsonOrThrow(res, 'Falha ao carregar pacientes');
  },

  getPacienteById: async (id) => {
    const res = await authFetch(`${API_BASE}/pacientes/${id}`);
    return parseJsonOrThrow(res, 'Falha ao buscar detalhes do paciente');
  },

  createPaciente: async (data) => {
    const res = await authFetch(`${API_BASE}/pacientes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    return parseJsonOrThrow(res, 'Falha ao criar paciente');
  },

  updatePaciente: async (id, data) => {
    const res = await authFetch(`${API_BASE}/pacientes/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    return parseJsonOrThrow(res, 'Falha ao atualizar paciente');
  },

  deletePaciente: async (id) => {
    const res = await authFetch(`${API_BASE}/pacientes/${id}`, { method: 'DELETE' });
    return parseJsonOrThrow(res, 'Falha ao excluir paciente');
  },

  addEvolucao: async (pacienteId, data) => {
    const res = await authFetch(`${API_BASE}/pacientes/${pacienteId}/evolucoes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    return parseJsonOrThrow(res, 'Falha ao adicionar evolução');
  },

  updateOdontograma: async (pacienteId, { dente, status, nota }) => {
    const res = await authFetch(`${API_BASE}/pacientes/${pacienteId}/odontograma`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dente, status, nota })
    });
    return parseJsonOrThrow(res, 'Falha ao atualizar dente no odontograma');
  },

  // Fotos do Paciente (Prontuário)
  addFoto: async (pacienteId, data) => {
    const res = await authFetch(`${API_BASE}/pacientes/${pacienteId}/fotos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    return parseJsonOrThrow(res, 'Falha ao salvar foto');
  },

  deleteFoto: async (pacienteId, fotoId) => {
    const res = await authFetch(`${API_BASE}/pacientes/${pacienteId}/fotos/${fotoId}`, {
      method: 'DELETE'
    });
    return parseJsonOrThrow(res, 'Falha ao excluir foto');
  },

  // Agendamentos
  getAgendamentos: async (filtros = {}) => {
    const params = new URLSearchParams();
    if (filtros.data) params.append('data', filtros.data);
    if (filtros.status) params.append('status', filtros.status);
    if (filtros.pacienteId) params.append('pacienteId', filtros.pacienteId);

    const qs = params.toString();
    const url = qs ? `${API_BASE}/agendamentos?${qs}` : `${API_BASE}/agendamentos`;
    const res = await authFetch(url);
    return parseJsonOrThrow(res, 'Falha ao carregar agendamentos');
  },

  createAgendamento: async (data) => {
    const res = await authFetch(`${API_BASE}/agendamentos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    return parseJsonOrThrow(res, 'Falha ao criar agendamento');
  },

  updateAgendamento: async (id, data) => {
    const res = await authFetch(`${API_BASE}/agendamentos/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    return parseJsonOrThrow(res, 'Falha ao atualizar agendamento');
  },

  deleteAgendamento: async (id) => {
    const res = await authFetch(`${API_BASE}/agendamentos/${id}`, { method: 'DELETE' });
    return parseJsonOrThrow(res, 'Falha ao excluir agendamento');
  },

  // Financeiro / Pagamentos
  getPagamentos: async (filtros = {}) => {
    const params = new URLSearchParams();
    if (filtros.status) params.append('status', filtros.status);
    if (filtros.pacienteId) params.append('pacienteId', filtros.pacienteId);

    const qs = params.toString();
    const url = qs ? `${API_BASE}/pagamentos?${qs}` : `${API_BASE}/pagamentos`;
    const res = await authFetch(url);
    return parseJsonOrThrow(res, 'Falha ao carregar pagamentos');
  },

  createPagamento: async (data) => {
    const res = await authFetch(`${API_BASE}/pagamentos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    return parseJsonOrThrow(res, 'Falha ao criar pagamento');
  },

  marcarComoPago: async (id, data = {}) => {
    const res = await authFetch(`${API_BASE}/pagamentos/${id}/pagar`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    return parseJsonOrThrow(res, 'Falha ao dar baixa no pagamento');
  },

  deletePagamento: async (id) => {
    const res = await authFetch(`${API_BASE}/pagamentos/${id}`, { method: 'DELETE' });
    return parseJsonOrThrow(res, 'Falha ao excluir pagamento');
  }
};
