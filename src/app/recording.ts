// Shape of a recorded run, written by harness/run.ts and replayed by the page.
import type { Verdict } from '../verifier/verify';
import type { ParsedForm } from '../verifier/parse';
import type { DocId } from '../verifier/household';

export type StepRecord = {
  n: number;
  actor: 'agent' | 'person' | 'harness';
  url: string;
  shot: string; // screenshot taken before the action
  ms: number; // wall time for this step (model call + action)
  modelMs?: number; // time the model took to pick the action
  at: number; // ms since the run started, at the end of the step
  action: { type: string; ref?: string; value?: string; retryOn?: string };
  target?: { text: string; row: string; href: string };
  why: string;
  guard?: string;
  result: string;
  download?: { file: string; verdict: Verdict; form: ParsedForm };
};

export type RunRecord = {
  runId: string;
  lane: string;
  site: string;
  docId: DocId;
  asof: string;
  runIndex: number;
  goal: string;
  model: string;
  recordedAt: string;
  totalMs: number;
  outcome: 'fetched' | 'waiting' | 'handover' | 'gave-up' | 'max-steps' | 'error';
  retryOn?: string;
  accepted: { file: string; verdict: Verdict; form: ParsedForm } | null;
  counts: {
    handoverByAgent: number;
    guardBlocks: number;
    rejectedDownloads: number;
    acceptedDownloads: number;
    doneRefused: number;
    offSiteBlocked: number;
  };
  steps: StepRecord[];
};
