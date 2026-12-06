import React, { useState, useEffect, useCallback } from 'react';
import {
  Users, Search, Stethoscope, ArrowRightLeft, UserPlus, Unlink,
  History, CheckCircle2, AlertCircle, X, Check, Calendar, Phone, FileText, Plus
} from 'lucide-react';
import { api } from '../services/api';
import { formatDateBR, getTodayDateString } from '../utils/formatters';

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

export default function AdminPacientesView({ onDataChanged, canHealth = false, onSelectPaciente }) {
  const [pacientes, setPacientes] = useState([]);
  const [dentistas, setDentistas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Search & Filter
  const [busca, setBusca] = useState('');
  const [filtroDentista, setFiltroDentista] = useState('todos'); // 'todos' | 'sem_dentista' | '<dentista_id>'

  // Assign / Transfer Modal
  const [assignModal, setAssignModal] = useState(null); // { paciente, mode: 'atribuir' | 'transferir' | 'secundario' }
  const [assignForm, setAssignForm] = useState({
    dentistaId: '',
    tipo: 'responsavel',
    motivo: '',
    dataInicio: getTodayDateString()
  });
  const [assignSaving, setAssignSaving] = useState(false);
  const [assignError, setAssignError] = useState('');

  // Remove binding modal
  const [removeModal, setRemoveModal] = useState(null); // { paciente, vinculo }
  const [removeMotivo, setRemoveMotivo] = useState('');
  const [removeSaving, setRemoveSaving] = useState(false);

  // History modal
  const [historyPaciente, setHistoryPaciente] = useState(null);

  // Quick Reception New Patient modal
  const [newPacOpen, setNewPacOpen] = useState(false);
  const [newPacForm, setNewPacForm] = useState({
    nome: '',
    cpf: '',
    telefone: '',
    convenio: 'Particular',
    dentistaId: '',
    motivoEncaminhamento: ''
  });
  const [newPacSaving, setNewPacSaving] = useState(false);
  const [newPacError, setNewPacError] = useState('');

  const fetchAll = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const [pacList, dentList] = await Promise.all([
        api.getPacientes({ q: busca, dentistaId: filtroDentista }),
        api.getDentistas()
      ]);
      setPacientes(pacList);
      setDentistas(dentList);
    } catch (err) {
      setError(err.message || 'Erro ao carregar pacientes e dentistas.');
    } finally {
      setLoading(false);
    }
  }, [busca, filtroDentista]);

  useEffect(() => {
    const t = setTimeout(() => {
      fetchAll();
    }, 150);
    return () => clearTimeout(t);
  }, [fetchAll]);

  const activeDentistas = dentistas.filter(d => d.status === 'ativo');

  const openAssignModal = (paciente, mode = 'atribuir') => {
    const tipo = mode === 'secundario' ? 'secundario' : 'responsavel';
    const currentRespId = paciente.dentistaResponsavel?.dentista_id || '';
    const candidate = activeDentistas.find(d => d.id !== currentRespId) || activeDentistas[0];

    setAssignForm({
      dentistaId: candidate ? candidate.id : '',
      tipo,
      motivo: '',
      dataInicio: getTodayDateString()
    });
    setAssignError('');
    setAssignModal({ paciente, mode });
  };

  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    if (!assignModal?.paciente || !assignForm.dentistaId) {
      setAssignError('Selecione um dentista ativo da sua administração.');
      return;
    }
    setAssignSaving(true);
    setAssignError('');
    try {
      await api.atribuirDentistaPaciente(assignModal.paciente.id, assignForm);
      setAssignModal(null);
      await fetchAll();
      if (onDataChanged) onDataChanged();
    } catch (err) {
      setAssignError(err.message || 'Não foi possível salvar o vínculo.');
    } finally {
      setAssignSaving(false);
    }
  };

  const handleConfirmRemove = async (e) => {
    e.preventDefault();
    if (!removeModal?.vinculo) return;
    setRemoveSaving(true);
    try {
      await api.removerVinculoDentista(removeModal.vinculo.id, removeMotivo);
      setRemoveModal(null);
      setRemoveMotivo('');
      await fetchAll();
      if (onDataChanged) onDataChanged();
    } catch (err) {
      setError(err.message || 'Erro ao remover vínculo.');
    } finally {
      setRemoveSaving(false);
    }
  };

  const handleCreateQuickPaciente = async (e) => {
    e.preventDefault();
    if (!newPacForm.nome.trim()) {
      setNewPacError('Informe o nome do paciente.');
      return;
    }
    setNewPacSaving(true);
    setNewPacError('');
    try {
      await api.createPaciente(newPacForm);
      setNewPacOpen(false);
      setNewPacForm({
        nome: '',
        cpf: '',
        telefone: '',
        convenio: 'Particular',
        dentistaId: '',
        motivoEncaminhamento: ''
      });
      await fetchAll();
      if (onDataChanged) onDataChanged();
    } catch (err) {
      setNewPacError(err.message || 'Erro ao cadastrar paciente.');
    } finally {
      setNewPacSaving(false);
    }
  };

  const semDentistaCount = pacientes.filter(p => !p.dentistaResponsavel).length;
  const comDentistaCount = pacientes.filter(p => Boolean(p.dentistaResponsavel)).length;

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 mb-0.5">
            Administração &gt; Pacientes
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <Users className="w-6 h-6 text-emerald-600" />
            <span>Pacientes &amp; Vínculo com Dentistas</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Atribua, transfira ou gerencie o dentista responsável de cada paciente da sua administração
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setNewPacError('');
            setNewPacOpen(true);
          }}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition-all self-start sm:self-center cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          <span>Novo Paciente (Recepção)</span>
        </button>
      </div>

      {/* Summary Pills */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div
          onClick={() => setFiltroDentista('todos')}
          className={`p-4 rounded-2xl border shadow-sm cursor-pointer transition-all ${
            filtroDentista === 'todos' ? 'bg-sky-50/70 border-sky-400 ring-1 ring-sky-300' : 'bg-white border-slate-200 hover:border-slate-300'
          }`}
        >
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
            Pacientes Listados
          </span>
          <span className="text-2xl font-extrabold text-slate-900">{pacientes.length}</span>
        </div>

        <div
          onClick={() => setFiltroDentista('sem_dentista')}
          className={`p-4 rounded-2xl border shadow-sm cursor-pointer transition-all ${
            filtroDentista === 'sem_dentista' ? 'bg-amber-50 border-amber-400 ring-1 ring-amber-300' : 'bg-white border-slate-200 hover:border-amber-300'
          }`}
        >
          <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700 block">
            Sem Dentista Responsável
          </span>
          <span className="text-2xl font-extrabold text-amber-600">{semDentistaCount}</span>
        </div>

        <div className="p-4 rounded-2xl border border-slate-200 bg-white shadow-sm">
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 block">
            Com Dentista Vinculado
          </span>
          <span className="text-2xl font-extrabold text-emerald-600">{comDentistaCount}</span>
        </div>
      </div>

      {/* Search & Dentist Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Buscar paciente por nome, CPF ou telefone..."
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            className="w-full text-xs pl-9 pr-4 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-slate-50 focus:bg-white transition-all"
          />
        </div>

        <div className="flex items-center gap-2">
          <Stethoscope className="w-4 h-4 text-slate-400 shrink-0" />
          <select
            value={filtroDentista}
            onChange={(e) => setFiltroDentista(e.target.value)}
            className="text-xs px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white font-semibold text-slate-700 min-w-[220px]"
          >
            <option value="todos">Filtro: Todos os Pacientes</option>
            <option value="sem_dentista">Sem Dentista Responsável</option>
            {dentistas.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nome} ({d.cro_completo}){d.status === 'inativo' ? ' [Inativo]' : ''}
              </option>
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

      {/* Patients Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-16">
            <div className="w-10 h-10 border-4 border-emerald-200 border-t-emerald-600 rounded-full animate-spin" />
          </div>
        ) : pacientes.length === 0 ? (
          <div className="p-12 text-center">
            <Users className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-bold text-slate-700">Nenhum paciente encontrado</h3>
            <p className="text-xs text-slate-500 mt-1">
              Ajuste o filtro ou cadastre um novo paciente na recepção.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3.5">Paciente</th>
                  <th className="px-5 py-3.5">Contato / CPF</th>
                  <th className="px-5 py-3.5">Dentista Responsável</th>
                  <th className="px-5 py-3.5 text-right">Ações de Vínculo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {pacientes.map((pac) => {
                  const resp = pac.dentistaResponsavel;
                  const secundarios = pac.dentistasSecundarios || [];
                  const histCount = (pac.historicoDentistas || []).length;

                  return (
                    <tr key={pac.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Paciente */}
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-sky-100 text-sky-700 font-black text-sm flex items-center justify-center shrink-0">
                            {(pac.nome || 'P').charAt(0)}
                          </div>
                          <div>
                            {canHealth && onSelectPaciente ? (
                              <button
                                type="button"
                                onClick={() => onSelectPaciente(pac.id)}
                                className="font-bold text-slate-900 hover:text-sky-600 text-left block cursor-pointer"
                              >
                                {pac.nome}
                              </button>
                            ) : (
                              <span className="font-bold text-slate-900 block">{pac.nome}</span>
                            )}
                            <span className="text-[11px] text-slate-500">
                              {pac.convenio || 'Particular'}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Contato / CPF */}
                      <td className="px-5 py-4 text-slate-600 space-y-0.5">
                        {pac.telefone && (
                          <div className="flex items-center gap-1">
                            <Phone className="w-3 h-3 text-slate-400" />
                            <span>{pac.telefone}</span>
                          </div>
                        )}
                        {pac.cpf && (
                          <div className="text-[11px] text-slate-400">CPF: {pac.cpf}</div>
                        )}
                      </td>

                      {/* Dentista Responsável */}
                      <td className="px-5 py-4">
                        {resp ? (
                          <div className="space-y-1">
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 font-bold">
                              <Stethoscope className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span>{resp.dentista_nome}</span>
                              {resp.dentista_cro && (
                                <span className="text-[10px] font-semibold text-emerald-700">
                                  ({resp.dentista_cro})
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2">
                              {resp.dentista_especialidade && <span>{resp.dentista_especialidade}</span>}
                              {resp.data_inicio && (
                                <span>• Desde {formatDateBR(resp.data_inicio)}</span>
                              )}
                            </div>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                            Sem dentista atribuído
                          </span>
                        )}

                        {secundarios.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {secundarios.map((sec) => (
                              <span
                                key={sec.id}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200"
                              >
                                <span>Sec: {sec.dentista_nome}</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRemoveMotivo('');
                                    setRemoveModal({ paciente: pac, vinculo: sec });
                                  }}
                                  className="text-indigo-500 hover:text-rose-600 ml-0.5 cursor-pointer"
                                  title="Remover dentista secundário"
                                >
                                  ×
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="px-5 py-4">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          {!resp ? (
                            <button
                              type="button"
                              onClick={() => openAssignModal(pac, 'atribuir')}
                              className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm transition-colors cursor-pointer"
                            >
                              <Stethoscope className="w-3.5 h-3.5" />
                              <span>Atribuir Dentista</span>
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => openAssignModal(pac, 'transferir')}
                                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200 transition-colors cursor-pointer"
                                title="Transferir para outro dentista responsável"
                              >
                                <ArrowRightLeft className="w-3.5 h-3.5" />
                                <span>Transferir</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => openAssignModal(pac, 'secundario')}
                                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 transition-colors cursor-pointer"
                                title="Adicionar dentista secundário (encaminhamento)"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Secundário</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setRemoveMotivo('');
                                  setRemoveModal({ paciente: pac, vinculo: resp });
                                }}
                                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors cursor-pointer"
                                title="Remover vínculo (mantém histórico)"
                              >
                                <Unlink className="w-3.5 h-3.5" />
                                <span>Remover</span>
                              </button>
                            </>
                          )}

                          {histCount > 0 && (
                            <button
                              type="button"
                              onClick={() => setHistoryPaciente(pac)}
                              className="p-1.5 rounded-xl text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
                              title={`Ver histórico de vínculos (${histCount})`}
                            >
                              <History className="w-3.5 h-3.5" />
                            </button>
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

      {/* Assign / Transfer / Secondary Modal */}
      {assignModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-fadeIn">
            <div className="flex items-center justify-between px-6 py-4 bg-slate-50 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  {assignModal.mode === 'transferir' ? (
                    <ArrowRightLeft className="w-5 h-5" />
                  ) : (
                    <Stethoscope className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {assignModal.mode === 'transferir'
                      ? 'Transferir Paciente de Dentista'
                      : assignModal.mode === 'secundario'
                        ? 'Adicionar Dentista Secundário'
                        : 'Atribuir Dentista ao Paciente'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Paciente: <strong className="text-slate-800">{assignModal.paciente.nome}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAssignModal(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAssignSubmit} className="p-6 space-y-4">
              {assignError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{assignError}</span>
                </div>
              )}

              {assignModal.mode === 'transferir' && assignModal.paciente.dentistaResponsavel && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  Dentista atual:{' '}
                  <strong>{assignModal.paciente.dentistaResponsavel.dentista_nome}</strong> (
                  {assignModal.paciente.dentistaResponsavel.dentista_cro}). O histórico da transferência será salvo automaticamente.
                </div>
              )}

              {activeDentistas.length === 0 ? (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                  Nenhum dentista ativo cadastrado nesta administração. Cadastre um dentista primeiro em <strong>Administração &gt; Dentistas</strong>.
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Selecionar Dentista (somente da sua administração) *
                    </label>
                    <select
                      required
                      value={assignForm.dentistaId}
                      onChange={(e) => setAssignForm({ ...assignForm, dentistaId: e.target.value })}
                      className="w-full text-sm px-3 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
                    >
                      <option value="">Escolha um dentista...</option>
                      {activeDentistas.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.nome} — {d.cro_completo} ({d.especialidade})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Tipo de Vínculo
                      </label>
                      <select
                        value={assignForm.tipo}
                        onChange={(e) => setAssignForm({ ...assignForm, tipo: e.target.value })}
                        className="w-full text-sm px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
                      >
                        <option value="responsavel">Dentista Responsável Principal</option>
                        <option value="secundario">Dentista Secundário (Encaminhamento)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Data de Início do Vínculo
                      </label>
                      <input
                        type="date"
                        value={assignForm.dataInicio}
                        onChange={(e) => setAssignForm({ ...assignForm, dataInicio: e.target.value })}
                        className="w-full text-sm px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Motivo do Encaminhamento / Observação (opcional)
                    </label>
                    <textarea
                      rows={3}
                      placeholder="Ex: Encaminhamento para avaliação ortodôntica, preferência de horário..."
                      value={assignForm.motivo}
                      onChange={(e) => setAssignForm({ ...assignForm, motivo: e.target.value })}
                      className="w-full text-sm p-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setAssignModal(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={assignSaving || activeDentistas.length === 0}
                  className="px-5 py-2 text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-md flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>{assignSaving ? 'Salvando...' : 'Confirmar Vínculo'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Remove Binding Modal */}
      {removeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-fadeIn">
            <div className="px-6 py-4 bg-rose-50 border-b border-rose-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-rose-800">
                <Unlink className="w-5 h-5" />
                <h3 className="text-base font-bold">Remover Vínculo do Dentista</h3>
              </div>
              <button
                type="button"
                onClick={() => setRemoveModal(null)}
                className="p-1 text-rose-400 hover:text-rose-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmRemove} className="p-6 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Remover o vínculo de <strong className="text-slate-900">{removeModal.vinculo.dentista_nome}</strong> ({removeModal.vinculo.tipo === 'responsavel' ? 'Responsável Principal' : 'Secundário'}) do paciente <strong className="text-slate-900">{removeModal.paciente.nome}</strong>?
                <br />
                <span className="text-slate-500">O registro permanecerá salvo no histórico do paciente.</span>
              </p>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Motivo da remoção (opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ex: Tratamento finalizado, mudança de profissional..."
                  value={removeMotivo}
                  onChange={(e) => setRemoveMotivo(e.target.value)}
                  className="w-full text-sm px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRemoveModal(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={removeSaving}
                  className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  {removeSaving ? 'Removendo...' : 'Confirmar Remoção'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Patient Dentist History Modal */}
      {historyPaciente && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-8 animate-fadeIn">
            <div className="flex items-center justify-between px-6 py-4 bg-slate-50 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <History className="w-5 h-5 text-sky-600" />
                <div>
                  <h3 className="text-base font-bold text-slate-900">Histórico de Dentistas</h3>
                  <p className="text-xs text-slate-500">Paciente: <strong>{historyPaciente.nome}</strong></p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHistoryPaciente(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 max-h-[65vh] overflow-y-auto space-y-3">
              {(historyPaciente.historicoDentistas || []).map((h) => (
                <div
                  key={h.id}
                  className={`p-4 rounded-xl border text-xs space-y-1.5 ${
                    h.status === 'ativo'
                      ? 'bg-emerald-50/50 border-emerald-200'
                      : h.status === 'transferido'
                        ? 'bg-sky-50/40 border-sky-200'
                        : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="font-bold text-slate-900">
                      {h.dentista_nome}{' '}
                      {h.dentista_cro && <span className="text-slate-500 font-normal">({h.dentista_cro})</span>}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white border border-slate-200 text-slate-700">
                        {h.tipo === 'responsavel' ? 'Responsável' : 'Secundário'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                          h.status === 'ativo'
                            ? 'bg-emerald-100 text-emerald-800'
                            : h.status === 'transferido'
                              ? 'bg-sky-100 text-sky-800'
                              : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {h.status}
                      </span>
                    </div>
                  </div>

                  <div className="text-[11px] text-slate-600">
                    Início: <strong>{formatDateBR(h.data_inicio)}</strong>
                    {h.data_fim && (
                      <> • Encerrado em: <strong>{formatDateBR(h.data_fim)}</strong></>
                    )}
                  </div>

                  <div className="text-[11px] text-slate-500">
                    Vinculado por <strong>{h.criado_por_nome}</strong> em {formatDateTimeBR(h.criado_em)}
                  </div>

                  {h.motivo && (
                    <div className="text-[11px] text-slate-700 bg-white/80 p-2 rounded-lg border border-slate-100">
                      <strong>Observação:</strong> {h.motivo}
                    </div>
                  )}

                  {h.status === 'transferido' && h.transferido_para_dentista_nome && (
                    <div className="text-[11px] text-sky-800 bg-sky-100/60 p-2 rounded-lg">
                      Transferido para <strong>{h.transferido_para_dentista_nome}</strong> por{' '}
                      <strong>{h.encerrado_por_nome}</strong>
                      {h.motivo_encerramento && <> — Motivo: {h.motivo_encerramento}</>}
                    </div>
                  )}

                  {h.status === 'removido' && (
                    <div className="text-[11px] text-slate-600 bg-slate-100 p-2 rounded-lg">
                      Vínculo removido por <strong>{h.encerrado_por_nome}</strong>
                      {h.motivo_encerramento && <> — Motivo: {h.motivo_encerramento}</>}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Quick New Patient (Reception) Modal */}
      {newPacOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-fadeIn">
            <div className="flex items-center justify-between px-6 py-4 bg-slate-50 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <UserPlus className="w-5 h-5 text-emerald-600" />
                <div>
                  <h3 className="text-base font-bold text-slate-900">Novo Paciente — Recepção</h3>
                  <p className="text-xs text-slate-500">Cadastre os dados básicos e já atribua um dentista</p>
                </div>
              </div>
              <button type="button" onClick={() => setNewPacOpen(false)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateQuickPaciente} className="p-6 space-y-4">
              {newPacError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold">
                  {newPacError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nome Completo *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Maria Clara Oliveira"
                  value={newPacForm.nome}
                  onChange={(e) => setNewPacForm({ ...newPacForm, nome: e.target.value })}
                  className="w-full text-sm px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">CPF</label>
                  <input
                    type="text"
                    placeholder="000.000.000-00"
                    value={newPacForm.cpf}
                    onChange={(e) => setNewPacForm({ ...newPacForm, cpf: e.target.value })}
                    className="w-full text-sm px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Telefone / WhatsApp</label>
                  <input
                    type="text"
                    placeholder="(11) 99999-9999"
                    value={newPacForm.telefone}
                    onChange={(e) => setNewPacForm({ ...newPacForm, telefone: e.target.value })}
                    className="w-full text-sm px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Convênio</label>
                  <input
                    type="text"
                    placeholder="Particular"
                    value={newPacForm.convenio}
                    onChange={(e) => setNewPacForm({ ...newPacForm, convenio: e.target.value })}
                    className="w-full text-sm px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Dentista Responsável (opcional)</label>
                  <select
                    value={newPacForm.dentistaId}
                    onChange={(e) => setNewPacForm({ ...newPacForm, dentistaId: e.target.value })}
                    className="w-full text-sm px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
                  >
                    <option value="">Definir depois</option>
                    {activeDentistas.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.nome} ({d.cro_completo})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setNewPacOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={newPacSaving}
                  className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  {newPacSaving ? 'Salvando...' : 'Cadastrar Paciente'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
