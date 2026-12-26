const { crc32, deflateRawSync } = require('zlib');

// Makes a real Excel file (.xlsx) without a package: a zip of a few XML files.
// sheets: [{ name, widths, rows }]. A cell is a text, a number (shown as money), { v, count: true } for a plain number, or { day: '2026-12-31' } for a date.
// The first row of every sheet, and a row marked with bold: true, is bold.
const esc = (s) => String(s).replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACK = 'http://schemas.openxmlformats.org/package/2006';

// Styles by number: 0 text, 1 bold text, 2 money, 3 bold money, 4 date.
const STYLES = `${XML}<styleSheet xmlns="${MAIN}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="4" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/><xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>`;

function sheetXml({ widths = [], rows }) {
  const cell = (c, bold) => {
    if (c === undefined || c === null || c === '') return '<c/>';
    if (c.day) return `<c s="4"><v>${Date.parse(c.day) / 86400000 + 25569}</v></c>`; // Excel counts days from 1900
    const v = typeof c === 'object' ? c.v : c;
    if (typeof v === 'number') return `<c s="${(typeof c === 'object' ? 0 : 2) + bold}"><v>${Math.round(v * 100) / 100}</v></c>`;
    return `<c t="inlineStr" s="${bold}"><is><t xml:space="preserve">${esc(v)}</t></is></c>`; // always text, so it never runs as a formula
  };
  const cols = widths.length ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : '';
  return `${XML}<worksheet xmlns="${MAIN}">${cols}<sheetData>${rows.map((r, i) => `<row>${r.map((c) => cell(c, i === 0 || r.bold ? 1 : 0)).join('')}</row>`).join('')}</sheetData></worksheet>`;
}

function zip(files) {
  const parts = [];
  const index = [];
  let at = 0;
  for (const [name, text] of files) {
    const plain = Buffer.from(text);
    const data = deflateRawSync(plain);
    const file = Buffer.from(name);
    const info = Buffer.alloc(26); // what both headers of a file share
    info.writeUInt16LE(20, 0);
    info.writeUInt16LE(0x0800, 2); // names are UTF-8
    info.writeUInt16LE(8, 4); // deflate
    info.writeUInt16LE(0x21, 8); // 1 January 1980
    info.writeUInt32LE(crc32(plain), 10);
    info.writeUInt32LE(data.length, 14);
    info.writeUInt32LE(plain.length, 18);
    info.writeUInt16LE(file.length, 22);
    const where = Buffer.alloc(14);
    where.writeUInt32LE(at, 10);
    index.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), info, where, file);
    parts.push(Buffer.from('PK\x03\x04', 'latin1'), info, file, data);
    at += 30 + file.length + data.length;
  }
  const list = Buffer.concat(index);
  const end = Buffer.alloc(22);
  end.write('PK\x05\x06', 'latin1');
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(list.length, 12);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, list, end]);
}

function makeXlsx(sheets) {
  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  return zip([
    ['[Content_Types].xml', `${XML}<Types xmlns="${PACK}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${type}.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${XML}<Relationships xmlns="${PACK}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${XML}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${XML}<Relationships xmlns="${PACK}/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', STYLES],
    ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s)]),
  ]);
}

module.exports = { makeXlsx };
