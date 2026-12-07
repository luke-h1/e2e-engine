import type { Element } from './app.ts';
import { poll } from './wait.ts';

export class AssertionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AssertionError';
  }
}

interface MatchOptions {
  timeout?: number;
}

export class ElementAssertions {
  private readonly el: Element;
  private readonly negate: boolean;
  private readonly defaultTimeout: number;

  constructor(el: Element, defaultTimeout: number, negate = false) {
    this.el = el;
    this.negate = negate;
    this.defaultTimeout = defaultTimeout;
  }

  get not(): ElementAssertions {
    return new ElementAssertions(this.el, this.defaultTimeout, !this.negate);
  }

  private async check(
    what: string,
    opts: MatchOptions,
    test: () => Promise<{ pass: boolean; actual: string }>,
  ): Promise<void> {
    const name = `expect(${this.el.toString()})${this.negate ? '.not' : ''}.${what}`;
    try {
      await poll(
        name,
        { timeout: opts.timeout ?? this.defaultTimeout },
        async () => {
          const r = await test();
          return r.pass !== this.negate
            ? { done: true, value: undefined }
            : { done: false, reason: `got ${r.actual}` };
        },
      );
    } catch (err) {
      throw new AssertionError(
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  toBeVisible(opts: MatchOptions = {}): Promise<void> {
    return this.check('toBeVisible()', opts, async () => {
      const visible = await this.el.isVisible();
      return { pass: visible, actual: visible ? 'visible' : 'not visible' };
    });
  }

  toHaveText(
    expected: string | RegExp,
    opts: MatchOptions = {},
  ): Promise<void> {
    return this.check(`toHaveText(${String(expected)})`, opts, async () => {
      if (!(await this.el.isVisible())) {
        return { pass: false, actual: 'no visible element' };
      }

      let text: string;
      try {
        text = await this.el.text(1000);
      } catch {
        return { pass: false, actual: 'no readable text' };
      }

      const pass =
        expected instanceof RegExp ? expected.test(text) : text === expected;
      return { pass, actual: JSON.stringify(text) };
    });
  }
}
