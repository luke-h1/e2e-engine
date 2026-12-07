import { NotFoundError, type Driver } from './driver.ts';
import {
  by,
  describeLocator,
  toAgentDeviceSelector,
  type Locator,
  type Platform,
} from './locator.ts';
import { poll } from './wait.ts';

/**
 * A system prompt that *can* appear over the app at any time and
 * how we want to dismiss it: given `when` is on the screen then `tap`
 */
export interface Interruption {
  when: Locator;
  tap: Locator;
}

/**
 * Prompts every app shows. iOS offers to save a password after a sign-up
 * form, in a sheet that covers the app until we tap it.
 */
interface InterruptionsByPlatform extends Record<Platform, Interruption[]> {}

export const defaultInterruptions: InterruptionsByPlatform = {
  ios: [
    {
      when: by.text('Save Password?', 'statictext'),
      tap: by.text('Not Now', 'button'),
    },
  ],
  android: [],
};

export interface AppOptions {
  platform: Platform;
  /**
   * The bundle id (iOS) or package name (Android) of the app under test.
   */
  appId: string;
  /**
   * How long actions and assertions wait for an element.
   */
  timeout: number;
  /**
   * Replaces the default interruptions for the @param platform.
   */
  interruptions?: Interruption[] | undefined;
}

type Check = { done: true; value: undefined } | { done: false; reason: string };

/**
 * The app under test
 */
export class App {
  readonly platform: Platform;
  readonly driver: Driver;
  private readonly opts: AppOptions;

  constructor(driver: Driver, opts: AppOptions) {
    this.driver = driver;
    this.platform = opts.platform;
    this.opts = opts;
  }

  get timeout(): number {
    return this.opts.timeout;
  }

  find(locator: Locator): Element {
    return new Element(this, locator);
  }

  async isVisible(locator: Locator, actionable = false): Promise<boolean> {
    if (
      await this.driver.isVisible(toAgentDeviceSelector(locator, actionable))
    ) {
      return true;
    }

    return (
      (await this.dismissInterruptions()) &&
      this.driver.isVisible(toAgentDeviceSelector(locator, actionable))
    );
  }

  private async dismissInterruptions(): Promise<boolean> {
    let dismissed = false;
    for (const i of this.opts.interruptions ??
      defaultInterruptions[this.platform]) {
      if (await this.driver.isVisible(toAgentDeviceSelector(i.when))) {
        await this.driver
          .press(toAgentDeviceSelector(i.tap, true))
          .catch(() => undefined);
        dismissed = true;
      }
    }

    return dismissed;
  }

  private async whyNot(locator: Locator): Promise<string> {
    return (await this.driver.isVisible(toAgentDeviceSelector(locator)))
      ? 'element is disabled'
      : 'no visible matching element';
  }

  /**
   * Waits for an element that can be acted on and runs `fn` with its selector.
   */
  async act(
    locator: Locator,
    what: string,
    fn: (selector: string) => Promise<void>,
    timeout = this.opts.timeout,
  ): Promise<void> {
    await poll(
      `${what} ${describeLocator(locator)}`,
      { timeout },
      async (): Promise<Check> => {
        if (!(await this.isVisible(locator, true))) {
          return { done: false, reason: await this.whyNot(locator) };
        }

        try {
          await fn(toAgentDeviceSelector(locator, true));
          return { done: true, value: undefined };
        } catch (err) {
          if (err instanceof NotFoundError) {
            return {
              done: false,
              reason: 'element changed while acting on it',
            };
          }

          throw err;
        }
      },
    );
  }
  tap(locator: Locator): Promise<void> {
    return this.find(locator).tap();
  }

  type(locator: Locator, text: string): Promise<void> {
    return this.find(locator).type(text);
  }

  /**
   * Starts the app, or brings it to the front.
   */
  launch(): Promise<void> {
    return this.driver.openApp(this.opts.appId, false);
  }

  terminate(): Promise<void> {
    return this.driver.closeApp(this.opts.appId);
  }

  /**
   * Kills and starts the app, so each test starts fresh
   */
  relaunch(): Promise<void> {
    return this.driver.openApp(this.opts.appId, true);
  }

  /**
   * Opens a deep link, such as an Expo dev client URL or an app route.
   */
  openUrl(url: string): Promise<void> {
    return this.driver.openUrl(url);
  }

  back(): Promise<void> {
    return this.driver.back();
  }

  /**
   * Scrolls the screen, for example to reveal a list item.
   */
  scroll(direction: 'up' | 'down' | 'left' | 'right'): Promise<void> {
    return this.driver.scroll(direction);
  }
  screenshot(path: string): Promise<void> {
    return this.driver.screenshot(path);
  }

  snapshot(): Promise<string> {
    return this.driver.snapshot();
  }
}

export class Element {
  readonly locator: Locator;
  private readonly app: App;

  constructor(app: App, locator: Locator) {
    this.app = app;
    this.locator = locator;
  }

  toString(): string {
    return describeLocator(this.locator);
  }

  tap(): Promise<void> {
    return this.app.act(this.locator, 'tap', s => this.app.driver.press(s));
  }

  /**
   * Replaces the field's text.
   */
  type(text: string): Promise<void> {
    return this.app.act(this.locator, 'type into', s =>
      this.app.driver.fill(s, text),
    );
  }

  /**
   * Waits for the element and returns its text.
   */
  async text(timeout = this.app.timeout): Promise<string> {
    let text = '';
    await poll(
      `read ${this.toString()}`,
      { timeout },
      async (): Promise<Check> => {
        if (!(await this.app.isVisible(this.locator))) {
          return { done: false, reason: 'no visible matching element' };
        }

        try {
          text = await this.app.driver.text(
            toAgentDeviceSelector(this.locator),
          );
          return { done: true, value: undefined };
        } catch (err) {
          if (err instanceof NotFoundError) {
            return { done: false, reason: 'element changed while reading it' };
          }

          throw err;
        }
      },
    );
    return text;
  }

  isVisible(): Promise<boolean> {
    return this.app.isVisible(this.locator);
  }

  async waitFor(
    state: 'visible' | 'hidden' = 'visible',
    timeout = this.app.timeout,
  ): Promise<void> {
    await poll(
      `wait for ${this.toString()} to be ${state}`,
      { timeout },
      async (): Promise<Check> => {
        const visible = await this.app.isVisible(this.locator);
        if (visible === (state === 'visible')) {
          return { done: true, value: undefined };
        }

        return {
          done: false,
          reason: visible ? 'still displayed' : 'not displayed',
        };
      },
    );
  }
}
