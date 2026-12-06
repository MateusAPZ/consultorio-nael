import React, { useState, useEffect, useCallback } from 'react';
import {
  Stethoscope, UserPlus, Search, Edit3, Power, KeyRound, Users,
  CheckCircle2, XCircle, Mail, Phone, Award, Shield, X, Check,
  Copy, AlertCircle, Camera, History, MessageSquare
} from 'lucide-react';
import { api } from '../services/api';
import { getInitials } from '../utils/access';
import { getWhatsAppLink } from '../utils/formatters';

const UFS_BRASIL = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO',
  'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI',
  'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'
];

const ESPECIALIDADES = [
  'Clínico Geral',
  'Ortodontia',
  'Implantodontia',
  'Endodontia',
  'Periodontia',
  'Prótese Dentária',
  'Odontopediatria',
  'Cirurgia Bucomaxilofacial',
  'Estética Dental',
  'Harmonização Orofacial'
];

const EMPTY_FORM = {
  nome: '',
  cpf: '',
  cro: '',
  cro_uf: 'SP',
  especialidade: 'Clínico Geral',
  email: '',
  telefone: '',
  status: 'ativo',
  foto: '',
  verTodosPacientes: false
};

function compressAvatarFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 240;
        let w = img.width;
        let h = img.height;
        if (w > h && w > maxDim) {
          h = Math.round((h * maxDim) / w);
          w = maxDim;
        } else if (h >= w && h > maxDim) {
          w = Math.round((w * maxDim) / h);
          h = maxDim;
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function formatDateTimeBR(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return iso;
  }
}

export default function DentistasView() {
  const [dentistas, setDentistas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters
  const [busca, setBusca] = useState('');
  const [filtroStatus, setFiltroStatus] = useState('todos');
  const [filtroEspecialidade, setFiltroEspecialidade] = useState('todas');

  // Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDentista, setEditingDentista] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Temporary credentials display modal
  const [credenciaisModal, setCredenciaisModal] = useState(null);
  const [copied, setCopied] = useState(false);

  // Audit Log modal
  const [auditModalOpen, setAuditModalOpen] = useState(false);
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditLoading, setAuditLoading] = useState(false);

  const fetchDentistas = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const list = await api.getDentistas({
        q: busca,
        status: filtroStatus,
        especialidade: filtroEspecialidade
      });
      setDentistas(list);
    } catch (err) {
      setError(err.message || 'Erro ao carregar dentistas.');
    } finally {
      setLoading(false);
    }
  }, [busca, filtroStatus, filtroEspecialidade]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchDentistas();
    }, 150);
    return () => clearTimeout(timer);
  }, [fetchDentistas]);

  const openCreateModal = () => {
    setEditingDentista(null);
    setFormData(EMPTY_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (dent) => {
    setEditingDentista(dent);
    setFormData({
      nome: dent.nome || '',
      cpf: dent.cpf || '',
      cro: dent.cro || '',
      cro_uf: dent.cro_uf || 'SP',
      especialidade: dent.especialidade || 'Clínico Geral',
      email: dent.email || '',
      telefone: dent.telefone || '',
      status: dent.status || 'ativo',
      foto: dent.foto || '',
      verTodosPacientes: Boolean(dent.verTodosPacientes)
    });
    setFormError('');
    setModalOpen(true);
  };

  const handlePhotoChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressAvatarFile(file);
      setFormData(prev => ({ ...prev, foto: dataUrl }));
    } catch {
      setFormError('Não foi possível processar a imagem selecionada.');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      if (editingDentista) {
        await api.updateDentista(editingDentista.id, formData);
        setModalOpen(false);
      } else {
        const created = await api.createDentista(formData);
        setModalOpen(false);
        setCopied(false);
        setCredenciaisModal({
          titulo: 'Dentista Cadastrado com Sucesso!',
          subtitulo: 'Um usuário no Modo Clínico foi criado automaticamente. Envie estas credenciais ao dentista — ele será obrigado a trocar a senha no primeiro login.',
          nome: created.dentista.nome,
          email: created.dentista.email,
          telefone: created.dentista.telefone,
          cro: created.dentista.cro_completo,
          senhaTemporaria: created.senhaTemporaria
        });
      }
      await fetchDentistas();
    } catch (err) {
      setFormError(err.message || 'Erro ao salvar dentista.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (dent) => {
    const nextStatus = dent.status === 'ativo' ? 'inativo' : 'ativo';
    const msg =
      nextStatus === 'inativo'
        ? `Desativar o dentista "${dent.nome}"?\n\nEle perderá acesso imediatamente, mas todo o histórico de pacientes será preservado.`
        : `Reativar o acesso do dentista "${dent.nome}"?`;
    if (!window.confirm(msg)) return;

    try {
      setError('');
      await api.updateDentista(dent.id, { status: nextStatus });
      await fetchDentistas();
    } catch (err) {
      setError(err.message || 'Erro ao alterar status.');
    }
  };

  const handleResetPassword = async (dent) => {
    if (!window.confirm(`Gerar uma nova senha temporária para "${dent.nome}"?\n\nO dentista precisará definir uma nova senha no próximo login.`)) {
      return;
    }
    try {
      setError('');
      const res = await api.resetDentistaPassword(dent.id);
      setCopied(false);
      setCredenciaisModal({
        titulo: 'Senha Redefinida com Sucesso!',
        subtitulo: 'Uma nova senha temporária foi gerada. O dentista será obrigado a trocá-la no próximo acesso.',
        nome: res.dentista.nome,
        email: res.dentista.email,
        telefone: res.dentista.telefone,
        cro: res.dentista.cro_completo,
        senhaTemporaria: res.senhaTemporaria
      });
      await fetchDentistas();
    } catch (err) {
      setError(err.message || 'Erro ao redefinir senha.');
    }
  };

  const handleOpenAudit = async () => {
    setAuditModalOpen(true);
    setAuditLoading(true);
    try {
      const logs = await api.getAuditoria({ entidade: 'dentista', limit: 80 });
      setAuditLogs(logs);
    } catch (err) {
      console.error(err);
    } finally {
      setAuditLoading(false);
    }
  };

  const handleCopyCredentials = () => {
    if (!credenciaisModal) return;
    const text = `Acesso ao Sistema Odontológico\nProfissional: ${credenciaisModal.nome}\nLogin (E-mail): ${credenciaisModal.email}\nSenha temporária: ${credenciaisModal.senhaTemporaria}\n(No primeiro acesso será solicitada a troca de senha.)`;
    navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const totalAtivos = dentistas.filter(d => d.status === 'ativo').length;
  const totalInativos = dentistas.filter(d => d.status === 'inativo').length;
  const especialidadesDisponiveis = Array.from(
    new Set([...ESPECIALIDADES, ...dentistas.map(d => d.especialidade).filter(Boolean)])
  );

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 mb-0.5">
            Administração &gt; Dentistas
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <Stethoscope className="w-6 h-6 text-emerald-600" />
            <span>Dentistas Afiliados</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Cadastre dentistas vinculados à sua administração com criação automática de login no Modo Clínico
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center">
          <button
            type="button"
            onClick={handleOpenAudit}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-bold text-xs shadow-sm transition-all cursor-pointer"
          >
            <History className="w-4 h-4 text-slate-500" />
            <span>Auditoria</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition-all cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>Novo Dentista</span>
          </button>
        </div>
      </div>

      {/* Quick Counters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
              Total de Dentistas
            </span>
            <span className="text-2xl font-extrabold text-slate-900">{dentistas.length}</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center">
            <Stethoscope className="w-5 h-5" />
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 block">
              Dentistas Ativos
            </span>
            <span className="text-2xl font-extrabold text-emerald-600">{totalAtivos}</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
              Desativados
            </span>
            <span className="text-2xl font-extrabold text-slate-500">{totalInativos}</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center">
            <XCircle className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Buscar por nome, CRO, CPF, e-mail ou telefone..."
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            className="w-full text-xs pl-9 pr-4 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-slate-50 focus:bg-white transition-all"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filtroStatus}
            onChange={(e) => setFiltroStatus(e.target.value)}
            className="text-xs px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white font-semibold text-slate-700"
          >
            <option value="todos">Status: Todos</option>
            <option value="ativo">Somente Ativos</option>
            <option value="inativo">Somente Inativos</option>
          </select>

          <select
            value={filtroEspecialidade}
            onChange={(e) => setFiltroEspecialidade(e.target.value)}
            className="text-xs px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white font-semibold text-slate-700"
          >
            <option value="todas">Especialidade: Todas</option>
            {especialidadesDisponiveis.map((esp) => (
              <option key={esp} value={esp}>{esp}</option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Dentists List */}
      {loading ? (
        <div className="flex justify-center py-16">
          <div className="w-10 h-10 border-4 border-emerald-200 border-t-emerald-600 rounded-full animate-spin" />
        </div>
      ) : dentistas.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-2xl border border-slate-200">
          <Stethoscope className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-700">Nenhum dentista encontrado</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto mt-1 mb-4">
            Cadastre os dentistas afiliados à sua administração para gerar o login clínico deles e vincular pacientes.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl cursor-pointer"
          >
            + Cadastrar Primeiro Dentista
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {dentistas.map((dent) => {
            const isActive = dent.status === 'ativo';
            return (
              <div
                key={dent.id}
                className={`bg-white rounded-2xl border p-5 shadow-sm transition-all flex flex-col justify-between space-y-4 ${
                  isActive ? 'border-slate-200 hover:border-emerald-300' : 'border-slate-200 bg-slate-50/70 opacity-85'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      {dent.foto ? (
                        <img
                          src={dent.foto}
                          alt={dent.nome}
                          className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-700 text-white font-black text-base flex items-center justify-center shrink-0 shadow-sm">
                          {getInitials(dent.nome)}
                        </div>
                      )}

                      <div>
                        <h3 className="text-base font-bold text-slate-900 leading-tight">
                          {dent.nome}
                        </h3>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-800 inline-flex items-center gap-1">
                            <Award className="w-3 h-3" />
                            {dent.cro_completo}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                            {dent.especialidade}
                          </span>
                        </div>
                      </div>
                    </div>

                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold shrink-0 inline-flex items-center gap-1 ${
                        isActive
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {isActive ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                      <span>{isActive ? 'Ativo' : 'Inativo'}</span>
                    </span>
                  </div>

                  {/* Contact & Meta */}
                  <div className="pt-2.5 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-slate-600">
                    <div className="flex items-center gap-1.5 truncate" title={dent.email}>
                      <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate font-medium">{dent.email}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{dent.telefone}</span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      CPF: <strong className="text-slate-700">{dent.cpf}</strong>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-sky-700">
                      <Users className="w-3.5 h-3.5" />
                      <span>
                        {dent.pacientesVinculadosCount}{' '}
                        {dent.pacientesVinculadosCount === 1 ? 'paciente vinculado' : 'pacientes vinculados'}
                      </span>
                    </div>
                  </div>

                  {/* Badges */}
                  <div className="flex flex-wrap gap-1.5">
                    {dent.mustChangePassword && (
                      <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                        🔑 Senha temporária (aguardando 1º login)
                      </span>
                    )}
                    {dent.verTodosPacientes && (
                      <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                        👁️ Acesso liberado a todos os pacientes
                      </span>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(dent)}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200 transition-colors cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Editar</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleResetPassword(dent)}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 transition-colors cursor-pointer"
                      title="Gerar nova senha temporária"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Redefinir Senha</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleToggleStatus(dent)}
                    className={`flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      isActive
                        ? 'text-rose-700 bg-rose-50 hover:bg-rose-100 border-rose-200'
                        : 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border-emerald-200'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                    <span>{isActive ? 'Desativar' : 'Reativar'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
          <div className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-100 overflow-hidden my-8 animate-fadeIn">
            <div className="flex items-center justify-between px-6 py-4 bg-slate-50 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <Stethoscope className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {editingDentista ? `Editar Dentista: ${editingDentista.nome}` : 'Novo Dentista Afiliado'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {editingDentista
                      ? 'Alterações são registradas no histórico de auditoria'
                      : 'Um usuário no Modo Clínico será criado automaticamente com senha temporária'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Optional Photo */}
              <div className="flex items-center gap-4 p-3 rounded-xl bg-slate-50 border border-slate-200">
                {formData.foto ? (
                  <img
                    src={formData.foto}
                    alt="Foto do dentista"
                    className="w-14 h-14 rounded-xl object-cover border border-slate-300"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-xl bg-slate-200 text-slate-500 flex items-center justify-center">
                    <Camera className="w-6 h-6" />
                  </div>
                )}
                <div className="flex-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Foto do Dentista (opcional)
                  </label>
                  <p className="text-[11px] text-slate-500 mb-1.5">
                    Exibida na lista de dentistas e na ficha dos pacientes vinculados.
                  </p>
                  <div className="flex items-center gap-2">
                    <label className="px-3 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-[11px] font-bold text-slate-700 cursor-pointer">
                      Escolher Imagem
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoChange}
                        className="hidden"
                      />
                    </label>
                    {formData.foto && (
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, foto: '' })}
                        className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                      >
                        Remover foto
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nome Completo *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Dra. Juliana Mendes"
                    value={formData.nome}
                    onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
                    className="w-full text-sm px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    CPF *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="000.000.000-00"
                    value={formData.cpf}
                    onChange={(e) => setFormData({ ...formData, cpf: e.target.value })}
                    className="w-full text-sm px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      CRO *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Ex: 123456"
                      value={formData.cro}
                      onChange={(e) => setFormData({ ...formData, cro: e.target.value })}
                      className="w-full text-sm px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      UF *
                    </label>
                    <select
                      value={formData.cro_uf}
                      onChange={(e) => setFormData({ ...formData, cro_uf: e.target.value })}
                      className="w-full text-sm px-2 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
                    >
                      {UFS_BRASIL.map((uf) => (
                        <option key={uf} value={uf}>{uf}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Especialidade *
                  </label>
                  <select
                    value={formData.especialidade}
                    onChange={(e) => setFormData({ ...formData, especialidade: e.target.value })}
                    className="w-full text-sm px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
                  >
                    {ESPECIALIDADES.map((esp) => (
                      <option key={esp} value={esp}>{esp}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Status *
                  </label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                    className="w-full text-sm px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
                  >
                    <option value="ativo">Ativo (com acesso)</option>
                    <option value="inativo">Inativo (acesso bloqueado)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    E-mail (será o login) *
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="dentista@clinica.com.br"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full text-sm px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Telefone / WhatsApp *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="(11) 99999-9999"
                    value={formData.telefone}
                    onChange={(e) => setFormData({ ...formData, telefone: e.target.value })}
                    className="w-full text-sm px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              {/* Optional visibility release */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.verTodosPacientes}
                    onChange={(e) => setFormData({ ...formData, verTodosPacientes: e.target.checked })}
                    className="w-4 h-4 mt-0.5 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
                  />
                  <div>
                    <span className="text-xs font-bold text-slate-800 block">
                      Liberar visualização de todos os pacientes desta administração
                    </span>
                    <span className="text-[11px] text-slate-500 block">
                      Desmarcado por padrão: o dentista vê somente os pacientes vinculados a ele.
                    </span>
                  </div>
                </label>
              </div>

              {!editingDentista && (
                <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-800 flex items-start gap-2">
                  <Shield className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                  <span>
                    Ao salvar, o sistema gera automaticamente uma <strong>senha temporária segura</strong> e cria o acesso no <strong>Modo Clínico</strong> com troca obrigatória de senha no 1º login.
                  </span>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-xl transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-md transition-colors flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>{saving ? 'Salvando...' : editingDentista ? 'Salvar Alterações' : 'Cadastrar Dentista'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Temporary Password Credentials Modal */}
      {credenciaisModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-fadeIn">
            <div className="p-6 bg-emerald-600 text-white text-center">
              <div className="w-12 h-12 rounded-2xl bg-white/20 mx-auto mb-3 flex items-center justify-center">
                <KeyRound className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-extrabold">{credenciaisModal.titulo}</h3>
              <p className="text-xs text-emerald-100 mt-1">{credenciaisModal.subtitulo}</p>
            </div>

            <div className="p-6 space-y-4">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Profissional:</span>
                  <strong className="text-slate-900">{credenciaisModal.nome}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">CRO:</span>
                  <strong className="text-slate-900">{credenciaisModal.cro}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Login (E-mail):</span>
                  <code className="font-bold text-sky-700">{credenciaisModal.email}</code>
                </div>
                <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                  <span className="text-slate-600 font-bold">Senha Temporária:</span>
                  <code className="px-3 py-1 rounded-lg bg-amber-100 text-amber-900 font-black text-sm tracking-wider border border-amber-300">
                    {credenciaisModal.senhaTemporaria}
                  </code>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleCopyCredentials}
                  className="flex-1 flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? 'Copiado!' : 'Copiar Credenciais'}</span>
                </button>

                {credenciaisModal.telefone && (
                  <a
                    href={getWhatsAppLink(
                      credenciaisModal.telefone,
                      `Olá ${credenciaisModal.nome}! Seu acesso no Modo Clínico foi criado.\nLogin: ${credenciaisModal.email}\nSenha temporária: ${credenciaisModal.senhaTemporaria}\nNo primeiro login você deverá cadastrar sua senha pessoal.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span>WhatsApp</span>
                  </a>
                )}
              </div>

              <button
                type="button"
                onClick={() => setCredenciaisModal(null)}
                className="w-full py-2 text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Audit Log Modal */}
      {auditModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-8 animate-fadeIn">
            <div className="flex items-center justify-between px-6 py-4 bg-slate-50 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <History className="w-5 h-5 text-slate-600" />
                <div>
                  <h3 className="text-base font-bold text-slate-900">Log de Auditoria — Dentistas</h3>
                  <p className="text-xs text-slate-500">Registro de criação, edições, desativações e redefinições de senha</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAuditModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 max-h-[65vh] overflow-y-auto space-y-2.5">
              {auditLoading ? (
                <div className="flex justify-center py-10">
                  <div className="w-8 h-8 border-4 border-slate-200 border-t-emerald-600 rounded-full animate-spin" />
                </div>
              ) : auditLogs.length === 0 ? (
                <p className="text-center text-xs text-slate-400 py-8">
                  Nenhum registro de auditoria ainda.
                </p>
              ) : (
                auditLogs.map((log) => (
                  <div key={log.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-slate-200 text-slate-800 font-extrabold uppercase text-[10px]">
                        {log.acao}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {formatDateTimeBR(log.criado_em)}
                      </span>
                    </div>
                    <p className="text-slate-700">
                      Por <strong className="text-slate-900">{log.usuario_nome}</strong>
                      {log.detalhes?.nome && <> • Dentista: <strong>{log.detalhes.nome}</strong></>}
                      {log.detalhes?.dentista && <> • Dentista: <strong>{log.detalhes.dentista}</strong></>}
                    </p>
                    {log.detalhes?.alteracoes && Object.keys(log.detalhes.alteracoes).length > 0 && (
                      <div className="pt-1 text-[11px] text-slate-500 space-y-0.5">
                        {Object.entries(log.detalhes.alteracoes).map(([campo, diff]) => (
                          <div key={campo}>
                            • <strong>{campo}</strong>: {String(diff.de)} → <strong className="text-slate-800">{String(diff.para)}</strong>
                          </div>
                        ))}
                      </div>
                    )}
                    {log.detalhes?.mensagem && (
                      <p className="text-[11px] text-slate-500">{log.detalhes.mensagem}</p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
