import React, { useMemo, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Building2,
  ClipboardCheck,
  HardHat,
  Boxes,
  ShoppingCart,
  ReceiptIndianRupee,
  BarChart3,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Bell,
  Sun,
  Moon,
  Menu,
  X,
  ChevronRight,
  UserCheck,
  MapPin,
  ShieldAlert,
} from 'lucide-react';
import { useBuildFlowStore } from '@/store/useBuildFlowStore';
import { BrandLogo } from './BrandLogo';
import { ToastIcon } from './ui';
import { ROLE_LIST, ROLE_META_MAP, canPerform, type ModuleKey } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import { relativeTime } from '@/lib/format';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  module: ModuleKey;
  group: 'Operations' | 'Commercial' | 'Insights & Admin';
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/', icon: LayoutDashboard, module: 'dashboard', group: 'Operations' },
  { label: 'Projects & Sites', to: '/projects', icon: Building2, module: 'projects', group: 'Operations' },
  { label: 'Work Progress', to: '/work-progress', icon: ClipboardCheck, module: 'workProgress', group: 'Operations' },
  { label: 'Labour & Contractors', to: '/labour', icon: HardHat, module: 'labour', group: 'Operations' },
  { label: 'Materials & Stores', to: '/materials', icon: Boxes, module: 'materials', group: 'Operations' },
  { label: 'Purchases & Expenses', to: '/purchases', icon: ShoppingCart, module: 'purchases', group: 'Commercial' },
  { label: 'Client Billing', to: '/billing', icon: ReceiptIndianRupee, module: 'billing', group: 'Commercial' },
  { label: 'Reports Center', to: '/reports', icon: BarChart3, module: 'reports', group: 'Insights & Admin' },
  { label: 'Settings', to: '/settings', icon: Settings, module: 'settings', group: 'Insights & Admin' },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    data,
    toasts,
    dismissToast,
    switchRole,
    toggleTheme,
    globalSiteFilter,
    setGlobalSiteFilter,
    markNotificationRead,
    markAllNotificationsRead,
  } = useBuildFlowStore();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [roleOpen, setRoleOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const role = data.settings.activeRole;
  const roleMeta = ROLE_META_MAP[role];
  const unreadCount = data.notifications.filter((n) => !n.read).length;

  const currentNav = NAV_ITEMS.find((n) =>
    n.to === '/' ? location.pathname === '/' : location.pathname.startsWith(n.to),
  );

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: { type: string; title: string; subtitle: string; to: string }[] = [];
    for (const p of data.projects) {
      if (p.name.toLowerCase().includes(q) || p.refCode.toLowerCase().includes(q) || p.batchCode.toLowerCase().includes(q)) {
        results.push({ type: 'Project', title: `${p.refCode} · ${p.name}`, subtitle: p.status, to: '/projects' });
      }
    }
    for (const w of data.workLogs) {
      if (w.taskName.toLowerCase().includes(q) || w.refCode.toLowerCase().includes(q) || w.batchLotCode.toLowerCase().includes(q)) {
        results.push({ type: 'Work Log', title: `${w.refCode} · ${w.taskName}`, subtitle: `${w.actualQty} ${w.unit} · ${w.status}`, to: '/work-progress' });
      }
    }
    for (const m of data.materials) {
      if (m.name.toLowerCase().includes(q) || m.refCode.toLowerCase().includes(q)) {
        results.push({ type: 'Material', title: `${m.refCode} · ${m.name}`, subtitle: `${m.stockQty} ${m.unit} · ${m.status}`, to: '/materials' });
      }
    }
    for (const po of data.purchaseOrders) {
      if (po.poNumber.toLowerCase().includes(q) || po.notes.toLowerCase().includes(q)) {
        results.push({ type: 'PO', title: po.poNumber, subtitle: po.status, to: '/purchases' });
      }
    }
    for (const b of data.clientBills) {
      if (b.invoiceNumber.toLowerCase().includes(q) || b.description.toLowerCase().includes(q)) {
        results.push({ type: 'Invoice', title: b.invoiceNumber, subtitle: `${b.status}`, to: '/billing' });
      }
    }
    return results.slice(0, 10);
  }, [searchQuery, data]);

  const groups: NavItem['group'][] = ['Operations', 'Commercial', 'Insights & Admin'];

  const sidebarContent = (
    <div className="flex h-full flex-col bg-navy-950 text-slate-100 select-none">
      {/* Brand header */}
      <div className="flex h-16 items-center justify-between px-3.5 border-b border-white/10">
        <BrandLogo showText={!collapsed} inverted subtitle="Construction Ops" />
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden lg:inline-flex rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
        >
          {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
          className="lg:hidden rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-5" aria-label="Main navigation">
        {groups.map((group) => {
          const items = NAV_ITEMS.filter(
            (i) => i.group === group && canPerform(role, i.module, 'view'),
          );
          if (items.length === 0) return null;
          return (
            <div key={group}>
              {!collapsed && (
                <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {group}
                </div>
              )}
              <div className="space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === '/'}
                      onClick={() => setMobileOpen(false)}
                      title={collapsed ? item.label : undefined}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors',
                          isActive
                            ? 'bg-amber-500 text-navy-950 font-semibold shadow-xs'
                            : 'text-slate-300 hover:bg-white/10 hover:text-white',
                          collapsed && 'justify-center px-2',
                        )
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Footer attribution */}
      <div className="border-t border-white/10 px-3 py-3 text-[11px] text-slate-400">
        {!collapsed ? (
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-amber-400 font-medium">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
              <span>Local Demo Mode</span>
            </div>
            <p className="text-[10.5px] text-slate-400 leading-snug">
              Powered by{' '}
              <a
                href="https://www.legendaryone.in"
                target="_blank"
                rel="noreferrer"
                className="text-slate-200 underline decoration-amber-500/60 hover:text-white"
              >
                Legendary One
              </a>
            </p>
          </div>
        ) : (
          <div className="text-center font-bold text-amber-400" title="Powered by Legendary One">
            LO
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#0B1220] text-slate-900 dark:text-slate-100">
      {/* Desktop sidebar */}
      <aside
        className={cn(
          'no-print hidden lg:block shrink-0 transition-all duration-200 sticky top-0 h-screen',
          collapsed ? 'w-[68px]' : 'w-[244px]',
        )}
      >
        {sidebarContent}
      </aside>

      {/* Mobile sidebar overlay */}
      {mobileOpen && (
        <div
          className="no-print fixed inset-0 z-50 lg:hidden flex bg-slate-950/60"
          onClick={() => setMobileOpen(false)}
        >
          <div className="w-[260px] h-full" onClick={(e) => e.stopPropagation()}>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="no-print sticky top-0 z-30 h-16 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0F182B]/95 backdrop-blur flex items-center justify-between gap-3 px-4 lg:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 truncate">
              <span className="font-semibold text-navy-900 dark:text-slate-200">LEO BuildFlow</span>
              <ChevronRight className="h-3.5 w-3.5 shrink-0" />
              <span className="text-slate-700 dark:text-slate-300 font-medium truncate">
                {currentNav?.label ?? 'Workspace'}
              </span>
            </div>
            <div className="sm:hidden">
              <BrandLogo size="sm" subtitle="" />
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Global site filter */}
            <div className="hidden md:flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 h-9">
              <MapPin className="h-3.5 w-3.5 text-amber-500 shrink-0" />
              <select
                value={globalSiteFilter}
                onChange={(e) => setGlobalSiteFilter(e.target.value)}
                aria-label="Filter active site"
                className="bg-transparent text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none max-w-[165px] cursor-pointer"
              >
                <option value="all" className="dark:bg-slate-900">All Sites ({data.sites.length})</option>
                {data.sites.map((s) => (
                  <option key={s.id} value={s.id} className="dark:bg-slate-900">
                    {s.branchCode} · {s.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Global search button */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Open global search"
              className="inline-flex items-center gap-2 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 text-xs text-slate-500 hover:border-amber-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Search records...</span>
            </button>

            {/* Theme toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-amber-400 cursor-pointer"
            >
              {data.settings.theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4 text-navy-800" />
              )}
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setRoleOpen(false);
                }}
                aria-label="Notifications"
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-amber-400 cursor-pointer"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-navy-950">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111C30] shadow-xl z-40 overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-200 dark:border-slate-800">
                    <span className="text-xs font-bold text-navy-900 dark:text-white">
                      Notifications ({unreadCount} unread)
                    </span>
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      className="text-[11px] font-medium text-amber-600 hover:underline cursor-pointer"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {data.notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          markNotificationRead(n.id);
                          setNotifOpen(false);
                          navigate(n.route);
                        }}
                        className={cn(
                          'w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer',
                          !n.read && 'bg-amber-50/50 dark:bg-amber-500/5',
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {n.title}
                          </span>
                          <span className="text-[10px] text-slate-400 shrink-0">
                            {relativeTime(n.createdAt)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                          {n.message}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Role switcher */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setRoleOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-2 pr-2.5 hover:border-amber-400 cursor-pointer"
              >
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-navy-900 text-amber-400 text-[11px] font-bold">
                  {data.settings.activeUserName.slice(0, 1)}
                </div>
                <div className="hidden sm:block text-left leading-tight">
                  <div className="text-[11.5px] font-semibold text-slate-900 dark:text-white">
                    {data.settings.activeUserName.split(' ')[0]}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    {roleMeta.shortLabel}
                  </div>
                </div>
              </button>

              {roleOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111C30] shadow-xl z-40 overflow-hidden">
                  <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
                    <div className="text-[11px] font-bold text-navy-900 dark:text-white flex items-center gap-1.5">
                      <UserCheck className="h-3.5 w-3.5 text-amber-500" />
                      Switch Demo Persona
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Frontend-only simulated permissions (not production security).
                    </p>
                  </div>
                  <div className="p-1.5 space-y-0.5">
                    {ROLE_LIST.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => {
                          switchRole(r.id);
                          setRoleOpen(false);
                        }}
                        className={cn(
                          'w-full text-left rounded-lg px-2.5 py-2 transition-colors cursor-pointer',
                          r.id === role
                            ? 'bg-amber-50 border border-amber-200 dark:bg-amber-500/15 dark:border-amber-500/30'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800',
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-900 dark:text-white">
                            {r.label}
                          </span>
                          {r.id === role && (
                            <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                              Active
                            </span>
                          )}
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                          {r.defaultUser}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Global Search Modal */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-20 p-4 bg-slate-950/60 backdrop-blur-[1px]"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="w-full max-w-xl rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111C30] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <Search className="h-4 w-4 text-slate-400" />
              <input
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search projects, batch codes, work logs, materials, POs, invoices..."
                className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                ESC
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {searchQuery.trim() === '' ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  Type a reference ID (e.g. <strong>PRJ-2601</strong>, <strong>PO-2602</strong>, <strong>TMT</strong>) to jump directly to a module.
                </div>
              ) : searchResults.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No records match &ldquo;{searchQuery}&rdquo;.
                </div>
              ) : (
                searchResults.map((res, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      navigate(res.to);
                      setSearchOpen(false);
                      setSearchQuery('');
                    }}
                    className="w-full text-left px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {res.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {res.subtitle}
                      </div>
                    </div>
                    <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                      {res.type}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Toasts */}
      <div className="no-print fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-full pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto flex items-start gap-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111C30] p-3.5 shadow-xl"
          >
            <ToastIcon variant={t.variant} />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">{t.title}</div>
              {t.description && (
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {t.description}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
