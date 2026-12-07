export type Platform = 'ios' | 'android';

export type Locator =
  | { kind: 'id'; value: string }
  | { kind: 'text'; value: string }
  | { kind: 'label'; value: string };

export const by = {
  id: (value: string): Locator => ({ kind: 'id', value }),
  text: (value: string): Locator => ({ kind: 'text', value }),
  label: (value: string): Locator => ({ kind: 'label', value }),
};

export function describeLocator(l: Locator): string {
  return `by.${l.kind}(${JSON.stringify(l.value)})`;
}

export function toAgentDeviceSelector(l: Locator, actionable = false): string {
  const quoted = `"${l.value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;
  return `${l.kind}=${quoted}${actionable ? ' enabled' : ''}`;
}
