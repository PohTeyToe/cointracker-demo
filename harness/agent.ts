// One agent step: Claude (through the Claude Code CLI, no API key) gets the goal, the page's
// accessibility snapshot and the history, and returns one JSON action.
import { spawn } from 'node:child_process';

export const ACTIONS = ['click', 'fill', 'download', 'wait', 'handover', 'done', 'give_up'] as const;
export type AgentAction = {
  action: (typeof ACTIONS)[number];
  ref?: string;
  value?: string;
  retry_on?: string;
  why: string;
};

export const SYSTEM = `You operate a web browser for a household, to fetch one tax form from one website.
Each turn you get the goal, today's date, the current URL, an accessibility snapshot of the page with element refs like [ref=e12], and what has happened so far. Reply with exactly one next action.

Actions:
- click {ref}: click a link or button.
- fill {ref, value}: type into a text field. Never for passwords, one-time codes or security answers.
- download {ref}: click a link that downloads a file. The harness reads the file and runs a verifier on it, and tells you the result next turn.
- wait {retry_on: YYYY-MM-DD}: the form is not posted yet. Give the earliest date worth retrying.
- handover: the person has to act here (sign in, enter a code, pass a check). You never have their password or codes.
- done: a downloaded file was accepted by the verifier, so the task is finished.
- give_up: the task cannot be done on this site.

Rules: stay on this site. Only say done after the verifier accepted a download. If the verifier rejects a file, choose a different one. "why" is one short plain sentence.`;

const SCHEMA = JSON.stringify({
  type: 'object',
  properties: {
    action: { type: 'string', enum: ACTIONS },
    ref: { type: 'string' },
    value: { type: 'string' },
    retry_on: { type: 'string' },
    why: { type: 'string' },
  },
  required: ['action', 'why'],
  additionalProperties: false,
});

export type AgentReply = { action: AgentAction; model: string; ms: number };

export function askAgent(prompt: string, model = 'sonnet'): Promise<AgentReply> {
  const t0 = Date.now();
  return new Promise((resolve, reject) => {
    const child = spawn(
      'claude',
      [
        '-p',
        '--model', model,
        '--tools', '',
        '--setting-sources', '',
        '--no-session-persistence',
        '--system-prompt', SYSTEM,
        '--output-format', 'json',
        '--json-schema', SCHEMA,
      ],
      { shell: false, stdio: ['pipe', 'pipe', 'pipe'] },
    );
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('error', reject);
    child.on('close', (code) => {
      try {
        const j = JSON.parse(out);
        if (j.is_error || !j.structured_output) throw new Error(`agent error: ${j.result ?? err}`);
        resolve({ action: j.structured_output, model: Object.keys(j.modelUsage ?? {})[0] ?? model, ms: Date.now() - t0 });
      } catch (e) {
        reject(new Error(`claude exited ${code}: ${(e as Error).message} ${err.slice(0, 400)}`));
      }
    });
    child.stdin.end(prompt);
  });
}
