import React, { useMemo, useState } from 'react';
import { Plus, Boxes, ArrowLeftRight, CheckCircle2, XCircle, Upload, Download } from 'lucide-react';
import { useBuildFlowStore } from '@/store/useBuildFlowStore';
import { calculateAvailableStock } from '@/lib/calculations';
import { materialSchema } from '@/lib/validation';
import { formatDateTime, formatINR, todayISO } from '@/lib/format';
import { exportToCSV, parseCSVText } from '@/lib/exports';
import { canPerform } from '@/lib/permissions';
import type { StockMovement } from '@/types/domain';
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

export function MaterialsPage() {
  const {
    data,
    globalSiteFilter,
    addMaterial,
    recordStockMovement,
    addMaterialRequest,
    processMaterialRequest,
    bulkImportMaterials,
    pushToast,
  } = useBuildFlowStore();

  const role = data.settings.activeRole;
  const canCreate = canPerform(role, 'materials', 'create');
  const canApprove = canPerform(role, 'materials', 'approve');

  const [tab, setTab] = useState<'stock' | 'requests' | 'ledger'>('stock');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [addModal, setAddModal] = useState(false);
  const [moveModal, setMoveModal] = useState(false);
  const [reqModal, setReqModal] = useState(false);
  const [csvPreview, setCsvPreview] = useState<{ headers: string[]; rows: string[][] } | null>(null);

  const [matForm, setMatForm] = useState({
    siteId: data.sites[0]?.id ?? '',
    name: '',
    category: 'Cement',
    batchLotCode: 'LOT-2612-N',
    unit: 'Bags',
    stockQty: '100',
    acceptedQty: '100',
    heldQty: '0',
    rejectedQty: '0',
    reorderLevel: '25',
    unitRate: '400',
  });

  const [moveForm, setMoveForm] = useState({
    materialId: data.materials[0]?.id ?? '',
    type: 'Receipt' as StockMovement['type'],
    qty: '10',
    referenceDoc: 'GRN-2612',
    notes: '',
  });

  const [reqForm, setReqForm] = useState({
    materialId: data.materials[0]?.id ?? '',
    siteId: data.sites[0]?.id ?? '',
    projectId: data.projects[0]?.id ?? '',
    requestedBy: data.settings.activeUserName,
    requestedQty: '50',
    requiredDate: todayISO(),
    notes: '',
  });

  const filteredMaterials = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.materials.filter((m) => {
      if (m.archived) return false;
      if (globalSiteFilter !== 'all' && m.siteId !== globalSiteFilter) return false;
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (q && !m.name.toLowerCase().includes(q) && !m.refCode.toLowerCase().includes(q) && !m.batchLotCode.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data.materials, search, statusFilter, globalSiteFilter]);

  const filteredRequests = data.materialRequests.filter(
    (r) => globalSiteFilter === 'all' || r.siteId === globalSiteFilter,
  );
  const filteredMovements = data.stockMovements.filter(
    (m) => globalSiteFilter === 'all' || m.siteId === globalSiteFilter,
  );

  const handleAddMaterial = () => {
    const parsed = materialSchema.safeParse(matForm);
    if (!parsed.success) {
      pushToast({ title: 'Validation error', description: parsed.error.issues[0]?.message, variant: 'error' });
      return;
    }
    addMaterial({ ...parsed.data, requestQty: 0, issuedQty: 0, transferredQty: 0 });
    setAddModal(false);
  };

  const handleRecordMovement = () => {
    const res = recordStockMovement({
      materialId: moveForm.materialId,
      type: moveForm.type,
      qty: Number(moveForm.qty) || 0,
      referenceDoc: moveForm.referenceDoc,
      notes: moveForm.notes,
    });
    if (!res.ok) {
      pushToast({ title: 'Stock update blocked', description: res.error, variant: 'error' });
      return;
    }
    setMoveModal(false);
  };

  const handleCSVUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseCSVText(String(reader.result));
      if (parsed.rows.length === 0) {
        pushToast({ title: 'Empty CSV', variant: 'warning' });
        return;
      }
      setCsvPreview(parsed);
    };
    reader.readAsText(file);
  };

  const confirmCSVImport = () => {
    if (!csvPreview) return;
    const defaultSite = data.sites[0]?.id ?? '';
    const items = csvPreview.rows
      .filter((r) => r[0])
      .map((r) => ({
        siteId: defaultSite,
        name: r[0],
        category: r[1] || 'General',
        batchLotCode: r[2] || 'IMP-2612',
        unit: r[3] || 'Units',
        stockQty: Math.max(0, Number(r[4]) || 0),
        acceptedQty: Math.max(0, Number(r[4]) || 0),
        heldQty: 0,
        rejectedQty: 0,
        requestQty: 0,
        issuedQty: 0,
        transferredQty: 0,
        reorderLevel: Math.max(0, Number(r[5]) || 10),
        unitRate: Math.max(0, Number(r[6]) || 0),
      }));
    const count = bulkImportMaterials(items);
    pushToast({ title: `Imported ${count} materials`, description: 'Duplicates skipped automatically.', variant: 'success' });
    setCsvPreview(null);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Materials & Stores"
        description="Site stock register with Accepted/Held/Rejected/Available quantities, material requests, and append-only stock movement ledger."
        badge={`${filteredMaterials.length} SKUs`}
        actions={
          <>
            {canCreate && (
              <label className="inline-flex items-center justify-center h-8 px-3 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer gap-1.5">
                <Upload className="h-3.5 w-3.5" /> Import CSV
                <input type="file" accept=".csv" className="hidden" onChange={handleCSVUpload} />
              </label>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                exportToCSV(
                  'leo-buildflow-materials.csv',
                  ['Ref', 'Site', 'Material', 'Batch', 'Unit', 'Stock', 'Available', 'Held', 'Rejected', 'Reorder', 'Unit Rate', 'Status'],
                  filteredMaterials.map((m) => [
                    m.refCode,
                    data.sites.find((s) => s.id === m.siteId)?.name ?? '—',
                    m.name,
                    m.batchLotCode,
                    m.unit,
                    m.stockQty,
                    calculateAvailableStock(m),
                    m.heldQty,
                    m.rejectedQty,
                    m.reorderLevel,
                    m.unitRate,
                    m.status,
                  ]),
                );
                pushToast({ title: 'Material register exported (CSV)', variant: 'success' });
              }}
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </Button>
            {canCreate && (
              <>
                <Button variant="outline" size="sm" onClick={() => setMoveModal(true)}>
                  <ArrowLeftRight className="h-3.5 w-3.5" /> Move Stock
                </Button>
                <Button variant="amber" size="sm" onClick={() => setAddModal(true)}>
                  <Plus className="h-3.5 w-3.5" /> Add Material
                </Button>
              </>
            )}
          </>
        }
      />

      {/* Tabs */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-100 dark:bg-slate-900">
          {[
            { id: 'stock', label: `Stock Register (${filteredMaterials.length})` },
            { id: 'requests', label: `Requests (${filteredRequests.length})` },
            { id: 'ledger', label: `Stock Ledger (${filteredMovements.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                tab === t.id ? 'bg-white dark:bg-slate-800 text-navy-900 dark:text-white shadow-xs' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'requests' && canCreate && (
          <Button variant="primary" size="sm" onClick={() => setReqModal(true)}>
            <Plus className="h-3.5 w-3.5" /> Raise Request
          </Button>
        )}
      </div>

      {tab === 'stock' && (
        <>
          <Card className="p-3 flex flex-col sm:flex-row gap-2">
            <SearchInput value={search} onChange={setSearch} placeholder="Search ref ID, material, batch code..." className="sm:w-72" />
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="sm:w-44">
              <option value="all">All Stock Statuses</option>
              <option value="In Stock">In Stock</option>
              <option value="Low Stock">Low Stock</option>
              <option value="Out of Stock">Out of Stock</option>
            </Select>
          </Card>

          <Card className="overflow-hidden">
            {filteredMaterials.length === 0 ? (
              <EmptyState icon={Boxes} title="No materials match filter" description="Add materials or adjust site/status filters." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-900/70 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Ref / Batch</th>
                      <th className="px-4 py-3 font-semibold">Site & Material</th>
                      <th className="px-4 py-3 font-semibold text-right">Total Stock</th>
                      <th className="px-4 py-3 font-semibold text-right">Available</th>
                      <th className="px-4 py-3 font-semibold">Held / Rej</th>
                      <th className="px-4 py-3 font-semibold text-right">Reorder Lvl</th>
                      <th className="px-4 py-3 font-semibold text-right">Issued</th>
                      <th className="px-4 py-3 font-semibold text-right">Rate</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {filteredMaterials.map((m) => {
                      const site = data.sites.find((s) => s.id === m.siteId);
                      const avail = calculateAvailableStock(m);
                      return (
                        <tr key={m.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                          <td className="px-4 py-3 whitespace-nowrap">
                            <div className="font-mono font-semibold text-navy-900 dark:text-amber-400">{m.refCode}</div>
                            <div className="font-mono text-[10px] text-slate-500">{m.batchLotCode}</div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900 dark:text-white">{m.name}</div>
                            <div className="text-[10.5px] text-slate-500">{site?.branchCode} · {m.category}</div>
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums font-semibold whitespace-nowrap">{m.stockQty} {m.unit}</td>
                          <td className="px-4 py-3 text-right tabular-nums text-emerald-600 font-semibold whitespace-nowrap">{avail} {m.unit}</td>
                          <td className="px-4 py-3 tabular-nums whitespace-nowrap">
                            <span className="text-amber-600">{m.heldQty}</span> / <span className="text-rose-600">{m.rejectedQty}</span>
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums text-slate-500">{m.reorderLevel}</td>
                          <td className="px-4 py-3 text-right tabular-nums text-slate-500">{m.issuedQty}</td>
                          <td className="px-4 py-3 text-right tabular-nums">{formatINR(m.unitRate)}</td>
                          <td className="px-4 py-3"><StatusBadge status={m.status} /></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}

      {tab === 'requests' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900/70 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3 font-semibold">Request ID</th>
                  <th className="px-4 py-3 font-semibold">Material</th>
                  <th className="px-4 py-3 font-semibold">Site / Project</th>
                  <th className="px-4 py-3 font-semibold text-right">Requested</th>
                  <th className="px-4 py-3 font-semibold text-right">Issued</th>
                  <th className="px-4 py-3 font-semibold">Requested By</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredRequests.map((r) => {
                  const mat = data.materials.find((m) => m.id === r.materialId);
                  const site = data.sites.find((s) => s.id === r.siteId);
                  return (
                    <tr key={r.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono font-semibold text-navy-900 dark:text-amber-400">{r.refCode}</td>
                      <td className="px-4 py-3 font-semibold">{mat?.name ?? '—'}</td>
                      <td className="px-4 py-3 text-slate-500">{site?.branchCode} · {r.notes}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{r.requestedQty} {mat?.unit}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{r.issuedQty} {mat?.unit}</td>
                      <td className="px-4 py-3">{r.requestedBy}</td>
                      <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          {canApprove && r.status === 'Requested' && (
                            <>
                              <Button variant="ghost" size="xs" onClick={() => processMaterialRequest(r.id, 'approve')} title="Approve">
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                              </Button>
                              <Button variant="ghost" size="xs" onClick={() => processMaterialRequest(r.id, 'reject')} title="Reject">
                                <XCircle className="h-3.5 w-3.5 text-rose-500" />
                              </Button>
                            </>
                          )}
                          {canApprove && (r.status === 'Approved' || r.status === 'Partially Issued') && (
                            <Button
                              variant="outline"
                              size="xs"
                              onClick={() => {
                                const res = processMaterialRequest(r.id, 'issue');
                                if (!res.ok) pushToast({ title: 'Issue blocked', description: res.error, variant: 'error' });
                              }}
                            >
                              Issue Stock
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
        </Card>
      )}

      {tab === 'ledger' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900/70 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3 font-semibold">Ledger Ref</th>
                  <th className="px-4 py-3 font-semibold">Date/Time</th>
                  <th className="px-4 py-3 font-semibold">Type</th>
                  <th className="px-4 py-3 font-semibold">Material / Batch</th>
                  <th className="px-4 py-3 font-semibold text-right">Qty</th>
                  <th className="px-4 py-3 font-semibold">Doc Ref</th>
                  <th className="px-4 py-3 font-semibold">By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredMovements.map((sm) => {
                  const mat = data.materials.find((m) => m.id === sm.materialId);
                  return (
                    <tr key={sm.id}>
                      <td className="px-4 py-3 font-mono font-semibold">{sm.refCode}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-500">{formatDateTime(sm.createdAt, data.settings.dateFormat)}</td>
                      <td className="px-4 py-3"><StatusBadge status={sm.type} /></td>
                      <td className="px-4 py-3">
                        <div className="font-medium">{mat?.name ?? '—'}</div>
                        <div className="text-[10px] font-mono text-slate-500">{sm.batchLotCode}</div>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums font-semibold">
                        {sm.type === 'Issue' || sm.type === 'Transfer Out' ? '-' : '+'}{sm.qty} {mat?.unit}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-500">{sm.referenceDoc}</td>
                      <td className="px-4 py-3 text-slate-500">{sm.performedBy}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Add Material Modal */}
      <Modal open={addModal} onClose={() => setAddModal(false)} title="Add Site Material" footer={<><Button variant="outline" onClick={() => setAddModal(false)}>Cancel</Button><Button variant="amber" onClick={handleAddMaterial}>Save Material</Button></>}>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Site" required><Select value={matForm.siteId} onChange={(e) => setMatForm({ ...matForm, siteId: e.target.value })}>{data.sites.map((s) => <option key={s.id} value={s.id}>{s.branchCode} · {s.name}</option>)}</Select></Field>
          <Field label="Category" required><Input value={matForm.category} onChange={(e) => setMatForm({ ...matForm, category: e.target.value })} /></Field>
          <div className="col-span-2"><Field label="Material Name" required><Input value={matForm.name} onChange={(e) => setMatForm({ ...matForm, name: e.target.value })} /></Field></div>
          <Field label="Batch / Lot Code" required><Input value={matForm.batchLotCode} onChange={(e) => setMatForm({ ...matForm, batchLotCode: e.target.value })} /></Field>
          <Field label="Unit" required><Input value={matForm.unit} onChange={(e) => setMatForm({ ...matForm, unit: e.target.value })} /></Field>
          <Field label="Opening Stock" required><Input type="number" min="0" value={matForm.stockQty} onChange={(e) => setMatForm({ ...matForm, stockQty: e.target.value, acceptedQty: e.target.value })} /></Field>
          <Field label="Reorder Level" required><Input type="number" min="0" value={matForm.reorderLevel} onChange={(e) => setMatForm({ ...matForm, reorderLevel: e.target.value })} /></Field>
          <Field label="Unit Rate (₹)" required><Input type="number" min="0" value={matForm.unitRate} onChange={(e) => setMatForm({ ...matForm, unitRate: e.target.value })} /></Field>
        </div>
      </Modal>

      {/* Stock Movement Modal */}
      <Modal open={moveModal} onClose={() => setMoveModal(false)} title="Record Stock Movement" footer={<><Button variant="outline" onClick={() => setMoveModal(false)}>Cancel</Button><Button variant="amber" onClick={handleRecordMovement}>Post Movement</Button></>}>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2"><Field label="Material" required><Select value={moveForm.materialId} onChange={(e) => setMoveForm({ ...moveForm, materialId: e.target.value })}>{data.materials.map((m) => <option key={m.id} value={m.id}>{m.refCode} · {m.name} (Stock: {m.stockQty} {m.unit})</option>)}</Select></Field></div>
          <Field label="Movement Type" required><Select value={moveForm.type} onChange={(e) => setMoveForm({ ...moveForm, type: e.target.value as StockMovement['type'] })}>{(['Receipt', 'Issue', 'Transfer Out', 'Return', 'Adjustment'] as StockMovement['type'][]).map((t) => <option key={t} value={t}>{t}</option>)}</Select></Field>
          <Field label="Quantity" required><Input type="number" min="0.01" step="any" value={moveForm.qty} onChange={(e) => setMoveForm({ ...moveForm, qty: e.target.value })} /></Field>
          <div className="col-span-2"><Field label="Reference Doc" required><Input value={moveForm.referenceDoc} onChange={(e) => setMoveForm({ ...moveForm, referenceDoc: e.target.value })} /></Field></div>
          <div className="col-span-2"><Field label="Notes"><Input value={moveForm.notes} onChange={(e) => setMoveForm({ ...moveForm, notes: e.target.value })} /></Field></div>
        </div>
      </Modal>

      {/* Material Request Modal */}
      <Modal open={reqModal} onClose={() => setReqModal(false)} title="Raise Material Request" footer={<><Button variant="outline" onClick={() => setReqModal(false)}>Cancel</Button><Button variant="amber" onClick={() => { addMaterialRequest({ ...reqForm, requestedQty: Number(reqForm.requestedQty) || 0 }); setReqModal(false); }}>Submit Request</Button></>}>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2"><Field label="Material" required><Select value={reqForm.materialId} onChange={(e) => { const m = data.materials.find((x) => x.id === e.target.value); setReqForm({ ...reqForm, materialId: e.target.value, siteId: m?.siteId ?? reqForm.siteId }); }}>{data.materials.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.stockQty} {m.unit})</option>)}</Select></Field></div>
          <Field label="Project" required><Select value={reqForm.projectId} onChange={(e) => setReqForm({ ...reqForm, projectId: e.target.value })}>{data.projects.filter((p) => !p.archived).map((p) => <option key={p.id} value={p.id}>{p.refCode} · {p.name}</option>)}</Select></Field>
          <Field label="Requested Qty" required><Input type="number" min="1" value={reqForm.requestedQty} onChange={(e) => setReqForm({ ...reqForm, requestedQty: e.target.value })} /></Field>
          <Field label="Required Date" required><Input type="date" value={reqForm.requiredDate} onChange={(e) => setReqForm({ ...reqForm, requiredDate: e.target.value })} /></Field>
          <Field label="Notes"><Input value={reqForm.notes} onChange={(e) => setReqForm({ ...reqForm, notes: e.target.value })} /></Field>
        </div>
      </Modal>

      {/* CSV Import Preview Modal */}
      <Modal
        open={Boolean(csvPreview)}
        onClose={() => setCsvPreview(null)}
        title="Preview CSV Material Import"
        subtitle="Expected columns: Name, Category, BatchCode, Unit, StockQty, ReorderLevel, UnitRate"
        footer={<><Button variant="outline" onClick={() => setCsvPreview(null)}>Cancel</Button><Button variant="amber" onClick={confirmCSVImport}>Import {csvPreview?.rows.length ?? 0} Rows</Button></>}
      >
        {csvPreview && (
          <div className="overflow-x-auto text-xs border border-slate-200 dark:border-slate-700 rounded-lg">
            <table className="w-full text-left">
              <thead className="bg-slate-50 dark:bg-slate-900">
                <tr>{csvPreview.headers.map((h, i) => <th key={i} className="px-3 py-2 font-semibold">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {csvPreview.rows.slice(0, 8).map((r, ri) => (
                  <tr key={ri}>{r.map((c, ci) => <td key={ci} className="px-3 py-1.5">{c}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>
    </div>
  );
}
