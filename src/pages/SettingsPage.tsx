import React, { useState } from 'react';
import { Save, Download, Upload, RotateCcw, ShieldAlert } from 'lucide-react';
import { useBuildFlowStore } from '@/store/useBuildFlowStore';
import { ROLE_LIST, getRolePermissionsMatrix, type ModuleKey } from '@/lib/permissions';
import { triggerDownload } from '@/lib/exports';
import {
  Button,
  Card,
  ConfirmDialog,
  Field,
  Input,
  PageHeader,
  Select,
} from '@/components/ui';

export function SettingsPage() {
  const {
    data,
    updateSettings,
    importBackupJSON,
    markBackupExported,
    resetDemoData,
    pushToast,
  } = useBuildFlowStore();

  const [form, setForm] = useState(data.settings);
  const [resetConfirm, setResetConfirm] = useState(false);

  const handleSave = () => {
    updateSettings({
      ...form,
      defaultTaxPct: Number(form.defaultTaxPct) || 0,
      defaultRetentionPct: Number(form.defaultRetentionPct) || 0,
      defaultOvertimeMultiplier: Number(form.defaultOvertimeMultiplier) || 1.5,
    });
  };

  const handleBackupExport = () => {
    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    triggerDownload(blob, `leo-buildflow-backup-${new Date().toISOString().slice(0, 10)}.json`);
    markBackupExported();
    pushToast({ title: 'JSON backup downloaded', variant: 'success' });
  };

  const handleBackupImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = importBackupJSON(String(reader.result));
      if (!res.ok) {
        pushToast({ title: 'Restore failed', description: res.error, variant: 'error' });
      }
    };
    reader.readAsText(file);
  };

  const matrix = getRolePermissionsMatrix();
  const modules: ModuleKey[] = ['projects', 'workProgress', 'labour', 'materials', 'purchases', 'billing', 'reports', 'settings'];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings & Data Governance"
        description="Configure company profile, default demo tax/retention rates, date display format, role matrix, JSON backups, and demo reset."
        actions={
          <Button variant="amber" size="sm" onClick={handleSave}>
            <Save className="h-3.5 w-3.5" /> Save Settings
          </Button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Business Profile */}
        <Card className="p-4 space-y-3">
          <h2 className="text-sm font-bold text-navy-900 dark:text-white">Business Profile (Affects Print & PDF)</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <Field label="Company Name"><Input value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} /></Field>
            </div>
            <Field label="Tagline"><Input value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} /></Field>
            <Field label="GSTIN (Demo)"><Input value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value })} /></Field>
            <Field label="Phone"><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
            <Field label="Email"><Input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
            <div className="sm:col-span-2">
              <Field label="Address"><Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field>
            </div>
          </div>
        </Card>

        {/* Policies & Formatting */}
        <Card className="p-4 space-y-3">
          <h2 className="text-sm font-bold text-navy-900 dark:text-white">Rates, Format & Preferences</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Default Tax % (Demo only)">
              <Input type="number" min="0" max="100" value={form.defaultTaxPct} onChange={(e) => setForm({ ...form, defaultTaxPct: Number(e.target.value) })} />
            </Field>
            <Field label="Default Retention %">
              <Input type="number" min="0" max="50" value={form.defaultRetentionPct} onChange={(e) => setForm({ ...form, defaultRetentionPct: Number(e.target.value) })} />
            </Field>
            <Field label="Overtime Wage Multiplier">
              <Input type="number" min="1" max="3" step="0.1" value={form.defaultOvertimeMultiplier} onChange={(e) => setForm({ ...form, defaultOvertimeMultiplier: Number(e.target.value) })} />
            </Field>
            <Field label="Date Display Format">
              <Select value={form.dateFormat} onChange={(e) => setForm({ ...form, dateFormat: e.target.value as typeof form.dateFormat })}>
                <option value="DD/MM/YYYY">DD/MM/YYYY (Indian)</option>
                <option value="DD-MMM-YYYY">DD-MMM-YYYY</option>
                <option value="YYYY-MM-DD">YYYY-MM-DD</option>
              </Select>
            </Field>
            <Field label="Theme Mode">
              <Select value={form.theme} onChange={(e) => setForm({ ...form, theme: e.target.value as 'light' | 'dark' })}>
                <option value="light">Light (Concrete White)</option>
                <option value="dark">Dark (Navy Night)</option>
              </Select>
            </Field>
            <Field label="Working Hours">
              <Input value={`${form.workingHoursStart} – ${form.workingHoursEnd}`} disabled />
            </Field>
          </div>
        </Card>
      </div>

      {/* Backup & Reset */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-navy-900 dark:text-white">Local Backup, Restore & Reset</h2>
            <p className="text-xs text-slate-500">
              All records persist in browser LocalStorage (`leo-buildflow-v1`). Export JSON backups regularly.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <Button variant="outline" size="sm" onClick={handleBackupExport}>
              <Download className="h-3.5 w-3.5" /> Backup JSON
            </Button>
            <label className="inline-flex items-center justify-center h-8 px-3 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 cursor-pointer gap-1.5">
              <Upload className="h-3.5 w-3.5" /> Restore JSON
              <input type="file" accept=".json" className="hidden" onChange={handleBackupImport} />
            </label>
            <Button variant="danger" size="sm" onClick={() => setResetConfirm(true)}>
              <RotateCcw className="h-3.5 w-3.5" /> Reset Demo Data
            </Button>
          </div>
        </div>
      </Card>

      {/* Permissions Matrix */}
      <Card className="p-4 space-y-3 overflow-hidden">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-amber-500" />
          <h2 className="text-sm font-bold text-navy-900 dark:text-white">
            Role Permissions Matrix (Simulated Frontend Demo Controls)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-900/70 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2 font-semibold">Module</th>
                {ROLE_LIST.map((r) => (
                  <th key={r.id} className="px-3 py-2 font-semibold">{r.shortLabel}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {modules.map((mod) => (
                <tr key={mod}>
                  <td className="px-3 py-2 font-semibold capitalize">{mod}</td>
                  {ROLE_LIST.map((r) => (
                    <td key={r.id} className="px-3 py-2 text-[10.5px] text-slate-500">
                      {matrix[r.id][mod].length > 0 ? matrix[r.id][mod].join(', ') : 'No access'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <ConfirmDialog
        open={resetConfirm}
        title="Reset Demo Data?"
        message="This will clear all local changes in your browser and restore the initial fictional Tamil Nadu dataset. This action cannot be undone."
        confirmLabel="Reset to Seed Data"
        danger
        onConfirm={() => {
          resetDemoData();
          setResetConfirm(false);
        }}
        onCancel={() => setResetConfirm(false)}
      />
    </div>
  );
}
