import { useMemo, useState } from 'react';
import { Plus, ReceiptIndianRupee, IndianRupee, Printer, Download, ShieldAlert } from 'lucide-react';
import { useBuildFlowStore } from '@/store/useBuildFlowStore';
import type { ClientBill, PaymentRecord } from '@/types/domain';
import { calculateBillOutstanding, calculateBillTotals } from '@/lib/calculations';
import { clientBillSchema } from '@/lib/validation';
import { formatDate, formatINR, todayISO } from '@/lib/format';
import { exportToCSV, exportToPDF } from '@/lib/exports';
import { canPerform } from '@/lib/permissions';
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

export function BillingPage() {
  const {
    data,
    addClientBill,
    transitionBillStatus,
    recordBillPayment,
    pushToast,
  } = useBuildFlowStore();

  const role = data.settings.activeRole;
  const canCreate = canPerform(role, 'billing', 'create');
  const canApprove = canPerform(role, 'billing', 'approve');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [payBill, setPayBill] = useState<ClientBill | null>(null);

  const defaultProject = data.projects.find((p) => !p.archived) ?? data.projects[0];
  const [form, setForm] = useState({
    projectId: defaultProject?.id ?? '',
    milestoneId: data.milestones.find((m) => m.projectId === defaultProject?.id)?.id ?? '',
    description: '',
    baseAmount: '1500000',
    discountAmount: '0',
    taxPct: String(data.settings.defaultTaxPct),
    retentionPct: String(data.settings.defaultRetentionPct),
    billDate: todayISO(),
    dueDate: todayISO(),
    notes: '',
  });

  const [payForm, setPayForm] = useState({
    amount: '',
    date: todayISO(),
    mode: 'NEFT/RTGS' as PaymentRecord['mode'],
    referenceNo: `DEMO-UTR-${Math.floor(100000 + Math.random() * 899999)}`,
    notes: 'Simulated local payment entry (no real transfer).',
  });

  const liveTotals = calculateBillTotals({
    baseAmount: Number(form.baseAmount) || 0,
    discountAmount: Number(form.discountAmount) || 0,
    taxPct: Number(form.taxPct) || 0,
    retentionPct: Number(form.retentionPct) || 0,
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.clientBills.filter((b) => {
      if (b.archived) return false;
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (q) {
        const proj = data.projects.find((p) => p.id === b.projectId)?.name.toLowerCase() ?? '';
        if (!b.invoiceNumber.toLowerCase().includes(q) && !b.description.toLowerCase().includes(q) && !proj.includes(q)) return false;
      }
      return true;
    });
  }, [data.clientBills, data.projects, search, statusFilter]);

  const totals = filtered
    .filter((b) => b.status !== 'Void')
    .reduce(
      (acc, b) => ({
        netPayable: acc.netPayable + b.netPayable,
        paid: acc.paid + b.paidAmount,
        retention: acc.retention + b.retentionAmount,
        outstanding: acc.outstanding + calculateBillOutstanding(b),
      }),
      { netPayable: 0, paid: 0, retention: 0, outstanding: 0 },
    );

  const handleCreateBill = (submit: boolean) => {
    const parsed = clientBillSchema.safeParse(form);
    if (!parsed.success) {
      pushToast({ title: 'Validation error', description: parsed.error.issues[0]?.message, variant: 'error' });
      return;
    }
    addClientBill({ ...parsed.data, notes: parsed.data.notes ?? '', submit });
    setCreateOpen(false);
  };

  const handleRecordPayment = () => {
    if (!payBill) return;
    const res = recordBillPayment(payBill.id, {
      amount: Number(payForm.amount) || 0,
      date: payForm.date,
      mode: payForm.mode,
      referenceNo: payForm.referenceNo,
      notes: payForm.notes,
      isSimulated: true,
    });
    if (!res.ok) {
      pushToast({ title: 'Payment blocked', description: res.error, variant: 'error' });
      return;
    }
    setPayBill(null);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Client Billing & Milestones"
        description="Milestone RA invoices with GST, retention deduction, payment schedule, and simulated demo payment ledger."
        badge={`${filtered.length} invoices`}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                exportToCSV(
                  'leo-buildflow-client-billing.csv',
                  ['Invoice #', 'Project', 'Milestone', 'Gross', 'Retention', 'Net Payable', 'Paid', 'Outstanding', 'Due Date', 'Status'],
                  filtered.map((b) => [
                    b.invoiceNumber,
                    data.projects.find((p) => p.id === b.projectId)?.name ?? '—',
                    data.milestones.find((m) => m.id === b.milestoneId)?.name ?? '—',
                    b.grossAmount,
                    b.retentionAmount,
                    b.netPayable,
                    b.paidAmount,
                    calculateBillOutstanding(b),
                    b.dueDate,
                    b.status,
                  ]),
                );
                pushToast({ title: 'Billing register exported (CSV)', variant: 'success' });
              }}
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </Button>
            {canCreate && (
              <Button variant="amber" size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> Create Invoice
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-3.5">
          <div className="text-[11px] font-semibold text-slate-500">Net Payable</div>
          <div className="text-lg font-bold tabular-nums mt-0.5">{formatINR(totals.netPayable, true)}</div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">Collected (Demo)</div>
          <div className="text-lg font-bold tabular-nums text-emerald-600 mt-0.5">{formatINR(totals.paid, true)}</div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">Retention Held</div>
          <div className="text-lg font-bold tabular-nums text-amber-600 mt-0.5">{formatINR(totals.retention, true)}</div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] font-semibold text-rose-700 dark:text-rose-400">Outstanding</div>
          <div className="text-lg font-bold tabular-nums text-rose-600 mt-0.5">{formatINR(totals.outstanding, true)}</div>
        </Card>
      </div>

      <Card className="p-3 flex flex-col sm:flex-row gap-2">
        <SearchInput value={search} onChange={setSearch} placeholder="Search invoice #, project, description..." className="sm:w-72" />
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="sm:w-44">
          <option value="all">All Statuses</option>
          {['Draft', 'Submitted', 'Approved', 'Partially Paid', 'Paid', 'Overdue', 'Void'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </Select>
      </Card>

      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState icon={ReceiptIndianRupee} title="No invoices found" description="Create a milestone RA invoice to bill clients." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900/70 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3 font-semibold">Invoice #</th>
                  <th className="px-4 py-3 font-semibold">Project & Milestone</th>
                  <th className="px-4 py-3 font-semibold text-right">Net Payable</th>
                  <th className="px-4 py-3 font-semibold text-right">Retention</th>
                  <th className="px-4 py-3 font-semibold text-right">Paid</th>
                  <th className="px-4 py-3 font-semibold text-right">Outstanding</th>
                  <th className="px-4 py-3 font-semibold">Due Date</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filtered.map((b) => {
                  const proj = data.projects.find((p) => p.id === b.projectId);
                  const ms = data.milestones.find((m) => m.id === b.milestoneId);
                  const out = calculateBillOutstanding(b);
                  return (
                    <tr key={b.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono font-semibold text-navy-900 dark:text-amber-400 whitespace-nowrap">
                        {b.invoiceNumber}
                      </td>
                      <td className="px-4 py-3 min-w-[200px]">
                        <div className="font-semibold text-slate-900 dark:text-white">{proj?.name ?? '—'}</div>
                        <div className="text-[10.5px] text-slate-500">{ms?.name ?? '—'}</div>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums font-semibold">{formatINR(b.netPayable)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-amber-600">{formatINR(b.retentionAmount)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-emerald-600">{formatINR(b.paidAmount)}</td>
                      <td className="px-4 py-3 text-right tabular-nums font-semibold text-rose-600">{formatINR(out)}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-500">{formatDate(b.dueDate, data.settings.dateFormat)}</td>
                      <td className="px-4 py-3"><StatusBadge status={b.status} /></td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          {canApprove && b.status === 'Draft' && (
                            <Button variant="outline" size="xs" onClick={() => transitionBillStatus(b.id, 'Submitted')}>
                              Submit
                            </Button>
                          )}
                          {canApprove && out > 0 && b.status !== 'Void' && b.status !== 'Draft' && (
                            <Button
                              variant="amber"
                              size="xs"
                              onClick={() => {
                                setPayBill(b);
                                setPayForm({ ...payForm, amount: String(out) });
                              }}
                            >
                              <IndianRupee className="h-3 w-3" /> Record Pay
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="xs"
                            aria-label="Download PDF invoice"
                            onClick={() => {
                              exportToPDF({
                                filename: `${b.invoiceNumber.replace(/\//g, '-')}.pdf`,
                                title: `Client Milestone Invoice — ${b.invoiceNumber}`,
                                subtitle: `${proj?.name ?? ''} | ${ms?.name ?? ''}`,
                                headers: ['Description', 'Taxable Base', `Tax (${b.taxPct}%)`, `Retention (${b.retentionPct}%)`, 'Net Payable'],
                                rows: [[b.description, formatINR(b.baseAmount - b.discountAmount), formatINR(b.taxAmount), formatINR(b.retentionAmount), formatINR(b.netPayable)]],
                                settings: data.settings,
                                summaryLines: [
                                  { label: 'Paid (Demo)', value: formatINR(b.paidAmount) },
                                  { label: 'Outstanding Balance', value: formatINR(out) },
                                  { label: 'Status', value: b.status },
                                ],
                              });
                            }}
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </Button>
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

      {/* Create Invoice Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Milestone Invoice"
        subtitle="Demo tax/retention settings are configurable in Settings and not legal advice."
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button variant="secondary" onClick={() => handleCreateBill(false)}>Save Draft</Button>
            <Button variant="amber" onClick={() => handleCreateBill(true)}>Submit Invoice</Button>
          </>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Field label="Project" required>
            <Select
              value={form.projectId}
              onChange={(e) => {
                const ms = data.milestones.find((m) => m.projectId === e.target.value);
                setForm({ ...form, projectId: e.target.value, milestoneId: ms?.id ?? '' });
              }}
            >
              {data.projects.filter((p) => !p.archived).map((p) => <option key={p.id} value={p.id}>{p.refCode} · {p.name}</option>)}
            </Select>
          </Field>
          <Field label="Milestone" required>
            <Select value={form.milestoneId} onChange={(e) => setForm({ ...form, milestoneId: e.target.value })}>
              {data.milestones.filter((m) => m.projectId === form.projectId).map((m) => <option key={m.id} value={m.id}>{m.refCode} · {m.name}</option>)}
            </Select>
          </Field>
          <div className="sm:col-span-2">
            <Field label="Bill Description" required>
              <Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="e.g. RA Bill 03 — Superstructure Columns" />
            </Field>
          </div>
          <Field label="Base Amount (₹)" required><Input type="number" min="0" value={form.baseAmount} onChange={(e) => setForm({ ...form, baseAmount: e.target.value })} /></Field>
          <Field label="Discount (₹)"><Input type="number" min="0" value={form.discountAmount} onChange={(e) => setForm({ ...form, discountAmount: e.target.value })} /></Field>
          <Field label="Tax % (Demo)"><Input type="number" min="0" max="100" value={form.taxPct} onChange={(e) => setForm({ ...form, taxPct: e.target.value })} /></Field>
          <Field label="Retention %"><Input type="number" min="0" max="50" value={form.retentionPct} onChange={(e) => setForm({ ...form, retentionPct: e.target.value })} /></Field>
          <Field label="Bill Date"><Input type="date" value={form.billDate} onChange={(e) => setForm({ ...form, billDate: e.target.value })} /></Field>
          <Field label="Due Date"><Input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} /></Field>
          <div className="sm:col-span-2 rounded-xl bg-slate-50 dark:bg-slate-900 p-3 grid grid-cols-3 gap-2 text-xs">
            <div><span className="text-slate-500">Tax:</span> <strong className="tabular-nums">{formatINR(liveTotals.taxAmount)}</strong></div>
            <div><span className="text-slate-500">Retention:</span> <strong className="tabular-nums text-amber-600">{formatINR(liveTotals.retentionAmount)}</strong></div>
            <div className="text-right"><span className="text-slate-500">Net Payable:</span> <strong className="text-sm tabular-nums text-navy-900 dark:text-white">{formatINR(liveTotals.netPayable)}</strong></div>
          </div>
        </div>
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        open={Boolean(payBill)}
        onClose={() => setPayBill(null)}
        title={payBill ? `Record Simulated Payment · ${payBill.invoiceNumber}` : ''}
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setPayBill(null)}>Cancel</Button>
            <Button variant="amber" onClick={handleRecordPayment}>Record Demo Payment</Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="rounded-lg border border-amber-200 bg-amber-50 dark:bg-amber-500/10 dark:border-amber-500/30 p-3 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            <span>Simulated local transaction only. No real bank transfer or payment gateway call occurs.</span>
          </div>
          <Field label="Amount (₹)" required><Input type="number" min="1" value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Payment Mode"><Select value={payForm.mode} onChange={(e) => setPayForm({ ...payForm, mode: e.target.value as PaymentRecord['mode'] })}>{(['NEFT/RTGS', 'Bank Transfer', 'Cheque', 'UPI'] as PaymentRecord['mode'][]).map((m) => <option key={m} value={m}>{m}</option>)}</Select></Field>
            <Field label="Payment Date"><Input type="date" value={payForm.date} onChange={(e) => setPayForm({ ...payForm, date: e.target.value })} /></Field>
          </div>
          <Field label="Reference / UTR (Demo)"><Input value={payForm.referenceNo} onChange={(e) => setPayForm({ ...payForm, referenceNo: e.target.value })} /></Field>
        </div>
      </Modal>
    </div>
  );
}
