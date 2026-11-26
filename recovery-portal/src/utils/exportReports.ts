import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';

export interface ReportPayload {
  title: string;
  generatedAt: string;
  columns: string[];
  rows: (string | number | boolean | null)[][];
}

function safeSlug(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function exportReportCsv(report: ReportPayload): void {
  const escape = (v: unknown) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [
    report.columns.map(escape).join(','),
    ...report.rows.map((r) => r.map(escape).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeSlug(report.title)}-${report.generatedAt.slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportReportExcel(report: ReportPayload): void {
  const sheetData = [report.columns, ...report.rows.map((r) => r.map((v) => v ?? ''))];
  const ws = XLSX.utils.aoa_to_sheet(sheetData);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Report');
  XLSX.writeFile(
    wb,
    `${safeSlug(report.title)}-${report.generatedAt.slice(0, 10)}.xlsx`,
  );
}

export function exportReportPdf(report: ReportPayload): void {
  const doc = new jsPDF({ orientation: report.columns.length > 6 ? 'landscape' : 'portrait' });
  doc.setFillColor(7, 20, 38);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 28, 'F');
  doc.setTextColor(248, 250, 252);
  doc.setFontSize(14);
  doc.text(report.title, 14, 13);
  doc.setFontSize(9);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `Generated: ${new Date(report.generatedAt).toLocaleString()} | KK Dynamic Enterprise Solutions Ltd. | Read-Only Authorized Export`,
    14,
    21,
  );

  autoTable(doc, {
    startY: 34,
    head: [report.columns],
    body: report.rows.map((r) => r.map((c) => String(c ?? ''))),
    styles: { fontSize: 8, cellPadding: 3 },
    headStyles: { fillColor: [16, 36, 61], textColor: [248, 250, 252] },
    alternateRowStyles: { fillColor: [241, 245, 249] },
  });

  doc.save(`${safeSlug(report.title)}-${report.generatedAt.slice(0, 10)}.pdf`);
}
