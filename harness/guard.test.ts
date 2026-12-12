import { describe, expect, it } from 'vitest';
import { isGuardedField } from './guard';

const f = (o: Partial<{ tag: string; type: string; autocomplete: string; label: string }>) => ({ tag: 'input', type: 'text', autocomplete: '', label: '', ...o });

describe('harness guard', () => {
  it('blocks password and one-time-code fields', () => {
    expect(isGuardedField(f({ type: 'password' }))).toBe(true);
    expect(isGuardedField(f({ autocomplete: 'one-time-code' }))).toBe(true);
    expect(isGuardedField(f({ label: 'Verification code' }))).toBe(true);
    expect(isGuardedField(f({ label: 'Enter your PIN' }))).toBe(true);
  });
  it('allows ordinary fields', () => {
    expect(isGuardedField(f({ label: 'Work email', autocomplete: 'username' }))).toBe(false);
    expect(isGuardedField(f({ label: 'Search documents' }))).toBe(false);
  });
});
