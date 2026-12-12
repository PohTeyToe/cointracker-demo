// The harness never lets the agent type into a password or code field. A fill aimed at one
// becomes a hand-over to the person instead.
export type FieldInfo = { tag: string; type: string; autocomplete: string; label: string };

export function isGuardedField(info: FieldInfo) {
  return (
    info.type === 'password' ||
    /one-time-code|current-password|new-password/.test(info.autocomplete) ||
    /password|passcode|verification code|one-time|\bpin\b|security answer|ssn/i.test(info.label)
  );
}
