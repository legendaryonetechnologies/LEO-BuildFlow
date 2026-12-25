import { useMemo, useState } from 'react';
import { Plus, ShoppingCart, CheckCircle2, PackageCheck, Trash2, Download, Printer } from 'lucide-react';
import { useBuildFlowStore } from '@/store/useBuildFlowStore';
import type { ExpenseCategory, PurchaseLineItem } from '@/types/domain';
import { calculatePurchaseOrderTotals } from '@/lib/calculations';
import { formatDate, formatINR, todayISO } from '@/lib/format';
import { exportToCSV, exportToPDF } from '@/lib/exports';
import { canPerform } from '@/lib/permissions';
import { uid } from '@/lib/utils';
import {
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  SearchInput,
  Select,
  StatusBadge,
} from '@/components/ui';

const CATEGORIES: ExpenseCategory[] = [
  'Materials',
  'Labour Subcontract',
  'Plant & Machinery',
  'Site Utilities',
  'Transport & Freight',
  'Safety & PPE',
  'Testing & QA',
  'Office & Misc',
];

export function PurchasesPage() {
  const {
    data,
    globalSiteFilter,
    addPurchaseOrder,
    transitionPurchaseStatus,
    receivePurchaseOrder,
    pushToast,
  } = useBuildFlowStore();

  const role = data.settings.activeRole;
  const canCreate = canPerform(role, 'purchases', 'create');
  const canApprove = canPerform(role, 'purchases', 'approve');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);

  const defaultProject = data.projects.find((p) => !p.archived) ?? data.projects[0];
  const [form, setForm] = useState({
    supplierId: data.suppliers[0]?.id ?? '',
    projectId: defaultProject?.id ?? '',
    siteId: defaultProject?.siteId ?? '',
    expenseCategory: 'Materials' as ExpenseCategory,
    orderDate: todayISO(),
    expectedDate: todayISO(),
    notes: '',
    submitForApproval: true,
  });

  const [items, setItems] = useState<PurchaseLineItem[]>([
    { id: uid('li'), materialId: data.materials[0]?.id, description: 'OPC 53 Grade Cement', qty: 100, receivedQty: 0, unit: 'Bags', rate: 410, discountPct: 0, taxPct: data.settings.defaultTaxPct },
  ]);

  const liveTotals = calculatePurchaseOrderTotals(items);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.purchaseOrders.filter((po) => {
      if (po.archived) return false;
      if (globalSiteFilter !== 'all' && po.siteId !== globalSiteFilter) return false;
      if (statusFilter !== 'all' && po.status !== statusFilter) return false;
      if (q) {
        const sup = data.suppliers.find((s) => s.id === po.supplierId)?.name.toLowerCase() ?? '';
        if (!po.poNumber.toLowerCase().includes(q) && !sup.includes(q) && !po.notes.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [data.purchaseOrders, data.suppliers, search, statusFilter, globalSiteFilter]);

  const handleSave = () => {
    if (items.length === 0 || items.some((i) => !i.description.trim() || i.qty <= 0)) {
      pushToast({ title: 'Check line items', description: 'Add at least one valid line item with qty > 0.', variant: 'error' });
      return;
    }
    addPurchaseOrder({ ...form, items });
    setModalOpen(false);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Purchases & Expenses"
        description="Manage purchase orders, multi-line tax calculations, approvals, and Goods Receipt (GRN) updates to stock ledger & supplier balances."
        badge={`${filtered.length} POs`}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                exportToCSV(
                  'leo-buildflow-purchases.csv',
                  ['PO Number', 'Supplier', 'Project', 'Category', 'Subtotal', 'Tax', 'Total', 'Order Date', 'Status'],
                  filtered.map((po) => [
                    po.poNumber,
                    data.suppliers.find((s) => s.id === po.supplierId)?.name ?? '—',
                    data.projects.find((p) => p.id === po.projectId)?.name ?? '—',
                    po.expenseCategory,
                    po.subtotal,
                    po.taxAmount,
                    po.totalCost,
                    po.orderDate,
                    po.status,
                  ]),
                );
                pushToast({ title: 'Purchase Orders exported (CSV)', variant: 'success' });
              }}
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                exportToPDF({
                  filename: 'leo-buildflow-purchase-register.pdf',
                  title: 'Purchase Orders & Expense Register',
                  headers: ['PO #', 'Supplier', 'Category', 'Tax (INR)', 'Total (INR)', 'Date', 'Status'],
                  rows: filtered.map((po) => [
                    po.poNumber,
                    data.suppliers.find((s) => s.id === po.supplierId)?.name ?? '—',
                    po.expenseCategory,
                    formatINR(po.taxAmount),
                    formatINR(po.totalCost),
                    formatDate(po.orderDate, data.settings.dateFormat),
                    po.status,
                  ]),
                  settings: data.settings,
                  summaryLines: [
                    { label: 'Total PO Value', value: formatINR(filtered.reduce((s, p) => s + p.totalCost, 0)) },
                  ],
                });
              }}
            >
              <Printer className="h-3.5 w-3.5" /> PDF
            </Button>
            {canCreate && (
              <Button variant="amber" size="sm" onClick={() => setModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> New PO
              </Button>
            )}
          </>
        }
      />

      <Card className="p-3 flex flex-col sm:flex-row gap-2">
        <SearchInput value={search} onChange={setSearch} placeholder="Search PO number, supplier, notes..." className="sm:w-72" />
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="sm:w-48">
          <option value="all">All Statuses</option>
          {['Draft', 'Pending Approval', 'Approved', 'Partially Received', 'Received', 'Cancelled'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </Select>
      </Card>

      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState icon={ShoppingCart} title="No purchase orders found" description="Create a PO to track procurement and site expenses." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900/70 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3 font-semibold">PO Number</th>
                  <th className="px-4 py-3 font-semibold">Supplier</th>
                  <th className="px-4 py-3 font-semibold">Project</th>
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 font-semibold text-right">Tax</th>
                  <th className="px-4 py-3 font-semibold text-right">Total Cost</th>
                  <th className="px-4 py-3 font-semibold">Order Date</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filtered.map((po) => {
                  const sup = data.suppliers.find((s) => s.id === po.supplierId);
                  const proj = data.projects.find((p) => p.id === po.projectId);
                  return (
                    <tr key={po.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono font-semibold text-navy-900 dark:text-amber-400">{po.poNumber}</td>
                      <td className="px-4 py-3 font-medium">{sup?.name ?? '—'}</td>
                      <td className="px-4 py-3 text-slate-500">{proj?.refCode} · {po.items.length} line(s)</td>
                      <td className="px-4 py-3">{po.expenseCategory}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-500">{formatINR(po.taxAmount)}</td>
                      <td className="px-4 py-3 text-right tabular-nums font-bold">{formatINR(po.totalCost)}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-500">{formatDate(po.orderDate, data.settings.dateFormat)}</td>
                      <td className="px-4 py-3"><StatusBadge status={po.status} /></td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          {canApprove && po.status === 'Pending Approval' && (
                            <Button
                              variant="outline"
                              size="xs"
                              onClick={() => transitionPurchaseStatus(po.id, 'Approved', 'Approved via demo workflow')}
                            >
                              <CheckCircle2 className="h-3 w-3 text-emerald-600" /> Approve
                            </Button>
                          )}
                          {canCreate && (po.status === 'Approved' || po.status === 'Partially Received') && (
                            <Button
                              variant="amber"
                              size="xs"
                              onClick={() => {
                                const res = receivePurchaseOrder(po.id);
                                if (!res.ok) pushToast({ title: 'Receipt failed', description: res.error, variant: 'error' });
                              }}
                            >
                              <PackageCheck className="h-3 w-3" /> Receive GRN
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
      </Card>

      {/* Create PO Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        size="xl"
        title="Create Purchase Order"
        subtitle="Receiving goods updates linked material stock ledger and supplier payable balance."
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="amber" onClick={handleSave}>Create PO ({formatINR(liveTotals.totalCost)})</Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Supplier" required>
              <Select value={form.supplierId} onChange={(e) => setForm({ ...form, supplierId: e.target.value })}>
                {data.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            </Field>
            <Field label="Project" required>
              <Select value={form.projectId} onChange={(e) => { const p = data.projects.find((x) => x.id === e.target.value); setForm({ ...form, projectId: e.target.value, siteId: p?.siteId ?? form.siteId }); }}>
                {data.projects.filter((p) => !p.archived).map((p) => <option key={p.id} value={p.id}>{p.refCode} · {p.name}</option>)}
              </Select>
            </Field>
            <Field label="Expense Category" required>
              <Select value={form.expenseCategory} onChange={(e) => setForm({ ...form, expenseCategory: e.target.value as ExpenseCategory })}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            </Field>
            <Field label="Order Date"><Input type="date" value={form.orderDate} onChange={(e) => setForm({ ...form, orderDate: e.target.value })} /></Field>
            <Field label="Expected Date"><Input type="date" value={form.expectedDate} onChange={(e) => setForm({ ...form, expectedDate: e.target.value })} /></Field>
            <Field label="Notes"><Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-navy-900 dark:text-white">Line Items</span>
              <Button
                variant="outline"
                size="xs"
                onClick={() => setItems([...items, { id: uid('li'), description: '', qty: 1, receivedQty: 0, unit: 'Nos', rate: 0, discountPct: 0, taxPct: data.settings.defaultTaxPct }])}
              >
                <Plus className="h-3 w-3" /> Add Line
              </Button>
            </div>
            {items.map((item, idx) => (
              <div key={item.id} className="grid grid-cols-12 gap-2 items-center rounded-lg border border-slate-200 dark:border-slate-700 p-2">
                <Input
                  className="col-span-4"
                  placeholder="Item description"
                  value={item.description}
                  onChange={(e) => setItems(items.map((it, i) => (i === idx ? { ...it, description: e.target.value } : it)))}
                />
                <Input
                  className="col-span-2"
                  type="number"
                  min="1"
                  placeholder="Qty"
                  value={item.qty}
                  onChange={(e) => setItems(items.map((it, i) => (i === idx ? { ...it, qty: Number(e.target.value) || 0 } : it)))}
                />
                <Input
                  className="col-span-2"
                  type="number"
                  min="0"
                  placeholder="Rate ₹"
                  value={item.rate}
                  onChange={(e) => setItems(items.map((it, i) => (i === idx ? { ...it, rate: Number(e.target.value) || 0 } : it)))}
                />
                <Input
                  className="col-span-2"
                  type="number"
                  min="0"
                  max="100"
                  placeholder="Tax %"
                  value={item.taxPct}
                  onChange={(e) => setItems(items.map((it, i) => (i === idx ? { ...it, taxPct: Number(e.target.value) || 0 } : it)))}
                />
                <div className="col-span-2 flex justify-end">
                  <Button variant="ghost" size="xs" onClick={() => setItems(items.filter((_, i) => i !== idx))} aria-label="Remove line">
                    <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                  </Button>
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 p-3.5 grid grid-cols-3 gap-2 text-xs">
            <div><span className="text-slate-500">Subtotal:</span> <strong className="tabular-nums">{formatINR(liveTotals.subtotal)}</strong></div>
            <div><span className="text-slate-500">Tax:</span> <strong className="tabular-nums">{formatINR(liveTotals.taxAmount)}</strong></div>
            <div className="text-right"><span className="text-slate-500">Total:</span> <strong className="text-sm tabular-nums text-navy-900 dark:text-amber-400">{formatINR(liveTotals.totalCost)}</strong></div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
