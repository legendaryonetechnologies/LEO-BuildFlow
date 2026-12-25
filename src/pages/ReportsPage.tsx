import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { Download, FileSpreadsheet, Printer, FileText } from 'lucide-react';
import { useBuildFlowStore } from '@/store/useBuildFlowStore';
import { calculateProjectFinancials, calculateAvailableStock } from '@/lib/calculations';
import { formatINR } from '@/lib/format';
import { exportToCSV, exportToExcel, exportToPDF } from '@/lib/exports';
import { Button, Card, PageHeader, StatusBadge } from '@/components/ui';

type ReportTab = 'milestones' | 'budget' | 'labour' | 'stock' | 'approvals';

const PIE_COLORS = ['#10B981', '#F59E0B', '#EF4444', '#3B82F6', '#0F1D36'];

export function ReportsPage() {
  const { data, globalSiteFilter, pushToast } = useBuildFlowStore();
  const [tab, setTab] = useState<ReportTab>('budget');

  const projects = useMemo(
    () =>
      data.projects.filter(
        (p) => !p.archived && (globalSiteFilter === 'all' || p.siteId === globalSiteFilter),
      ),
    [data.projects, globalSiteFilter],
  );

  const reportPayload = useMemo(() => {
    if (tab === 'milestones') {
      const pIds = new Set(projects.map((p) => p.id));
      const ms = data.milestones.filter((m) => pIds.has(m.projectId));
      return {
        title: 'Progress by Milestone Report',
        headers: ['Ref', 'Project', 'Milestone', 'Phase', 'Weight %', 'Progress %', 'Status'],
        rows: ms.map((m) => [
          m.refCode,
          data.projects.find((p) => p.id === m.projectId)?.name ?? '—',
          m.name,
          m.phase,
          m.plannedWeightPct,
          m.progressPct,
          m.status,
        ]),
        chart: ms.slice(0, 10).map((m) => ({ name: m.refCode, Progress: m.progressPct })),
      };
    }

    if (tab === 'budget') {
      const rowsData = projects.map((p) => {
        const fin = calculateProjectFinancials(p, data.purchaseOrders, data.labourEntries, data.clientBills);
        return { p, fin };
      });
      return {
        title: 'Budget vs Expense Report',
        headers: ['Ref', 'Project', 'Contract Budget (₹)', 'PO Spend (₹)', 'Labour (₹)', 'Total Expense (₹)', 'Billed (₹)', 'Margin %'],
        rows: rowsData.map(({ p, fin }) => [
          p.refCode,
          p.name,
          p.contractValue,
          fin.approvedPOMaterialSpend,
          fin.labourCost,
          fin.totalActualExpense,
          fin.billedGross,
          `${fin.marginPct}%`,
        ]),
        chart: rowsData.map(({ p, fin }) => ({
          name: p.refCode,
          Budget: Math.round(p.contractValue / 100000),
          Expense: Math.round(fin.totalActualExpense / 100000),
          Billed: Math.round(fin.billedGross / 100000),
        })),
      };
    }

    if (tab === 'labour') {
      const entries = data.labourEntries.filter(
        (l) => !l.archived && (globalSiteFilter === 'all' || l.siteId === globalSiteFilter),
      );
      const counts = ['Present', 'Overtime', 'Half-Day', 'Absent'].map((status) => ({
        name: status,
        value: entries.filter((e) => e.attendance === status).length,
      }));
      return {
        title: 'Labour Attendance & Wage Report',
        headers: ['Ref', 'Worker', 'Role', 'Date', 'Attendance', 'OT Hrs', 'Wage Est (₹)', 'Approval'],
        rows: entries.map((e) => [
          e.refCode,
          data.workers.find((w) => w.id === e.workerId)?.name ?? '—',
          e.role,
          e.date,
          e.attendance,
          e.overtimeHours,
          e.wageEstimate,
          e.approvalStatus,
        ]),
        chart: counts,
      };
    }

    if (tab === 'stock') {
      const mats = data.materials.filter(
        (m) => !m.archived && (globalSiteFilter === 'all' || m.siteId === globalSiteFilter),
      );
      return {
        title: 'Material Stock & Valuation Report',
        headers: ['Ref', 'Material', 'Site', 'Total Stock', 'Available', 'Held', 'Rejected', 'Value (₹)', 'Status'],
        rows: mats.map((m) => [
          m.refCode,
          m.name,
          data.sites.find((s) => s.id === m.siteId)?.branchCode ?? '—',
          `${m.stockQty} ${m.unit}`,
          calculateAvailableStock(m),
          m.heldQty,
          m.rejectedQty,
          Math.round(m.stockQty * m.unitRate),
          m.status,
        ]),
        chart: mats.slice(0, 8).map((m) => ({
          name: m.refCode,
          ValueLakhs: Number(((m.stockQty * m.unitRate) / 100000).toFixed(2)),
        })),
      };
    }

    // approvals
    const items: (string | number)[][] = [
      ...data.purchaseOrders
        .filter((po) => !po.archived && po.status === 'Pending Approval')
        .map((po) => ['Purchase Order', po.poNumber, po.notes || 'PO approval required', formatINR(po.totalCost), po.status]),
      ...data.materialRequests
        .filter((mr) => mr.status === 'Requested')
        .map((mr) => ['Material Request', mr.refCode, `${mr.requestedQty} units requested`, mr.requiredDate, mr.status]),
      ...data.workLogs
        .filter((wl) => !wl.archived && wl.status === 'Submitted')
        .map((wl) => ['Work Progress', wl.refCode, wl.taskName, `${wl.actualQty} ${wl.unit}`, wl.status]),
      ...data.labourEntries
        .filter((l) => !l.archived && l.approvalStatus === 'Pending')
        .map((l) => ['Labour Wage', l.refCode, `${l.role} (${l.attendance})`, formatINR(l.wageEstimate), l.approvalStatus]),
    ];
    return {
      title: 'Pending Approvals Queue Report',
      headers: ['Module', 'Reference', 'Description', 'Value / Detail', 'Status'],
      rows: items,
      chart: [
        { name: 'POs', Count: data.purchaseOrders.filter((po) => !po.archived && po.status === 'Pending Approval').length },
        { name: 'Mat Req', Count: data.materialRequests.filter((mr) => mr.status === 'Requested').length },
        { name: 'Work Logs', Count: data.workLogs.filter((wl) => !wl.archived && wl.status === 'Submitted').length },
        { name: 'Wages', Count: data.labourEntries.filter((l) => !l.archived && l.approvalStatus === 'Pending').length },
      ],
    };
  }, [tab, projects, data, globalSiteFilter]);

  const handleExport = (kind: 'csv' | 'xlsx' | 'pdf') => {
    const slug = `leo-buildflow-${tab}-report`;
    if (kind === 'csv') {
      exportToCSV(`${slug}.csv`, reportPayload.headers, reportPayload.rows);
    } else if (kind === 'xlsx') {
      exportToExcel(`${slug}.xlsx`, reportPayload.title, reportPayload.headers, reportPayload.rows);
    } else {
      exportToPDF({
        filename: `${slug}.pdf`,
        title: reportPayload.title,
        subtitle: `Site Scope: ${globalSiteFilter === 'all' ? 'All Sites' : data.sites.find((s) => s.id === globalSiteFilter)?.name}`,
        headers: reportPayload.headers,
        rows: reportPayload.rows,
        settings: data.settings,
      });
    }
    pushToast({ title: `Exported ${reportPayload.title} (${kind.toUpperCase()})`, variant: 'success' });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Reports Center"
        description="Unified operational and financial analytics derived live from stored records. Exports always reflect active filters."
        actions={
          <div className="no-print flex items-center gap-2 flex-wrap">
            <Button variant="outline" size="sm" onClick={() => handleExport('csv')}>
              <Download className="h-3.5 w-3.5" /> CSV
            </Button>
            <Button variant="outline" size="sm" onClick={() => handleExport('xlsx')}>
              <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
            </Button>
            <Button variant="outline" size="sm" onClick={() => handleExport('pdf')}>
              <FileText className="h-3.5 w-3.5" /> PDF
            </Button>
            <Button variant="amber" size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" /> Print
            </Button>
          </div>
        }
      />

      {/* Tabs */}
      <div className="no-print flex flex-wrap gap-1.5">
        {[
          { id: 'budget', label: 'Budget vs Expense' },
          { id: 'milestones', label: 'Progress by Milestone' },
          { id: 'labour', label: 'Labour Attendance' },
          { id: 'stock', label: 'Stock Valuation' },
          { id: 'approvals', label: 'Pending Approvals' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as ReportTab)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              tab === t.id
                ? 'bg-navy-900 text-white dark:bg-amber-500 dark:text-navy-950'
                : 'bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-amber-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Chart */}
      <Card className="p-4 print-card">
        <h2 className="text-sm font-bold text-navy-900 dark:text-white mb-3">{reportPayload.title}</h2>
        <div className="h-[260px] w-full">
          {tab === 'labour' ? (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={reportPayload.chart} dataKey="value" nameKey="name" outerRadius={90} label>
                  {reportPayload.chart.map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={reportPayload.chart}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.35} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                {tab === 'budget' && (
                  <>
                    <Bar dataKey="Budget" fill="#0F1D36" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Expense" fill="#D97706" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Billed" fill="#10B981" radius={[4, 4, 0, 0]} />
                  </>
                )}
                {tab === 'milestones' && <Bar dataKey="Progress" fill="#D97706" radius={[4, 4, 0, 0]} />}
                {tab === 'stock' && <Bar dataKey="ValueLakhs" fill="#0F1D36" radius={[4, 4, 0, 0]} />}
                {tab === 'approvals' && <Bar dataKey="Count" fill="#D97706" radius={[4, 4, 0, 0]} />}
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </Card>

      {/* Data Table */}
      <Card className="overflow-hidden print-card">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-900/70 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                {reportPayload.headers.map((h) => (
                  <th key={h} className="px-4 py-3 font-semibold whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {reportPayload.rows.map((row, ri) => (
                <tr key={ri} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  {row.map((cell, ci) => (
                    <td key={ci} className="px-4 py-2.5 tabular-nums whitespace-nowrap">
                      {ci === row.length - 1 && typeof cell === 'string' && !cell.endsWith('%') ? (
                        <StatusBadge status={cell} />
                      ) : typeof cell === 'number' && String(reportPayload.headers[ci]).includes('₹') ? (
                        formatINR(cell)
                      ) : (
                        String(cell)
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
