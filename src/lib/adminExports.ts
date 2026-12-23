import { registerPlugin } from '@capacitor/core';
import { AdminUserRecord } from '../types/ember';
import { isNativeApp } from './apiConfig';

interface NativeFilesPluginInterface {
  saveAndShareFile(options: {
    filename: string;
    mimeType: string;
    base64Data: string;
  }): Promise<{ ok: boolean; filename: string; bytes: number }>;
}

const NativeFiles = registerPlugin<NativeFilesPluginInterface>('NativeFiles');

function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function formatProviderLabel(providerId: AdminUserRecord['providerId']): string {
  switch (providerId) {
    case 'google.com':
      return 'Google';
    case 'password':
      return 'Email';
    case 'biometric':
      return 'Biometric';
    case 'anonymous':
      return 'Guest';
    default:
      return 'Account';
  }
}

export function formatShortDate(ts?: number): string {
  if (!ts || !Number.isFinite(ts)) return '—';
  try {
    return new Date(ts).toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

function fileDateStamp(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function triggerBlobDownload(blob: Blob, filename: string, mimeType?: string): void {
  if (isNativeApp()) {
    void blob.arrayBuffer().then((buf) =>
      NativeFiles.saveAndShareFile({
        filename,
        mimeType: mimeType || blob.type || 'application/octet-stream',
        base64Data: bytesToBase64(new Uint8Array(buf)),
      }).catch(() => {}),
    );
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 1500);
}

/* ============================================================================
 * 1. NATIVE PDF 1.4 GENERATOR (Multi-page Landscape Table, Exact XRef Offsets)
 * ============================================================================ */

function pdfAsciiSafe(input: string, maxLen = 48): string {
  const normalized = (input || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, '?')
    .trim();
  const sliced = normalized.length > maxLen ? `${normalized.slice(0, maxLen - 1)}...` : normalized;
  return sliced.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

export function buildUsersPdfBytes(
  users: AdminUserRecord[],
  appName = 'Loga ML Ai',
): Uint8Array {
  const pageWidth = 792;
  const pageHeight = 612;
  const marginX = 32;
  const tableWidth = pageWidth - marginX * 2; // 728 pt
  const generatedLabel = formatShortDate(Date.now());

  const cols = [
    { header: '#', width: 28 },
    { header: 'Name', width: 126 },
    { header: 'Email', width: 174 },
    { header: 'Age', width: 38 },
    { header: 'Sign-In', width: 68 },
    { header: 'Chats', width: 46 },
    { header: 'Msgs', width: 46 },
    { header: 'Joined', width: 101 },
    { header: 'Last Active', width: 101 },
  ];

  const rowsPerPage = 16;
  const totalPages = Math.max(1, Math.ceil(users.length / rowsPerPage));
  const totalChats = users.reduce((s, u) => s + (u.chatCount || 0), 0);
  const totalMsgs = users.reduce((s, u) => s + (u.messageCount || 0), 0);

  const pageStreams: string[] = [];

  for (let p = 0; p < totalPages; p++) {
    const slice = users.slice(p * rowsPerPage, (p + 1) * rowsPerPage);
    const cmds: string[] = [];

    // Blue top header band
    cmds.push('0.145 0.388 0.922 rg');
    cmds.push(`${marginX} ${pageHeight - 82} ${tableWidth} 52 re f`);

    // Title & meta inside banner (White)
    cmds.push('1 1 1 rg');
    cmds.push('BT /F2 16 Tf');
    cmds.push(`${marginX + 14} ${pageHeight - 52} Td (${pdfAsciiSafe(`${appName} - All Users Directory`, 70)}) Tj ET`);
    cmds.push('BT /F1 9.5 Tf');
    cmds.push(
      `${marginX + 14} ${pageHeight - 70} Td (${pdfAsciiSafe(
        `Generated: ${generatedLabel}   |   Total Users: ${users.length}   |   Chats: ${totalChats}   |   Messages: ${totalMsgs}`,
        115,
      )}) Tj ET`,
    );

    // Table column header bar
    const headerTop = pageHeight - 102;
    const headerHeight = 24;
    cmds.push('0.918 0.949 1.000 rg');
    cmds.push(`${marginX} ${headerTop - headerHeight} ${tableWidth} ${headerHeight} re f`);

    cmds.push('0.114 0.306 0.847 rg');
    let cx = marginX;
    for (const col of cols) {
      cmds.push('BT /F2 9.5 Tf');
      cmds.push(`${cx + 6} ${headerTop - 16} Td (${pdfAsciiSafe(col.header, 24)}) Tj ET`);
      cx += col.width;
    }

    // Header bottom divider
    cmds.push('0.145 0.388 0.922 RG 0.8 w');
    cmds.push(`${marginX} ${headerTop - headerHeight} m ${marginX + tableWidth} ${headerTop - headerHeight} l S`);

    // Table rows
    const rowHeight = 24;
    let yTop = headerTop - headerHeight;

    if (slice.length === 0) {
      cmds.push('0.35 0.42 0.55 rg BT /F1 11 Tf');
      cmds.push(`${marginX + 12} ${yTop - 26} Td (No registered users recorded yet.) Tj ET`);
    } else {
      slice.forEach((user, idx) => {
        const globalIdx = p * rowsPerPage + idx + 1;
        const rowBottom = yTop - rowHeight;
        if (idx % 2 === 1) {
          cmds.push('0.969 0.984 1.000 rg');
          cmds.push(`${marginX} ${rowBottom} ${tableWidth} ${rowHeight} re f`);
        }

        const cells = [
          String(globalIdx),
          pdfAsciiSafe(user.fullName || 'User', 22),
          pdfAsciiSafe(user.email || '—', 30),
          user.age ? String(user.age) : '—',
          pdfAsciiSafe(formatProviderLabel(user.providerId), 12),
          String(user.chatCount || 0),
          String(user.messageCount || 0),
          pdfAsciiSafe(formatShortDate(user.createdAt), 18),
          pdfAsciiSafe(formatShortDate(user.lastActiveAt || user.lastLoginAt), 18),
        ];

        cmds.push('0.043 0.090 0.212 rg');
        let cellX = marginX;
        cells.forEach((text, cIdx) => {
          const font = cIdx === 1 ? '/F2' : '/F1';
          cmds.push(`BT ${font} 8.8 Tf`);
          cmds.push(`${cellX + 6} ${rowBottom + 8} Td (${text}) Tj ET`);
          cellX += cols[cIdx].width;
        });

        cmds.push('0.859 0.918 0.996 RG 0.5 w');
        cmds.push(`${marginX} ${rowBottom} m ${marginX + tableWidth} ${rowBottom} l S`);
        yTop = rowBottom;
      });
    }

    // Outer table border
    cmds.push('0.749 0.859 0.996 RG 0.8 w');
    const finalBottom = slice.length > 0 ? yTop : headerTop - headerHeight - 40;
    cmds.push(`${marginX} ${finalBottom} ${tableWidth} ${headerTop - finalBottom} re S`);

    // Footer
    cmds.push('0.40 0.48 0.62 rg BT /F1 8.5 Tf');
    cmds.push(`${marginX} 24 Td (${pdfAsciiSafe(`${appName} Admin Directory Export`, 60)}) Tj ET`);
    cmds.push('BT /F1 8.5 Tf');
    cmds.push(`${pageWidth - marginX - 64} 24 Td (Page ${p + 1} of ${totalPages}) Tj ET`);

    pageStreams.push(cmds.join('\n'));
  }

  // Assemble PDF objects:
  // 1 = Catalog, 2 = Pages, 3 = Font Helvetica, 4 = Font Helvetica-Bold,
  // 5.. = pairs of (Page obj, Content stream obj)
  const objects: string[] = [];
  const pageObjNums: number[] = [];
  let nextObjNum = 5;

  const pagePairs = pageStreams.map((stream) => {
    const pageNum = nextObjNum++;
    const contentNum = nextObjNum++;
    pageObjNums.push(pageNum);
    return { pageNum, contentNum, stream };
  });

  objects[1] = `1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`;
  objects[2] = `2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageObjNums.length} >>\nendobj\n`;
  objects[3] = `3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n`;
  objects[4] = `4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n`;

  const encoder = new TextEncoder();
  for (const pair of pagePairs) {
    const streamBytes = encoder.encode(pair.stream).length;
    objects[pair.pageNum] = `${pair.pageNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${pair.contentNum} 0 R >>\nendobj\n`;
    objects[pair.contentNum] = `${pair.contentNum} 0 obj\n<< /Length ${streamBytes} >>\nstream\n${pair.stream}\nendstream\nendobj\n`;
  }

  const header = '%PDF-1.4\n%\xFF\xFF\xFF\xFF\n';
  const parts: Uint8Array[] = [encoder.encode(header)];
  let offset = parts[0].length;
  const xrefOffsets: number[] = [0];

  for (let i = 1; i < objects.length; i++) {
    xrefOffsets[i] = offset;
    const chunk = encoder.encode(objects[i]);
    parts.push(chunk);
    offset += chunk.length;
  }

  const xrefStart = offset;
  const xrefLines = [`xref\n0 ${objects.length}\n0000000000 65535 f \n`];
  for (let i = 1; i < objects.length; i++) {
    xrefLines.push(`${String(xrefOffsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  xrefLines.push(`trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);
  parts.push(encoder.encode(xrefLines.join('')));

  const totalBytes = parts.reduce((acc, p) => acc + p.length, 0);
  const out = new Uint8Array(totalBytes);
  let pos = 0;
  for (const p of parts) {
    out.set(p, pos);
    pos += p.length;
  }
  return out;
}

export function exportUsersToPdf(users: AdminUserRecord[], appName = 'Loga ML Ai'): void {
  const bytes = buildUsersPdfBytes(users, appName);
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const blob = new Blob([buffer], { type: 'application/pdf' });
  triggerBlobDownload(blob, `loga-ml-ai-users-${fileDateStamp()}.pdf`);
}

/* ============================================================================
 * 2. REAL OPENXML EXCEL (.xlsx) WORKBOOK BUILDER (Zero-dependency PKZIP)
 * ============================================================================ */

function escapeXml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function excelColLetter(index: number): string {
  let n = index;
  let res = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    res = String.fromCharCode(65 + rem) + res;
    n = Math.floor((n - 1) / 26);
  }
  return res;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZipStore(files: Array<{ name: string; data: Uint8Array }>): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const crc = crc32(file.data);
    const size = file.data.length;

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, 0, true); // method STORE
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, file.data);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + size;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalLen = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalLen);
  let cursor = 0;
  for (const part of localParts) {
    out.set(part, cursor);
    cursor += part.length;
  }
  for (const part of centralParts) {
    out.set(part, cursor);
    cursor += part.length;
  }
  out.set(eocd, cursor);
  return out;
}

export function buildUsersXlsxBytes(
  users: AdminUserRecord[],
  appName = 'Loga ML Ai',
): Uint8Array {
  const encoder = new TextEncoder();

  const stringCell = (ref: string, value: string, styleIdx = 0) =>
    `<c r="${ref}" t="inlineStr" s="${styleIdx}"><is><t>${escapeXml(value)}</t></is></c>`;
  const numCell = (ref: string, value: number, styleIdx = 0) =>
    `<c r="${ref}" s="${styleIdx}"><v>${Number.isFinite(value) ? value : 0}</v></c>`;

  const sheetRows: string[] = [];

  // Row 1: Title banner
  sheetRows.push(
    `<row r="1" ht="26" customHeight="1">${stringCell('A1', `${appName} — Registered Users Directory`, 1)}</row>`,
  );
  // Row 2: Subtitle / timestamp
  sheetRows.push(
    `<row r="2" ht="18" customHeight="1">${stringCell(
      'A2',
      `Exported: ${formatShortDate(Date.now())} | Total Users: ${users.length}`,
      0,
    )}</row>`,
  );

  // Row 3: Column Headers (Blue fill + White bold)
  const headers = [
    '#',
    'Full Name',
    'Call Me',
    'Email',
    'Age',
    'Work Type',
    'Sign-In Method',
    'Chats',
    'Messages',
    'Joined',
    'Last Active',
    'User ID',
  ];
  const headerCells = headers
    .map((h, i) => stringCell(`${excelColLetter(i + 1)}3`, h, 2))
    .join('');
  sheetRows.push(`<row r="3" ht="22" customHeight="1">${headerCells}</row>`);

  // Rows 4+: User records
  users.forEach((u, idx) => {
    const r = idx + 4;
    const st = idx % 2 === 1 ? 3 : 0;
    const cells = [
      numCell(`A${r}`, idx + 1, st),
      stringCell(`B${r}`, u.fullName || 'User', st),
      stringCell(`C${r}`, u.callMe || '', st),
      stringCell(`D${r}`, u.email || '—', st),
      u.age ? numCell(`E${r}`, u.age, st) : stringCell(`E${r}`, '—', st),
      stringCell(`F${r}`, u.workType || '', st),
      stringCell(`G${r}`, formatProviderLabel(u.providerId), st),
      numCell(`H${r}`, u.chatCount || 0, st),
      numCell(`I${r}`, u.messageCount || 0, st),
      stringCell(`J${r}`, formatShortDate(u.createdAt), st),
      stringCell(`K${r}`, formatShortDate(u.lastActiveAt || u.lastLoginAt), st),
      stringCell(`L${r}`, u.uid, st),
    ].join('');
    sheetRows.push(`<row r="${r}">${cells}</row>`);
  });

  // Totals summary row
  const lastDataRow = Math.max(4, users.length + 3);
  const sumRow = users.length + 4;
  if (users.length > 0) {
    sheetRows.push(
      `<row r="${sumRow}">` +
        stringCell(`A${sumRow}`, 'Total', 4) +
        numCell(`B${sumRow}`, users.length, 4) +
        `<c r="H${sumRow}" s="4"><f>SUM(H4:H${lastDataRow})</f></c>` +
        `<c r="I${sumRow}" s="4"><f>SUM(I4:I${lastDataRow})</f></c>` +
        `</row>`,
    );
  }

  const colWidths = [6, 22, 16, 28, 8, 18, 15, 10, 11, 22, 22, 28];
  const colsXml = `<cols>${colWidths
    .map((w, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`)
    .join('')}</cols>`;

  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews>
    <sheetView workbookViewId="0">
      <pane ySplit="3" topLeftCell="A4" activePane="bottomLeft" state="frozen"/>
    </sheetView>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="19"/>
  ${colsXml}
  <sheetData>${sheetRows.join('')}</sheetData>
  <mergeCells count="2">
    <mergeCell ref="A1:L1"/>
    <mergeCell ref="A2:L2"/>
  </mergeCells>
  <autoFilter ref="A3:L${lastDataRow}"/>
</worksheet>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="4">
    <font><sz val="11"/><name val="Calibri"/><color rgb="FF0B1736"/></font>
    <font><b/><sz val="14"/><name val="Calibri"/><color rgb="FF1D4ED8"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/><color rgb="FFFFFFFF"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/><color rgb="FF0B1736"/></font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF2563EB"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF1F6FF"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFDBEAFE"/></left>
      <right style="thin"><color rgb="FFDBEAFE"/></right>
      <top style="thin"><color rgb="FFDBEAFE"/></top>
      <bottom style="thin"><color rgb="FFDBEAFE"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="5">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="2" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1"/>
    <xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1"/>
    <xf numFmtId="0" fontId="3" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1"/>
  </cellXfs>
</styleSheet>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="All Users" sheetId="1" r:id="rId1"/></sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  return buildZipStore([
    { name: '[Content_Types].xml', data: encoder.encode(contentTypesXml) },
    { name: '_rels/.rels', data: encoder.encode(rootRelsXml) },
    { name: 'xl/workbook.xml', data: encoder.encode(workbookXml) },
    { name: 'xl/_rels/workbook.xml.rels', data: encoder.encode(workbookRelsXml) },
    { name: 'xl/styles.xml', data: encoder.encode(stylesXml) },
    { name: 'xl/worksheets/sheet1.xml', data: encoder.encode(sheetXml) },
  ]);
}

export function exportUsersToExcel(users: AdminUserRecord[], appName = 'Loga ML Ai'): void {
  const bytes = buildUsersXlsxBytes(users, appName);
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerBlobDownload(blob, `loga-ml-ai-users-${fileDateStamp()}.xlsx`);
}

/* ============================================================================
 * 3. WORD DOCUMENT (.doc) REPORT BUILDER (White & Blue Print Layout)
 * ============================================================================ */

function escapeHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildUsersWordHtml(
  users: AdminUserRecord[],
  appName = 'Loga ML Ai',
): string {
  const totalChats = users.reduce((s, u) => s + (u.chatCount || 0), 0);
  const totalMsgs = users.reduce((s, u) => s + (u.messageCount || 0), 0);
  const verifiedUsers = users.filter((u) => u.providerId !== 'anonymous').length;
  const guestUsers = users.length - verifiedUsers;

  const rowsHtml =
    users.length === 0
      ? `<tr><td colspan="9" style="padding:14px;text-align:center;color:#475569;">No registered users recorded yet.</td></tr>`
      : users
          .map(
            (u, idx) => `
      <tr style="background:${idx % 2 === 1 ? '#F4F8FF' : '#FFFFFF'};">
        <td style="padding:7px 8px;border:1px solid #DBEAFE;text-align:center;">${idx + 1}</td>
        <td style="padding:7px 8px;border:1px solid #DBEAFE;font-weight:600;color:#0B1736;">${escapeHtml(u.fullName || 'User')}${u.workType ? `<br/><span style="font-weight:400;font-size:10px;color:#475569;">${escapeHtml(u.workType)}</span>` : ''}</td>
        <td style="padding:7px 8px;border:1px solid #DBEAFE;">${escapeHtml(u.email || '—')}</td>
        <td style="padding:7px 8px;border:1px solid #DBEAFE;text-align:center;">${u.age ?? '—'}</td>
        <td style="padding:7px 8px;border:1px solid #DBEAFE;text-align:center;color:#1D4ED8;font-weight:600;">${escapeHtml(formatProviderLabel(u.providerId))}</td>
        <td style="padding:7px 8px;border:1px solid #DBEAFE;text-align:center;">${u.chatCount || 0}</td>
        <td style="padding:7px 8px;border:1px solid #DBEAFE;text-align:center;">${u.messageCount || 0}</td>
        <td style="padding:7px 8px;border:1px solid #DBEAFE;">${escapeHtml(formatShortDate(u.createdAt))}</td>
        <td style="padding:7px 8px;border:1px solid #DBEAFE;">${escapeHtml(formatShortDate(u.lastActiveAt || u.lastLoginAt))}</td>
      </tr>`,
          )
          .join('');

  return `<html xmlns:o="urn:schemas-microsoft-com:office:office"
xmlns:w="urn:schemas-microsoft-com:office:word"
xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(appName)} - All Users Directory</title>
<!--[if gte mso 9]><xml>
<w:WordDocument>
  <w:View>Print</w:View>
  <w:Zoom>100</w:Zoom>
  <w:DoNotOptimizeForBrowser/>
</w:WordDocument>
</xml><![endif]-->
<style>
  @page { size: A4 landscape; margin: 14mm; }
  body { font-family: Calibri, "Segoe UI", Arial, sans-serif; color: #0B1736; background: #FFFFFF; }
  table { border-collapse: collapse; width: 100%; font-size: 11px; }
</style>
</head>
<body>
  <div style="background:#2563EB;color:#FFFFFF;padding:16px 20px;border-radius:8px;margin-bottom:14px;">
    <div style="font-size:20px;font-weight:700;">${escapeHtml(appName)} — All Users Directory</div>
    <div style="font-size:12px;opacity:0.92;margin-top:4px;">Generated on ${escapeHtml(formatShortDate(Date.now()))}</div>
  </div>

  <table style="margin-bottom:14px;">
    <tr>
      <td style="width:25%;padding:10px;border:1px solid #DBEAFE;background:#F8FAFF;">
        <div style="font-size:10px;color:#475569;text-transform:uppercase;">Total Users</div>
        <div style="font-size:18px;font-weight:700;color:#1D4ED8;">${users.length}</div>
      </td>
      <td style="width:25%;padding:10px;border:1px solid #DBEAFE;background:#F8FAFF;">
        <div style="font-size:10px;color:#475569;text-transform:uppercase;">Signed-In Accounts</div>
        <div style="font-size:18px;font-weight:700;color:#1D4ED8;">${verifiedUsers}</div>
      </td>
      <td style="width:25%;padding:10px;border:1px solid #DBEAFE;background:#F8FAFF;">
        <div style="font-size:10px;color:#475569;text-transform:uppercase;">Guest Sessions</div>
        <div style="font-size:18px;font-weight:700;color:#1D4ED8;">${guestUsers}</div>
      </td>
      <td style="width:25%;padding:10px;border:1px solid #DBEAFE;background:#F8FAFF;">
        <div style="font-size:10px;color:#475569;text-transform:uppercase;">Chats / Messages</div>
        <div style="font-size:18px;font-weight:700;color:#1D4ED8;">${totalChats} / ${totalMsgs}</div>
      </td>
    </tr>
  </table>

  <table>
    <thead>
      <tr style="background:#EFF6FF;color:#1D4ED8;font-weight:700;text-align:left;">
        <th style="padding:8px;border:1px solid #BFDBFE;text-align:center;">#</th>
        <th style="padding:8px;border:1px solid #BFDBFE;">Full Name</th>
        <th style="padding:8px;border:1px solid #BFDBFE;">Email</th>
        <th style="padding:8px;border:1px solid #BFDBFE;text-align:center;">Age</th>
        <th style="padding:8px;border:1px solid #BFDBFE;text-align:center;">Sign-In</th>
        <th style="padding:8px;border:1px solid #BFDBFE;text-align:center;">Chats</th>
        <th style="padding:8px;border:1px solid #BFDBFE;text-align:center;">Messages</th>
        <th style="padding:8px;border:1px solid #BFDBFE;">Joined</th>
        <th style="padding:8px;border:1px solid #BFDBFE;">Last Active</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>
</body>
</html>`;
}

export function exportUsersToWord(users: AdminUserRecord[], appName = 'Loga ML Ai'): void {
  const html = buildUsersWordHtml(users, appName);
  const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' });
  triggerBlobDownload(blob, `loga-ml-ai-users-${fileDateStamp()}.doc`);
}
