export const ACCESS_LEVELS = {
  COMPLETO: 'completo',
  SAUDE: 'saude',
  FINANCEIRO: 'financeiro'
};

export const ACCESS_LEVEL_META = {
  completo: {
    key: 'completo',
    label: 'Modo Completo',
    shortLabel: 'Completo',
    tagline: 'Clínico + Administrativo + Usuários',
    description:
      'Acesso total à plataforma: prontuários, agenda, financeiro completo, backup e gerenciamento de usuários e níveis de acesso.',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    lightBadgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    accentBorder: 'border-amber-400 bg-amber-50/70 ring-amber-400',
    dotClass: 'bg-amber-500'
  },
  saude: {
    key: 'saude',
    label: 'Modo Clínico',
    shortLabel: 'Clínico',
    tagline: 'Prontuário, Odontograma & Agenda',
    description:
      'Acesso exclusivo à área clínica: agenda de consultas, cadastro de pacientes, odontograma, anamnese, evoluções e fotos. Sem acesso a valores ou administrativo.',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    lightBadgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    accentBorder: 'border-sky-500 bg-sky-50/70 ring-sky-500',
    dotClass: 'bg-sky-500'
  },
  financeiro: {
    key: 'financeiro',
    label: 'Modo Administrativo',
    shortLabel: 'Administrativo',
    tagline: 'Financeiro, Cobranças & Inadimplência',
    description:
      'Acesso exclusivo à gestão administrativa e financeira: painel de recebimentos, faturas pendentes/atrasadas, baixas e relatórios. Sem acesso a prontuários clínicos (LGPD).',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    lightBadgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    accentBorder: 'border-emerald-500 bg-emerald-50/70 ring-emerald-500',
    dotClass: 'bg-emerald-500'
  }
};

export function getAccessLevel(user) {
  return user?.nivelAcesso || ACCESS_LEVELS.COMPLETO;
}

export function canAccessHealth(user) {
  const level = getAccessLevel(user);
  return level === ACCESS_LEVELS.COMPLETO || level === ACCESS_LEVELS.SAUDE;
}

export function canAccessFinance(user) {
  const level = getAccessLevel(user);
  return level === ACCESS_LEVELS.COMPLETO || level === ACCESS_LEVELS.FINANCEIRO;
}

export function isAdmin(user) {
  return getAccessLevel(user) === ACCESS_LEVELS.COMPLETO;
}

export function getInitials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'US';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
