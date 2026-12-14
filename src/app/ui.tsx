import type { ReactNode } from 'react';
import type { Check } from '../verifier/verify';

export type ChipKind = 'idle' | 'busy' | 'turn' | 'wait' | 'review' | 'done' | 'cpa' | 'fail' | 'agent' | 'person' | 'household' | 'cpaOwner';

export function Chip({ kind, children }: { kind: ChipKind; children: ReactNode }) {
  return <span className={`chip chip-${kind}`}>{children}</span>;
}

const ICON: Record<Check['status'], string> = { pass: '✓', fail: '✗', flag: '!', note: 'i' };
const WORD: Record<Check['status'], string> = { pass: 'passed', fail: 'failed', flag: 'flagged', note: 'note' };

export function CheckList({ checks }: { checks: Check[] }) {
  return (
    <ul className="checks">
      {checks.map((c) => (
        <li key={c.id} className={`ck ck-${c.status}`}>
          <span className="ck-i" aria-label={WORD[c.status]}>{ICON[c.status]}</span>
          <span className="ck-l">{c.label}</span>
          <span className="ck-d">{c.detail}</span>
        </li>
      ))}
    </ul>
  );
}

export const secs = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
export const usd = (n: number | null | undefined) =>
  n === null || n === undefined ? 'blank' : '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Scrolls glide, unless the visitor asked for reduced motion.
export const smooth = (): ScrollBehavior => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
