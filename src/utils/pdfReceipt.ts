import QRCode from 'qrcode';
import type { EventConfig, PaymentInfo, PaymentRecord, TeamInfo } from '../types/dashboard';

export interface ReceiptPdfInput {
  receiptNumber: string;
  teamName: string;
  teamCode?: string;
  memberCount: number;
  upiTransactionId: string;
  amountPaid: number;
  currency: string;
  utrNumber: string;
  paymentDate: string;
  paymentTime: string;
  paymentMethod: string;
  verifiedBy: string;
  note: string;
  eventVenue?: string;
  qrPayload: string;
}

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN_X = 40;
const CONTENT_W = PAGE_W - MARGIN_X * 2;

function toPdfAscii(input: string): string {
  return String(input ?? '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '|')
    .replace(/\u20B9/g, 'INR ')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escPdfText(input: string): string {
  return toPdfAscii(input)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function rgbFill(r: number, g: number, b: number): string {
  return `${(r / 255).toFixed(3)} ${(g / 255).toFixed(3)} ${(b / 255).toFixed(3)} rg`;
}

function rgbStroke(r: number, g: number, b: number): string {
  return `${(r / 255).toFixed(3)} ${(g / 255).toFixed(3)} ${(b / 255).toFixed(3)} RG`;
}

function rectFill(x: number, topY: number, w: number, h: number, r: number, g: number, b: number): string {
  const y = PAGE_H - topY - h;
  return `${rgbFill(r, g, b)}\n${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`;
}

function rectFillStroke(
  x: number,
  topY: number,
  w: number,
  h: number,
  fillRgb: [number, number, number],
  strokeRgb: [number, number, number],
  lineWidth = 0.75
): string {
  const y = PAGE_H - topY - h;
  return `${lineWidth.toFixed(2)} w\n${rgbFill(...fillRgb)}\n${rgbStroke(...strokeRgb)}\n${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re B`;
}

function line(
  x1: number,
  topY1: number,
  x2: number,
  topY2: number,
  strokeRgb: [number, number, number],
  lineWidth = 0.75
): string {
  const y1 = PAGE_H - topY1;
  const y2 = PAGE_H - topY2;
  return `${lineWidth.toFixed(2)} w\n${rgbStroke(...strokeRgb)}\n${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`;
}

function textAt(
  text: string,
  x: number,
  topY: number,
  size: number,
  bold: boolean,
  color: [number, number, number]
): string {
  const fontRef = bold ? '/F2' : '/F1';
  const y = PAGE_H - topY;
  return `BT\n${fontRef} ${size.toFixed(2)} Tf\n${rgbFill(...color)}\n1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm\n(${escPdfText(text)}) Tj\nET`;
}

function approxTextWidth(text: string, size: number, bold: boolean): number {
  const clean = toPdfAscii(text);
  const factor = bold ? 0.57 : 0.52;
  let total = 0;
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if ('iIl1.,:;|! '.includes(ch)) total += size * 0.3;
    else if ('MW@#%&'.includes(ch)) total += size * 0.78;
    else total += size * factor;
  }
  return total;
}

function textRight(
  text: string,
  rightX: number,
  topY: number,
  size: number,
  bold: boolean,
  color: [number, number, number]
): string {
  const w = approxTextWidth(text, size, bold);
  return textAt(text, rightX - w, topY, size, bold, color);
}

function textCenter(
  text: string,
  centerX: number,
  topY: number,
  size: number,
  bold: boolean,
  color: [number, number, number]
): string {
  const w = approxTextWidth(text, size, bold);
  return textAt(text, centerX - w / 2, topY, size, bold, color);
}

function wrapTextLines(text: string, maxWidthPt: number, size: number, bold: boolean): string[] {
  const words = toPdfAscii(text).split(/\s+/).filter(Boolean);
  if (words.length === 0) return ['-'];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (approxTextWidth(candidate, size, bold) <= maxWidthPt) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

/**
 * Draws the exact official HackUtsavLogo (40x40 viewBox from src/components/HudIcons.tsx)
 * using crisp PDF vector primitives.
 */
function drawOfficialHackUtsavLogo(x: number, topY: number, size: number): string {
  const scale = size / 40;
  const px = (vx: number) => (x + vx * scale).toFixed(2);
  const py = (vy: number) => (PAGE_H - (topY + vy * scale)).toFixed(2);

  const outerPts: Array<[number, number]> = [
    [20, 2],
    [35, 10],
    [38, 20],
    [35, 30],
    [20, 38],
    [5, 30],
    [2, 20],
    [5, 10],
  ];
  const innerPts: Array<[number, number]> = [
    [20, 7],
    [31, 13],
    [31, 27],
    [20, 33],
    [9, 27],
    [9, 13],
  ];

  const outerPath =
    `${px(outerPts[0][0])} ${py(outerPts[0][1])} m ` +
    outerPts
      .slice(1)
      .map(([vx, vy]) => `${px(vx)} ${py(vy)} l`)
      .join(' ') +
    ' h';

  const innerPath =
    `${px(innerPts[0][0])} ${py(innerPts[0][1])} m ` +
    innerPts
      .slice(1)
      .map(([vx, vy]) => `${px(vx)} ${py(vy)} l`)
      .join(' ') +
    ' h';

  // Center dot approximated as 8-point circle at (20,20) r=2.2
  const r = 2.2;
  const dotPts: Array<[number, number]> = [];
  for (let i = 0; i < 8; i += 1) {
    const a = (i * Math.PI) / 4;
    dotPts.push([20 + r * Math.cos(a), 20 + r * Math.sin(a)]);
  }
  const dotPath =
    `${px(dotPts[0][0])} ${py(dotPts[0][1])} m ` +
    dotPts
      .slice(1)
      .map(([vx, vy]) => `${px(vx)} ${py(vy)} l`)
      .join(' ') +
    ' h';

  return [
    // Outer octagon filled deep burgundy (#300009) & stroked crimson (#B5122A)
    `${(2 * scale).toFixed(2)} w`,
    rgbFill(48, 0, 9),
    rgbStroke(181, 18, 42),
    `${outerPath} B`,
    // Inner hexagon stroked cream-silver (#D8D2C5)
    `${(1 * scale).toFixed(2)} w`,
    rgbStroke(216, 210, 197),
    `${innerPath} S`,
    // Stylized H strokes in metallic silver (#F3EFE8)
    `${(2.4 * scale).toFixed(2)} w`,
    rgbStroke(243, 239, 232),
    `${px(14)} ${py(13)} m ${px(14)} ${py(27)} l S`,
    `${px(26)} ${py(13)} m ${px(26)} ${py(27)} l S`,
    `${px(14)} ${py(20)} m ${px(26)} ${py(20)} l S`,
    // Center crimson node (#E11D38)
    rgbFill(225, 29, 56),
    `${dotPath} f`,
  ].join('\n');
}

function drawQrMatrix(payload: string, x: number, topY: number, size: number): string {
  const qr = QRCode.create(payload || 'HACKUTSAV27', { errorCorrectionLevel: 'M' });
  const count = qr.modules.size;
  const quiet = 2;
  const cell = size / (count + quiet * 2);
  const ops: string[] = [
    rectFillStroke(x - 4, topY - 4, size + 8, size + 8, [255, 255, 255], [209, 213, 219], 0.8),
    rgbFill(17, 24, 39),
  ];

  for (let row = 0; row < count; row += 1) {
    for (let col = 0; col < count; col += 1) {
      if (qr.modules.get(row, col)) {
        const rx = x + (col + quiet) * cell;
        const ry = PAGE_H - (topY + (row + quiet + 1) * cell);
        ops.push(`${rx.toFixed(2)} ${ry.toFixed(2)} ${cell.toFixed(2)} ${cell.toFixed(2)} re f`);
      }
    }
  }
  return ops.join('\n');
}

export function buildPaymentReceiptPdf(input: ReceiptPdfInput): Uint8Array {
  const ops: string[] = [];

  // Crisp white invoice canvas
  ops.push(rectFill(0, 0, PAGE_W, PAGE_H, 255, 255, 255));

  // Top commercial accent strip (HACKUTSAV Crimson)
  ops.push(rectFill(0, 0, PAGE_W, 8, 181, 18, 42));

  // Header band
  ops.push(rectFill(MARGIN_X, 26, CONTENT_W, 84, 250, 250, 251));
  ops.push(line(MARGIN_X, 110, PAGE_W - MARGIN_X, 110, [181, 18, 42], 1.5));

  // Official Logo (exact HackUtsavLogo vector)
  ops.push(drawOfficialHackUtsavLogo(MARGIN_X + 10, 40, 48));

  // Prominent Hackathon Name in small-caps visual proportions: HACKUTSAV '27
  const brandX = MARGIN_X + 70;
  ops.push(textAt('H', brandX, 62, 20, true, [17, 24, 39]));
  ops.push(textAt('ACK', brandX + 13.5, 62, 15, true, [17, 24, 39]));
  ops.push(textAt('U', brandX + 43, 62, 20, true, [181, 18, 42]));
  ops.push(textAt("TSAV '27", brandX + 56.5, 62, 15, true, [17, 24, 39]));
  ops.push(textAt('NEXT ERA HACKATHON  |  19 FEBRUARY 2027', brandX, 80, 8.2, true, [107, 114, 128]));
  ops.push(
    textAt(
      input.eventVenue || 'Main Innovation Arena, Tech Campus Block-A',
      brandX,
      94,
      7.8,
      false,
      [107, 114, 128]
    )
  );

  // Right header: PAYMENT E-RECEIPT + Status Pill + Receipt Ref
  const rightEdge = PAGE_W - MARGIN_X - 10;
  ops.push(textRight('PAYMENT E-RECEIPT', rightEdge, 54, 15.5, true, [17, 24, 39]));
  ops.push(textRight(`Receipt Ref: ${input.receiptNumber}`, rightEdge, 71, 8.8, true, [75, 85, 99]));

  // Status badge: PAYMENT SUCCESSFUL
  const pillW = 148;
  const pillH = 22;
  const pillX = rightEdge - pillW;
  const pillY = 80;
  ops.push(rectFillStroke(pillX, pillY, pillW, pillH, [236, 253, 245], [22, 163, 74], 1));
  ops.push(textCenter('PAYMENT SUCCESSFUL', pillX + pillW / 2, pillY + 14.5, 8.5, true, [21, 128, 61]));

  // Two-column Invoice Metadata Boxes (Amazon invoice style)
  const boxTop = 128;
  const boxGap = 14;
  const boxW = (CONTENT_W - boxGap) / 2;
  const boxH = 110;

  // Left Box: Team & Registration Details
  ops.push(rectFillStroke(MARGIN_X, boxTop, boxW, boxH, [255, 255, 255], [209, 213, 219], 0.8));
  ops.push(rectFill(MARGIN_X, boxTop, boxW, 22, 243, 244, 246));
  ops.push(line(MARGIN_X, boxTop + 22, MARGIN_X + boxW, boxTop + 22, [209, 213, 219], 0.7));
  ops.push(textAt('REGISTERED TEAM DETAILS', MARGIN_X + 10, boxTop + 14.5, 8.2, true, [17, 24, 39]));

  const leftRows: Array<[string, string]> = [
    ['Team Name:', input.teamName],
    ['Team Code:', input.teamCode || '-'],
    ['Number of Members:', `${input.memberCount} Member${input.memberCount === 1 ? '' : 's'}`],
    ['Registration Status:', 'Completed & Confirmed'],
  ];
  leftRows.forEach(([k, v], idx) => {
    const ry = boxTop + 40 + idx * 17;
    ops.push(textAt(k, MARGIN_X + 10, ry, 8.2, true, [75, 85, 99]));
    ops.push(textAt(v, MARGIN_X + 112, ry, 8.4, idx === 0, [17, 24, 39]));
  });

  // Right Box: Receipt & Settlement Summary
  const rBoxX = MARGIN_X + boxW + boxGap;
  ops.push(rectFillStroke(rBoxX, boxTop, boxW, boxH, [255, 255, 255], [209, 213, 219], 0.8));
  ops.push(rectFill(rBoxX, boxTop, boxW, 22, 243, 244, 246));
  ops.push(line(rBoxX, boxTop + 22, rBoxX + boxW, boxTop + 22, [209, 213, 219], 0.7));
  ops.push(textAt('INVOICE & PAYMENT SUMMARY', rBoxX + 10, boxTop + 14.5, 8.2, true, [17, 24, 39]));

  const rightRows: Array<[string, string]> = [
    ['Receipt Number:', input.receiptNumber],
    ['Payment Status:', 'PAYMENT SUCCESSFUL'],
    ['Payment Date:', input.paymentDate],
    ['Payment Time:', input.paymentTime],
  ];
  rightRows.forEach(([k, v], idx) => {
    const ry = boxTop + 40 + idx * 17;
    ops.push(textAt(k, rBoxX + 10, ry, 8.2, true, [75, 85, 99]));
    ops.push(
      textAt(
        v,
        rBoxX + 108,
        ry,
        8.4,
        idx === 0 || idx === 1,
        idx === 1 ? [21, 128, 61] : [17, 24, 39]
      )
    );
  });

  // Section Heading: Payment Information Table
  const tableHeadingY = 264;
  ops.push(textAt('VERIFIED PAYMENT INFORMATION', MARGIN_X, tableHeadingY, 10, true, [17, 24, 39]));
  ops.push(
    textRight(
      `Payment Method: ${input.paymentMethod}`,
      PAGE_W - MARGIN_X,
      tableHeadingY,
      8.2,
      false,
      [107, 114, 128]
    )
  );

  // Commercial Invoice Table (7 Required Details)
  const tTop = 274;
  const headerH = 26;
  const rowH = 30;
  const col1W = 48; // S.No.
  const col2W = 200; // Particular / Field
  const col3W = CONTENT_W - col1W - col2W; // Verified Value

  // Table Header
  ops.push(rectFill(MARGIN_X, tTop, CONTENT_W, headerH, 24, 24, 27));
  ops.push(textCenter('S.NO.', MARGIN_X + col1W / 2, tTop + 16.5, 8.3, true, [255, 255, 255]));
  ops.push(textAt('PAYMENT DETAIL', MARGIN_X + col1W + 12, tTop + 16.5, 8.3, true, [255, 255, 255]));
  ops.push(
    textAt('VERIFIED RECORD VALUE', MARGIN_X + col1W + col2W + 12, tTop + 16.5, 8.3, true, [255, 255, 255])
  );

  const amountStr = `${input.currency} ${input.amountPaid.toFixed(2)}`;
  const tableRows: Array<[string, string, string]> = [
    ['1', 'Team Name', input.teamName],
    ['2', 'UPI / Transaction ID', input.upiTransactionId],
    ['3', 'Amount Paid', amountStr],
    ['4', 'Number of Members', `${input.memberCount}`],
    ['5', 'UTR Number', input.utrNumber],
    ['6', 'Payment Date', input.paymentDate],
    ['7', 'Payment Time', input.paymentTime],
  ];

  tableRows.forEach(([sno, label, value], idx) => {
    const ry = tTop + headerH + idx * rowH;
    const bg: [number, number, number] = idx % 2 === 0 ? [255, 255, 255] : [249, 250, 251];
    ops.push(rectFillStroke(MARGIN_X, ry, CONTENT_W, rowH, bg, [209, 213, 219], 0.6));
    ops.push(line(MARGIN_X + col1W, ry, MARGIN_X + col1W, ry + rowH, [229, 231, 235], 0.6));
    ops.push(
      line(MARGIN_X + col1W + col2W, ry, MARGIN_X + col1W + col2W, ry + rowH, [229, 231, 235], 0.6)
    );

    const textY = ry + 18.5;
    const isBoldVal = idx === 0 || idx === 2 || idx === 4;
    const fittedVal = wrapTextLines(value, col3W - 24, 9.2, isBoldVal)[0] || value;
    ops.push(textCenter(sno, MARGIN_X + col1W / 2, textY, 8.8, true, [75, 85, 99]));
    ops.push(textAt(label, MARGIN_X + col1W + 12, textY, 9, true, [55, 65, 81]));
    ops.push(
      textAt(
        fittedVal,
        MARGIN_X + col1W + col2W + 12,
        textY,
        9.2,
        isBoldVal,
        idx === 2 ? [21, 128, 61] : [17, 24, 39]
      )
    );
  });

  // Commercial Invoice Totals Summary Box (Right Aligned)
  const totalsTop = tTop + headerH + tableRows.length * rowH + 14;
  const totalsW = 268;
  const totalsX = PAGE_W - MARGIN_X - totalsW;
  const totalsH = 84;
  ops.push(rectFillStroke(totalsX, totalsTop, totalsW, totalsH, [249, 250, 251], [209, 213, 219], 0.8));

  ops.push(textAt('Team Registration Fee:', totalsX + 12, totalsTop + 20, 8.6, false, [75, 85, 99]));
  ops.push(textRight(amountStr, totalsX + totalsW - 12, totalsTop + 20, 8.8, true, [17, 24, 39]));

  ops.push(textAt('Platform / Gateway Fee:', totalsX + 12, totalsTop + 38, 8.6, false, [75, 85, 99]));
  ops.push(
    textRight(`${input.currency} 0.00`, totalsX + totalsW - 12, totalsTop + 38, 8.8, false, [75, 85, 99])
  );

  ops.push(rectFill(totalsX, totalsTop + 50, totalsW, 34, 48, 0, 9));
  ops.push(textAt('TOTAL AMOUNT PAID', totalsX + 12, totalsTop + 70, 9.2, true, [255, 255, 255]));
  ops.push(textRight(amountStr, totalsX + totalsW - 12, totalsTop + 71, 11.5, true, [255, 255, 255]));

  // Left side next to Totals: Service Description
  const descW = CONTENT_W - totalsW - 14;
  ops.push(rectFillStroke(MARGIN_X, totalsTop, descW, totalsH, [255, 255, 255], [209, 213, 219], 0.8));
  ops.push(textAt('REGISTRATION PASS DESCRIPTION', MARGIN_X + 10, totalsTop + 18, 8, true, [181, 18, 42]));
  ops.push(
    textAt(
      `HACKUTSAV '27 Official Team Pass (${input.memberCount} Members)`,
      MARGIN_X + 10,
      totalsTop + 36,
      8.5,
      true,
      [17, 24, 39]
    )
  );
  ops.push(
    textAt(
      'Includes 24-Hour Hackathon Arena Entry, Workspace Bay & Meals',
      MARGIN_X + 10,
      totalsTop + 52,
      7.6,
      false,
      [107, 114, 128]
    )
  );
  ops.push(
    textAt(
      `Verified Status: REGISTRATION COMPLETED - PAYMENT SUCCESSFUL`,
      MARGIN_X + 10,
      totalsTop + 69,
      7.4,
      true,
      [21, 128, 61]
    )
  );

  // Verification Authority & QR Section
  const authTop = totalsTop + totalsH + 22;
  const authH = 114;
  ops.push(rectFillStroke(MARGIN_X, authTop, CONTENT_W, authH, [250, 250, 251], [209, 213, 219], 0.8));

  const qrSize = 86;
  const qrX = PAGE_W - MARGIN_X - qrSize - 16;
  const qrY = authTop + 14;
  ops.push(drawQrMatrix(input.qrPayload, qrX, qrY, qrSize));

  ops.push(textAt('VERIFICATION & AUDIT RECORD', MARGIN_X + 14, authTop + 20, 8.5, true, [181, 18, 42]));
  ops.push(textAt(`Verified By: ${input.verifiedBy}`, MARGIN_X + 14, authTop + 38, 8.6, true, [17, 24, 39]));

  const noteLines = wrapTextLines(`Audit Note: ${input.note}`, CONTENT_W - qrSize - 56, 8.1, false);
  noteLines.slice(0, 2).forEach((ln, i) => {
    ops.push(textAt(ln, MARGIN_X + 14, authTop + 55 + i * 13, 8.1, false, [75, 85, 99]));
  });

  ops.push(
    textAt(
      'This is a computer-generated official Payment E-Receipt for HACKUTSAV \'27.',
      MARGIN_X + 14,
      authTop + 92,
      7.6,
      false,
      [107, 114, 128]
    )
  );

  // Closing Footer Message
  const footerTop = 768;
  ops.push(line(MARGIN_X, footerTop - 16, PAGE_W - MARGIN_X, footerTop - 16, [209, 213, 219], 0.8));
  ops.push(
    textCenter(
      "Thank you for registering with HACKUTSAV '27.",
      PAGE_W / 2,
      footerTop + 4,
      10.5,
      true,
      [17, 24, 39]
    )
  );
  ops.push(
    textCenter(
      `HACKUTSAV '27 Organizing Committee  |  Receipt Reference: ${input.receiptNumber}  |  UTR: ${input.utrNumber}`,
      PAGE_W / 2,
      footerTop + 22,
      7.6,
      false,
      [107, 114, 128]
    )
  );
  ops.push(rectFill(0, PAGE_H - 8, PAGE_W, 8, 181, 18, 42));

  // Assemble valid PDF 1.4 document with exact UTF-8 byte offsets
  const contentStream = ops.join('\n');
  const encoder = new TextEncoder();
  const streamBytes = encoder.encode(contentStream);

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W.toFixed(2)} ${PAGE_H.toFixed(2)}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n`,
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n',
    `6 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n${contentStream}\nendstream\nendobj\n`,
  ];

  const headerPrefix = encoder.encode('%PDF-1.4\n');
  const headerBinary = new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]);
  const chunks: Uint8Array[] = [headerPrefix, headerBinary];
  let offset = headerPrefix.length + headerBinary.length;
  const offsets: number[] = [0];

  for (const objStr of objects) {
    offsets.push(offset);
    const bytes = encoder.encode(objStr);
    chunks.push(bytes);
    offset += bytes.length;
  }

  const xrefOffset = offset;
  const xrefLines = [`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`];
  for (let i = 1; i < offsets.length; i += 1) {
    xrefLines.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  const trailer =
    `${xrefLines.join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  chunks.push(encoder.encode(trailer));

  const totalLength = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(totalLength);
  let cursor = 0;
  for (const chunk of chunks) {
    out.set(chunk, cursor);
    cursor += chunk.length;
  }
  return out;
}

export function buildReceiptInputFromRecord(params: {
  record: PaymentRecord;
  payment: PaymentInfo;
  team?: TeamInfo;
  eventConfig?: EventConfig;
}): ReceiptPdfInput {
  const { record, payment, team, eventConfig } = params;
  const receiptNumber =
    record.receiptNumber ||
    `RCPT-HU27-${record.id.replace(/[^A-Z0-9]/gi, '').replace(/^PAY/i, '') || '000'}`;
  const teamName = team?.name || record.teamName || 'REGISTERED TEAM';
  const memberCount = team?.members?.length ?? record.memberCount ?? 1;
  const upiId = record.upiId || payment.upiId || 'hackutsav27@okaxis';
  const upiTransactionId = `${record.id} (${upiId})`;
  const utrNumber = record.utrNumber || record.transactionRef;

  let paymentDate = record.paymentDate || '';
  let paymentTime = record.paymentTime || '';
  if (!paymentDate || !paymentTime) {
    const fallbackParts = record.date.split(',').map((s) => s.trim());
    if (!paymentDate) paymentDate = fallbackParts[0] || record.date;
    if (!paymentTime) paymentTime = fallbackParts[1] || 'IST';
  }

  return {
    receiptNumber,
    teamName,
    teamCode: team?.teamCode,
    memberCount,
    upiTransactionId,
    amountPaid: record.amount,
    currency: record.currency || payment.currency || 'INR',
    utrNumber,
    paymentDate,
    paymentTime,
    paymentMethod: record.method || 'UPI Instant Transfer',
    verifiedBy: record.verifiedBy || payment.verifiedBy || 'Finance Desk // Verified',
    note: record.note || 'Team registration fee verified.',
    eventVenue: eventConfig?.venue,
    qrPayload: JSON.stringify({
      type: 'HACKUTSAV_27_E_RECEIPT',
      receiptNumber,
      teamName,
      teamCode: team?.teamCode,
      memberCount,
      utrNumber,
      amount: `${record.currency || 'INR'} ${record.amount}`,
      paymentDate,
      paymentTime,
      status: 'PAYMENT SUCCESSFUL',
    }),
  };
}
