// Reads the fields the verifier needs from the text lines of a born-digital PDF.
// No OCR: a scanned or photographed form has no text layer and comes back unreadable.

export type FormType = 'W-2' | '1098' | '1099-B' | '1099-DA';

export type DaRow = {
  asset: string;
  units: number;
  acquired: string; // MM/DD/YYYY, box 1d
  sold: string;
  proceeds: number; // box 1f
  basis: number | null; // box 1g, blank allowed for noncovered assets
  noncovered: boolean; // box 9
};

export type ParsedForm = {
  formType: FormType | null;
  taxYear: number | null;
  corrected: boolean;
  correctedUnclear: boolean; // "corrected" appears, but not as the mark
  payer: string | null;
  recipient: string | null;
  idLast4: string | null;
  boxes: Record<string, number>;
  daRows: DaRow[];
  lineCount: number;
};

const money = (s: string) => Number(s.replace(/[$,]/g, ''));

export function parseForm(lines: string[]): ParsedForm {
  const out: ParsedForm = {
    formType: null,
    taxYear: null,
    corrected: false,
    correctedUnclear: false,
    payer: null,
    recipient: null,
    idLast4: null,
    boxes: {},
    daRows: [],
    lineCount: lines.length,
  };

  for (const raw of lines) {
    const line = raw.replace(/\s+/g, ' ').trim();
    if (!out.formType) {
      if (/\bForm 1099-DA\b/.test(line)) out.formType = '1099-DA';
      else if (/\bForm 1099-B\b/.test(line)) out.formType = '1099-B';
      else if (/\bForm 1098\b/.test(line)) out.formType = '1098';
      else if (/\bForm W-2\b/.test(line)) out.formType = 'W-2';
    }
    let m: RegExpMatchArray | null;
    if (out.taxYear === null && (m = line.match(/^Tax year (\d{4})\b/))) out.taxYear = Number(m[1]);
    // The mark is a text run of its own that says exactly CORRECTED (the template prints it in a box).
    // The word anywhere else ("This is NOT CORRECTED") is not the mark, and makes the file ambiguous.
    if (/corrected/i.test(raw)) {
      if (raw.split(/\s{2,}/).some((seg) => seg.trim() === 'CORRECTED')) out.corrected = true;
      else out.correctedUnclear = true;
    }

    if (!out.payer && (m = line.match(/^(Employer|Lender|Payer|Broker):\s*(.+)$/))) out.payer = m[2].trim();
    if (!out.recipient && (m = line.match(/^(Employee|Borrower|Borrowers|Recipient):\s*(.+)$/)))
      out.recipient = m[2].trim();
    if (!out.idLast4 && (m = line.match(/ending:?\s*(\d{4})\b/i))) out.idLast4 = m[1];
    if ((m = line.match(/^Box (\w+)\b.*?\s(-?\$?[\d,]+\.\d{2})$/))) out.boxes[m[1].toLowerCase()] = money(m[2]);
    if (
      (m = line.match(
        /^([A-Z]{2,6}) ([\d.]+) (\d{2}\/\d{2}\/\d{4}) (\d{2}\/\d{2}\/\d{4}) \$([\d,]+\.\d{2})(?: \$([\d,]+\.\d{2}))?(?: (X))?$/,
      ))
    ) {
      out.daRows.push({
        asset: m[1],
        units: Number(m[2]),
        acquired: m[3],
        sold: m[4],
        proceeds: money(m[5]),
        basis: m[6] ? money(m[6]) : null,
        noncovered: m[7] === 'X',
      });
    }
  }
  return out;
}
