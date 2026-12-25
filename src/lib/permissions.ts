import type { UserRole } from '@/types/domain';

export type ModuleKey =
  | 'dashboard'
  | 'projects'
  | 'workProgress'
  | 'labour'
  | 'materials'
  | 'purchases'
  | 'billing'
  | 'reports'
  | 'settings';

export type PermissionAction = 'view' | 'create' | 'edit' | 'approve' | 'archive' | 'export';

export interface RoleMeta {
  id: UserRole;
  label: string;
  shortLabel: string;
  description: string;
  defaultUser: string;
  badgeColor: string;
}

export const ROLE_LIST: RoleMeta[] = [
  {
    id: 'owner',
    label: 'Contractor Owner',
    shortLabel: 'Owner',
    description: 'Full access across projects, approvals, billing, reports, and settings.',
    defaultUser: 'Aravindhan Sundaram',
    badgeColor: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
  },
  {
    id: 'site_engineer',
    label: 'Site Engineer',
    shortLabel: 'Engineer',
    description: 'Manages projects, milestones, daily work logs, and material requests.',
    defaultUser: 'Karthik Rajendran',
    badgeColor: 'bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-300',
  },
  {
    id: 'supervisor',
    label: 'Site Supervisor',
    shortLabel: 'Supervisor',
    description: 'Logs daily progress, labour attendance, and views site material stock.',
    defaultUser: 'Murugan Selvam',
    badgeColor: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300',
  },
  {
    id: 'purchaser',
    label: 'Purchaser',
    shortLabel: 'Purchaser',
    description: 'Handles material requests, store inventory, POs, and supplier receipts.',
    defaultUser: 'Priya Venkatesh',
    badgeColor: 'bg-purple-100 text-purple-800 dark:bg-purple-500/20 dark:text-purple-300',
  },
  {
    id: 'accountant',
    label: 'Accountant',
    shortLabel: 'Accountant',
    description: 'Reviews wages, approves expenses, manages client billing and reports.',
    defaultUser: 'Senthil Kumar N',
    badgeColor: 'bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-200',
  },
];

export const ROLE_META_MAP: Record<UserRole, RoleMeta> = ROLE_LIST.reduce(
  (acc, item) => ({ ...acc, [item.id]: item }),
  {} as Record<UserRole, RoleMeta>,
);

const MATRIX: Record<UserRole, Record<ModuleKey, PermissionAction[]>> = {
  owner: {
    dashboard: ['view', 'export'],
    projects: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    workProgress: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    labour: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    materials: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    purchases: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    billing: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    reports: ['view', 'export'],
    settings: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
  },
  site_engineer: {
    dashboard: ['view'],
    projects: ['view', 'create', 'edit', 'export'],
    workProgress: ['view', 'create', 'edit', 'approve', 'export'],
    labour: ['view', 'create', 'edit', 'approve'],
    materials: ['view', 'create', 'edit'],
    purchases: ['view', 'create'],
    billing: ['view'],
    reports: ['view', 'export'],
    settings: ['view'],
  },
  supervisor: {
    dashboard: ['view'],
    projects: ['view'],
    workProgress: ['view', 'create', 'edit'],
    labour: ['view', 'create', 'edit'],
    materials: ['view', 'create'],
    purchases: ['view'],
    billing: [],
    reports: ['view'],
    settings: ['view'],
  },
  purchaser: {
    dashboard: ['view'],
    projects: ['view'],
    workProgress: ['view'],
    labour: ['view'],
    materials: ['view', 'create', 'edit', 'approve', 'export'],
    purchases: ['view', 'create', 'edit', 'approve', 'export'],
    billing: ['view'],
    reports: ['view', 'export'],
    settings: ['view'],
  },
  accountant: {
    dashboard: ['view', 'export'],
    projects: ['view', 'export'],
    workProgress: ['view'],
    labour: ['view', 'approve', 'export'],
    materials: ['view', 'export'],
    purchases: ['view', 'approve', 'export'],
    billing: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    reports: ['view', 'export'],
    settings: ['view', 'edit'],
  },
};

export function canPerform(
  role: UserRole,
  module: ModuleKey,
  action: PermissionAction,
): boolean {
  return MATRIX[role]?.[module]?.includes(action) ?? false;
}

export function getRolePermissionsMatrix(): Record<UserRole, Record<ModuleKey, PermissionAction[]>> {
  return MATRIX;
}
