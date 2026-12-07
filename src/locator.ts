export type Platform = 'ios' | 'android';

export interface Locator {
  kind: 'id' | 'text' | 'label';
  value: string;
  role?: string | undefined;
}

export const by = {
  id: (value: string): Locator => ({ kind: 'id', value }),
  text: (value: string, role?: string): Locator => ({
    kind: 'text',
    value,
    role,
  }),
  label: (value: string, role?: string): Locator => ({
    kind: 'label',
    value,
    role,
  }),
};

export function describeLocator(l: Locator): string {
  const role = l.role ? `, ${JSON.stringify(l.role)}` : '';
  return `by.${l.kind}(${JSON.stringify(l.value)}${role})`;
}

export function toAgentDeviceSelector(l: Locator, actionable = false): string {
  const quoted = `"${l.value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;
  const role = l.role ? ` role=${l.role}` : '';
  return `${l.kind}=${quoted}${role}${actionable ? ' enabled' : ''}`;
}
