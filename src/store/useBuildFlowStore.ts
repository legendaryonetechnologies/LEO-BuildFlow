import { create } from 'zustand';
import type {
  ActivityLog,
  AppSettings,
  BillingStatus,
  BuildFlowData,
  ClientBill,
  LabourEntry,
  MaterialItem,
  MaterialRequest,
  Milestone,
  PaymentRecord,
  Project,
  PurchaseLineItem,
  PurchaseOrder,
  StockMovement,
  UserRole,
  WorkProgressLog,
} from '@/types/domain';
import { createSeedData, SCHEMA_VERSION } from '@/data/seed';
import {
  calculateBillTotals,
  calculatePurchaseOrderTotals,
  calculateWageEstimate,
  deriveMaterialStatus,
} from '@/lib/calculations';
import { ROLE_META_MAP } from '@/lib/permissions';
import { roundCurrency, uid } from '@/lib/utils';

const STORAGE_KEY = 'leo-buildflow-v1';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'error' | 'warning' | 'info';
}

function loadInitialData(): BuildFlowData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createSeedData();
    const parsed = JSON.parse(raw) as Partial<BuildFlowData>;
    if (!parsed || parsed.schemaVersion !== SCHEMA_VERSION || !Array.isArray(parsed.projects)) {
      return createSeedData();
    }
    return parsed as BuildFlowData;
  } catch {
    return createSeedData();
  }
}

function persistData(data: BuildFlowData) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota errors in restricted environments
  }
}

function makeRef(prefix: string, count: number): string {
  return `${prefix}-${String(2601 + count).padStart(4, '0')}`;
}

function makeActivity(
  settings: AppSettings,
  module: ActivityLog['module'],
  action: string,
  entityRef: string,
  summary: string,
  severity: ActivityLog['severity'] = 'info',
): ActivityLog {
  return {
    id: uid('act'),
    timestamp: new Date().toISOString(),
    actor: settings.activeUserName,
    actorRole: settings.activeRole,
    module,
    action,
    entityRef,
    summary,
    severity,
  };
}

interface BuildFlowState {
  data: BuildFlowData;
  toasts: ToastMessage[];
  globalSiteFilter: string;

  // UI & Session
  setGlobalSiteFilter: (siteId: string) => void;
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
  switchRole: (role: UserRole) => void;
  toggleTheme: () => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;

  // Projects & Milestones
  addProject: (input: Omit<Project, 'id' | 'refCode' | 'archived' | 'createdAt' | 'updatedAt'> & { initialMilestoneName?: string }) => Project;
  updateProject: (id: string, patch: Partial<Project>) => void;
  archiveProject: (id: string, archived: boolean) => void;
  duplicateProject: (id: string) => Project | null;
  addMilestone: (input: Omit<Milestone, 'id' | 'refCode'>) => Milestone;
  updateMilestone: (id: string, patch: Partial<Milestone>) => void;

  // Work Progress
  addWorkLog: (input: Omit<WorkProgressLog, 'id' | 'refCode' | 'archived' | 'createdAt' | 'updatedAt'>) => WorkProgressLog;
  updateWorkLog: (id: string, patch: Partial<WorkProgressLog>) => void;
  transitionWorkLogStatus: (id: string, status: WorkProgressLog['status'], note?: string) => void;
  archiveWorkLog: (id: string, archived: boolean) => void;

  // Labour
  addLabourEntry: (input: Omit<LabourEntry, 'id' | 'refCode' | 'wageEstimate' | 'approvalStatus' | 'archived' | 'createdAt' | 'updatedAt'>) => LabourEntry;
  updateLabourEntry: (id: string, patch: Partial<LabourEntry>) => void;
  approveLabourEntry: (id: string, approvalStatus: LabourEntry['approvalStatus']) => void;
  archiveLabourEntry: (id: string, archived: boolean) => void;

  // Materials & Stores
  addMaterial: (input: Omit<MaterialItem, 'id' | 'refCode' | 'status' | 'archived' | 'createdAt' | 'updatedAt'>) => MaterialItem;
  updateMaterial: (id: string, patch: Partial<MaterialItem>) => void;
  recordStockMovement: (input: {
    materialId: string;
    type: StockMovement['type'];
    qty: number;
    targetSiteId?: string;
    referenceDoc: string;
    notes: string;
  }) => { ok: boolean; error?: string };
  addMaterialRequest: (input: Omit<MaterialRequest, 'id' | 'refCode' | 'issuedQty' | 'status' | 'createdAt' | 'updatedAt'>) => MaterialRequest;
  processMaterialRequest: (id: string, action: 'approve' | 'reject' | 'issue', issueQty?: number) => { ok: boolean; error?: string };

  // Purchases & Expenses
  addPurchaseOrder: (input: {
    supplierId: string;
    projectId: string;
    siteId: string;
    expenseCategory: PurchaseOrder['expenseCategory'];
    orderDate: string;
    expectedDate: string;
    items: PurchaseLineItem[];
    notes: string;
    submitForApproval?: boolean;
  }) => PurchaseOrder;
  updatePurchaseOrder: (id: string, patch: Partial<PurchaseOrder>) => void;
  transitionPurchaseStatus: (id: string, status: PurchaseOrder['status'], note?: string) => { ok: boolean; error?: string };
  receivePurchaseOrder: (id: string) => { ok: boolean; error?: string };
  archivePurchaseOrder: (id: string, archived: boolean) => void;

  // Client Billing
  addClientBill: (input: {
    projectId: string;
    milestoneId: string;
    description: string;
    baseAmount: number;
    discountAmount: number;
    taxPct: number;
    retentionPct: number;
    billDate: string;
    dueDate: string;
    notes: string;
    submit?: boolean;
  }) => ClientBill;
  updateClientBill: (id: string, patch: Partial<ClientBill>) => void;
  transitionBillStatus: (id: string, status: BillingStatus) => { ok: boolean; error?: string };
  recordBillPayment: (billId: string, payment: Omit<PaymentRecord, 'id' | 'refCode'>) => { ok: boolean; error?: string };
  archiveClientBill: (id: string, archived: boolean) => void;

  // Settings & Data Management
  updateSettings: (patch: Partial<AppSettings>) => void;
  importBackupJSON: (jsonText: string) => { ok: boolean; error?: string };
  markBackupExported: () => void;
  resetDemoData: () => void;
  bulkImportMaterials: (rows: Omit<MaterialItem, 'id' | 'refCode' | 'status' | 'archived' | 'createdAt' | 'updatedAt'>[]) => number;
}

export const useBuildFlowStore = create<BuildFlowState>((set, get) => {
  const commit = (updater: (data: BuildFlowData) => BuildFlowData) => {
    set((state) => {
      const next = updater(state.data);
      persistData(next);
      return { data: next };
    });
  };

  return {
    data: loadInitialData(),
    toasts: [],
    globalSiteFilter: 'all',

    setGlobalSiteFilter: (siteId) => set({ globalSiteFilter: siteId }),

    pushToast: (toast) => {
      const id = uid('toast');
      set((s) => ({ toasts: [...s.toasts.slice(-3), { ...toast, id }] }));
      setTimeout(() => {
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
      }, 4200);
    },

    dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

    switchRole: (role) => {
      const meta = ROLE_META_MAP[role];
      commit((d) => ({
        ...d,
        settings: {
          ...d.settings,
          activeRole: role,
          activeUserName: meta.defaultUser,
        },
        activityLogs: [
          makeActivity(
            { ...d.settings, activeRole: role, activeUserName: meta.defaultUser },
            'System',
            'Role Switched',
            role,
            `Switched demo persona to ${meta.label} (${meta.defaultUser}).`,
            'info',
          ),
          ...d.activityLogs,
        ].slice(0, 200),
      }));
      get().pushToast({
        title: `Role switched: ${meta.label}`,
        description: `Viewing as ${meta.defaultUser} (frontend demo control only).`,
        variant: 'info',
      });
    },

    toggleTheme: () => {
      commit((d) => ({
        ...d,
        settings: {
          ...d.settings,
          theme: d.settings.theme === 'dark' ? 'light' : 'dark',
        },
      }));
    },

    markNotificationRead: (id) => {
      commit((d) => ({
        ...d,
        notifications: d.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
      }));
    },

    markAllNotificationsRead: () => {
      commit((d) => ({
        ...d,
        notifications: d.notifications.map((n) => ({ ...n, read: true })),
      }));
    },

    addProject: (input) => {
      const now = new Date().toISOString();
      const { initialMilestoneName, ...rest } = input;
      let created!: Project;
      commit((d) => {
        created = {
          ...rest,
          id: uid('prj'),
          refCode: makeRef(d.settings.refPrefixes.project, d.projects.length),
          archived: false,
          createdAt: now,
          updatedAt: now,
        };
        const milestones = [...d.milestones];
        if (initialMilestoneName?.trim()) {
          milestones.push({
            id: uid('ms'),
            refCode: makeRef(d.settings.refPrefixes.milestone, d.milestones.length),
            projectId: created.id,
            name: initialMilestoneName.trim(),
            phase: 'Phase 1',
            startDate: created.startDate,
            endDate: created.endDate,
            plannedWeightPct: 100,
            progressPct: 0,
            contractAllocation: created.contractValue,
            status: 'Not Started',
            assignee: created.manager,
          });
        }
        return {
          ...d,
          projects: [created, ...d.projects],
          milestones,
          activityLogs: [
            makeActivity(d.settings, 'Projects', 'Created', created.refCode, `Created project "${created.name}" (${created.batchCode}).`, 'success'),
            ...d.activityLogs,
          ].slice(0, 200),
        };
      });
      get().pushToast({ title: 'Project created', description: `${created.refCode} — ${created.name}`, variant: 'success' });
      return created;
    },

    updateProject: (id, patch) => {
      commit((d) => {
        const target = d.projects.find((p) => p.id === id);
        if (!target) return d;
        const updated: Project = { ...target, ...patch, updatedAt: new Date().toISOString() };
        return {
          ...d,
          projects: d.projects.map((p) => (p.id === id ? updated : p)),
          activityLogs: [
            makeActivity(d.settings, 'Projects', 'Updated', updated.refCode, `Updated project "${updated.name}".`, 'info'),
            ...d.activityLogs,
          ].slice(0, 200),
        };
      });
      get().pushToast({ title: 'Project updated', variant: 'success' });
    },

    archiveProject: (id, archived) => {
      commit((d) => {
        const target = d.projects.find((p) => p.id === id);
        if (!target) return d;
        return {
          ...d,
          projects: d.projects.map((p) =>
            p.id === id ? { ...p, archived, updatedAt: new Date().toISOString() } : p,
          ),
          activityLogs: [
            makeActivity(d.settings, 'Projects', archived ? 'Archived' : 'Restored', target.refCode, `${archived ? 'Archived' : 'Restored'} project "${target.name}".`, 'warning'),
            ...d.activityLogs,
          ].slice(0, 200),
        };
      });
      get().pushToast({ title: archived ? 'Project archived' : 'Project restored', variant: 'info' });
    },

    duplicateProject: (id) => {
      const source = get().data.projects.find((p) => p.id === id);
      if (!source) return null;
      return get().addProject({
        name: `${source.name} (Copy)`,
        clientId: source.clientId,
        siteId: source.siteId,
        contractValue: source.contractValue,
        startDate: source.startDate,
        endDate: source.endDate,
        manager: source.manager,
        status: 'Planned',
        batchCode: `${source.batchCode}-COPY`,
        description: source.description,
        specNotes: source.specNotes,
      });
    },

    addMilestone: (input) => {
      let created!: Milestone;
      commit((d) => {
        created = {
          ...input,
          id: uid('ms'),
          refCode: makeRef(d.settings.refPrefixes.milestone, d.milestones.length),
        };
        return {
          ...d,
          milestones: [...d.milestones, created],
          activityLogs: [
            makeActivity(d.settings, 'Projects', 'Milestone Added', created.refCode, `Added milestone "${created.name}" (${created.progressPct}%).`, 'success'),
            ...d.activityLogs,
          ].slice(0, 200),
        };
      });
      get().pushToast({ title: 'Milestone added', description: created.name, variant: 'success' });
      return created;
    },

    updateMilestone: (id, patch) => {
      commit((d) => {
        const target = d.milestones.find((m) => m.id === id);
        if (!target) return d;
        const next = { ...target, ...patch };
        if (next.progressPct >= 100 && !patch.status) next.status = 'Completed';
        return {
          ...d,
          milestones: d.milestones.map((m) => (m.id === id ? next : m)),
          activityLogs: [
            makeActivity(d.settings, 'Projects', 'Milestone Updated', next.refCode, `Updated "${next.name}" → ${next.progressPct}% (${next.status}).`, 'info'),
            ...d.activityLogs,
          ].slice(0, 200),
        };
      });
      get().pushToast({ title: 'Milestone updated', variant: 'success' });
    },

    addWorkLog: (input) => {
      const now = new Date().toISOString();
      let created!: WorkProgressLog;
      commit((d) => {
        created = {
          ...input,
          id: uid('wl'),
          refCode: makeRef(d.settings.refPrefixes.workLog, d.workLogs.length),
          archived: false,
          createdAt: now,
          updatedAt: now,
        };
        return {
          ...d,
          workLogs: [created, ...d.workLogs],
          activityLogs: [
            makeActivity(d.settings, 'Work Progress', 'Logged', created.refCode, `Logged ${created.actualQty} ${created.unit} for "${created.taskName}".`, 'success'),
            ...d.activityLogs,
          ].slice(0, 200),
        };
      });
      get().pushToast({ title: 'Work progress logged', description: created.refCode, variant: 'success' });
      return created;
    },

    updateWorkLog: (id, patch) => {
      commit((d) => ({
        ...d,
        workLogs: d.workLogs.map((w) =>
          w.id === id ? { ...w, ...patch, updatedAt: new Date().toISOString() } : w,
        ),
      }));
      get().pushToast({ title: 'Work log updated', variant: 'success' });
    },

    transitionWorkLogStatus: (id, status, note) => {
      commit((d) => {
        const log = d.workLogs.find((w) => w.id === id);
        if (!log) return d;
        const nextLog: WorkProgressLog = {
          ...log,
          status,
          observations: note ? `${log.observations}\n[${status}] ${note}`.trim() : log.observations,
          updatedAt: new Date().toISOString(),
        };
        // Side effect: gently bump linked milestone progress when Verified
        const milestones =
          status === 'Verified'
            ? d.milestones.map((m) => {
                if (m.id !== log.milestoneId) return m;
                const boost = log.plannedQty > 0 ? Math.min(10, Math.round((log.acceptedQty / log.plannedQty) * 8)) : 5;
                const nextPct = Math.min(100, m.progressPct + boost);
                return {
                  ...m,
                  progressPct: nextPct,
                  status: nextPct >= 100 ? ('Completed' as const) : m.status === 'Not Started' ? ('In Progress' as const) : m.status,
                };
              })
            : d.milestones;
        return {
          ...d,
          workLogs: d.workLogs.map((w) => (w.id === id ? nextLog : w)),
          milestones,
          activityLogs: [
            makeActivity(d.settings, 'Work Progress', status, log.refCode, `Marked ${log.refCode} as ${status}${note ? `: ${note}` : ''}.`, status === 'Verified' ? 'success' : 'warning'),
            ...d.activityLogs,
          ].slice(0, 200),
        };
      });
      get().pushToast({ title: `Work log marked ${status}`, variant: status === 'Verified' ? 'success' : 'info' });
    },

    archiveWorkLog: (id, archived) => {
      commit((d) => ({
        ...d,
        workLogs: d.workLogs.map((w) => (w.id === id ? { ...w, archived, updatedAt: new Date().toISOString() } : w)),
      }));
      get().pushToast({ title: archived ? 'Work log archived' : 'Work log restored', variant: 'info' });
    },

    addLabourEntry: (input) => {
      const now = new Date().toISOString();
      let created!: LabourEntry;
      commit((d) => {
        const wageEstimate = calculateWageEstimate(
          input.attendance,
          input.wageRate,
          input.overtimeHours,
          d.settings.defaultOvertimeMultiplier,
          input.unitsCompleted,
        );
        created = {
          ...input,
          id: uid('lab'),
          refCode: makeRef(d.settings.refPrefixes.labour, d.labourEntries.length),
          wageEstimate,
          approvalStatus: 'Pending',
          archived: false,
          createdAt: now,
          updatedAt: now,
        };
        return {
          ...d,
          labourEntries: [created, ...d.labourEntries],
          activityLogs: [
            makeActivity(d.settings, 'Labour', 'Attendance Recorded', created.refCode, `Recorded ${created.attendance} (${created.role}) — est. ₹${created.wageEstimate}.`, 'success'),
            ...d.activityLogs,
          ].slice(0, 200),
        };
      });
      get().pushToast({ title: 'Attendance recorded', description: `${created.refCode} (₹${created.wageEstimate})`, variant: 'success' });
      return created;
    },

    updateLabourEntry: (id, patch) => {
      commit((d) => ({
        ...d,
        labourEntries: d.labourEntries.map((l) => {
          if (l.id !== id) return l;
          const next = { ...l, ...patch, updatedAt: new Date().toISOString() };
          next.wageEstimate = calculateWageEstimate(
            next.attendance,
            next.wageRate,
            next.overtimeHours,
            d.settings.defaultOvertimeMultiplier,
            next.unitsCompleted,
          );
          return next;
        }),
      }));
      get().pushToast({ title: 'Labour entry updated', variant: 'success' });
    },

    approveLabourEntry: (id, approvalStatus) => {
      commit((d) => {
        const target = d.labourEntries.find((l) => l.id === id);
        if (!target) return d;
        return {
          ...d,
          labourEntries: d.labourEntries.map((l) =>
            l.id === id ? { ...l, approvalStatus, updatedAt: new Date().toISOString() } : l,
          ),
          activityLogs: [
            makeActivity(d.settings, 'Labour', approvalStatus, target.refCode, `${approvalStatus} wage entry ${target.refCode} (₹${target.wageEstimate}).`, approvalStatus === 'Approved' ? 'success' : 'warning'),
            ...d.activityLogs,
          ].slice(0, 200),
        };
      });
      get().pushToast({ title: `Labour entry ${approvalStatus}`, variant: 'info' });
    },

    archiveLabourEntry: (id, archived) => {
      commit((d) => ({
        ...d,
        labourEntries: d.labourEntries.map((l) => (l.id === id ? { ...l, archived, updatedAt: new Date().toISOString() } : l)),
      }));
      get().pushToast({ title: archived ? 'Entry archived' : 'Entry restored', variant: 'info' });
    },

    addMaterial: (input) => {
      const now = new Date().toISOString();
      let created!: MaterialItem;
      commit((d) => {
        created = {
          ...input,
          id: uid('mat'),
          refCode: makeRef(d.settings.refPrefixes.material, d.materials.length),
          status: deriveMaterialStatus(input),
          archived: false,
          createdAt: now,
          updatedAt: now,
        };
        return {
          ...d,
          materials: [created, ...d.materials],
          activityLogs: [
            makeActivity(d.settings, 'Materials', 'Created', created.refCode, `Added material "${created.name}" (${created.stockQty} ${created.unit}).`, 'success'),
            ...d.activityLogs,
          ].slice(0, 200),
        };
      });
      get().pushToast({ title: 'Material added', description: created.name, variant: 'success' });
      return created;
    },

    updateMaterial: (id, patch) => {
      commit((d) => ({
        ...d,
        materials: d.materials.map((m) => {
          if (m.id !== id) return m;
          const next = { ...m, ...patch, updatedAt: new Date().toISOString() };
          next.status = deriveMaterialStatus(next);
          return next;
        }),
      }));
      get().pushToast({ title: 'Material updated', variant: 'success' });
    },

    recordStockMovement: ({ materialId, type, qty, targetSiteId, referenceDoc, notes }) => {
      const mat = get().data.materials.find((m) => m.id === materialId);
      if (!mat) return { ok: false, error: 'Material not found.' };
      if (qty <= 0) return { ok: false, error: 'Quantity must be greater than zero.' };
      if ((type === 'Issue' || type === 'Transfer Out') && qty > mat.stockQty) {
        return { ok: false, error: `Insufficient stock. Available: ${mat.stockQty} ${mat.unit}.` };
      }

      commit((d) => {
        const now = new Date().toISOString();
        const isOut = type === 'Issue' || type === 'Transfer Out';
        const nextStock = roundCurrency(isOut ? mat.stockQty - qty : mat.stockQty + qty);
        const nextAccepted = roundCurrency(
          type === 'Receipt' || type === 'Return' || type === 'Transfer In'
            ? mat.acceptedQty + qty
            : isOut
              ? Math.max(0, mat.acceptedQty - qty)
              : mat.acceptedQty,
        );
        const updatedMat: MaterialItem = {
          ...mat,
          stockQty: Math.max(0, nextStock),
          acceptedQty: Math.max(0, nextAccepted),
          issuedQty: type === 'Issue' ? roundCurrency(mat.issuedQty + qty) : mat.issuedQty,
          transferredQty: type === 'Transfer Out' ? roundCurrency(mat.transferredQty + qty) : mat.transferredQty,
          updatedAt: now,
        };
        updatedMat.status = deriveMaterialStatus(updatedMat);

        const movement: StockMovement = {
          id: uid('sm'),
          refCode: `SM-${9001 + d.stockMovements.length}`,
          materialId: mat.id,
          siteId: mat.siteId,
          targetSiteId,
          type,
          qty,
          unitRate: mat.unitRate,
          batchLotCode: mat.batchLotCode,
          referenceDoc,
          notes,
          performedBy: d.settings.activeUserName,
          createdAt: now,
        };

        return {
          ...d,
          materials: d.materials.map((m) => (m.id === mat.id ? updatedMat : m)),
          stockMovements: [movement, ...d.stockMovements],
          activityLogs: [
            makeActivity(d.settings, 'Materials', type, movement.refCode, `${type} ${qty} ${mat.unit} of ${mat.name} (Ref: ${referenceDoc}).`, 'info'),
            ...d.activityLogs,
          ].slice(0, 200),
        };
      });

      get().pushToast({ title: `Stock ${type} recorded`, description: `${qty} ${mat.unit} — ${mat.name}`, variant: 'success' });
      return { ok: true };
    },

    addMaterialRequest: (input) => {
      const now = new Date().toISOString();
      let created!: MaterialRequest;
      commit((d) => {
        created = {
          ...input,
          id: uid('mr'),
          refCode: makeRef(d.settings.refPrefixes.materialRequest, d.materialRequests.length),
          issuedQty: 0,
          status: 'Requested',
          createdAt: now,
          updatedAt: now,
        };
        const materials = d.materials.map((m) =>
          m.id === input.materialId ? { ...m, requestQty: roundCurrency(m.requestQty + input.requestedQty) } : m,
        );
        return {
          ...d,
          materialRequests: [created, ...d.materialRequests],
          materials,
          activityLogs: [
            makeActivity(d.settings, 'Materials', 'Requested', created.refCode, `Raised material request ${created.refCode} for ${input.requestedQty} units.`, 'info'),
            ...d.activityLogs,
          ].slice(0, 200),
        };
      });
      get().pushToast({ title: 'Material request raised', description: created.refCode, variant: 'success' });
      return created;
    },

    processMaterialRequest: (id, action, issueQty) => {
      const req = get().data.materialRequests.find((r) => r.id === id);
      if (!req) return { ok: false, error: 'Request not found.' };
      if (action === 'issue') {
        const mat = get().data.materials.find((m) => m.id === req.materialId);
        const qtyToIssue = issueQty ?? req.requestedQty - req.issuedQty;
        if (!mat) return { ok: false, error: 'Material not found.' };
        if (qtyToIssue <= 0) return { ok: false, error: 'Issue quantity must be positive.' };
        const res = get().recordStockMovement({
          materialId: req.materialId,
          type: 'Issue',
          qty: qtyToIssue,
          referenceDoc: req.refCode,
          notes: `Issued against request ${req.refCode}`,
        });
        if (!res.ok) return res;
        commit((d) => ({
          ...d,
          materialRequests: d.materialRequests.map((r) => {
            if (r.id !== id) return r;
            const totalIssued = roundCurrency(r.issuedQty + qtyToIssue);
            return {
              ...r,
              issuedQty: totalIssued,
              status: totalIssued >= r.requestedQty ? 'Issued' : 'Partially Issued',
              updatedAt: new Date().toISOString(),
            };
          }),
        }));
        return { ok: true };
      }
      const nextStatus = action === 'approve' ? 'Approved' : 'Rejected';
      commit((d) => ({
        ...d,
        materialRequests: d.materialRequests.map((r) =>
          r.id === id ? { ...r, status: nextStatus, updatedAt: new Date().toISOString() } : r,
        ),
        activityLogs: [
          makeActivity(d.settings, 'Materials', nextStatus, req.refCode, `Marked material request ${req.refCode} as ${nextStatus}.`, action === 'approve' ? 'success' : 'warning'),
          ...d.activityLogs,
        ].slice(0, 200),
      }));
      get().pushToast({ title: `Request ${nextStatus}`, description: req.refCode, variant: 'info' });
      return { ok: true };
    },

    addPurchaseOrder: (input) => {
      const now = new Date().toISOString();
      let created!: PurchaseOrder;
      commit((d) => {
        const totals = calculatePurchaseOrderTotals(input.items);
        const seq = 2601 + d.purchaseOrders.length;
        created = {
          id: uid('po'),
          refCode: `PUR-${seq}`,
          poNumber: `${d.settings.refPrefixes.purchaseOrder}-${seq}`,
          supplierId: input.supplierId,
          projectId: input.projectId,
          siteId: input.siteId,
          items: input.items,
          ...totals,
          expenseCategory: input.expenseCategory,
          orderDate: input.orderDate,
          expectedDate: input.expectedDate,
          status: input.submitForApproval ? 'Pending Approval' : 'Draft',
          notes: input.notes,
          archived: false,
          createdAt: now,
          updatedAt: now,
        };
        return {
          ...d,
          purchaseOrders: [created, ...d.purchaseOrders],
          activityLogs: [
            makeActivity(d.settings, 'Purchases', 'Created PO', created.poNumber, `Created ${created.poNumber} (₹${created.totalCost.toLocaleString('en-IN')}).`, 'success'),
            ...d.activityLogs,
          ].slice(0, 200),
        };
      });
      get().pushToast({ title: 'Purchase Order created', description: created.poNumber, variant: 'success' });
      return created;
    },

    updatePurchaseOrder: (id, patch) => {
      commit((d) => ({
        ...d,
        purchaseOrders: d.purchaseOrders.map((po) => {
          if (po.id !== id) return po;
          const items = patch.items ?? po.items;
          const totals = calculatePurchaseOrderTotals(items);
          return { ...po, ...patch, items, ...totals, updatedAt: new Date().toISOString() };
        }),
      }));
      get().pushToast({ title: 'Purchase Order updated', variant: 'success' });
    },

    transitionPurchaseStatus: (id, status, note) => {
      const po = get().data.purchaseOrders.find((p) => p.id === id);
      if (!po) return { ok: false, error: 'PO not found.' };
      if (po.status === 'Received' && status !== 'Received') {
        return { ok: false, error: 'Received POs cannot be reverted; use a stock adjustment instead.' };
      }
      commit((d) => ({
        ...d,
        purchaseOrders: d.purchaseOrders.map((p) =>
          p.id === id
            ? {
                ...p,
                status,
                approvedBy: status === 'Approved' ? d.settings.activeUserName : p.approvedBy,
                approvalNote: note ?? p.approvalNote,
                updatedAt: new Date().toISOString(),
              }
            : p,
        ),
        activityLogs: [
          makeActivity(d.settings, 'Purchases', status, po.poNumber, `${po.poNumber} transitioned to ${status}.`, status === 'Approved' ? 'success' : 'warning'),
          ...d.activityLogs,
        ].slice(0, 200),
      }));
      get().pushToast({ title: `${po.poNumber} → ${status}`, variant: status === 'Approved' ? 'success' : 'info' });
      return { ok: true };
    },

    receivePurchaseOrder: (id) => {
      const po = get().data.purchaseOrders.find((p) => p.id === id);
      if (!po) return { ok: false, error: 'PO not found.' };
      if (po.status !== 'Approved' && po.status !== 'Partially Received') {
        return { ok: false, error: 'Only Approved or Partially Received POs can receive goods.' };
      }

      commit((d) => {
        const now = new Date().toISOString();
        let materials = [...d.materials];
        const newMovements: StockMovement[] = [];

        const updatedItems = po.items.map((item) => {
          const remaining = Math.max(0, roundCurrency(item.qty - item.receivedQty));
          if (remaining > 0 && item.materialId) {
            const idx = materials.findIndex((m) => m.id === item.materialId);
            if (idx >= 0) {
              const m = materials[idx];
              const nextStock = roundCurrency(m.stockQty + remaining);
              const nextAccepted = roundCurrency(m.acceptedQty + remaining);
              const updatedMat: MaterialItem = {
                ...m,
                stockQty: nextStock,
                acceptedQty: nextAccepted,
                updatedAt: now,
              };
              updatedMat.status = deriveMaterialStatus(updatedMat);
              materials[idx] = updatedMat;
              newMovements.push({
                id: uid('sm'),
                refCode: `SM-${9001 + d.stockMovements.length + newMovements.length}`,
                materialId: m.id,
                siteId: m.siteId,
                type: 'Receipt',
                qty: remaining,
                unitRate: item.rate,
                batchLotCode: m.batchLotCode,
                referenceDoc: po.poNumber,
                notes: `GRN auto-posted on receipt of ${po.poNumber}.`,
                performedBy: d.settings.activeUserName,
                createdAt: now,
              });
            }
          }
          return { ...item, receivedQty: item.qty };
        });

        const suppliers = d.suppliers.map((s) =>
          s.id === po.supplierId
            ? { ...s, balancePayable: roundCurrency(s.balancePayable + po.totalCost) }
            : s,
        );

        return {
          ...d,
          materials,
          suppliers,
          stockMovements: [...newMovements, ...d.stockMovements],
          purchaseOrders: d.purchaseOrders.map((p) =>
            p.id === id
              ? { ...p, items: updatedItems, status: 'Received', receivedDate: now.slice(0, 10), updatedAt: now }
              : p,
          ),
          activityLogs: [
            makeActivity(d.settings, 'Purchases', 'Goods Received', po.poNumber, `GRN posted for ${po.poNumber}. Stock ledger & supplier balance updated.`, 'success'),
            ...d.activityLogs,
          ].slice(0, 200),
        };
      });

      get().pushToast({
        title: `Goods Received: ${po.poNumber}`,
        description: 'Material stock ledger and supplier payable balance updated.',
        variant: 'success',
      });
      return { ok: true };
    },

    archivePurchaseOrder: (id, archived) => {
      commit((d) => ({
        ...d,
        purchaseOrders: d.purchaseOrders.map((p) => (p.id === id ? { ...p, archived, updatedAt: new Date().toISOString() } : p)),
      }));
      get().pushToast({ title: archived ? 'PO archived' : 'PO restored', variant: 'info' });
    },

    addClientBill: (input) => {
      const now = new Date().toISOString();
      let created!: ClientBill;
      commit((d) => {
        const project = d.projects.find((p) => p.id === input.projectId);
        const milestone = d.milestones.find((m) => m.id === input.milestoneId);
        const client = d.clients.find((c) => c.id === project?.clientId);
        const totals = calculateBillTotals({
          baseAmount: input.baseAmount,
          discountAmount: input.discountAmount,
          taxPct: input.taxPct,
          retentionPct: input.retentionPct,
        });
        const seq = String(d.clientBills.length + 1).padStart(3, '0');
        created = {
          id: uid('bill'),
          refCode: `INV-${2601 + d.clientBills.length}`,
          invoiceNumber: `${d.settings.refPrefixes.clientBill}/${seq}`,
          projectId: input.projectId,
          milestoneId: input.milestoneId,
          clientId: project?.clientId ?? '',
          description: input.description,
          ...totals,
          taxPct: input.taxPct,
          retentionPct: input.retentionPct,
          paidAmount: 0,
          billDate: input.billDate,
          dueDate: input.dueDate,
          status: input.submit ? 'Submitted' : 'Draft',
          postedSnapshot:
            input.submit && project && milestone && client
              ? {
                  projectName: project.name,
                  milestoneName: milestone.name,
                  clientName: client.name,
                  gstin: client.gstin,
                  taxPct: input.taxPct,
                  retentionPct: input.retentionPct,
                }
              : undefined,
          payments: [],
          notes: input.notes,
          archived: false,
          createdAt: now,
          updatedAt: now,
        };
        return {
          ...d,
          clientBills: [created, ...d.clientBills],
          activityLogs: [
            makeActivity(d.settings, 'Billing', input.submit ? 'Submitted' : 'Draft Created', created.invoiceNumber, `Created invoice ${created.invoiceNumber} (net payable ₹${created.netPayable.toLocaleString('en-IN')}).`, 'success'),
            ...d.activityLogs,
          ].slice(0, 200),
        };
      });
      get().pushToast({ title: 'Client bill created', description: created.invoiceNumber, variant: 'success' });
      return created;
    },

    updateClientBill: (id, patch) => {
      commit((d) => ({
        ...d,
        clientBills: d.clientBills.map((b) => (b.id === id ? { ...b, ...patch, updatedAt: new Date().toISOString() } : b)),
      }));
      get().pushToast({ title: 'Invoice updated', variant: 'success' });
    },

    transitionBillStatus: (id, status) => {
      const bill = get().data.clientBills.find((b) => b.id === id);
      if (!bill) return { ok: false, error: 'Bill not found.' };
      if (bill.status === 'Paid' && status === 'Void') {
        return { ok: false, error: 'Fully paid invoices cannot be voided directly. Record a reversal note.' };
      }
      commit((d) => {
        const project = d.projects.find((p) => p.id === bill.projectId);
        const milestone = d.milestones.find((m) => m.id === bill.milestoneId);
        const client = d.clients.find((c) => c.id === bill.clientId);
        return {
          ...d,
          clientBills: d.clientBills.map((b) =>
            b.id === id
              ? {
                  ...b,
                  status,
                  postedSnapshot:
                    b.postedSnapshot ??
                    (status !== 'Draft' && project && milestone && client
                      ? {
                          projectName: project.name,
                          milestoneName: milestone.name,
                          clientName: client.name,
                          gstin: client.gstin,
                          taxPct: b.taxPct,
                          retentionPct: b.retentionPct,
                        }
                      : undefined),
                  updatedAt: new Date().toISOString(),
                }
              : b,
          ),
          activityLogs: [
            makeActivity(d.settings, 'Billing', status, bill.invoiceNumber, `Invoice ${bill.invoiceNumber} marked as ${status}.`, status === 'Void' ? 'warning' : 'info'),
            ...d.activityLogs,
          ].slice(0, 200),
        };
      });
      get().pushToast({ title: `Invoice → ${status}`, description: bill.invoiceNumber, variant: 'info' });
      return { ok: true };
    },

    recordBillPayment: (billId, payment) => {
      const bill = get().data.clientBills.find((b) => b.id === billId);
      if (!bill) return { ok: false, error: 'Invoice not found.' };
      if (bill.status === 'Void') return { ok: false, error: 'Cannot record payment on a voided invoice.' };
      const outstanding = roundCurrency(Math.max(0, bill.netPayable - bill.paidAmount));
      if (payment.amount <= 0) return { ok: false, error: 'Payment amount must be greater than zero.' };
      if (payment.amount > outstanding + 0.01) {
        return { ok: false, error: `Amount exceeds outstanding balance of ₹${outstanding.toLocaleString('en-IN')}.` };
      }

      commit((d) => {
        const payRec: PaymentRecord = {
          ...payment,
          id: uid('pay'),
          refCode: `PAY-${101 + d.clientBills.reduce((s, b) => s + b.payments.length, 0)}`,
          isSimulated: true,
        };
        const nextPaid = roundCurrency(bill.paidAmount + payment.amount);
        const nextStatus: BillingStatus = nextPaid >= bill.netPayable - 0.01 ? 'Paid' : 'Partially Paid';
        return {
          ...d,
          clientBills: d.clientBills.map((b) =>
            b.id === billId
              ? {
                  ...b,
                  paidAmount: nextPaid,
                  status: nextStatus,
                  payments: [...b.payments, payRec],
                  updatedAt: new Date().toISOString(),
                }
              : b,
          ),
          activityLogs: [
            makeActivity(d.settings, 'Billing', 'Payment Recorded (Demo)', bill.invoiceNumber, `Simulated payment ₹${payment.amount.toLocaleString('en-IN')} (${payment.mode}) applied to ${bill.invoiceNumber}.`, 'success'),
            ...d.activityLogs,
          ].slice(0, 200),
        };
      });

      get().pushToast({
        title: 'Simulated payment recorded',
        description: `Demo ledger updated for ${bill.invoiceNumber}. No real bank transaction occurred.`,
        variant: 'success',
      });
      return { ok: true };
    },

    archiveClientBill: (id, archived) => {
      commit((d) => ({
        ...d,
        clientBills: d.clientBills.map((b) => (b.id === id ? { ...b, archived, updatedAt: new Date().toISOString() } : b)),
      }));
      get().pushToast({ title: archived ? 'Invoice archived' : 'Invoice restored', variant: 'info' });
    },

    updateSettings: (patch) => {
      commit((d) => ({
        ...d,
        settings: { ...d.settings, ...patch },
        activityLogs: [
          makeActivity(d.settings, 'Settings', 'Updated', 'CFG', 'Updated application configuration settings.', 'info'),
          ...d.activityLogs,
        ].slice(0, 200),
      }));
      get().pushToast({ title: 'Settings saved', variant: 'success' });
    },

    importBackupJSON: (jsonText) => {
      try {
        const parsed = JSON.parse(jsonText) as Partial<BuildFlowData>;
        if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.projects) || !parsed.settings) {
          return { ok: false, error: 'Invalid backup structure. Missing projects or settings.' };
        }
        commit(() => ({
          ...(parsed as BuildFlowData),
          schemaVersion: SCHEMA_VERSION,
        }));
        get().pushToast({ title: 'Backup restored', description: 'All local records loaded successfully.', variant: 'success' });
        return { ok: true };
      } catch {
        return { ok: false, error: 'File is not valid JSON.' };
      }
    },

    markBackupExported: () => {
      commit((d) => ({ ...d, lastBackupAt: new Date().toISOString() }));
    },

    resetDemoData: () => {
      const seed = createSeedData();
      persistData(seed);
      set({ data: seed, globalSiteFilter: 'all' });
      get().pushToast({ title: 'Demo data reset', description: 'Restored initial realistic Tamil Nadu dataset.', variant: 'info' });
    },

    bulkImportMaterials: (rows) => {
      let added = 0;
      const now = new Date().toISOString();
      commit((d) => {
        const existingNames = new Set(d.materials.map((m) => `${m.siteId}::${m.name.toLowerCase()}`));
        const newItems: MaterialItem[] = [];
        for (const r of rows) {
          const key = `${r.siteId}::${r.name.toLowerCase()}`;
          if (existingNames.has(key)) continue;
          existingNames.add(key);
          newItems.push({
            ...r,
            id: uid('mat'),
            refCode: makeRef(d.settings.refPrefixes.material, d.materials.length + newItems.length),
            status: deriveMaterialStatus(r),
            archived: false,
            createdAt: now,
            updatedAt: now,
          });
        }
        added = newItems.length;
        return {
          ...d,
          materials: [...newItems, ...d.materials],
          activityLogs: [
            makeActivity(d.settings, 'Materials', 'CSV Import', `${added} items`, `Imported ${added} new materials via CSV (skipped duplicates).`, 'success'),
            ...d.activityLogs,
          ].slice(0, 200),
        };
      });
      return added;
    },
  };
});
