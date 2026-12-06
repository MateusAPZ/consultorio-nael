import React, { useState, useEffect } from 'react';
import {
  ShieldCheck, UserPlus, Edit3, Trash2, CheckCircle2, XCircle,
  HeartPulse, DollarSign, Crown, Lock, User, Eye, EyeOff, X, Check, AlertCircle
} from 'lucide-react';
import { api } from '../services/api';
import { ACCESS_LEVELS, ACCESS_LEVEL_META, getInitials } from '../utils/access';

const LEVEL_ICONS = {
  completo: Crown,
  saude: HeartPulse,
  financeiro: DollarSign
};

const EMPTY_FORM = {
  nome: '',
  usuario: '',
  senha: '',
  cargo: '',
  registro: '',
  nivelAcesso: ACCESS_LEVELS.SAUDE,
  ativo: true
};

export default function UsuariosView({ currentUser, onCurrentUserUpdated }) {
  const [usuarios, setUsuarios] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const fetchUsuarios = async () => {
    try {
      setLoading(true);
      setError('');
      const list = await api.getUsuarios();
      setUsuarios(list);
    } catch (err) {
      setError(err.message || 'Erro ao carregar usuários.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsuarios();
  }, []);

  const openCreateModal = (defaultLevel = ACCESS_LEVELS.SAUDE) => {
    setEditingUser(null);
    setFormData({ ...EMPTY_FORM, nivelAcesso: defaultLevel });
    setShowPassword(false);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (usr) => {
    setEditingUser(usr);
    setFormData({
      nome: usr.nome || '',
      usuario: usr.usuario || '',
      senha: '',
      cargo: usr.cargo || '',
      registro: usr.registro || '',
      nivelAcesso: usr.nivelAcesso || ACCESS_LEVELS.SAUDE,
      ativo: usr.ativo !== false
    });
    setShowPassword(false);
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!formData.nome.trim() || !formData.usuario.trim()) {
      setFormError('Nome e login de usuário são obrigatórios.');
      return;
    }
    if (!editingUser && formData.senha.trim().length < 4) {
      setFormError('Defina uma senha com pelo menos 4 caracteres.');
      return;
    }

    setSaving(true);
    try {
      if (editingUser) {
        const updated = await api.updateUsuario(editingUser.id, formData);
        if (currentUser && updated.id === currentUser.id && onCurrentUserUpdated) {
          onCurrentUserUpdated(updated);
        }
      } else {
        await api.createUsuario(formData);
      }
      setModalOpen(false);
      await fetchUsuarios();
    } catch (err) {
      setFormError(err.message || 'Não foi possível salvar o usuário.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAtivo = async (usr) => {
    const nextState = usr.ativo === false;
    try {
      setError('');
      await api.updateUsuario(usr.id, { ativo: nextState });
      await fetchUsuarios();
    } catch (err) {
      setError(err.message || 'Não foi possível alterar o status do usuário.');
    }
  };

  const handleDelete = async (usr) => {
    if (!window.confirm(`Tem certeza que deseja excluir o usuário "${usr.nome}" (@${usr.usuario})?`)) {
      return;
    }
    try {
      setError('');
      await api.deleteUsuario(usr.id);
      await fetchUsuarios();
    } catch (err) {
      setError(err.message || 'Não foi possível excluir o usuário.');
    }
  };

  const countByLevel = {
    saude: usuarios.filter(u => u.nivelAcesso === ACCESS_LEVELS.SAUDE).length,
    financeiro: usuarios.filter(u => u.nivelAcesso === ACCESS_LEVELS.FINANCEIRO).length,
    completo: usuarios.filter(u => u.nivelAcesso === ACCESS_LEVELS.COMPLETO).length
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-sky-600" />
            <span>Usuários & Níveis de Acesso</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Separe o acesso entre área Clínica (Saúde), área Financeira e Administração Completa
          </p>
        </div>

        <button
          onClick={() => openCreateModal(ACCESS_LEVELS.SAUDE)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs shadow-md transition-all self-start sm:self-center cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          <span>Cadastrar Novo Usuário</span>
        </button>
      </div>

      {/* 3 Access Level Cards (Product/Plan Overview) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[ACCESS_LEVELS.SAUDE, ACCESS_LEVELS.FINANCEIRO, ACCESS_LEVELS.COMPLETO].map((levelKey) => {
          const meta = ACCESS_LEVEL_META[levelKey];
          const Icon = LEVEL_ICONS[levelKey];
          return (
            <div
              key={levelKey}
              className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between space-y-4 hover:border-slate-300 transition-all"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${meta.lightBadgeClass}`}>
                    <Icon className="w-3.5 h-3.5" />
                    <span>{meta.label}</span>
                  </span>
                  <span className="text-xs font-extrabold text-slate-500">
                    {countByLevel[levelKey]} {countByLevel[levelKey] === 1 ? 'usuário' : 'usuários'}
                  </span>
                </div>
                <p className="text-xs font-bold text-slate-800">{meta.tagline}</p>
                <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                  {meta.description}
                </p>
              </div>

              <button
                type="button"
                onClick={() => openCreateModal(levelKey)}
                className="w-full py-2 px-3 rounded-xl text-xs font-bold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer"
              >
                + Criar usuário {meta.shortLabel}
              </button>
            </div>
          );
        })}
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Users Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">
            Contas Cadastradas ({usuarios.length})
          </h2>
          <span className="text-[11px] text-slate-400">
            Alterações de permissão entram em vigor imediatamente
          </span>
        </div>

        {loading ? (
          <div className="flex justify-center py-14">
            <div className="w-9 h-9 border-4 border-sky-200 border-t-sky-600 rounded-full animate-spin" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-6 py-3.5">Profissional / Usuário</th>
                  <th className="px-6 py-3.5">Login</th>
                  <th className="px-6 py-3.5">Nível de Acesso</th>
                  <th className="px-6 py-3.5">Status</th>
                  <th className="px-6 py-3.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {usuarios.map((usr) => {
                  const meta = ACCESS_LEVEL_META[usr.nivelAcesso] || ACCESS_LEVEL_META.saude;
                  const Icon = LEVEL_ICONS[usr.nivelAcesso] || HeartPulse;
                  const isMe = currentUser && usr.id === currentUser.id;

                  return (
                    <tr key={usr.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-slate-900 text-sky-400 font-bold text-xs flex items-center justify-center shrink-0">
                            {getInitials(usr.nome)}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-900">{usr.nome}</span>
                              {isMe && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-sky-100 text-sky-700">
                                  Você
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-slate-500 block">
                              {[usr.cargo, usr.registro].filter(Boolean).join(' • ') || 'Usuário do sistema'}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="px-6 py-4">
                        <code className="px-2 py-1 rounded-lg bg-slate-100 text-slate-700 font-semibold text-xs">
                          {usr.usuario}
                        </code>
                      </td>

                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${meta.lightBadgeClass}`}>
                          <Icon className="w-3.5 h-3.5" />
                          <span>{meta.label}</span>
                        </span>
                      </td>

                      <td className="px-6 py-4">
                        {usr.ativo !== false ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Ativo</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-200 text-slate-600">
                            <XCircle className="w-3 h-3" />
                            <span>Desativado</span>
                          </span>
                        )}
                      </td>

                      <td className="px-6 py-4">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(usr)}
                            className="p-2 rounded-lg text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200 transition-colors cursor-pointer"
                            title="Editar usuário e nível de acesso"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          {!isMe && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleToggleAtivo(usr)}
                                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                                  usr.ativo !== false
                                    ? 'text-amber-700 bg-amber-50 hover:bg-amber-100 border-amber-200'
                                    : 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border-emerald-200'
                                }`}
                              >
                                {usr.ativo !== false ? 'Desativar' : 'Ativar'}
                              </button>

                              <button
                                type="button"
                                onClick={() => handleDelete(usr)}
                                className="p-2 rounded-lg text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors cursor-pointer"
                                title="Excluir usuário"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
          <div className="relative w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-100 overflow-hidden my-8 animate-fadeIn">
            <div className="flex items-center justify-between px-6 py-4 bg-slate-50 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {editingUser ? `Editar Usuário: ${editingUser.nome}` : 'Novo Usuário do Sistema'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Defina as credenciais e o módulo de acesso liberado para esta conta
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

              {/* Access Level Visual Selector */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-2">
                  Nível de Acesso / Módulo Liberado *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {[ACCESS_LEVELS.SAUDE, ACCESS_LEVELS.FINANCEIRO, ACCESS_LEVELS.COMPLETO].map((levelKey) => {
                    const meta = ACCESS_LEVEL_META[levelKey];
                    const Icon = LEVEL_ICONS[levelKey];
                    const selected = formData.nivelAcesso === levelKey;
                    return (
                      <button
                        key={levelKey}
                        type="button"
                        onClick={() => setFormData({ ...formData, nivelAcesso: levelKey })}
                        className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${
                          selected
                            ? `${meta.accentBorder} ring-1 shadow-sm`
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1.5">
                          <Icon className="w-4 h-4 text-slate-700" />
                          {selected && <Check className="w-4 h-4 text-sky-600" />}
                        </div>
                        <span className="block text-xs font-extrabold text-slate-900">
                          {meta.shortLabel}
                        </span>
                        <span className="block text-[10px] text-slate-500 mt-0.5 leading-snug">
                          {meta.tagline}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nome Completo *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Dra. Camila Rocha"
                    value={formData.nome}
                    onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
                    className="w-full text-sm px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Usuário (Login) *
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      placeholder="Ex: camila.saude"
                      value={formData.usuario}
                      onChange={(e) => setFormData({ ...formData, usuario: e.target.value })}
                      className="w-full text-sm pl-9 pr-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {editingUser ? 'Nova Senha (deixe em branco para manter a atual)' : 'Senha de Acesso *'}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required={!editingUser}
                    placeholder={editingUser ? '•••••••• (opcional)' : 'Mínimo 4 caracteres'}
                    value={formData.senha}
                    onChange={(e) => setFormData({ ...formData, senha: e.target.value })}
                    className="w-full text-sm pl-9 pr-10 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Cargo / Função
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: Dentista, Recepção, Financeiro"
                    value={formData.cargo}
                    onChange={(e) => setFormData({ ...formData, cargo: e.target.value })}
                    className="w-full text-sm px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Registro Profissional (opcional)
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: CRO-SP 12345"
                    value={formData.registro}
                    onChange={(e) => setFormData({ ...formData, registro: e.target.value })}
                    className="w-full text-sm px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              </div>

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
                  className="px-5 py-2 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl shadow-md transition-colors flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>{saving ? 'Salvando...' : editingUser ? 'Salvar Alterações' : 'Criar Usuário'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
