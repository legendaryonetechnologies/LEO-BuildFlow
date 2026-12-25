import { describe, it, expect } from 'vitest';
import {
  calculateAvailableStock,
  calculateBillOutstanding,
  calculateBillTotals,
  calculateProjectProgress,
  calculatePurchaseOrderTotals,
  calculateWageEstimate,
  computeDashboardSummary,
  deriveMaterialStatus,
} from './calculations';
import { createSeedData } from '@/data/seed';

describe('LEO BuildFlow calculations', () => {
  it('calculates purchase order line items, discount, tax, and total accurately', () => {
    const totals = calculatePurchaseOrderTotals([
      { id: '1', description: 'OPC 53 Cement', qty: 100, receivedQty: 0, unit: 'Bags', rate: 400, discountPct: 5, taxPct: 18 },
    ]);
    // 100 * 400 = 40,000; 5% disc = 2,000; taxable = 38,000; 18% GST = 6,840; total = 44,840
    expect(totals.subtotal).toBe(40000);
    expect(totals.discountAmount).toBe(2000);
    expect(totals.taxAmount).toBe(6840);
    expect(totals.totalCost).toBe(44840);
  });

  it('calculates client bill GST, retention, net payable, and outstanding balance', () => {
    const totals = calculateBillTotals({
      baseAmount: 1000000,
      discountAmount: 50000,
      taxPct: 18,
      retentionPct: 5,
    });
    // taxable = 950,000; tax = 171,000; gross = 1,121,000; retention = 47,500; net = 1,073,500
    expect(totals.taxAmount).toBe(171000);
    expect(totals.grossAmount).toBe(1121000);
    expect(totals.retentionAmount).toBe(47500);
    expect(totals.netPayable).toBe(1073500);

    expect(
      calculateBillOutstanding({ netPayable: 1073500, paidAmount: 400000, status: 'Partially Paid' }),
    ).toBe(673500);
    expect(
      calculateBillOutstanding({ netPayable: 1073500, paidAmount: 0, status: 'Void' }),
    ).toBe(0);
  });

  it('calculates labour wage estimate with attendance & overtime multiplier', () => {
    expect(calculateWageEstimate('Absent', 900, 2, 1.5)).toBe(0);
    expect(calculateWageEstimate('Half-Day', 800, 0, 1.5)).toBe(400);
    // Present 800 + 2h OT at (800/8)*1.5 = 300 => 1100
    expect(calculateWageEstimate('Overtime', 800, 2, 1.5)).toBe(1100);
  });

  it('reconciles available material stock and derives reorder status', () => {
    expect(calculateAvailableStock({ stockQty: 100, heldQty: 6, rejectedQty: 4 })).toBe(90);
    expect(deriveMaterialStatus({ stockQty: 100, heldQty: 10, rejectedQty: 5, reorderLevel: 90 })).toBe('Low Stock');
    expect(deriveMaterialStatus({ stockQty: 10, heldQty: 8, rejectedQty: 2, reorderLevel: 5 })).toBe('Out of Stock');
    expect(deriveMaterialStatus({ stockQty: 200, heldQty: 5, rejectedQty: 0, reorderLevel: 50 })).toBe('In Stock');
  });

  it('computes weighted project progress from milestones', () => {
    const prog = calculateProjectProgress('prj_x', [
      { id: '1', refCode: 'M1', projectId: 'prj_x', name: 'A', phase: 'P', startDate: '2026-01-01', endDate: '2026-02-01', plannedWeightPct: 40, progressPct: 100, contractAllocation: 0, status: 'Completed', assignee: 'X' },
      { id: '2', refCode: 'M2', projectId: 'prj_x', name: 'B', phase: 'P', startDate: '2026-02-01', endDate: '2026-03-01', plannedWeightPct: 60, progressPct: 50, contractAllocation: 0, status: 'In Progress', assignee: 'X' },
    ]);
    // 0.4 * 100 + 0.6 * 50 = 70
    expect(prog).toBe(70);
  });

  it('computes consistent dashboard summary from seed data', () => {
    const seed = createSeedData();
    const summary = computeDashboardSummary(seed, 'all');
    expect(summary.totalProjectCount).toBe(seed.projects.length);
    expect(summary.totalBudget).toBeGreaterThan(0);
    expect(summary.totalExpense).toBeGreaterThan(0);
    expect(summary.pendingApprovalsTotal).toBeGreaterThan(0);
    expect(summary.lowStockCount).toBeGreaterThan(0);
  });
});
