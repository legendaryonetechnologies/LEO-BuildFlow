import React, { useMemo, useState } from 'react';
import {
  Plus,
  ClipboardCheck,
  CheckCircle2,
  XCircle,
  RotateCw,
  Download,
  Image as ImageIcon,
  Archive,
} from 'lucide-react';
import { useBuildFlowStore } from '@/store/useBuildFlowStore';
import type { WorkLogStatus, WorkProgressLog } from '@/types/domain';
import { workLogSchema } from '@/lib/validation';
import { calculateWorkLogAcceptanceRate } from '@/lib/calculations';
import { formatDate, todayISO } from '@/lib/format';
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
  Textarea,
} from '@/components/ui';

export function WorkProgressPage() {
  const {
    data,
    globalSiteFilter,
    addWorkLog,
    transitionWorkLogStatus,
    archiveWorkLog,
    pushToast,
  } = useBuildFlowStore();

  const role = data.settings.activeRole;
  const canCreate = canPerform(role, 'workProgress', 'create');
  const canApprove = canPerform(role, 'workProgress', 'approve');
  const canArchive = canPerform(role, 'workProgress', 'archive');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [modalOpen, setModalOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [previewImg, setPreviewImg] = useState<string | null>(null);

  const defaultProject = data.projects.find((p) => !p.archived) ?? data.projects[0];
  const [form, setForm] = useState({
    projectId: defaultProject?.id ?? '',
    siteId: defaultProject?.siteId ?? '',
    milestoneId: data.milestones.find((m) => m.projectId === defaultProject?.id)?.id ?? '',
    taskName: '',
    batchLotCode: 'LOT-2612-01',
    plannedQty: '100',
    actualQty: '95',
    acceptedQty: '92',
    rejectedQty: '1',
    heldQty: '2',
    unit: 'sqm',
    workDate: todayISO(),
    supervisor: data.settings.activeUserName,
    status: 'Submitted' as WorkLogStatus,
    photoNote: '',
    photoDataUrl: '' as string | undefined,
    observations: '',
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.workLogs.filter((w) => {
      if (w.archived) return false;
      if (globalSiteFilter !== 'all' && w.siteId !== globalSiteFilter) return false;
      if (statusFilter !== 'all' && w.status !== statusFilter) return false;
      if (q) {
        if (
          !w.refCode.toLowerCase().includes(q) &&
          !w.taskName.toLowerCase().includes(q) &&
          !w.batchLotCode.toLowerCase().includes(q) &&
          !w.supervisor.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [data.workLogs, search, statusFilter, globalSiteFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const projectMilestones = data.milestones.filter((m) => m.projectId === form.projectId);

  const totals = useMemo(() => {
    return filtered.reduce(
      (acc, w) => ({
        accepted: acc.accepted + w.acceptedQty,
        rejected: acc.rejected + w.rejectedQty,
        held: acc.held + w.heldQty,
      }),
      { accepted: 0, rejected: 0, held: 0 },
    );
  }, [filtered]);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_500_000) {
      pushToast({ title: 'Image too large', description: 'Keep local demo preview images under 1.5 MB.', variant: 'warning' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setForm((f) => ({ ...f, photoDataUrl: String(reader.result) }));
    reader.readAsDataURL(file);
  };

  const handleSave = () => {
    const parsed = workLogSchema.safeParse(form);
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      parsed.error.issues.forEach((i) => {
        errs[String(i.path[0])] = i.message;
      });
      setErrors(errs);
      return;
    }
    const sum = parsed.data.acceptedQty + parsed.data.rejectedQty + parsed.data.heldQty;
    if (sum > parsed.data.actualQty + 0.01) {
      setErrors({ acceptedQty: 'Accepted + Rejected + Held cannot exceed Actual quantity.' });
      return;
    }
    addWorkLog({
      ...parsed.data,
      photoNote: parsed.data.photoNote ?? '',
      photoDataUrl: form.photoDataUrl || undefined,
      observations: parsed.data.observations ?? '',
    });
    setModalOpen(false);
  };

  const handleExport = () => {
    exportToCSV(
      'leo-buildflow-work-logs.csv',
      ['Ref ID', 'Site', 'Task', 'Batch/Lot', 'Milestone', 'Planned', 'Actual', 'Accepted', 'Rejected', 'Held', 'Unit', 'Date', 'Status'],
      filtered.map((w) => [
        w.refCode,
        data.sites.find((s) => s.id === w.siteId)?.name ?? '—',
        w.taskName,
        w.batchLotCode,
        data.milestones.find((m) => m.id === w.milestoneId)?.name ?? '—',
        w.plannedQty,
        w.actualQty,
        w.acceptedQty,
        w.rejectedQty,
        w.heldQty,
        w.unit,
        w.workDate,
        w.status,
      ]),
    );
    pushToast({ title: 'Work logs exported to CSV', variant: 'success' });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Work Progress"
        description="Daily work logs with batch/lot traceability, accepted/rejected/held quantity reconciliation, and local evidence previews."
        badge={`${filtered.length} logs`}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={handleExport}>
              <Download className="h-3.5 w-3.5" /> CSV
            </Button>
            {canCreate && (
              <Button variant="amber" size="sm" onClick={() => { setErrors({}); setModalOpen(true); }}>
                <Plus className="h-3.5 w-3.5" /> Log Daily Work
              </Button>
            )}
          </>
        }
      />

      {/* Reconciliation Strip */}
      <div className="grid grid-cols-3 gap-3">
        <Card className="p-3.5">
          <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">Accepted Output</div>
          <div className="text-xl font-bold tabular-nums mt-0.5">{totals.accepted.toLocaleString('en-IN')}</div>
          <div className="text-[10.5px] text-slate-500">Cleared across filtered logs</div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">Held for Review</div>
          <div className="text-xl font-bold tabular-nums mt-0.5">{totals.held.toLocaleString('en-IN')}</div>
          <div className="text-[10.5px] text-slate-500">Pending site observation</div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] font-semibold text-rose-700 dark:text-rose-400">Rejected / Rework</div>
          <div className="text-xl font-bold tabular-nums mt-0.5">{totals.rejected.toLocaleString('en-IN')}</div>
          <div className="text-[10.5px] text-slate-500">Segregated quantities</div>
        </Card>
      </div>

      {/* Filters */}
      <Card className="p-3 flex flex-col sm:flex-row gap-2">
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search ref ID, task, batch/lot, supervisor..." className="sm:w-72" />
        <Select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} className="sm:w-44">
          <option value="all">All Statuses</option>
          {(['Draft', 'Submitted', 'Verified', 'Rework', 'Rejected'] as WorkLogStatus[]).map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </Select>
      </Card>

      {/* Table */}
      <Card className="overflow-hidden">
        {paginated.length === 0 ? (
          <EmptyState icon={ClipboardCheck} title="No work logs found" description="Log daily progress to start tracking batch outputs and milestone completion." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900/70 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3 font-semibold">Ref / Lot</th>
                  <th className="px-4 py-3 font-semibold">Site & Task</th>
                  <th className="px-4 py-3 font-semibold">Milestone</th>
                  <th className="px-4 py-3 font-semibold text-right">Planned</th>
                  <th className="px-4 py-3 font-semibold text-right">Actual</th>
                  <th className="px-4 py-3 font-semibold">Acc / Held / Rej</th>
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {paginated.map((w: WorkProgressLog) => {
                  const site = data.sites.find((s) => s.id === w.siteId);
                  const ms = data.milestones.find((m) => m.id === w.milestoneId);
                  const accRate = calculateWorkLogAcceptanceRate(w);
                  return (
                    <tr key={w.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-mono font-semibold text-navy-900 dark:text-amber-400">{w.refCode}</div>
                        <div className="font-mono text-[10px] text-slate-500">{w.batchLotCode}</div>
                      </td>
                      <td className="px-4 py-3 min-w-[200px]">
                        <div className="font-semibold text-slate-900 dark:text-white">{w.taskName}</div>
                        <div className="text-[10.5px] text-slate-500">{site?.branchCode} · {w.supervisor}</div>
                      </td>
                      <td className="px-4 py-3 max-w-[160px] truncate text-slate-600 dark:text-slate-300">
                        {ms?.name ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">{w.plannedQty} {w.unit}</td>
                      <td className="px-4 py-3 text-right tabular-nums font-semibold whitespace-nowrap">{w.actualQty} {w.unit}</td>
                      <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                        <span className="text-emerald-600 font-semibold">{w.acceptedQty}</span>
                        {' / '}
                        <span className="text-amber-600 font-semibold">{w.heldQty}</span>
                        {' / '}
                        <span className="text-rose-600 font-semibold">{w.rejectedQty}</span>
                        <span className="text-[10px] text-slate-400 ml-1">({accRate}%)</span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-500">{formatDate(w.workDate, data.settings.dateFormat)}</td>
                      <td className="px-4 py-3"><StatusBadge status={w.status} /></td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          {w.photoDataUrl && (
                            <Button variant="ghost" size="xs" onClick={() => setPreviewImg(w.photoDataUrl ?? null)} aria-label="View attached photo">
                              <ImageIcon className="h-3.5 w-3.5 text-blue-500" />
                            </Button>
                          )}
                          {canApprove && (w.status === 'Submitted' || w.status === 'Draft' || w.status === 'Rework') && (
                            <>
                              <Button variant="ghost" size="xs" onClick={() => transitionWorkLogStatus(w.id, 'Verified')} title="Verify & update milestone">
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                              </Button>
                              <Button variant="ghost" size="xs" onClick={() => transitionWorkLogStatus(w.id, 'Rework', 'Flagged for rework')} title="Mark rework">
                                <RotateCw className="h-3.5 w-3.5 text-amber-600" />
                              </Button>
                              <Button variant="ghost" size="xs" onClick={() => transitionWorkLogStatus(w.id, 'Rejected')} title="Reject log">
                                <XCircle className="h-3.5 w-3.5 text-rose-600" />
                              </Button>
                            </>
                          )}
                          {canArchive && (
                            <Button variant="ghost" size="xs" onClick={() => archiveWorkLog(w.id, true)} aria-label="Archive work log">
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
        <Pagination page={page} totalPages={totalPages} totalItems={filtered.length} pageSize={pageSize} onPageChange={setPage} />
      </Card>

      {/* Create Work Log Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Log Daily Work Progress"
        subtitle="Record planned vs actual output with separate Accepted, Held, and Rejected quantities."
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="amber" onClick={handleSave}>Save Work Log</Button>
          </>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Field label="Project" required error={errors.projectId}>
            <Select
              value={form.projectId}
              onChange={(e) => {
                const proj = data.projects.find((p) => p.id === e.target.value);
                const firstMs = data.milestones.find((m) => m.projectId === e.target.value);
                setForm({
                  ...form,
                  projectId: e.target.value,
                  siteId: proj?.siteId ?? form.siteId,
                  milestoneId: firstMs?.id ?? '',
                });
              }}
            >
              {data.projects.filter((p) => !p.archived).map((p) => (
                <option key={p.id} value={p.id}>{p.refCode} · {p.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Milestone" required error={errors.milestoneId}>
            <Select value={form.milestoneId} onChange={(e) => setForm({ ...form, milestoneId: e.target.value })}>
              {projectMilestones.map((m) => (
                <option key={m.id} value={m.id}>{m.refCode} · {m.name}</option>
              ))}
            </Select>
          </Field>
          <div className="sm:col-span-2">
            <Field label="Task / Activity Name" required error={errors.taskName}>
              <Input value={form.taskName} onChange={(e) => setForm({ ...form, taskName: e.target.value })} placeholder="e.g. Slab Concreting Bay C" />
            </Field>
          </div>
          <Field label="Batch / Lot Code" required error={errors.batchLotCode}>
            <Input value={form.batchLotCode} onChange={(e) => setForm({ ...form, batchLotCode: e.target.value })} />
          </Field>
          <Field label="Work Date" required error={errors.workDate}>
            <Input type="date" value={form.workDate} onChange={(e) => setForm({ ...form, workDate: e.target.value })} />
          </Field>
          <Field label="Planned Qty" required error={errors.plannedQty}>
            <Input type="number" min="0" step="any" value={form.plannedQty} onChange={(e) => setForm({ ...form, plannedQty: e.target.value })} />
          </Field>
          <Field label="Actual Qty" required error={errors.actualQty}>
            <Input type="number" min="0" step="any" value={form.actualQty} onChange={(e) => setForm({ ...form, actualQty: e.target.value })} />
          </Field>
          <Field label="Accepted Qty" required error={errors.acceptedQty}>
            <Input type="number" min="0" step="any" value={form.acceptedQty} onChange={(e) => setForm({ ...form, acceptedQty: e.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Held Qty" error={errors.heldQty}>
              <Input type="number" min="0" step="any" value={form.heldQty} onChange={(e) => setForm({ ...form, heldQty: e.target.value })} />
            </Field>
            <Field label="Rejected Qty" error={errors.rejectedQty}>
              <Input type="number" min="0" step="any" value={form.rejectedQty} onChange={(e) => setForm({ ...form, rejectedQty: e.target.value })} />
            </Field>
          </div>
          <Field label="Unit" required error={errors.unit}>
            <Input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} placeholder="m³, sqm, MT, nos" />
          </Field>
          <Field label="Supervisor" required error={errors.supervisor}>
            <Input value={form.supervisor} onChange={(e) => setForm({ ...form, supervisor: e.target.value })} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Evidence Photo (Local Browser Preview)" hint="Stored locally in browser only; optional.">
              <Input type="file" accept="image/*" onChange={handlePhotoUpload} className="pt-1.5" />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Photo / Operational Notes">
              <Textarea rows={2} value={form.observations} onChange={(e) => setForm({ ...form, observations: e.target.value })} placeholder="Record fictional site observations..." />
            </Field>
          </div>
        </div>
      </Modal>

      <Modal open={Boolean(previewImg)} onClose={() => setPreviewImg(null)} title="Local Evidence Photo Preview" size="md">
        {previewImg && <img src={previewImg} alt="Site work evidence" className="w-full rounded-lg border border-slate-200 dark:border-slate-700" />}
      </Modal>
    </div>
  );
}
