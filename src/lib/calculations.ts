import type {
  BuildFlowData,
  ClientBill,
  LabourEntry,
  MaterialItem,
  Milestone,
  Project,
  PurchaseLineItem,
  PurchaseOrder,
  WorkProgressLog,
} from '@/types/domain';
import { clamp, roundCurrency } from './utils';

export interface LineItemTotals {
  subtotal: number;
  discountAmount: number;
  taxableAmount: number;
  taxAmount: number;
  lineTotal: number;
}

export function calculatePurchaseLineTotals(item: PurchaseLineItem): LineItemTotals {
  const qty = Math.max(0, item.qty);
  const rate = Math.max(0, item.rate);
  const discountPct = clamp(item.discountPct || 0, 0, 100);
  const taxPct = clamp(item.taxPct || 0, 0, 100);
  const subtotal = roundCurrency(qty * rate);
  const discountAmount = roundCurrency((subtotal * discountPct) / 100);
  const taxableAmount = roundCurrency(subtotal - discountAmount);
  const taxAmount = roundCurrency((taxableAmount * taxPct) / 100);
  const lineTotal = roundCurrency(taxableAmount + taxAmount);
  return { subtotal, discountAmount, taxableAmount, taxAmount, lineTotal };
}

export function calculatePurchaseOrderTotals(items: PurchaseLineItem[]) {
  return items.reduce(
    (acc, item) => {
      const t = calculatePurchaseLineTotals(item);
      return {
        subtotal: roundCurrency(acc.subtotal + t.subtotal),
        discountAmount: roundCurrency(acc.discountAmount + t.discountAmount),
        taxAmount: roundCurrency(acc.taxAmount + t.taxAmount),
        totalCost: roundCurrency(acc.totalCost + t.lineTotal),
      };
    },
    { subtotal: 0, discountAmount: 0, taxAmount: 0, totalCost: 0 },
  );
}

export function calculateWageEstimate(
  attendance: LabourEntry['attendance'],
  wageRate: number,
  overtimeHours: number,
  overtimeMultiplier = 1.5,
  unitsCompleted = 0,
): number {
  const rate = Math.max(0, wageRate);
  if (attendance === 'Absent') return 0;
  const base = attendance === 'Half-Day' ? rate * 0.5 : rate;
  const hourlyRate = rate / 8;
  const otPay = Math.max(0, overtimeHours) * hourlyRate * overtimeMultiplier;
  // Subtle unit bonus ignored if zero; standard wage estimate is base + OT
  void unitsCompleted;
  return roundCurrency(base + otPay);
}

export function calculateBillTotals(params: {
  baseAmount: number;
  discountAmount?: number;
  taxPct: number;
  retentionPct: number;
}) {
  const baseAmount = Math.max(0, roundCurrency(params.baseAmount));
  const discountAmount = Math.min(baseAmount, Math.max(0, roundCurrency(params.discountAmount ?? 0)));
  const taxable = roundCurrency(baseAmount - discountAmount);
  const taxPct = clamp(params.taxPct, 0, 100);
  const retentionPct = clamp(params.retentionPct, 0, 100);
  const taxAmount = roundCurrency((taxable * taxPct) / 100);
  const grossAmount = roundCurrency(taxable + taxAmount);
  const retentionAmount = roundCurrency((taxable * retentionPct) / 100);
  const netPayable = roundCurrency(grossAmount - retentionAmount);
  return {
    baseAmount,
    discountAmount,
    taxAmount,
    grossAmount,
    retentionAmount,
    netPayable,
  };
}

export function calculateBillOutstanding(bill: Pick<ClientBill, 'netPayable' | 'paidAmount' | 'status'>): number {
  if (bill.status === 'Void') return 0;
  return roundCurrency(Math.max(0, bill.netPayable - bill.paidAmount));
}

export function calculateAvailableStock(item: Pick<MaterialItem, 'stockQty' | 'heldQty' | 'rejectedQty'>): number {
  return Math.max(0, roundCurrency(item.stockQty - item.heldQty - item.rejectedQty));
}

export function deriveMaterialStatus(item: Pick<MaterialItem, 'stockQty' | 'heldQty' | 'rejectedQty' | 'reorderLevel'>): MaterialItem['status'] {
  const available = calculateAvailableStock(item);
  if (available <= 0) return 'Out of Stock';
  if (available <= item.reorderLevel) return 'Low Stock';
  return 'In Stock';
}

export function calculateProjectProgress(projectId: string, milestones: Milestone[]): number {
  const list = milestones.filter((m) => m.projectId === projectId);
  if (list.length === 0) return 0;
  const totalWeight = list.reduce((sum, m) => sum + Math.max(0, m.plannedWeightPct), 0);
  if (totalWeight <= 0) {
    return Math.round(list.reduce((sum, m) => sum + m.progressPct, 0) / list.length);
  }
  const weighted = list.reduce((sum, m) => sum + m.progressPct * Math.max(0, m.plannedWeightPct), 0);
  return clamp(Math.round(weighted / totalWeight), 0, 100);
}

export function calculateWorkLogAcceptanceRate(log: Pick<WorkProgressLog, 'actualQty' | 'acceptedQty'>): number {
  if (log.actualQty <= 0) return 0;
  return clamp(Math.round((log.acceptedQty / log.actualQty) * 100), 0, 100);
}

export function calculateProjectFinancials(
  project: Project,
  purchaseOrders: PurchaseOrder[],
  labourEntries: LabourEntry[],
  clientBills: ClientBill[],
) {
  const projectPOs = purchaseOrders.filter(
    (po) => po.projectId === project.id && !po.archived && po.status !== 'Cancelled',
  );
  const committedSpend = roundCurrency(
    projectPOs.reduce((sum, po) => sum + po.totalCost, 0),
  );
  const approvedPOMaterialSpend = roundCurrency(
    projectPOs
      .filter((po) => po.status !== 'Draft' && po.status !== 'Pending Approval')
      .reduce((sum, po) => sum + po.totalCost, 0),
  );
  const labourCost = roundCurrency(
    labourEntries
      .filter((l) => l.projectId === project.id && !l.archived && l.attendance !== 'Absent')
      .reduce((sum, l) => sum + l.wageEstimate, 0),
  );
  const totalActualExpense = roundCurrency(approvedPOMaterialSpend + labourCost);
  const bills = clientBills.filter(
    (b) => b.projectId === project.id && !b.archived && b.status !== 'Void',
  );
  const billedGross = roundCurrency(bills.reduce((s, b) => s + b.grossAmount, 0));
  const collectedAmount = roundCurrency(bills.reduce((s, b) => s + b.paidAmount, 0));
  const retentionHeld = roundCurrency(bills.reduce((s, b) => s + b.retentionAmount, 0));
  const outstandingReceivable = roundCurrency(
    bills.reduce((s, b) => s + calculateBillOutstanding(b), 0),
  );
  const budgetRemaining = roundCurrency(project.contractValue - totalActualExpense);
  const estimatedMargin = roundCurrency(billedGross - totalActualExpense);
  const marginPct = billedGross > 0 ? roundCurrency((estimatedMargin / billedGross) * 100) : 0;

  return {
    committedSpend,
    approvedPOMaterialSpend,
    labourCost,
    totalActualExpense,
    billedGross,
    collectedAmount,
    retentionHeld,
    outstandingReceivable,
    budgetRemaining,
    estimatedMargin,
    marginPct,
  };
}

export function computeDashboardSummary(data: BuildFlowData, siteFilter?: string) {
  const activeProjects = data.projects.filter(
    (p) => !p.archived && (!siteFilter || siteFilter === 'all' || p.siteId === siteFilter),
  );
  const projectIds = new Set(activeProjects.map((p) => p.id));

  const milestones = data.milestones.filter((m) => projectIds.has(m.projectId));
  const avgProgress =
    milestones.length > 0
      ? Math.round(milestones.reduce((s, m) => s + m.progressPct, 0) / milestones.length)
      : 0;
  const completedMilestones = milestones.filter((m) => m.status === 'Completed').length;
  const delayedMilestones = milestones.filter((m) => m.status === 'Delayed').length;

  const totalBudget = roundCurrency(activeProjects.reduce((s, p) => s + p.contractValue, 0));
  const relevantPOs = data.purchaseOrders.filter(
    (po) => !po.archived && projectIds.has(po.projectId) && po.status !== 'Cancelled',
  );
  const poSpend = roundCurrency(
    relevantPOs
      .filter((po) => po.status !== 'Draft' && po.status !== 'Pending Approval')
      .reduce((s, po) => s + po.totalCost, 0),
  );
  const relevantLabour = data.labourEntries.filter(
    (l) => !l.archived && (!siteFilter || siteFilter === 'all' || l.siteId === siteFilter),
  );
  const labourSpend = roundCurrency(relevantLabour.reduce((s, l) => s + l.wageEstimate, 0));
  const totalExpense = roundCurrency(poSpend + labourSpend);

  const presentCount = relevantLabour.filter(
    (l) => l.attendance === 'Present' || l.attendance === 'Overtime',
  ).length;
  const halfDayCount = relevantLabour.filter((l) => l.attendance === 'Half-Day').length;
  const attendancePct =
    relevantLabour.length > 0
      ? Math.round(((presentCount + halfDayCount * 0.5) / relevantLabour.length) * 100)
      : 0;

  const relevantMaterials = data.materials.filter(
    (m) => !m.archived && (!siteFilter || siteFilter === 'all' || m.siteId === siteFilter),
  );
  const lowStockCount = relevantMaterials.filter(
    (m) => m.status === 'Low Stock' || m.status === 'Out of Stock',
  ).length;
  const inventoryValue = roundCurrency(
    relevantMaterials.reduce((s, m) => s + Math.max(0, m.stockQty) * m.unitRate, 0),
  );

  const pendingPOApprovals = data.purchaseOrders.filter(
    (po) => !po.archived && po.status === 'Pending Approval' && projectIds.has(po.projectId),
  ).length;
  const pendingMaterialRequests = data.materialRequests.filter(
    (mr) =>
      mr.status === 'Requested' &&
      (!siteFilter || siteFilter === 'all' || mr.siteId === siteFilter),
  ).length;
  const pendingWorkLogs = data.workLogs.filter(
    (w) =>
      !w.archived &&
      w.status === 'Submitted' &&
      (!siteFilter || siteFilter === 'all' || w.siteId === siteFilter),
  ).length;
  const pendingLabourApprovals = relevantLabour.filter((l) => l.approvalStatus === 'Pending').length;
  const pendingApprovalsTotal =
    pendingPOApprovals + pendingMaterialRequests + pendingWorkLogs + pendingLabourApprovals;

  const relevantBills = data.clientBills.filter(
    (b) => !b.archived && b.status !== 'Void' && projectIds.has(b.projectId),
  );
  const totalBilled = roundCurrency(relevantBills.reduce((s, b) => s + b.grossAmount, 0));
  const totalCollected = roundCurrency(relevantBills.reduce((s, b) => s + b.paidAmount, 0));
  const totalOutstanding = roundCurrency(
    relevantBills.reduce((s, b) => s + calculateBillOutstanding(b), 0),
  );

  return {
    activeProjectCount: activeProjects.filter((p) => p.status === 'Active').length,
    totalProjectCount: activeProjects.length,
    avgProgress,
    completedMilestones,
    totalMilestones: milestones.length,
    delayedMilestones,
    totalBudget,
    poSpend,
    labourSpend,
    totalExpense,
    budgetUtilizationPct: totalBudget > 0 ? Math.round((totalExpense / totalBudget) * 100) : 0,
    attendancePct,
    labourEntriesCount: relevantLabour.length,
    presentCount,
    lowStockCount,
    totalMaterials: relevantMaterials.length,
    inventoryValue,
    pendingPOApprovals,
    pendingMaterialRequests,
    pendingWorkLogs,
    pendingLabourApprovals,
    pendingApprovalsTotal,
    totalBilled,
    totalCollected,
    totalOutstanding,
  };
}
