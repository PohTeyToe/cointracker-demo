import { useEffect, useRef, useState } from 'react';
import { verify, type Verdict } from '../verifier/verify';
import { contextFor, DOCS, expectationFor, type DocId } from '../verifier/household';
import type { ParsedForm } from '../verifier/parse';
import { CheckList, smooth } from './ui';

// pdf.js is large, so it loads the first time a file is checked.
const pdf = () => import('./pdfBrowser');
const readPdfUrl = async (url: string) => (await pdf()).readPdfUrl(url);
const readPdf = async (b: ArrayBuffer) => (await pdf()).readPdf(b);

const SAMPLES: { label: string; file: string; doc: DocId; prior?: string; expect: string }[] = [
  { label: "Last year's 1098", file: '1098-2025.pdf', doc: '1098', expect: 'should fail on tax year' },
  { label: "Someone else's W-2", file: 'w2-2026-other-person.pdf', doc: 'w2', expect: 'should fail on the name' },
  { label: 'A 1099 that changed with no CORRECTED mark', file: '1099-2026-changed-no-mark.pdf', doc: '1099b', prior: '1099-2026.pdf', expect: 'should fail against the Vault copy' },
  { label: "This year's 1098", file: '1098-2026.pdf', doc: '1098', expect: 'should pass' },
];

type Result = { name: string; doc: DocId; lines: string[]; verdict: Verdict; ms: number } | { name: string; error: string };

let approved1099: Promise<ParsedForm> | null = null;
const vaultCopy = () => (approved1099 ??= readPdfUrl('/files/1099-2026.pdf').then((r) => r.form));

// `trigger` goes up each time the first screen's "Check a sample PDF" is pressed: run the first sample.
export function BreakIt({ trigger = 0 }: { trigger?: number }) {
  const [res, setRes] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [doc, setDoc] = useState<DocId>('1098');
  const [over, setOver] = useState(false);

  const lastOwn = useRef<File | null>(null);

  // `pick` chooses which checklist row to check the file against once its text is read.
  // A 1099-B is checked against the copy already in the Vault.
  const seq = useRef(0);
  const run = async (name: string, pick: (f: ParsedForm) => DocId, load: () => Promise<{ lines: string[]; form: ParsedForm }>) => {
    // The latest check wins: an older one finishing late neither shows its result nor unlocks the controls.
    const mine = ++seq.current;
    setBusy(true);
    const t0 = performance.now();
    try {
      const { lines, form } = await load();
      if (mine !== seq.current) return;
      const d = pick(form);
      const prior = d === '1099b' ? await vaultCopy() : null;
      const verdict = verify(form, expectationFor(d), { ...contextFor(d, prior), priorLabel: 'the Feb 16 1099-B the recorded run fetched' });
      if (mine === seq.current) setRes({ name, doc: d, lines, verdict, ms: performance.now() - t0 });
    } catch (e) {
      if (mine === seq.current) setRes({ name, error: `Could not check this file: ${(e as Error).message}` });
    } finally {
      if (mine === seq.current) setBusy(false);
    }
  };

  const sample = (x: (typeof SAMPLES)[number]) => {
    lastOwn.current = null;
    return run(x.label, () => x.doc, () => readPdfUrl(`/files/${x.file}`));
  };
  // Your own file: if it reads as one of the four form types, it is checked against that row,
  // and the menu follows. Otherwise it is checked against the row picked in the menu.
  const own = (f: File, against: DocId = doc, auto = true) => {
    lastOwn.current = f;
    return run(
      f.name,
      (form) => {
        const match = auto ? DOCS.find((x) => x.formType === form.formType)?.docId : undefined;
        if (match) setDoc(match);
        return match ?? against;
      },
      async () => readPdf(await f.arrayBuffer()),
    );
  };
  const runRef = useRef(sample);
  runRef.current = sample;
  const outRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (trigger === 0) return;
    runRef.current(SAMPLES[0]);
    outRef.current?.scrollIntoView({ behavior: smooth(), block: 'start' });
  }, [trigger]);

  return (
    <div className="breakit">
      <div className="breakit-controls">
        <div className="samples">
          {SAMPLES.map((x) => (
            <button key={x.file} className="btn" disabled={busy} onClick={() => sample(x)}>
              {x.label}
              <small>{x.expect}</small>
            </button>
          ))}
        </div>
        <div className="own">
          <label>
            Check it against
            <select value={doc} disabled={busy} onChange={(e) => {
                const d = e.target.value as DocId;
                setDoc(d);
                if (lastOwn.current && !busy) own(lastOwn.current, d, false);
              }}>
              {DOCS.map((d) => (
                <option key={d.docId} value={d.docId}>{d.row}</option>
              ))}
            </select>
          </label>
          <label
            className={`drop ${over ? 'is-over' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setOver(true); }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              const f = e.dataTransfer.files?.[0];
              if (f && !busy) own(f);
            }}
          >
            <b>Drop your own PDF here</b>
            <span>or tap to choose one</span>
            <input
              type="file"
              accept="application/pdf,.pdf"
              disabled={busy}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) own(f);
                e.target.value = '';
              }}
            />
          </label>
          <p className="fine">
            The file is read in this tab with pdf.js and never uploaded. Its form type picks the row; the menu is used when it can't tell, and changing it re-checks your file. Text PDFs only: a scan or photo has no text to read, so it gets
            rejected. Download the samples to edit them: {SAMPLES.map((x, i) => (
              <span key={x.file}>{i ? ', ' : ''}<a href={`/files/${x.file}`} download>{x.file}</a></span>
            ))}.
          </p>
        </div>
      </div>

      <div className="breakit-out" ref={outRef} aria-live="polite">
        {busy && <p className="muted">Reading the PDF and running the checks...</p>}
        {!busy && !res && <p className="empty">Pick a file. The same verifier module the recording harness used runs here, in your browser.</p>}
        {!busy && res && 'error' in res && <p className="verdict v-reject">{res.error}</p>}
        {!busy && res && !('error' in res) && (
          <>
            <p className="muted">
              {res.name}, checked as "{DOCS.find((d) => d.docId === res.doc)!.row}"
              {res.doc === '1099b' ? ', compared with the Feb 16 1099-B the recorded run fetched (1099-2026.pdf)' : ''}, in {Math.round(res.ms)} ms
            </p>
            <p className={`verdict v-${res.verdict.outcome}`}>{res.verdict.headline}</p>
            <CheckList checks={res.verdict.checks} />
            <details>
              <summary>What the verifier read ({res.lines.length} lines of text)</summary>
              <pre className="lines">{res.lines.join('\n')}</pre>
            </details>
          </>
        )}
      </div>
    </div>
  );
}
