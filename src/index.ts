export {
  App,
  Element,
  defaultInterruptions,
  type Interruption,
} from './app.ts';
export { defineConfig, type Config, type ProjectConfig } from './config.ts';
export { AssertionError, ElementAssertions } from './expect.ts';
export { by, type Locator, type Platform } from './locator.ts';
export { AgentDeviceDriver, NotFoundError, type Driver } from './driver.ts';
export { test, type Fixtures } from './runner/registry.ts';
export { TimeoutError } from './wait.ts';

import type { Element } from './app.ts';
import { ElementAssertions } from './expect.ts';

let defaultTimeout = 10_000;

export function setExpectTimeout(ms: number): void {
  defaultTimeout = ms;
}

export function expect(el: Element): ElementAssertions {
  return new ElementAssertions(el, defaultTimeout);
}
