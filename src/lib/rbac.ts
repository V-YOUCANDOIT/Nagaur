import type { UserRole } from '../types/index.ts';
import type { NavTab } from '../components/layout/Sidebar.tsx';

// Single source of truth for Role-Based Access Control (Frontend tabs + action flags)
// Mirrored on Express backend via requireRole(...) middleware.
export const ROLE_ALLOWED_TABS: Record<UserRole, NavTab[]> = {
  'Super Administrator': [
    'dashboard', 'war-room', 'geography',
    'booths', 'voters', 'beneficiaries', 'grievances',
    'field-activity', 'morchas', 'poster-studio', 'campaigns', 'events', 'surveys', 'volunteers',
    'units', 'finances', 'announcements', 'ai-assist', 'reports', 'audit-logs',
  ],
  'Central Administrator': [
    'dashboard', 'war-room', 'geography',
    'booths', 'voters', 'beneficiaries', 'grievances',
    'field-activity', 'morchas', 'poster-studio', 'campaigns', 'events', 'surveys', 'volunteers',
    'units', 'finances', 'announcements', 'ai-assist', 'reports',
  ],
  'State Coordinator': [
    'dashboard', 'war-room', 'geography',
    'booths', 'voters', 'beneficiaries', 'grievances',
    'field-activity', 'morchas', 'poster-studio', 'campaigns', 'events', 'surveys', 'volunteers',
    'announcements', 'ai-assist', 'reports',
  ],
  'District Coordinator': [
    'dashboard', 'war-room', 'geography',
    'booths', 'voters', 'beneficiaries', 'grievances',
    'field-activity', 'morchas', 'poster-studio', 'events', 'surveys', 'volunteers',
    'announcements', 'ai-assist',
  ],
  'Constituency Manager': [
    'dashboard', 'war-room', 'geography',
    'booths', 'voters', 'beneficiaries', 'grievances',
    'field-activity', 'poster-studio', 'events', 'surveys', 'announcements',
  ],
  'Campaign Manager': [
    'dashboard', 'war-room', 'geography',
    'booths', 'voters', 'beneficiaries', 'grievances',
    'field-activity', 'poster-studio', 'campaigns', 'events', 'announcements', 'ai-assist',
  ],
  'Volunteer / Ground Worker': [
    'dashboard', 'geography', 'voters', 'beneficiaries', 'grievances',
    'field-activity', 'poster-studio', 'events', 'announcements',
  ],
};

export const ROLE_SUMMARY: Record<UserRole, string> = {
  'Super Administrator': 'Full district & Nagaur command including security audit logs and fund approvals',
  'Central Administrator': 'All operations, booth rolls, PDF imports, and treasury approvals (no audit log)',
  'State Coordinator': 'Assembly Prabhari: booth hierarchy, PDF import, leads, campaigns & CSV exports',
  'District Coordinator': 'Mandal President: voters, PDF import, field check-ins, morchas & alerts',
  'Constituency Manager': 'Shakti Kendra Lead: booths, voters, Labharthi, grievances & field check-ins',
  'Campaign Manager': 'Booth/Campaign Lead: war room, tasks, voter triage, check-ins & alerts',
  'Volunteer / Ground Worker': 'Field view only: voters & slips, Labharthi follow-up, grievances, check-ins & posters',
};

export function canAccessTab(role: UserRole | undefined, tab: NavTab): boolean {
  if (!role) return false;
  return (ROLE_ALLOWED_TABS[role] || []).includes(tab);
}

export function canImportEciPdf(role: UserRole | undefined): boolean {
  return ['Super Administrator', 'Central Administrator', 'State Coordinator', 'District Coordinator'].includes(role || '');
}

export function canEditBooths(role: UserRole | undefined): boolean {
  return ['Super Administrator', 'Central Administrator', 'State Coordinator', 'District Coordinator', 'Constituency Manager'].includes(role || '');
}

export function canVerifyCheckins(role: UserRole | undefined): boolean {
  return ['Super Administrator', 'Central Administrator', 'State Coordinator', 'District Coordinator'].includes(role || '');
}

export function canLogTurnout(role: UserRole | undefined): boolean {
  return role !== 'Volunteer / Ground Worker' && Boolean(role);
}
