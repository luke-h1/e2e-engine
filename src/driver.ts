import {
  createAgentDeviceClient,
  normalizeAgentDeviceError,
  type AgentDeviceClient,
  type AgentDeviceSelectionOptions,
} from 'agent-device';
import type { Platform } from './locator.ts';

export interface Driver {
  /**
   * True when the selector matches a visible element now.
   */
  isVisible(selector: string): Promise<boolean>;
  press(selector: string): Promise<void>;
  /**
   * Replaces the text of a field.
   */
  fill(selector: string, text: string): Promise<void>;
  text(selector: string): Promise<string>;
  openApp(appId: string, relaunch: boolean): Promise<void>;
  closeApp(appId: string): Promise<void>;
  openUrl(url: string): Promise<void>;
  back(): Promise<void>;
  scroll(direction: 'up' | 'down' | 'left' | 'right'): Promise<void>;
  screenshot(path: string): Promise<void>;
  /**
   * The accessibility tree as JSON: the first thing to read when a locator fails.
   */
  snapshot(): Promise<string>;
  close(): Promise<void>;
}

export class AmbiguousMatchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AmbiguousMatchError';
  }
}

export class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NotFoundError';
  }
}

async function call<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    const n = normalizeAgentDeviceError(error);
    if (n.message.startsWith('Selector did not match')) {
      throw new NotFoundError(n.message);
    }

    if (n.code === 'AMBIGUOUS_MATCH') {
      throw new AmbiguousMatchError(n.message);
    }

    throw new Error(`${n.code}: ${n.message}`);
  }
}

export interface DeviceSelection {
  platform: Platform;
  /**
   * ID of simulator on IOS or emulator serial on Android
   */
  id: string;
}

/**
 * Drives a device thru an agent-device session.
 */
export class AgentDeviceDriver implements Driver {
  private readonly client: AgentDeviceClient;
  private readonly target: AgentDeviceSelectionOptions;

  constructor(client: AgentDeviceClient, device: DeviceSelection) {
    this.client = client;
    this.target =
      device.platform === 'ios'
        ? { platform: 'ios', udid: device.id }
        : {
            platform: 'android',
            serial: device.id,
          };
  }

  static open(session: string, device: DeviceSelection): AgentDeviceDriver {
    return new AgentDeviceDriver(createAgentDeviceClient({ session }), device);
  }

  async install(appPath: string): Promise<void> {
    await call(() => this.client.apps.install({ ...this.target, appPath }));
  }

  async isVisible(selector: string): Promise<boolean> {
    try {
      const r = await call(() =>
        this.client.interactions.is({
          ...this.target,
          predicate: 'visible',
          selector,
        }),
      );
      return r.pass === true;
    } catch (err) {
      if (err instanceof NotFoundError) {
        return false;
      }

      if (err instanceof AmbiguousMatchError) {
        return true;
      }

      throw err;
    }
  }

  async press(selector: string): Promise<void> {
    await call(() =>
      this.client.interactions.press({ ...this.target, selector }),
    );
  }

  async fill(selector: string, text: string): Promise<void> {
    await call(() =>
      this.client.interactions.fill({ ...this.target, selector, text }),
    );
  }

  async text(selector: string): Promise<string> {
    const r = await call(() =>
      this.client.interactions.get({
        ...this.target,
        selector,
        format: 'text',
      }),
    );
    return String(r.text ?? '');
  }

  async openApp(appId: string, relaunch: boolean): Promise<void> {
    await call(() =>
      this.client.apps.open({ ...this.target, app: appId, relaunch }),
    );
  }

  async closeApp(appId: string): Promise<void> {
    await call(() => this.client.apps.close({ app: appId }));
  }

  async openUrl(url: string): Promise<void> {
    await call(() => this.client.apps.open({ ...this.target, url }));
  }

  async back(): Promise<void> {
    await call(() => this.client.command.back(this.target));
  }

  async scroll(direction: 'up' | 'down' | 'left' | 'right'): Promise<void> {
    await call(() =>
      this.client.interactions.scroll({ ...this.target, direction }),
    );
  }

  async screenshot(path: string): Promise<void> {
    await call(() => this.client.capture.screenshot({ path }));
  }

  async snapshot(): Promise<string> {
    const s = await call(() => this.client.capture.snapshot(this.target));
    return JSON.stringify(s.nodes, null, 2);
  }

  async close(): Promise<void> {
    await call(() => this.client.sessions.close({}));
  }
}
