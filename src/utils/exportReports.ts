import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';

export interface SummaryPair {
  label: string;
  value: string;
}

export function exportToPdf(
  title: string,
  subtitle: string,
  columns: string[],
  rows: Array<Array<string | number>>,
  summaryPairs: SummaryPair[],
  filename: string
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });

  doc.setFillColor(15, 41, 74);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 72, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('STUDENT PERFORMANCE ANALYSIS SYSTEM', 36, 30);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text(title, 36, 48);

  doc.setFontSize(9);
  doc.text(`Generated: ${new Date().toLocaleString()}`, doc.internal.pageSize.getWidth() - 36, 30, {
    align: 'right',
  });
  doc.text(subtitle, doc.internal.pageSize.getWidth() - 36, 48, { align: 'right' });

  let startY = 92;

  if (summaryPairs.length > 0) {
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(10);
    let x = 36;
    summaryPairs.forEach((pair, idx) => {
      doc.setFont('helvetica', 'bold');
      doc.text(`${pair.label}: `, x, startY);
      const labelWidth = doc.getTextWidth(`${pair.label}: `);
      doc.setFont('helvetica', 'normal');
      doc.text(pair.value, x + labelWidth, startY);
      x += labelWidth + doc.getTextWidth(pair.value) + 28;
      if (x > doc.internal.pageSize.getWidth() - 160 && idx < summaryPairs.length - 1) {
        x = 36;
        startY += 18;
      }
    });
    startY += 18;
  }

  autoTable(doc, {
    head: [columns],
    body: rows,
    startY,
    styles: {
      fontSize: 9,
      cellPadding: 6,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.5,
    },
    headStyles: {
      fillColor: [29, 78, 216],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { left: 36, right: 36 },
  });

  doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}

export function exportToExcel(
  sheetName: string,
  dataRows: Array<Record<string, string | number>>,
  filename: string
): void {
  const worksheet = XLSX.utils.json_to_sheet(dataRows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export interface ParsedMarkImportRow {
  usn: string;
  subject_code: string;
  internal_marks: number;
  exam_marks: number;
  assignment_marks: number;
}

export async function parseMarksSpreadsheet(file: File): Promise<ParsedMarkImportRow[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheet = workbook.SheetNames[0];
  if (!firstSheet) return [];

  const worksheet = workbook.Sheets[firstSheet];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, { defval: '' });

  return rawRows.map((raw) => {
    const normalized: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(raw)) {
      normalized[k.trim().toLowerCase().replace(/\s+/g, '_')] = v;
    }

    return {
      usn: String(normalized.usn ?? normalized.student_usn ?? '').trim(),
      subject_code: String(normalized.subject_code ?? normalized.code ?? normalized.subject ?? '').trim(),
      internal_marks: Number(normalized.internal_marks ?? normalized.internal ?? 0),
      exam_marks: Number(normalized.exam_marks ?? normalized.exam ?? 0),
      assignment_marks: Number(normalized.assignment_marks ?? normalized.assignment ?? 0),
    };
  });
}
