import PDFDocument from 'pdfkit';
import type {
  ProofExportFormat,
  ProofExportMetadata,
  ProofExportRecord,
} from './reports.types.js';

const CSV_HEADERS = [
  'Scan ID',
  'Room Name',
  'Floor',
  'Staff Name',
  'Scanned At',
  'Synced At',
  'Status',
  'Schedule Frequency',
  'Schedule Window',
  'Proof Photo URL',
] as const;

const FORMULA_TRIGGER_PATTERN = /^[=+@\t\r]/;

/**
 * Escapes a single value according to RFC 4180 and neutralizes leading
 * spreadsheet formula characters (`=`, `+`, `@`, tab, CR).
 */
export function escapeCsvField(value: string | null | undefined): string {
  if (value === null || value === undefined) {
    return '';
  }

  const safeValue = FORMULA_TRIGGER_PATTERN.test(value) ? `'${value}` : value;
  if (/[",\r\n]/.test(safeValue)) {
    return `"${safeValue.replace(/"/g, '""')}"`;
  }
  return safeValue;
}

function formatScheduleWindow(record: ProofExportRecord): string {
  if (!record.schedule) {
    return '';
  }
  return `${record.schedule.window_start} - ${record.schedule.window_end}`;
}

/**
 * Generates a UTF-8 CSV buffer (with BOM for Excel UTF-8 compatibility).
 */
export function generateProofCsv(
  records: readonly ProofExportRecord[],
): Buffer {
  const lines: string[] = [CSV_HEADERS.map(escapeCsvField).join(',')];

  for (const record of records) {
    const row = [
      record.scan_id,
      record.room_name,
      record.room_floor,
      record.staff_name,
      record.scanned_at,
      record.synced_at,
      record.status,
      record.schedule?.frequency ?? '',
      formatScheduleWindow(record),
      record.photo_url ?? '',
    ];
    lines.push(row.map(escapeCsvField).join(','));
  }

  const csvText = `\uFEFF${lines.join('\r\n')}\r\n`;
  return Buffer.from(csvText, 'utf8');
}

function sanitizeFilenameSegment(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function buildProofExportFilename(params: {
  format: ProofExportFormat;
  roomId: string | null;
  from: string | null;
  to: string | null;
  generatedAt: Date;
}): string {
  const parts = ['cleaning-proof-report'];

  if (params.roomId) {
    parts.push(`room-${sanitizeFilenameSegment(params.roomId.slice(0, 8))}`);
  }

  if (params.from && params.to) {
    parts.push(
      `${sanitizeFilenameSegment(params.from.slice(0, 10))}-to-${sanitizeFilenameSegment(params.to.slice(0, 10))}`,
    );
  } else if (params.from) {
    parts.push(`from-${sanitizeFilenameSegment(params.from.slice(0, 10))}`);
  } else if (params.to) {
    parts.push(`to-${sanitizeFilenameSegment(params.to.slice(0, 10))}`);
  } else {
    parts.push(params.generatedAt.toISOString().slice(0, 10));
  }

  return `${parts.join('-')}.${params.format}`;
}

interface PdfColumn {
  readonly label: string;
  readonly width: number;
}

const PDF_COLUMNS: readonly PdfColumn[] = [
  { label: 'Scan ID', width: 115 },
  { label: 'Room / Floor', width: 115 },
  { label: 'Staff', width: 95 },
  { label: 'Scanned At', width: 115 },
  { label: 'Schedule', width: 105 },
  { label: 'Proof Photo URL', width: 215 },
];

const TABLE_START_X = 40;
const TABLE_TOTAL_WIDTH = PDF_COLUMNS.reduce((sum, col) => sum + col.width, 0);

function drawTableHeader(doc: PDFKit.PDFDocument, y: number): number {
  const headerHeight = 22;
  doc
    .save()
    .rect(TABLE_START_X, y, TABLE_TOTAL_WIDTH, headerHeight)
    .fill('#1e293b')
    .restore();

  doc.font('Helvetica-Bold').fontSize(8).fillColor('#ffffff');

  let x = TABLE_START_X;
  for (const col of PDF_COLUMNS) {
    doc.text(col.label, x + 4, y + 6, {
      width: col.width - 8,
      ellipsis: true,
    });
    x += col.width;
  }

  doc.fillColor('#0f172a').font('Helvetica').fontSize(8);
  return y + headerHeight;
}

/**
 * Generates a readable, multi-page A4 landscape PDF proof report server-side.
 */
export async function generateProofPdf(params: {
  records: readonly ProofExportRecord[];
  metadata: ProofExportMetadata;
}): Promise<Buffer> {
  const { records, metadata } = params;

  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      layout: 'landscape',
      margin: 40,
      bufferPages: true,
      info: {
        Title: 'Cleaning Proof Report',
        Author: 'Cleaning Plan Manager',
        CreationDate: new Date(metadata.generated_at),
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('error', reject);
    doc.on('end', () => resolve(Buffer.concat(chunks)));

    // Report title & metadata header
    doc
      .font('Helvetica-Bold')
      .fontSize(18)
      .fillColor('#0f172a')
      .text('Cleaning Proof Report', TABLE_START_X, 36);

    doc.font('Helvetica').fontSize(9).fillColor('#334155');
    const roomLabel = metadata.room_name
      ? `${metadata.room_name} (${metadata.room_id})`
      : metadata.room_id ?? 'All Rooms';
    const rangeLabel =
      metadata.from || metadata.to
        ? `${metadata.from ?? 'Start'} to ${metadata.to ?? 'Present'}`
        : 'All Dates';

    doc.text(`Generated At: ${metadata.generated_at} (${metadata.time_zone})`, TABLE_START_X, 62);
    doc.text(`Room Filter: ${roomLabel}`, TABLE_START_X, 76);
    doc.text(
      `Date Range: ${rangeLabel}   |   Total Scans: ${metadata.total_records}`,
      TABLE_START_X,
      90,
    );

    let cursorY = 112;

    if (records.length === 0) {
      doc
        .font('Helvetica-Oblique')
        .fontSize(11)
        .fillColor('#475569')
        .text(
          'No cleaning scans found matching the applied filters.',
          TABLE_START_X,
          cursorY + 12,
        );
    } else {
      cursorY = drawTableHeader(doc, cursorY);
      const bottomLimit = doc.page.height - 55;

      for (let i = 0; i < records.length; i += 1) {
        const record = records[i]!;
        const scheduleText = record.schedule
          ? `${record.schedule.frequency}\n${record.schedule.window_start}-${record.schedule.window_end}`
          : 'N/A';

        const cellValues = [
          record.scan_id,
          `${record.room_name}\n${record.room_floor}`,
          record.staff_name,
          record.scanned_at,
          scheduleText,
          record.photo_url ?? 'None',
        ];

        doc.font('Helvetica').fontSize(7.5);
        let maxCellHeight = 16;
        for (let c = 0; c < PDF_COLUMNS.length; c += 1) {
          const col = PDF_COLUMNS[c]!;
          const height = doc.heightOfString(cellValues[c]!, {
            width: col.width - 8,
          });
          if (height + 8 > maxCellHeight) {
            maxCellHeight = height + 8;
          }
        }

        if (cursorY + maxCellHeight > bottomLimit) {
          doc.addPage();
          cursorY = drawTableHeader(doc, 40);
        }

        if (i % 2 === 1) {
          doc
            .save()
            .rect(TABLE_START_X, cursorY, TABLE_TOTAL_WIDTH, maxCellHeight)
            .fill('#f8fafc')
            .restore();
        }

        doc.fillColor('#0f172a').font('Helvetica').fontSize(7.5);
        let x = TABLE_START_X;
        for (let c = 0; c < PDF_COLUMNS.length; c += 1) {
          const col = PDF_COLUMNS[c]!;
          doc.text(cellValues[c]!, x + 4, cursorY + 4, {
            width: col.width - 8,
          });
          x += col.width;
        }

        doc
          .save()
          .moveTo(TABLE_START_X, cursorY + maxCellHeight)
          .lineTo(TABLE_START_X + TABLE_TOTAL_WIDTH, cursorY + maxCellHeight)
          .lineWidth(0.5)
          .strokeColor('#cbd5e1')
          .stroke()
          .restore();

        cursorY += maxCellHeight;
      }
    }

    // Add page footers across all buffered pages without triggering auto page breaks
    const pageRange = doc.bufferedPageRange();
    const totalPages = pageRange.count;
    for (let p = 0; p < totalPages; p += 1) {
      doc.switchToPage(pageRange.start + p);
      const previousBottomMargin = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#64748b')
        .text(
          `Cleaning Plan Manager — Page ${p + 1} of ${totalPages}`,
          TABLE_START_X,
          doc.page.height - 32,
          {
            width: TABLE_TOTAL_WIDTH,
            align: 'right',
            lineBreak: false,
          },
        );
      doc.page.margins.bottom = previousBottomMargin;
    }

    doc.end();
  });
}
