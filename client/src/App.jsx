import React, { useState, useEffect, useCallback } from 'react';
import {
  Calendar, Users, DollarSign, LayoutDashboard,
  ShieldCheck, HeartPulse, Crown, Stethoscope, UserCheck,
  Menu, X, LogOut
} from 'lucide-react';
import LoginPage from './components/LoginPage';
import ChangePasswordScreen from './components/ChangePasswordScreen';
import DashboardView from './components/DashboardView';
import AgendaView from './components/AgendaView';
import PacientesView from './components/PacientesView';
import ProntuarioView from './components/ProntuarioView';
import FinanceiroView from './components/FinanceiroView';
import DentistasView from './components/DentistasView';
import AdminPacientesView from './components/AdminPacientesView';
import UsuariosView from './components/UsuariosView';
import ModalNovoPaciente from './components/ModalNovoPaciente';
import ModalNovoAgendamento from './components/ModalNovoAgendamento';
import ModalNovoPagamento from './components/ModalNovoPagamento';
import { api, setUnauthorizedHandler } from './services/api';
import {
  ACCESS_LEVEL_META,
  getAccessLevel,
  canAccessHealth,
  canAccessFinance,
  isAdmin,
  getInitials
} from './utils/access';

const LEVEL_ICONS = {
  completo: Crown,
  saude: HeartPulse,
  financeiro: DollarSign
};

export default function App() {
  const [user, setUser] = useState(() => {
    try {
      const savedUser = localStorage.getItem('drnael_auth_user');
      const savedToken = localStorage.getItem('drnael_auth_token');
      return savedUser && savedToken ? JSON.parse(savedUser) : null;
    } catch {
      return null;
    }
  });

  const [currentView, setCurrentView] = useState('dashboard');
  const [selectedPacienteId, setSelectedPacienteId] = useState(null);
  const [stats, setStats] = useState(null);
  const [pacientes, setPacientes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Modais
  const [isNovoPacienteOpen, setIsNovoPacienteOpen] = useState(false);
  const [isNovoAgendamentoOpen, setIsNovoAgendamentoOpen] = useState(false);
  const [isNovoPagamentoOpen, setIsNovoPagamentoOpen] = useState(false);
  const [defaultPacienteId, setDefaultPacienteId] = useState('');

  const handleLogout = useCallback(() => {
    localStorage.removeItem('drnael_auth_token');
    localStorage.removeItem('drnael_auth_user');
    setUser(null);
    setStats(null);
    setPacientes([]);
    setSelectedPacienteId(null);
    setCurrentView('dashboard');
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(handleLogout);
    return () => setUnauthorizedHandler(null);
  }, [handleLogout]);

  const loadInitialData = useCallback(async () => {
    try {
      setLoading(true);
      const [meRes, dashData, pacList] = await Promise.all([
        api.getMe(),
        api.getDashboard(),
        api.getPacientes()
      ]);

      if (meRes?.user) {
        localStorage.setItem('drnael_auth_user', JSON.stringify(meRes.user));
        setUser(prev => {
          const prevStr = JSON.stringify(prev);
          const nextStr = JSON.stringify(meRes.user);
          return prevStr === nextStr ? prev : meRes.user;
        });
      }

      setStats(dashData);
      setPacientes(pacList);
    } catch (err) {
      console.error('Erro ao carregar dados:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user?.id && !user?.mustChangePassword) {
      loadInitialData();
    } else {
      setLoading(false);
    }
  }, [user?.id, user?.nivelAcesso, user?.mustChangePassword, loadInitialData]);

  // Enforce allowed view whenever access level changes
  const hasHealth = canAccessHealth(user);
  const hasFinance = canAccessFinance(user);
  const hasAdmin = isAdmin(user);

  const isViewAllowed = useCallback((view) => {
    if (view === 'dashboard') return true;
    if (view === 'agenda' || view === 'pacientes' || view === 'prontuario') return hasHealth;
    if (view === 'financeiro' || view === 'admin-dentistas' || view === 'admin-pacientes') return hasFinance;
    if (view === 'usuarios') return hasAdmin;
    return false;
  }, [hasHealth, hasFinance, hasAdmin]);

  useEffect(() => {
    if (user && !isViewAllowed(currentView)) {
      setCurrentView('dashboard');
    }
  }, [user, currentView, isViewAllowed]);

  if (!user) {
    return (
      <LoginPage
        onLoginSuccess={(loggedUser) => {
          setCurrentView('dashboard');
          setUser(loggedUser);
        }}
      />
    );
  }

  // Mandatory first-login temporary password change
  if (user.mustChangePassword) {
    return (
      <ChangePasswordScreen
        user={user}
        onPasswordChanged={(updatedUser) => {
          setCurrentView('dashboard');
          setUser(updatedUser);
        }}
        onLogout={handleLogout}
      />
    );
  }

  const navigateTo = (view) => {
    if (!isViewAllowed(view)) return;
    setCurrentView(view);
    setMobileMenuOpen(false);
  };

  const handleSelectPaciente = (pacienteId) => {
    if (!hasHealth) return;
    setSelectedPacienteId(pacienteId);
    setCurrentView('prontuario');
  };

  const handleOpenAgendamento = (pacienteId = '') => {
    if (!hasHealth) return;
    setDefaultPacienteId(pacienteId);
    setIsNovoAgendamentoOpen(true);
  };

  const handleOpenPagamento = (pacienteId = '') => {
    if (!hasFinance) return;
    setDefaultPacienteId(pacienteId);
    setIsNovoPagamentoOpen(true);
  };

  const handleCreatedPaciente = async (data) => {
    const novo = await api.createPaciente(data);
    await loadInitialData();
    handleSelectPaciente(novo.id);
  };

  const handleCreatedAgendamento = async (data) => {
    await api.createAgendamento(data);
    await loadInitialData();
  };

  const handleCreatedPagamento = async (data) => {
    await api.createPagamento(data);
    await loadInitialData();
  };

  const handleDeletePaciente = async (id, nome) => {
    if (!window.confirm(`Tem certeza que deseja excluir o paciente "${nome}"?\n\nEsta ação removerá todos os dados do prontuário, consultas e histórico financeiro associados.`)) {
      return;
    }
    try {
      await api.deletePaciente(id);
      await loadInitialData();
      if (selectedPacienteId === id) {
        setSelectedPacienteId(null);
        setCurrentView('pacientes');
      }
    } catch (err) {
      alert('Erro ao excluir paciente: ' + (err.message || 'Erro inesperado'));
    }
  };

  const handleCurrentUserUpdated = (updatedUser) => {
    localStorage.setItem('drnael_auth_user', JSON.stringify(updatedUser));
    setUser(updatedUser);
  };

  const accessLevel = getAccessLevel(user);
  const accessMeta = ACCESS_LEVEL_META[accessLevel] || ACCESS_LEVEL_META.completo;
  const AccessIcon = LEVEL_ICONS[accessLevel] || Crown;

  const totalAtrasadosCount = stats?.quantidadeAtrasados || 0;
  const agendamentosHojeCount = stats?.agendamentosHojeTotal || 0;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row text-slate-800">
      {/* Sidebar Navigation */}
      <aside className={`fixed inset-y-0 left-0 z-40 w-64 bg-slate-900 text-white flex flex-col justify-between transition-transform duration-300 md:translate-x-0 ${
        mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
      }`}>
        <div className="overflow-y-auto">
          {/* Logo & Brand */}
          <div className="p-6 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-sky-500 to-sky-400 flex items-center justify-center text-white shadow-lg shadow-sky-500/30">
                <svg className="w-6 h-6 fill-current" viewBox="0 0 24 24">
                  <path d="M12 2C8.5 2 6 4.5 6 8c0 3.5 1.5 8 2.5 11.5.5 1.5 1.5 2.5 3 2.5 1 0 1.5-.5 2-1 .5.5 1 1 2 1 1.5 0 2.5-1 3-2.5C19.5 16 21 11.5 21 8c0-3.5-2.5-6-6-6h-3z" />
                </svg>
              </div>
              <div>
                <h1 className="text-base font-extrabold tracking-tight text-white leading-tight">
                  Dr. Nael
                </h1>
                <p className="text-[11px] font-medium text-sky-400">
                  Odontologia Especializada
                </p>
              </div>
            </div>

            <button
              onClick={() => setMobileMenuOpen(false)}
              className="md:hidden text-slate-400 hover:text-white p-1"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Active Access Level Indicator */}
          <div className="px-4 pt-4">
            <div className={`flex items-center justify-between px-3 py-2 rounded-xl border text-[11px] font-bold ${accessMeta.badgeClass}`}>
              <div className="flex items-center gap-2">
                <AccessIcon className="w-3.5 h-3.5 shrink-0" />
                <span>{accessMeta.label}</span>
              </div>
              <span className={`w-2 h-2 rounded-full ${accessMeta.dotClass}`} />
            </div>
          </div>

          {/* Nav Items */}
          <nav className="p-4 space-y-1.5">
            <button
              onClick={() => navigateTo('dashboard')}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                currentView === 'dashboard'
                  ? 'bg-sky-600 text-white shadow-md shadow-sky-600/30'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <div className="flex items-center gap-3">
                <LayoutDashboard className="w-4 h-4" />
                <span>
                  {hasHealth && hasFinance
                    ? 'Painel Geral'
                    : hasHealth
                      ? 'Painel Clínico'
                      : 'Painel Administrativo'}
                </span>
              </div>
            </button>

            {/* Modo Clínico */}
            {hasHealth && (
              <>
                <div className="pt-3 pb-1 px-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Modo Clínico
                </div>

                <button
                  onClick={() => navigateTo('agenda')}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    currentView === 'agenda'
                      ? 'bg-sky-600 text-white shadow-md shadow-sky-600/30'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Calendar className="w-4 h-4" />
                    <span>Agenda de Consultas</span>
                  </div>
                  {agendamentosHojeCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/30 text-sky-300">
                      {agendamentosHojeCount} hoje
                    </span>
                  )}
                </button>

                <button
                  onClick={() => navigateTo('pacientes')}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    currentView === 'pacientes' || currentView === 'prontuario'
                      ? 'bg-sky-600 text-white shadow-md shadow-sky-600/30'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Users className="w-4 h-4" />
                    <span>Pacientes & Prontuários</span>
                  </div>
                  <span className="text-[10px] font-semibold text-slate-500">
                    {pacientes.length}
                  </span>
                </button>
              </>
            )}

            {/* Modo Administrativo */}
            {hasFinance && (
              <>
                <div className="pt-3 pb-1 px-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Modo Administrativo
                </div>

                <button
                  onClick={() => navigateTo('admin-dentistas')}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    currentView === 'admin-dentistas'
                      ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Stethoscope className="w-4 h-4" />
                    <span>Dentistas</span>
                  </div>
                  {stats?.dentistasAtivos > 0 && (
                    <span className="text-[10px] font-semibold text-emerald-400">
                      {stats.dentistasAtivos}
                    </span>
                  )}
                </button>

                <button
                  onClick={() => navigateTo('admin-pacientes')}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    currentView === 'admin-pacientes'
                      ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <UserCheck className="w-4 h-4" />
                    <span>Pacientes & Vínculos</span>
                  </div>
                </button>

                <button
                  onClick={() => navigateTo('financeiro')}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    currentView === 'financeiro'
                      ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <DollarSign className="w-4 h-4" />
                    <span>Financeiro / Pagamentos</span>
                  </div>
                  {totalAtrasadosCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-500 text-white animate-pulse">
                      {totalAtrasadosCount} atrasados
                    </span>
                  )}
                </button>
              </>
            )}

            {/* Gestão do Sistema (Exclusivo Completo) */}
            {hasAdmin && (
              <>
                <div className="pt-3 pb-1 px-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Gestão do Sistema
                </div>

                <button
                  onClick={() => navigateTo('usuarios')}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    currentView === 'usuarios'
                      ? 'bg-amber-600 text-white shadow-md shadow-amber-600/30'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <ShieldCheck className="w-4 h-4" />
                    <span>Usuários & Acessos</span>
                  </div>
                </button>
              </>
            )}
          </nav>
        </div>

        {/* User / Clinic info & Backup at bottom */}
        <div className="p-4 border-t border-slate-800 space-y-3">
          <div className="flex items-center justify-between px-2 gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-slate-800 border border-slate-700 text-sky-400 flex items-center justify-center font-bold text-xs shrink-0">
                {getInitials(user.nome)}
              </div>
              <div className="text-xs min-w-0">
                <p className="font-bold text-slate-200 truncate">{user.nome}</p>
                <p className="text-[10px] text-slate-500 truncate">
                  {user.registro || user.cargo || `@${user.usuario}`}
                </p>
              </div>
            </div>

            {stats?.cloudStatus && (
              <span className="text-[9px] font-bold px-2 py-0.5 rounded bg-sky-950 text-sky-400 border border-sky-800/60 shrink-0" title="Banco de dados ativo">
                {stats.cloudStatus}
              </span>
            )}
          </div>

          {hasAdmin && (
            <a
              href={api.getBackupDownloadUrl()}
              download
              className="flex items-center justify-center gap-2 w-full py-2 px-3 rounded-xl bg-slate-800/80 hover:bg-slate-800 text-slate-300 hover:text-white text-xs font-semibold border border-slate-700/60 transition-colors"
              title="Baixar cópia de segurança de todos os dados"
            >
              <span>💾 Fazer Backup (Download)</span>
            </a>
          )}

          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center justify-center gap-2 w-full py-2 px-3 rounded-xl bg-rose-950/20 hover:bg-rose-900/40 text-rose-300 hover:text-rose-200 text-xs font-semibold border border-rose-900/40 transition-colors cursor-pointer"
            title="Encerrar sessão"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sair do Sistema</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:ml-64 flex flex-col min-h-screen">
        {/* Mobile Header */}
        <header className="md:hidden bg-slate-900 text-white p-4 flex items-center justify-between sticky top-0 z-30 shadow-md">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="p-1 rounded-lg text-slate-300 hover:text-white"
            >
              <Menu className="w-6 h-6" />
            </button>
            <div>
              <span className="font-bold text-sm block leading-tight">Dr. Nael Odontologia</span>
              <span className="text-[10px] text-sky-400 font-semibold">{accessMeta.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {hasHealth ? (
              <button
                onClick={() => handleOpenAgendamento()}
                className="p-1.5 px-2.5 rounded-lg bg-sky-600 text-white text-xs font-bold"
              >
                + Consulta
              </button>
            ) : (
              <button
                onClick={() => handleOpenPagamento()}
                className="p-1.5 px-2.5 rounded-lg bg-emerald-600 text-white text-xs font-bold"
              >
                + Cobrança
              </button>
            )}
            <button
              onClick={handleLogout}
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 transition-colors"
              title="Sair do Sistema"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-24">
              <div className="w-12 h-12 border-4 border-sky-200 border-t-sky-600 rounded-full animate-spin mb-4" />
              <p className="text-sm font-semibold text-slate-600">Carregando sistema...</p>
            </div>
          ) : (
            <>
              {currentView === 'dashboard' && (
                <DashboardView
                  stats={stats}
                  user={user}
                  canHealth={hasHealth}
                  canFinance={hasFinance}
                  onNavigate={navigateTo}
                  onSelectPaciente={handleSelectPaciente}
                  onOpenNovoPaciente={() => setIsNovoPacienteOpen(true)}
                  onOpenNovoAgendamento={() => handleOpenAgendamento()}
                  onOpenNovoPagamento={() => handleOpenPagamento()}
                />
              )}

              {currentView === 'agenda' && hasHealth && (
                <AgendaView
                  canFinance={hasFinance}
                  onSelectPaciente={handleSelectPaciente}
                  onOpenNovoAgendamento={() => handleOpenAgendamento()}
                />
              )}

              {currentView === 'pacientes' && hasHealth && (
                <PacientesView
                  pacientes={pacientes}
                  canFinance={hasFinance}
                  onSelectPaciente={handleSelectPaciente}
                  onOpenNovoPaciente={() => setIsNovoPacienteOpen(true)}
                  onOpenNovoAgendamento={handleOpenAgendamento}
                  onDeletePaciente={handleDeletePaciente}
                />
              )}

              {currentView === 'prontuario' && hasHealth && (
                <ProntuarioView
                  pacienteId={selectedPacienteId}
                  canFinance={hasFinance}
                  onBack={() => navigateTo('pacientes')}
                  onOpenNovoAgendamento={handleOpenAgendamento}
                  onDeletePaciente={handleDeletePaciente}
                />
              )}

              {currentView === 'admin-dentistas' && hasFinance && (
                <DentistasView />
              )}

              {currentView === 'admin-pacientes' && hasFinance && (
                <AdminPacientesView
                  canHealth={hasHealth}
                  onSelectPaciente={handleSelectPaciente}
                  onDataChanged={loadInitialData}
                />
              )}

              {currentView === 'financeiro' && hasFinance && (
                <FinanceiroView
                  canHealth={hasHealth}
                  onSelectPaciente={handleSelectPaciente}
                  onOpenNovoPagamento={() => handleOpenPagamento()}
                />
              )}

              {currentView === 'usuarios' && hasAdmin && (
                <UsuariosView
                  currentUser={user}
                  onCurrentUserUpdated={handleCurrentUserUpdated}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Modais Globais */}
      {hasHealth && isNovoPacienteOpen && (
        <ModalNovoPaciente
          isOpen={isNovoPacienteOpen}
          onClose={() => setIsNovoPacienteOpen(false)}
          onCreated={handleCreatedPaciente}
        />
      )}

      {hasHealth && isNovoAgendamentoOpen && (
        <ModalNovoAgendamento
          isOpen={isNovoAgendamentoOpen}
          onClose={() => setIsNovoAgendamentoOpen(false)}
          pacientes={pacientes}
          defaultPacienteId={defaultPacienteId}
          canFinance={hasFinance}
          onCreated={handleCreatedAgendamento}
        />
      )}

      {hasFinance && isNovoPagamentoOpen && (
        <ModalNovoPagamento
          isOpen={isNovoPagamentoOpen}
          onClose={() => setIsNovoPagamentoOpen(false)}
          pacientes={pacientes}
          defaultPacienteId={defaultPacienteId}
          onCreated={handleCreatedPagamento}
        />
      )}
    </div>
  );
}
