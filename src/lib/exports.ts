import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { AppSettings } from '@/types/domain';
import { formatDate } from './format';

export const LOGO_URL = 'https://www.legendaryone.in/logo.png';

export function exportToCSV(
  filename: string,
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][],
) {
  const escape = (v: unknown) => {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, filename.endsWith('.csv') ? filename : `${filename}.csv`);
}

export function exportToExcel(
  filename: string,
  sheetName: string,
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][],
) {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  const colWidths = headers.map((h, i) => {
    const maxLen = Math.max(
      h.length,
      ...rows.slice(0, 100).map((r) => String(r[i] ?? '').length),
    );
    return { wch: Math.min(Math.max(maxLen + 3, 12), 40) };
  });
  ws['!cols'] = colWidths;
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export function exportToPDF(params: {
  filename: string;
  title: string;
  subtitle?: string;
  headers: string[];
  rows: (string | number)[][];
  settings: AppSettings;
  summaryLines?: { label: string; value: string }[];
}) {
  const doc = new jsPDF({ orientation: params.headers.length > 6 ? 'landscape' : 'portrait' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header band
  doc.setFillColor(15, 29, 54); // Navy 900
  doc.rect(0, 0, pageWidth, 26, 'F');
  doc.setFillColor(217, 119, 6); // Construction Amber
  doc.rect(0, 26, pageWidth, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.text('LEO BuildFlow', 14, 12);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`${params.settings.companyName} | ${params.settings.tagline}`, 14, 18.5);

  doc.setFontSize(9);
  doc.text(
    `Generated: ${formatDate(new Date().toISOString(), params.settings.dateFormat)}`,
    pageWidth - 14,
    12,
    { align: 'right' },
  );
  doc.setFontSize(7.5);
  doc.text('DEMO DATA — NOT FOR STATUTORY USE', pageWidth - 14, 18.5, { align: 'right' });

  // Title block
  doc.setTextColor(15, 29, 54);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(params.title, 14, 37);

  let startY = 43;
  if (params.subtitle) {
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(params.subtitle, 14, 43);
    startY = 49;
  }

  autoTable(doc, {
    startY,
    head: [params.headers],
    body: params.rows.map((r) => r.map((c) => String(c ?? ''))),
    styles: {
      fontSize: 7.5,
      cellPadding: 2.5,
      textColor: [30, 41, 59],
    },
    headStyles: {
      fillColor: [22, 42, 77],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { left: 14, right: 14 },
  });

  if (params.summaryLines && params.summaryLines.length > 0) {
    const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? startY + 20;
    let y = finalY + 8;
    doc.setFontSize(9);
    for (const line of params.summaryLines) {
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 29, 54);
      doc.text(`${line.label}:`, 14, y);
      doc.setFont('helvetica', 'normal');
      doc.text(line.value, 65, y);
      y += 5.5;
    }
  }

  // Footer
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    const h = doc.internal.pageSize.getHeight();
    doc.text(
      `Powered by Legendary One (${params.settings.website}) — Frontend Demo`,
      14,
      h - 8,
    );
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - 14, h - 8, { align: 'right' });
  }

  doc.save(params.filename.endsWith('.pdf') ? params.filename : `${params.filename}.pdf`);
}

export function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function parseCSVText(text: string): { headers: string[]; rows: string[][] } {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return { headers: [], rows: [] };

  const parseLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  return {
    headers: parseLine(lines[0]),
    rows: lines.slice(1).map(parseLine),
  };
}
