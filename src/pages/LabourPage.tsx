import { useMemo, useState } from 'react';
import { Plus, HardHat, CheckCircle2, Flag, Download, Archive } from 'lucide-react';
import { useBuildFlowStore } from '@/store/useBuildFlowStore';
import type { AttendanceStatus, LabourRole, ShiftType } from '@/types/domain';
import { calculateWageEstimate } from '@/lib/calculations';
import { labourEntrySchema } from '@/lib/validation';
import { formatDate, formatINR, todayISO } from '@/lib/format';
import { exportToCSV } from '@/lib/exports';
import { canPerform } from '@/lib/permissions';
import {
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  Pagination,
  SearchInput,
  Select,
  StatusBadge,
} from '@/components/ui';

const ROLES: LabourRole[] = ['Mason', 'Bar Bender', 'Carpenter', 'Electrician', 'Plumber', 'Welder', 'Helper', 'Operator', 'Foreman'];
const SHIFTS: ShiftType[] = ['Day (08:00–17:00)', 'Evening (14:00–22:00)', 'Night (22:00–06:00)'];
const ATTENDANCE: AttendanceStatus[] = ['Present', 'Half-Day', 'Absent', 'Overtime'];

export function LabourPage() {
  const { data, globalSiteFilter, addLabourEntry, approveLabourEntry, archiveLabourEntry, pushToast } = useBuildFlowStore();
  const role = data.settings.activeRole;
  const canCreate = canPerform(role, 'labour', 'create');
  const canApprove = canPerform(role, 'labour', 'approve');
  const canArchive = canPerform(role, 'labour', 'archive');

  const [search, setSearch] = useState('');
  const [attFilter, setAttFilter] = useState('all');
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const [modalOpen, setModalOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const defaultWorker = data.workers[0];
  const defaultProject = data.projects.find((p) => !p.archived) ?? data.projects[0];
  const [form, setForm] = useState({
    workerId: defaultWorker?.id ?? '',
    contractorId: defaultWorker?.contractorId ?? '',
    projectId: defaultProject?.id ?? '',
    siteId: defaultProject?.siteId ?? '',
    role: (defaultWorker?.role ?? 'Mason') as LabourRole,
    shift: SHIFTS[0],
    date: todayISO(),
    attendance: 'Present' as AttendanceStatus,
    hoursWorked: '8',
    overtimeHours: '0',
    unitsCompleted: '1',
    wageRate: String(defaultWorker?.dailyWageRate ?? 900),
    notes: '',
  });

  const liveEstimate = calculateWageEstimate(
    form.attendance,
    Number(form.wageRate) || 0,
    Number(form.overtimeHours) || 0,
    data.settings.defaultOvertimeMultiplier,
    Number(form.unitsCompleted) || 0,
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.labourEntries.filter((l) => {
      if (l.archived) return false;
      if (globalSiteFilter !== 'all' && l.siteId !== globalSiteFilter) return false;
      if (attFilter !== 'all' && l.attendance !== attFilter) return false;
      if (q) {
        const w = data.workers.find((x) => x.id === l.workerId)?.name.toLowerCase() ?? '';
        const c = data.contractors.find((x) => x.id === l.contractorId)?.name.toLowerCase() ?? '';
        if (!l.refCode.toLowerCase().includes(q) && !w.includes(q) && !c.includes(q) && !l.role.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [data.labourEntries, data.workers, data.contractors, search, attFilter, globalSiteFilter]);

  const totalWages = filtered.reduce((s, l) => s + l.wageEstimate, 0);
  const presentCount = filtered.filter((l) => l.attendance === 'Present' || l.attendance === 'Overtime').length;
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const handleSave = () => {
    const parsed = labourEntrySchema.safeParse(form);
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      parsed.error.issues.forEach((i) => { errs[String(i.path[0])] = i.message; });
      setErrors(errs);
      return;
    }
    addLabourEntry({ ...parsed.data, notes: parsed.data.notes ?? '' });
    setModalOpen(false);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Labour & Contractors"
        description="Track worker attendance, shifts, contractor crews, and automatic wage estimates with overtime multipliers."
        badge={`${filtered.length} entries`}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                exportToCSV(
                  'leo-buildflow-labour.csv',
                  ['Ref', 'Worker', 'Contractor', 'Site', 'Role', 'Shift', 'Date', 'Attendance', 'Wage Rate', 'OT Hrs', 'Wage Estimate', 'Approval'],
                  filtered.map((l) => [
                    l.refCode,
                    data.workers.find((w) => w.id === l.workerId)?.name ?? '—',
                    data.contractors.find((c) => c.id === l.contractorId)?.name ?? '—',
                    data.sites.find((s) => s.id === l.siteId)?.name ?? '—',
                    l.role,
                    l.shift,
                    l.date,
                    l.attendance,
                    l.wageRate,
                    l.overtimeHours,
                    l.wageEstimate,
                    l.approvalStatus,
                  ]),
                );
                pushToast({ title: 'Labour register exported (CSV)', variant: 'success' });
              }}
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </Button>
            {canCreate && (
              <Button variant="amber" size="sm" onClick={() => { setErrors({}); setModalOpen(true); }}>
                <Plus className="h-3.5 w-3.5" /> Record Attendance
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card className="p-3.5">
          <div className="text-[11px] font-semibold text-slate-500">Present / Overtime</div>
          <div className="text-xl font-bold tabular-nums mt-0.5">{presentCount} / {filtered.length}</div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] font-semibold text-slate-500">Estimated Wage Total</div>
          <div className="text-xl font-bold tabular-nums text-navy-900 dark:text-amber-400 mt-0.5">{formatINR(totalWages)}</div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] font-semibold text-slate-500">Pending Approval</div>
          <div className="text-xl font-bold tabular-nums text-amber-600 mt-0.5">
            {filtered.filter((l) => l.approvalStatus === 'Pending').length}
          </div>
        </Card>
      </div>

      <Card className="p-3 flex flex-col sm:flex-row gap-2">
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search ref ID, worker, contractor, role..." className="sm:w-72" />
        <Select value={attFilter} onChange={(e) => { setAttFilter(e.target.value); setPage(1); }} className="sm:w-44">
          <option value="all">All Attendance</option>
          {ATTENDANCE.map((a) => <option key={a} value={a}>{a}</option>)}
        </Select>
      </Card>

      <Card className="overflow-hidden">
        {paginated.length === 0 ? (
          <EmptyState icon={HardHat} title="No labour records found" description="Record daily attendance to calculate crew wage estimates." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900/70 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3 font-semibold">Ref ID</th>
                  <th className="px-4 py-3 font-semibold">Worker & Role</th>
                  <th className="px-4 py-3 font-semibold">Contractor</th>
                  <th className="px-4 py-3 font-semibold">Site</th>
                  <th className="px-4 py-3 font-semibold">Date / Shift</th>
                  <th className="px-4 py-3 font-semibold">Attendance</th>
                  <th className="px-4 py-3 font-semibold text-right">Est. Wage</th>
                  <th className="px-4 py-3 font-semibold">Approval</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {paginated.map((l) => {
                  const worker = data.workers.find((w) => w.id === l.workerId);
                  const contractor = data.contractors.find((c) => c.id === l.contractorId);
                  const site = data.sites.find((s) => s.id === l.siteId);
                  return (
                    <tr key={l.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono font-semibold text-navy-900 dark:text-amber-400">{l.refCode}</td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900 dark:text-white">{worker?.name ?? '—'}</div>
                        <div className="text-[10.5px] text-slate-500">{l.role}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{contractor?.name ?? '—'}</td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{site?.branchCode}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div>{formatDate(l.date, data.settings.dateFormat)}</div>
                        <div className="text-[10px] text-slate-500">{l.shift.split(' ')[0]} · OT: {l.overtimeHours}h</div>
                      </td>
                      <td className="px-4 py-3"><StatusBadge status={l.attendance} /></td>
                      <td className="px-4 py-3 text-right tabular-nums font-semibold">{formatINR(l.wageEstimate)}</td>
                      <td className="px-4 py-3"><StatusBadge status={l.approvalStatus} /></td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          {canApprove && l.approvalStatus !== 'Approved' && (
                            <Button variant="ghost" size="xs" onClick={() => approveLabourEntry(l.id, 'Approved')} title="Approve wage">
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                            </Button>
                          )}
                          {canApprove && l.approvalStatus !== 'Flagged' && (
                            <Button variant="ghost" size="xs" onClick={() => approveLabourEntry(l.id, 'Flagged')} title="Flag entry">
                              <Flag className="h-3.5 w-3.5 text-rose-500" />
                            </Button>
                          )}
                          {canArchive && (
                            <Button variant="ghost" size="xs" onClick={() => archiveLabourEntry(l.id, true)} aria-label="Archive">
                              <Archive className="h-3.5 w-3.5 text-slate-400" />
                            </Button>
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
        <Pagination page={page} totalPages={Math.max(1, Math.ceil(filtered.length / pageSize))} totalItems={filtered.length} pageSize={pageSize} onPageChange={setPage} />
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record Worker Attendance"
        subtitle={`Live wage preview uses OT multiplier ${data.settings.defaultOvertimeMultiplier}× from Settings.`}
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="amber" onClick={handleSave}>Save Attendance</Button>
          </>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Field label="Worker" required error={errors.workerId}>
            <Select
              value={form.workerId}
              onChange={(e) => {
                const w = data.workers.find((x) => x.id === e.target.value);
                setForm({
                  ...form,
                  workerId: e.target.value,
                  contractorId: w?.contractorId ?? form.contractorId,
                  role: (w?.role ?? form.role) as LabourRole,
                  wageRate: String(w?.dailyWageRate ?? form.wageRate),
                });
              }}
            >
              {data.workers.map((w) => <option key={w.id} value={w.id}>{w.refCode} · {w.name} ({w.role})</option>)}
            </Select>
          </Field>
          <Field label="Contractor" required>
            <Select value={form.contractorId} onChange={(e) => setForm({ ...form, contractorId: e.target.value })}>
              {data.contractors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          <Field label="Project" required>
            <Select
              value={form.projectId}
              onChange={(e) => {
                const p = data.projects.find((x) => x.id === e.target.value);
                setForm({ ...form, projectId: e.target.value, siteId: p?.siteId ?? form.siteId });
              }}
            >
              {data.projects.filter((p) => !p.archived).map((p) => <option key={p.id} value={p.id}>{p.refCode} · {p.name}</option>)}
            </Select>
          </Field>
          <Field label="Role" required>
            <Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as LabourRole })}>
              {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
            </Select>
          </Field>
          <Field label="Date" required>
            <Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          </Field>
          <Field label="Shift" required>
            <Select value={form.shift} onChange={(e) => setForm({ ...form, shift: e.target.value as ShiftType })}>
              {SHIFTS.map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
          </Field>
          <Field label="Attendance" required>
            <Select value={form.attendance} onChange={(e) => setForm({ ...form, attendance: e.target.value as AttendanceStatus })}>
              {ATTENDANCE.map((a) => <option key={a} value={a}>{a}</option>)}
            </Select>
          </Field>
          <Field label="Daily Wage Rate (₹)" required error={errors.wageRate}>
            <Input type="number" min="0" value={form.wageRate} onChange={(e) => setForm({ ...form, wageRate: e.target.value })} />
          </Field>
          <Field label="Hours Worked">
            <Input type="number" min="0" max="16" step="0.5" value={form.hoursWorked} onChange={(e) => setForm({ ...form, hoursWorked: e.target.value })} />
          </Field>
          <Field label="Overtime Hours">
            <Input type="number" min="0" max="12" step="0.5" value={form.overtimeHours} onChange={(e) => setForm({ ...form, overtimeHours: e.target.value })} />
          </Field>
          <div className="sm:col-span-2 rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 p-3 flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-900 dark:text-amber-200">Estimated Wage Payable</span>
            <span className="text-lg font-bold tabular-nums text-navy-900 dark:text-amber-300">{formatINR(liveEstimate)}</span>
          </div>
        </div>
      </Modal>
    </div>
  );
}
