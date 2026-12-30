// Read a broker statement (.csv or .xlsx) inside the browser. Nothing is uploaded.
export function parseCsv(text) {
  const rows = [[]]; let cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { rows.at(-1).push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell.replace(/\r$/, '')); cell = ''; rows.push([]); }
    else cell += c;
  }
  rows.at(-1).push(cell);
  return rows;
}

// Minimal .xlsx reader: unzip, then read shared strings and every worksheet.
export async function parseXlsx(buf) {
  const v = new DataView(buf), bytes = new Uint8Array(buf), dec = new TextDecoder();
  let end = buf.byteLength - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('This is not a readable .xlsx file.');
  let p = v.getUint32(end + 16, true);
  const files = {};
  for (let i = 0; i < v.getUint16(end + 10, true); i++) {
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nlen = v.getUint16(p + 28, true), local = v.getUint32(p + 42, true);
    const name = dec.decode(bytes.subarray(p + 46, p + 46 + nlen));
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    files[name] = { method, data: bytes.subarray(start, start + size) };
    p += 46 + nlen + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  const xml = async name => {
    const f = files[name];
    if (!f) return null;
    const text = f.method === 0 ? dec.decode(f.data) : await new Response(new Blob([f.data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    return new DOMParser().parseFromString(text, 'application/xml');
  };
  const tags = (node, name) => [...node.getElementsByTagNameNS('*', name)];
  const shared = await xml('xl/sharedStrings.xml');
  const strings = shared ? tags(shared, 'si').map(si => tags(si, 't').map(t => t.textContent).join('')) : [];
  const sheets = [];
  for (const name of Object.keys(files).filter(n => /^xl\/worksheets\/[^/]+\.xml$/.test(n)).sort()) {
    sheets.push(tags(await xml(name), 'row').map(row => {
      const out = [];
      for (const c of tags(row, 'c')) {
        const col = [...(c.getAttribute('r') || '').replace(/\d/g, '')].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1;
        const t = c.getAttribute('t'), val = tags(c, 'v')[0]?.textContent;
        out[col < 0 ? out.length : col] = t === 's' ? strings[val] : t === 'inlineStr' ? tags(c, 't').map(x => x.textContent).join('') : val ?? '';
      }
      return Array.from(out, x => x ?? '');
    }));
  }
  return sheets;
}

// Find the header row and pull out name / ISIN / quantity / average price.
export function findHoldings(sheets) {
  for (const rows of sheets) {
    for (let r = 0; r < rows.length; r++) {
      const head = rows[r].map(c => String(c ?? '').toLowerCase());
      const col = re => head.findIndex(c => re.test(c));
      const name = col(/symbol|scrip|stock name|company|instrument|security|name/), isin = col(/isin/);
      const qty = col(/^(total |net |holding )?(qty|quantity)|quantity|\bqty\b/), avg = col(/avg|average|buy price|cost price|purchase price/);
      if ((name < 0 && isin < 0) || qty < 0 || avg < 0) continue;
      const num = v => Number(String(v).replace(/[₹,\s]/g, ''));
      return rows.slice(r + 1).map(row => ({ name: String(row[name] ?? '').trim(), isin: String(row[isin] ?? '').trim(), qty: num(row[qty]), avg: num(row[avg]) }))
        .filter(x => (x.name || x.isin) && x.qty > 0 && x.avg > 0);
    }
  }
  return [];
}
