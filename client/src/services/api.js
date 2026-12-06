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
    throw new Error(data?.error || fallbackMessage);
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

  getBackupDownloadUrl: () => {
    const token = getToken();
    return `${API_BASE}/backup?token=${encodeURIComponent(token)}`;
  },

  // Gestão de Usuários & Acessos (Exclusivo Acesso Completo)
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
  getPacientes: async (q = '') => {
    const url = q ? `${API_BASE}/pacientes?q=${encodeURIComponent(q)}` : `${API_BASE}/pacientes`;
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
