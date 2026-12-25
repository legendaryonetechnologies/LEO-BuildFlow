import { useMemo, useState } from 'react';
import {
  Plus,
  Building2,
  Eye,
  Pencil,
  Archive,
  RotateCcw,
  Copy,
  GanttChartSquare,
  List,
  Download,
  FileSpreadsheet,
} from 'lucide-react';
import { useBuildFlowStore } from '@/store/useBuildFlowStore';
import type { Milestone, Project, ProjectStatus } from '@/types/domain';
import {
  calculateProjectFinancials,
  calculateProjectProgress,
} from '@/lib/calculations';
import { projectSchema, milestoneSchema } from '@/lib/validation';
import { formatDate, formatINR, todayISO } from '@/lib/format';
import { exportToCSV, exportToExcel } from '@/lib/exports';
import { canPerform } from '@/lib/permissions';
import {
  Button,
  Card,
  Drawer,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  Pagination,
  ProgressBar,
  SearchInput,
  Select,
  StatusBadge,
  Textarea,
} from '@/components/ui';

const STATUS_OPTIONS: ProjectStatus[] = ['Planned', 'Active', 'On Hold', 'Completed', 'Archived'];

export function ProjectsPage() {
  const {
    data,
    globalSiteFilter,
    addProject,
    updateProject,
    archiveProject,
    duplicateProject,
    addMilestone,
    updateMilestone,
    pushToast,
  } = useBuildFlowStore();

  const role = data.settings.activeRole;
  const canCreate = canPerform(role, 'projects', 'create');
  const canEdit = canPerform(role, 'projects', 'edit');
  const canArchive = canPerform(role, 'projects', 'archive');
  const canExport = canPerform(role, 'projects', 'export');

  const [view, setView] = useState<'list' | 'gantt'>('list');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showArchived, setShowArchived] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const [form, setForm] = useState({
    name: '',
    clientId: data.clients[0]?.id ?? '',
    siteId: data.sites[0]?.id ?? '',
    contractValue: '5000000',
    startDate: todayISO(),
    endDate: todayISO(),
    manager: 'Karthik Rajendran',
    status: 'Planned' as ProjectStatus,
    batchCode: `JOB-TN-${new Date().getFullYear()}X`,
    description: '',
    specNotes: '',
    initialMilestoneName: 'Phase 1 — Excavation & Foundation',
  });

  const [msForm, setMsForm] = useState({
    name: '',
    phase: 'Substructure',
    startDate: todayISO(),
    endDate: todayISO(),
    plannedWeightPct: '25',
    progressPct: '0',
    contractAllocation: '0',
    status: 'Not Started' as Milestone['status'],
    assignee: 'Karthik Rajendran',
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.projects.filter((p) => {
      if (!showArchived && p.archived) return false;
      if (showArchived && !p.archived) return false;
      if (globalSiteFilter !== 'all' && p.siteId !== globalSiteFilter) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (q) {
        const client = data.clients.find((c) => c.id === p.clientId)?.name.toLowerCase() ?? '';
        const site = data.sites.find((s) => s.id === p.siteId)?.name.toLowerCase() ?? '';
        if (
          !p.name.toLowerCase().includes(q) &&
          !p.refCode.toLowerCase().includes(q) &&
          !p.batchCode.toLowerCase().includes(q) &&
          !client.includes(q) &&
          !site.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [data.projects, data.clients, data.sites, search, statusFilter, showArchived, globalSiteFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const selectedProject = data.projects.find((p) => p.id === selectedId) ?? null;

  const openCreate = () => {
    setEditing(null);
    setFormErrors({});
    setForm({
      name: '',
      clientId: data.clients[0]?.id ?? '',
      siteId: data.sites[0]?.id ?? '',
      contractValue: '5000000',
      startDate: todayISO(),
      endDate: todayISO(),
      manager: 'Karthik Rajendran',
      status: 'Planned',
      batchCode: `JOB-TN-${Math.floor(100 + Math.random() * 899)}`,
      description: '',
      specNotes: '',
      initialMilestoneName: 'Phase 1 — Mobilization & Substructure',
    });
    setModalOpen(true);
  };

  const openEdit = (p: Project) => {
    setEditing(p);
    setFormErrors({});
    setForm({
      name: p.name,
      clientId: p.clientId,
      siteId: p.siteId,
      contractValue: String(p.contractValue),
      startDate: p.startDate,
      endDate: p.endDate,
      manager: p.manager,
      status: p.status,
      batchCode: p.batchCode,
      description: p.description,
      specNotes: p.specNotes,
      initialMilestoneName: '',
    });
    setModalOpen(true);
  };

  const handleSave = () => {
    const parsed = projectSchema.safeParse(form);
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      parsed.error.issues.forEach((i) => {
        errs[String(i.path[0])] = i.message;
      });
      setFormErrors(errs);
      return;
    }
    if (editing) {
      updateProject(editing.id, {
        ...parsed.data,
        description: parsed.data.description ?? '',
        specNotes: parsed.data.specNotes ?? '',
      });
    } else {
      addProject({
        ...parsed.data,
        description: parsed.data.description ?? '',
        specNotes: parsed.data.specNotes ?? '',
        initialMilestoneName: form.initialMilestoneName,
      });
    }
    setModalOpen(false);
  };

  const handleAddMilestone = () => {
    if (!selectedProject) return;
    const parsed = milestoneSchema.safeParse({
      ...msForm,
      projectId: selectedProject.id,
    });
    if (!parsed.success) {
      pushToast({
        title: 'Invalid milestone',
        description: parsed.error.issues[0]?.message,
        variant: 'error',
      });
      return;
    }
    addMilestone(parsed.data);
    setMsForm({ ...msForm, name: '', progressPct: '0' });
  };

  const handleExport = (type: 'csv' | 'xlsx') => {
    const headers = ['Ref ID', 'Project', 'Batch/Job', 'Client', 'Site', 'Contract Value (INR)', 'Start', 'End', 'Progress %', 'Status'];
    const rows = filtered.map((p) => [
      p.refCode,
      p.name,
      p.batchCode,
      data.clients.find((c) => c.id === p.clientId)?.name ?? '—',
      data.sites.find((s) => s.id === p.siteId)?.name ?? '—',
      p.contractValue,
      p.startDate,
      p.endDate,
      calculateProjectProgress(p.id, data.milestones),
      p.status,
    ]);
    if (type === 'csv') exportToCSV('leo-buildflow-projects.csv', headers, rows);
    else exportToExcel('leo-buildflow-projects.xlsx', 'Projects', headers, rows);
    pushToast({ title: `Exported ${filtered.length} projects (${type.toUpperCase()})`, variant: 'success' });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Projects & Sites"
        description="Manage construction jobs, client assignments, contract values, and milestone schedules (specifications recorded for demo only; no engineering certification)."
        badge={`${filtered.length} records`}
        actions={
          <>
            {canExport && (
              <>
                <Button variant="outline" size="sm" onClick={() => handleExport('csv')}>
                  <Download className="h-3.5 w-3.5" /> CSV
                </Button>
                <Button variant="outline" size="sm" onClick={() => handleExport('xlsx')}>
                  <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
                </Button>
              </>
            )}
            {canCreate && (
              <Button variant="amber" size="sm" onClick={openCreate}>
                <Plus className="h-3.5 w-3.5" /> New Project
              </Button>
            )}
          </>
        }
      />

      {/* Toolbar */}
      <Card className="p-3 flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col sm:flex-row gap-2 flex-1">
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search ref ID, project, job code, client, site..."
            className="sm:w-72"
          />
          <Select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="sm:w-44"
            aria-label="Filter by status"
          >
            <option value="all">All Statuses</option>
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </Select>
          <Button
            variant={showArchived ? 'secondary' : 'outline'}
            size="sm"
            onClick={() => setShowArchived((a) => !a)}
          >
            {showArchived ? 'Showing Archived' : 'Show Archived'}
          </Button>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-900 shrink-0">
          <button
            type="button"
            onClick={() => setView('list')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
              view === 'list' ? 'bg-white dark:bg-slate-800 shadow-xs text-navy-900 dark:text-white' : 'text-slate-500'
            }`}
          >
            <List className="h-3.5 w-3.5" /> Table
          </button>
          <button
            type="button"
            onClick={() => setView('gantt')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
              view === 'gantt' ? 'bg-white dark:bg-slate-800 shadow-xs text-navy-900 dark:text-white' : 'text-slate-500'
            }`}
          >
            <GanttChartSquare className="h-3.5 w-3.5" /> Gantt View
          </button>
        </div>
      </Card>

      {/* Main Content */}
      {view === 'list' ? (
        <Card className="overflow-hidden">
          {paginated.length === 0 ? (
            <EmptyState
              icon={Building2}
              title="No matching projects"
              description="Try adjusting your search or filters, or create a new construction project."
              action={
                canCreate ? (
                  <Button variant="amber" size="sm" onClick={openCreate}>
                    <Plus className="h-3.5 w-3.5" /> Create Project
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-900/70 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Ref ID</th>
                    <th className="px-4 py-3 font-semibold">Project / Batch</th>
                    <th className="px-4 py-3 font-semibold">Client</th>
                    <th className="px-4 py-3 font-semibold">Site</th>
                    <th className="px-4 py-3 font-semibold text-right">Contract Value</th>
                    <th className="px-4 py-3 font-semibold">Schedule</th>
                    <th className="px-4 py-3 font-semibold">Milestones</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {paginated.map((p) => {
                    const client = data.clients.find((c) => c.id === p.clientId);
                    const site = data.sites.find((s) => s.id === p.siteId);
                    const msList = data.milestones.filter((m) => m.projectId === p.id);
                    const prog = calculateProjectProgress(p.id, data.milestones);
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3 font-mono font-semibold text-navy-900 dark:text-amber-400 whitespace-nowrap">
                          {p.refCode}
                        </td>
                        <td className="px-4 py-3 min-w-[200px]">
                          <button
                            type="button"
                            onClick={() => setSelectedId(p.id)}
                            className="font-semibold text-slate-900 dark:text-white hover:text-amber-600 text-left cursor-pointer"
                          >
                            {p.name}
                          </button>
                          <div className="text-[10.5px] text-slate-500 font-mono">{p.batchCode}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300 max-w-[160px] truncate">
                          {client?.name ?? '—'}
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {site?.branchCode} · {site?.district}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums font-semibold whitespace-nowrap">
                          {formatINR(p.contractValue)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-slate-500">
                          <div>{formatDate(p.startDate, data.settings.dateFormat)}</div>
                          <div className="text-[10.5px]">to {formatDate(p.endDate, data.settings.dateFormat)}</div>
                        </td>
                        <td className="px-4 py-3 min-w-[130px]">
                          <div className="flex items-center justify-between text-[11px] mb-1">
                            <span className="text-slate-500">{msList.length} stages</span>
                            <span className="font-bold tabular-nums">{prog}%</span>
                          </div>
                          <ProgressBar value={prog} color="amber" />
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={p.archived ? 'Archived' : p.status} />
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1">
                            <Button variant="ghost" size="xs" onClick={() => setSelectedId(p.id)} aria-label="View details">
                              <Eye className="h-3.5 w-3.5" />
                            </Button>
                            {canEdit && !p.archived && (
                              <Button variant="ghost" size="xs" onClick={() => openEdit(p)} aria-label="Edit project">
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                            )}
                            {canCreate && !p.archived && (
                              <Button variant="ghost" size="xs" onClick={() => duplicateProject(p.id)} aria-label="Duplicate project">
                                <Copy className="h-3.5 w-3.5" />
                              </Button>
                            )}
                            {canArchive && (
                              <Button
                                variant="ghost"
                                size="xs"
                                onClick={() => archiveProject(p.id, !p.archived)}
                                aria-label={p.archived ? 'Restore' : 'Archive'}
                              >
                                {p.archived ? <RotateCcw className="h-3.5 w-3.5 text-emerald-600" /> : <Archive className="h-3.5 w-3.5 text-slate-400" />}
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
          <Pagination
            page={page}
            totalPages={totalPages}
            totalItems={filtered.length}
            pageSize={pageSize}
            onPageChange={setPage}
          />
        </Card>
      ) : (
        <Card className="p-4 space-y-4 overflow-x-auto">
          <div className="text-xs text-slate-500">
            Milestone Gantt-style timeline across {filtered.length} filtered projects. Click any project title to open details & edit milestone progress.
          </div>
          {filtered.map((p) => {
            const msList = data.milestones.filter((m) => m.projectId === p.id);
            const prog = calculateProjectProgress(p.id, data.milestones);
            return (
              <div key={p.id} className="border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-2.5 min-w-[600px]">
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedId(p.id)}
                    className="text-sm font-bold text-navy-900 dark:text-white hover:text-amber-600 cursor-pointer"
                  >
                    {p.refCode} · {p.name}
                  </button>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold tabular-nums">{prog}%</span>
                    <StatusBadge status={p.status} />
                  </div>
                </div>
                <div className="space-y-1.5">
                  {msList.map((m) => (
                    <div key={m.id} className="grid grid-cols-12 items-center gap-2 text-xs">
                      <div className="col-span-4 truncate font-medium text-slate-700 dark:text-slate-300">
                        {m.refCode} · {m.name}
                      </div>
                      <div className="col-span-5">
                        <ProgressBar
                          value={m.progressPct}
                          color={m.status === 'Completed' ? 'emerald' : m.status === 'Delayed' ? 'rose' : 'amber'}
                        />
                      </div>
                      <div className="col-span-2 text-[11px] text-slate-500 text-right tabular-nums">
                        {formatDate(m.endDate, data.settings.dateFormat)}
                      </div>
                      <div className="col-span-1 text-right font-semibold tabular-nums">
                        {m.progressPct}%
                      </div>
                    </div>
                  ))}
                  {msList.length === 0 && (
                    <div className="text-xs text-slate-400 italic">No milestones added yet.</div>
                  )}
                </div>
              </div>
            );
          })}
        </Card>
      )}

      {/* Create/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.refCode}` : 'Create New Construction Project'}
        subtitle="Specifications recorded for local demo tracking only; no engineering certification."
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="amber" onClick={handleSave}>
              {editing ? 'Save Changes' : 'Create Project'}
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="sm:col-span-2">
            <Field label="Project Name" required error={formErrors.name}>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Hosur Stamping Bay Expansion" />
            </Field>
          </div>
          <Field label="Client" required error={formErrors.clientId}>
            <Select value={form.clientId} onChange={(e) => setForm({ ...form, clientId: e.target.value })}>
              {data.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          <Field label="Site" required error={formErrors.siteId}>
            <Select value={form.siteId} onChange={(e) => setForm({ ...form, siteId: e.target.value })}>
              {data.sites.map((s) => <option key={s.id} value={s.id}>{s.branchCode} · {s.name}</option>)}
            </Select>
          </Field>
          <Field label="Contract Value (INR)" required error={formErrors.contractValue}>
            <Input type="number" min="0" value={form.contractValue} onChange={(e) => setForm({ ...form, contractValue: e.target.value })} />
          </Field>
          <Field label="Batch / Job Code" required error={formErrors.batchCode}>
            <Input value={form.batchCode} onChange={(e) => setForm({ ...form, batchCode: e.target.value })} />
          </Field>
          <Field label="Start Date" required error={formErrors.startDate}>
            <Input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
          </Field>
          <Field label="End Date" required error={formErrors.endDate}>
            <Input type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
          </Field>
          <Field label="Project Manager" required error={formErrors.manager}>
            <Input value={form.manager} onChange={(e) => setForm({ ...form, manager: e.target.value })} />
          </Field>
          <Field label="Status" required>
            <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as ProjectStatus })}>
              {STATUS_OPTIONS.filter((s) => s !== 'Archived').map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
          </Field>
          {!editing && (
            <div className="sm:col-span-2">
              <Field label="Initial Milestone (Optional)" hint="Auto-created and linked to this project.">
                <Input value={form.initialMilestoneName} onChange={(e) => setForm({ ...form, initialMilestoneName: e.target.value })} />
              </Field>
            </div>
          )}
          <div className="sm:col-span-2">
            <Field label="Scope Description">
              <Textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Recorded Specification Notes">
              <Textarea rows={2} value={form.specNotes} onChange={(e) => setForm({ ...form, specNotes: e.target.value })} placeholder="Fictional operational notes only." />
            </Field>
          </div>
        </div>
      </Modal>

      {/* Detail Drawer */}
      <Drawer
        open={Boolean(selectedProject)}
        onClose={() => setSelectedId(null)}
        title={selectedProject ? `${selectedProject.refCode} · ${selectedProject.name}` : ''}
        subtitle={selectedProject ? `Batch: ${selectedProject.batchCode} · Manager: ${selectedProject.manager}` : ''}
        footer={
          selectedProject && canEdit ? (
            <Button variant="outline" onClick={() => { openEdit(selectedProject); setSelectedId(null); }}>
              <Pencil className="h-3.5 w-3.5" /> Edit Project
            </Button>
          ) : undefined
        }
      >
        {selectedProject && (() => {
          const fin = calculateProjectFinancials(
            selectedProject,
            data.purchaseOrders,
            data.labourEntries,
            data.clientBills,
          );
          const msList = data.milestones.filter((m) => m.projectId === selectedProject.id);
          const client = data.clients.find((c) => c.id === selectedProject.clientId);
          return (
            <div className="space-y-4">
              <div className="flex items-center gap-2 flex-wrap">
                <StatusBadge status={selectedProject.archived ? 'Archived' : selectedProject.status} />
                <span className="text-xs text-slate-500">Client: <strong>{client?.name}</strong></span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-lg bg-slate-50 dark:bg-slate-900 p-3">
                  <div className="text-slate-500">Contract Value</div>
                  <div className="font-bold tabular-nums text-sm mt-0.5">{formatINR(selectedProject.contractValue)}</div>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-slate-900 p-3">
                  <div className="text-slate-500">Actual Expense</div>
                  <div className="font-bold tabular-nums text-sm mt-0.5 text-amber-600">{formatINR(fin.totalActualExpense)}</div>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-slate-900 p-3">
                  <div className="text-slate-500">Billed Gross</div>
                  <div className="font-bold tabular-nums text-sm mt-0.5">{formatINR(fin.billedGross)}</div>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-slate-900 p-3">
                  <div className="text-slate-500">Collected / Margin</div>
                  <div className="font-bold tabular-nums text-sm mt-0.5 text-emerald-600">
                    {formatINR(fin.collectedAmount, true)} ({fin.marginPct}%)
                  </div>
                </div>
              </div>

              <div className="space-y-1 text-xs">
                <div className="font-semibold text-slate-700 dark:text-slate-200">Scope & Specification Notes</div>
                <p className="text-slate-500 dark:text-slate-400">{selectedProject.description || '—'}</p>
                <p className="text-[11px] italic text-slate-400">{selectedProject.specNotes}</p>
              </div>

              {/* Milestones */}
              <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-2.5">
                <div className="text-xs font-bold text-navy-900 dark:text-white">
                  Milestones ({msList.length})
                </div>
                {msList.map((m) => (
                  <div key={m.id} className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold">{m.refCode} · {m.name}</div>
                        <div className="text-[10.5px] text-slate-500">
                          {m.phase} · Due {formatDate(m.endDate, data.settings.dateFormat)}
                        </div>
                      </div>
                      <StatusBadge status={m.status} />
                    </div>
                    <div className="flex items-center gap-2">
                      <ProgressBar value={m.progressPct} color={m.status === 'Completed' ? 'emerald' : 'amber'} className="flex-1" />
                      <span className="text-xs font-bold tabular-nums w-10 text-right">{m.progressPct}%</span>
                    </div>
                    {canEdit && (
                      <div className="flex items-center gap-1.5 pt-1">
                        <Button size="xs" variant="outline" onClick={() => updateMilestone(m.id, { progressPct: Math.min(100, m.progressPct + 10), status: m.progressPct + 10 >= 100 ? 'Completed' : 'In Progress' })}>
                          +10%
                        </Button>
                        {m.status !== 'Completed' && (
                          <Button size="xs" variant="secondary" onClick={() => updateMilestone(m.id, { progressPct: 100, status: 'Completed' })}>
                            Mark Complete
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                ))}

                {canEdit && (
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-900/70 p-3 space-y-2">
                    <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300">Add Milestone</div>
                    <div className="grid grid-cols-2 gap-2">
                      <Input placeholder="Milestone name" value={msForm.name} onChange={(e) => setMsForm({ ...msForm, name: e.target.value })} className="col-span-2" />
                      <Input placeholder="Phase" value={msForm.phase} onChange={(e) => setMsForm({ ...msForm, phase: e.target.value })} />
                      <Input type="number" min="0" max="100" placeholder="Weight %" value={msForm.plannedWeightPct} onChange={(e) => setMsForm({ ...msForm, plannedWeightPct: e.target.value })} />
                      <Input type="date" value={msForm.startDate} onChange={(e) => setMsForm({ ...msForm, startDate: e.target.value })} />
                      <Input type="date" value={msForm.endDate} onChange={(e) => setMsForm({ ...msForm, endDate: e.target.value })} />
                    </div>
                    <Button size="xs" variant="amber" onClick={handleAddMilestone}>
                      <Plus className="h-3 w-3" /> Add Milestone
                    </Button>
                  </div>
                )}
              </div>
            </div>
          );
        })()}
      </Drawer>
    </div>
  );
}
