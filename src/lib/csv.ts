/** CSV reading and writing. Pure functions, shared by the import, the exports and the tests. */

const HEADER_ALIASES: Record<string, string> = {
  nom: "customerName",
  client: "customerName",
  name: "customerName",
  "nom client": "customerName",
  "nom du client": "customerName",
  "nom complet": "customerName",
  destinataire: "customerName",
  telephone: "customerPhone",
  tel: "customerPhone",
  phone: "customerPhone",
  mobile: "customerPhone",
  gsm: "customerPhone",
  ville: "city",
  city: "city",
  adresse: "address",
  address: "address",
  produit: "productName",
  product: "productName",
  article: "productName",
  sku: "sku",
  reference: "sku",
  "reference produit": "sku",
  quantite: "quantity",
  qte: "quantity",
  qty: "quantity",
  quantity: "quantity",
  prix: "unitPrice",
  price: "unitPrice",
  "prix unitaire": "unitPrice",
  livraison: "shippingFee",
  shipping: "shippingFee",
  "frais livraison": "shippingFee",
  "frais de livraison": "shippingFee",
  note: "notes",
  notes: "notes",
  remarque: "notes",
  commentaire: "notes",
};

export const REQUIRED_COLUMNS = ["customerName", "customerPhone", "city", "productName"];

function headerKey(cell: string): string | undefined {
  const plain = cell
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[_.]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return HEADER_ALIASES[plain];
}

/** Split a document into records. Quoted cells may contain separators, quotes and line breaks. */
function tokenize(text: string, separators: string): string[][] {
  const records: string[][] = [];
  let record: string[] = [];
  let cell = "";
  let inQuotes = false;

  const endCell = () => {
    record.push(cell.trim());
    cell = "";
  };
  const endRecord = () => {
    endCell();
    if (record.some((c) => c.length > 0)) records.push(record);
    record = [];
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') {
        cell += '"';
        i++;
      } else inQuotes = false;
    } else if (ch === '"' && cell.trim() === "") {
      inQuotes = true;
      cell = "";
    } else if (separators.includes(ch)) endCell();
    else if (ch === "\n") endRecord();
    else if (ch !== "\r") cell += ch;
  }
  if (cell.length > 0 || record.length > 0) endRecord();
  return records;
}

/** Split one line, accepting both separators. */
export function splitCsvLine(line: string): string[] {
  return tokenize(line, ",;")[0] ?? [""];
}

/**
 * French spreadsheets export with ";" and write prices as "149,50": the separator has to be known
 * before splitting, otherwise every decimal shifts the columns after it.
 */
function detectSeparator(text: string): string {
  const header = text.split(/\r?\n/).find((l) => l.trim().length > 0) ?? "";
  const unquoted = header.replace(/"[^"]*"/g, "");
  let best = ",";
  let bestCount = 0;
  for (const sep of [",", ";", "\t"]) {
    const count = unquoted.split(sep).length - 1;
    if (count > bestCount) {
      best = sep;
      bestCount = count;
    }
  }
  return best;
}

export type ParsedCsv = {
  header: string[];
  mapping: Record<string, number>;
  rows: { line: number; cells: Record<string, string> }[];
  missing: string[];
  /** True when the file held more rows than `maxRows`. */
  truncated: boolean;
};

export const MAX_IMPORT_ROWS = 500;

/** Pure CSV parsing. Validation against the order schema happens in the server action. */
export function parseCsv(input: string, maxRows = MAX_IMPORT_ROWS): ParsedCsv {
  const text = input.replace(/^\uFEFF/, "");
  const records = tokenize(text, detectSeparator(text));
  if (records.length === 0) return { header: [], mapping: {}, rows: [], missing: [...REQUIRED_COLUMNS], truncated: false };

  const header = records[0];
  const mapping: Record<string, number> = {};
  header.forEach((h, i) => {
    const key = headerKey(h);
    if (key && mapping[key] === undefined) mapping[key] = i;
  });

  const data = records.slice(1);
  const rows = data.slice(0, maxRows).map((cells, idx) => ({
    line: idx + 2,
    cells: Object.fromEntries(Object.entries(mapping).map(([key, index]) => [key, cells[index] ?? ""])),
  }));

  return {
    header,
    mapping,
    rows,
    missing: REQUIRED_COLUMNS.filter((k) => mapping[k] === undefined),
    truncated: data.length > maxRows,
  };
}

/** One output cell. Text that a spreadsheet would run as a formula is neutralised; numbers are not. */
export function csvCell(value: string | number | null | undefined): string {
  const s = value === null || value === undefined ? "" : String(value);
  const isNumber = /^-?\d+(\.\d+)?$/.test(s);
  const safe = !isNumber && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

/** A whole document, with the BOM Excel needs to read accents. */
export function toCsv(rows: (string | number | null | undefined)[][]): string {
  return `\uFEFF${rows.map((r) => r.map(csvCell).join(",")).join("\r\n")}`;
}
