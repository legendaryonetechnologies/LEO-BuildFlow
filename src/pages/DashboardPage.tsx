import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  Building2,
  ClipboardCheck,
  HardHat,
  Boxes,
  ShoppingCart,
  ReceiptIndianRupee,
  AlertTriangle,
  ArrowRight,
  Plus,
  CheckCircle2,
  Clock,
  GanttChartSquare,
} from 'lucide-react';
import { useBuildFlowStore } from '@/store/useBuildFlowStore';
import {
  computeDashboardSummary,
  calculateProjectFinancials,
  calculateProjectProgress,
} from '@/lib/calculations';
import { formatDate, formatINR, relativeTime } from '@/lib/format';
import { Button, Card, ProgressBar, StatusBadge } from '@/components/ui';
import { ROLE_META_MAP, canPerform } from '@/lib/permissions';

export function DashboardPage() {
  const navigate = useNavigate();
  const { data, globalSiteFilter } = useBuildFlowStore();
  const role = data.settings.activeRole;
  const roleMeta = ROLE_META_MAP[role];

  const summary = useMemo(
    () => computeDashboardSummary(data, globalSiteFilter),
    [data, globalSiteFilter],
  );

  const activeProjects = useMemo(
    () =>
      data.projects
        .filter(
          (p) =>
            !p.archived &&
            p.status !== 'Completed' &&
            (globalSiteFilter === 'all' || p.siteId === globalSiteFilter),
        )
        .slice(0, 6),
    [data.projects, globalSiteFilter],
  );

  const budgetChartData = useMemo(
    () =>
      activeProjects.map((p) => {
        const fin = calculateProjectFinancials(
          p,
          data.purchaseOrders,
          data.labourEntries,
          data.clientBills,
        );
        return {
          name: p.refCode,
          fullName: p.name,
          Budget: Math.round(p.contractValue / 100000),
          Expense: Math.round(fin.totalActualExpense / 100000),
          Billed: Math.round(fin.billedGross / 100000),
        };
      }),
    [activeProjects, data.purchaseOrders, data.labourEntries, data.clientBills],
  );

  // Gantt-style timeline bounds across active milestones
  const ganttRows = useMemo(() => {
    const projectIds = new Set(activeProjects.map((p) => p.id));
    const ms = data.milestones
      .filter((m) => projectIds.has(m.projectId))
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
      .slice(0, 8);
    if (ms.length === 0) return { items: [], minMs: 0, spanMs: 1 };
    const times = ms.flatMap((m) => [new Date(m.startDate).getTime(), new Date(m.endDate).getTime()]);
    const minMs = Math.min(...times);
    const maxMs = Math.max(...times);
    return {
      items: ms,
      minMs,
      spanMs: Math.max(86_400_000, maxMs - minMs),
    };
  }, [activeProjects, data.milestones]);

  const lowStockItems = useMemo(
    () =>
      data.materials
        .filter(
          (m) =>
            !m.archived &&
            (m.status === 'Low Stock' || m.status === 'Out of Stock') &&
            (globalSiteFilter === 'all' || m.siteId === globalSiteFilter),
        )
        .slice(0, 5),
    [data.materials, globalSiteFilter],
  );

  const pendingPOs = useMemo(
    () => data.purchaseOrders.filter((p) => !p.archived && p.status === 'Pending Approval'),
    [data.purchaseOrders],
  );

  const todayMs = new Date('2026-12-25').getTime();
  const todayOffsetPct =
    ganttRows.spanMs > 0
      ? Math.min(100, Math.max(0, ((todayMs - ganttRows.minMs) / ganttRows.spanMs) * 100))
      : 50;

  return (
    <div className="space-y-5">
      {/* Executive Site Banner */}
      <div className="rounded-2xl bg-navy-900 blueprint-grid text-white p-5 sm:p-6 border border-navy-800 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2 text-amber-400 text-[11px] font-semibold uppercase tracking-wider">
              <HardHat className="h-3.5 w-3.5" />
              <span>Site Operations Command · {roleMeta.label}</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight mt-1">
              {data.settings.companyName}
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl">
              Live progress by milestone, budget vs expense tracking, labour attendance, material stock ledger, and pending approvals across Tamil Nadu industrial sites.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {canPerform(role, 'projects', 'create') && (
              <Button variant="amber" size="sm" onClick={() => navigate('/projects')}>
                <Plus className="h-3.5 w-3.5" />
                New Project
              </Button>
            )}
            {canPerform(role, 'workProgress', 'create') && (
              <Button
                variant="outline"
                size="sm"
                className="bg-white/10 border-white/20 text-white hover:bg-white/20"
                onClick={() => navigate('/work-progress')}
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                Log Work
              </Button>
            )}
            {canPerform(role, 'purchases', 'create') && (
              <Button
                variant="outline"
                size="sm"
                className="bg-white/10 border-white/20 text-white hover:bg-white/20"
                onClick={() => navigate('/purchases')}
              >
                <ShoppingCart className="h-3.5 w-3.5" />
                Create PO
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Primary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3.5">
        <KpiCard
          label="Milestone Progress"
          value={`${summary.avgProgress}%`}
          sub={`${summary.completedMilestones}/${summary.totalMilestones} completed · ${summary.delayedMilestones} delayed`}
          icon={Building2}
          accent="amber"
          onClick={() => navigate('/projects')}
        />
        <KpiCard
          label="Budget vs Expense"
          value={formatINR(summary.totalExpense, true)}
          sub={`of ${formatINR(summary.totalBudget, true)} (${summary.budgetUtilizationPct}% used)`}
          icon={ReceiptIndianRupee}
          accent="navy"
          onClick={() => navigate('/reports')}
        />
        <KpiCard
          label="Labour Attendance"
          value={`${summary.attendancePct}%`}
          sub={`${summary.presentCount}/${summary.labourEntriesCount} entries · ${formatINR(summary.labourSpend, true)}`}
          icon={HardHat}
          accent="emerald"
          onClick={() => navigate('/labour')}
        />
        <KpiCard
          label="Material Stock"
          value={formatINR(summary.inventoryValue, true)}
          sub={`${summary.lowStockCount} low/out of ${summary.totalMaterials} items`}
          icon={Boxes}
          accent={summary.lowStockCount > 0 ? 'rose' : 'emerald'}
          onClick={() => navigate('/materials')}
        />
        <KpiCard
          label="Pending Approvals"
          value={String(summary.pendingApprovalsTotal)}
          sub={`${summary.pendingPOApprovals} PO · ${summary.pendingMaterialRequests} MR · ${summary.pendingWorkLogs} WL`}
          icon={Clock}
          accent="amber"
          onClick={() => navigate('/purchases')}
        />
      </div>

      {/* Charts + Milestone Gantt row */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Budget vs Expense Chart */}
        <Card className="xl:col-span-5 p-4 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-bold text-navy-900 dark:text-white">
                Budget vs Expense vs Billed
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Active projects in ₹ Lakhs (computed live from POs, wages & bills)
              </p>
            </div>
            <Button variant="ghost" size="xs" onClick={() => navigate('/reports')}>
              Report <ArrowRight className="h-3 w-3" />
            </Button>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={budgetChartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" strokeOpacity={0.35} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} unit="L" />
                <Tooltip
                  formatter={(v: number) => [`₹${v.toLocaleString('en-IN')} L`, '']}
                  contentStyle={{
                    borderRadius: 10,
                    borderColor: '#cbd5e1',
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="Budget" fill="#0F1D36" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Expense" fill="#D97706" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Billed" fill="#10B981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Gantt-style Milestone Timeline */}
        <Card className="xl:col-span-7 p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <GanttChartSquare className="h-4 w-4 text-amber-500" />
              <div>
                <h2 className="text-sm font-bold text-navy-900 dark:text-white">
                  Milestone Gantt Schedule
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Live schedule bars with progress overlay (amber line = today)
                </p>
              </div>
            </div>
            <Button variant="ghost" size="xs" onClick={() => navigate('/projects')}>
              Open Gantt <ArrowRight className="h-3 w-3" />
            </Button>
          </div>

          <div className="space-y-2.5 overflow-x-auto">
            <div className="min-w-[520px] space-y-2.5">
              {ganttRows.items.map((m) => {
                const proj = data.projects.find((p) => p.id === m.projectId);
                const start = new Date(m.startDate).getTime();
                const end = new Date(m.endDate).getTime();
                const leftPct = ((start - ganttRows.minMs) / ganttRows.spanMs) * 100;
                const widthPct = Math.max(4, ((end - start) / ganttRows.spanMs) * 100);
                const barColor =
                  m.status === 'Completed'
                    ? 'bg-emerald-500'
                    : m.status === 'Delayed'
                      ? 'bg-rose-500'
                      : 'bg-amber-500';

                return (
                  <div key={m.id} className="grid grid-cols-12 items-center gap-3">
                    <div className="col-span-4 min-w-0">
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {m.name}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        {proj?.refCode} · {m.assignee}
                      </div>
                    </div>
                    <div className="col-span-6 relative h-6 rounded-md bg-slate-100 dark:bg-slate-800/80 overflow-hidden">
                      <div
                        className="absolute top-0 bottom-0 w-px bg-amber-600/80 z-10"
                        style={{ left: `${todayOffsetPct}%` }}
                        title="Today (Demo: 25 Dec 2026)"
                      />
                      <div
                        className="absolute top-1 bottom-1 rounded bg-navy-900/20 dark:bg-white/15 overflow-hidden"
                        style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                        title={`${formatDate(m.startDate, data.settings.dateFormat)} – ${formatDate(m.endDate, data.settings.dateFormat)}`}
                      >
                        <div
                          className={`h-full ${barColor} transition-all`}
                          style={{ width: `${m.progressPct}%` }}
                        />
                      </div>
                    </div>
                    <div className="col-span-2 text-right tabular-nums text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {m.progressPct}%
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </Card>
      </div>

      {/* Bottom 3-column operational cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Active Projects Snapshot */}
        <Card className="p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-navy-900 dark:text-white">
              Active Sites Overview
            </h2>
            <span className="text-[11px] font-semibold text-slate-500">
              {activeProjects.length} active
            </span>
          </div>
          <div className="space-y-3">
            {activeProjects.map((p) => {
              const prog = calculateProjectProgress(p.id, data.milestones);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => navigate('/projects')}
                  className="w-full text-left group cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 group-hover:text-amber-600 truncate">
                      {p.name}
                    </span>
                    <span className="text-xs font-bold tabular-nums text-navy-900 dark:text-amber-400">
                      {prog}%
                    </span>
                  </div>
                  <ProgressBar value={prog} color={p.status === 'On Hold' ? 'rose' : 'amber'} />
                  <div className="flex items-center justify-between mt-1 text-[10.5px] text-slate-500">
                    <span>{p.refCode} · {p.batchCode}</span>
                    <span>{formatINR(p.contractValue, true)}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </Card>

        {/* Actionable Reminders */}
        <Card className="p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-navy-900 dark:text-white">
              Action Queue & Alerts
            </h2>
            <span className="text-[11px] font-semibold text-amber-600">
              {pendingPOs.length + lowStockItems.length} items
            </span>
          </div>
          <div className="space-y-2.5">
            {pendingPOs.map((po) => (
              <div
                key={po.id}
                onClick={() => navigate('/purchases')}
                className="flex items-start justify-between gap-2 rounded-lg border border-amber-200 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-500/10 p-2.5 cursor-pointer hover:border-amber-400"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-amber-950 dark:text-amber-200">
                    Approve {po.poNumber}
                  </div>
                  <div className="text-[11px] text-amber-800/80 dark:text-amber-300/80 truncate">
                    {po.notes || 'Pending owner approval'}
                  </div>
                </div>
                <span className="text-xs font-bold tabular-nums text-amber-900 dark:text-amber-200 shrink-0">
                  {formatINR(po.totalCost, true)}
                </span>
              </div>
            ))}
            {lowStockItems.map((m) => (
              <div
                key={m.id}
                onClick={() => navigate('/materials')}
                className="flex items-start justify-between gap-2 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-500/10 p-2.5 cursor-pointer hover:border-rose-400"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <AlertTriangle className="h-3.5 w-3.5 text-rose-600 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-rose-900 dark:text-rose-200 truncate">
                      {m.name}
                    </div>
                    <div className="text-[11px] text-rose-700/80 dark:text-rose-300/80">
                      Stock: {m.stockQty} {m.unit} (Reorder: {m.reorderLevel})
                    </div>
                  </div>
                </div>
                <StatusBadge status={m.status} />
              </div>
            ))}
            {pendingPOs.length === 0 && lowStockItems.length === 0 && (
              <div className="flex items-center gap-2 text-xs text-emerald-600 py-6 justify-center">
                <CheckCircle2 className="h-4 w-4" />
                <span>All clear — no pending POs or low-stock alerts.</span>
              </div>
            )}
          </div>
        </Card>

        {/* Recent Activity */}
        <Card className="p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-navy-900 dark:text-white">
              Recent Activity Ledger
            </h2>
            <span className="text-[11px] text-slate-500">Append-only</span>
          </div>
          <div className="space-y-3 max-h-[290px] overflow-y-auto pr-1">
            {data.activityLogs.slice(0, 8).map((log) => (
              <div key={log.id} className="flex items-start gap-2.5">
                <div className="mt-1 h-2 w-2 rounded-full bg-amber-500 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11.5px] font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {log.action} · {log.entityRef}
                    </span>
                    <span className="text-[10px] text-slate-400 shrink-0">
                      {relativeTime(log.timestamp)}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                    {log.summary}
                  </p>
                  <div className="text-[10px] text-slate-400 mt-0.5">{log.actor}</div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  icon: Icon,
  accent,
  onClick,
}: {
  label: string;
  value: string;
  sub: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: 'amber' | 'navy' | 'emerald' | 'rose';
  onClick: () => void;
}) {
  const iconBg = {
    amber: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
    navy: 'bg-navy-900/10 text-navy-900 dark:bg-blue-500/20 dark:text-blue-300',
    emerald: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
    rose: 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
  }[accent];

  return (
    <Card
      onClick={onClick}
      className="p-4 cursor-pointer hover:border-amber-400 dark:hover:border-amber-500/50 transition-colors"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11.5px] font-semibold text-slate-500 dark:text-slate-400">
          {label}
        </span>
        <div className={`rounded-lg p-1.5 ${iconBg}`}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <div className="text-2xl font-bold tracking-tight tabular-nums text-navy-900 dark:text-white mt-2">
        {value}
      </div>
      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">{sub}</div>
    </Card>
  );
}
