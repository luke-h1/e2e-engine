import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';

import type { Exec } from './exec.ts';

export interface AndroidSdk {
  adb: string;
  emulator: string;
}

export function sdk(env: NodeJS.ProcessEnv = process.env): AndroidSdk {
  const root =
    env.ANDROID_HOME ??
    env.ANDROID_SDK_ROOT ??
    path.join(env.HOME ?? '', 'Library/Android/sdk');

  return {
    adb: path.join(root, 'platform-tools/adb'),
    emulator: path.join(root, 'emulator/emulator'),
  };
}

export function parseDevices(out: string): { serial: string; state: string }[] {
  return out
    .split('\n')
    .slice(1)
    .map(l => l.trim().split(/\s+/))
    .filter((p): p is [string, string] => p.length >= 2 && p[0] !== '')
    .map(([serial, state]) => ({ serial, state }));
}

const sleep = (ms: number) =>
  new Promise<void>(resolve => setTimeout(resolve, ms));

/**
 * Starts and stops Android emulators. Each worker gets its own emulator on
 * its own console port (5554, 5556, ...), so its serial is known before it
 * starts. Extra emulators of one AVD run with -read-only, which lets one
 * AVD back several emulators at once.
 */
export class Emulators {
  private readonly exec: Exec;
  private readonly tools: AndroidSdk;
  private readonly started: ChildProcess[] = [];

  constructor(exec: Exec, tools: AndroidSdk = sdk()) {
    this.exec = exec;
    this.tools = tools;
  }

  async online(): Promise<string[]> {
    const out = await this.exec(this.tools.adb, ['devices']);
    return parseDevices(out)
      .filter(d => d.state === 'device')
      .map(d => d.serial);
  }

  async forWorker(
    avd: string,
    worker: number,
    headless: boolean,
  ): Promise<string> {
    const port = 5554 + worker * 2;
    const serial = `emulator-${String(port)}`;
    if ((await this.online()).includes(serial)) {
      return serial;
    }

    const args = [
      '-avd',
      avd,
      '-port',
      String(port),
      '-no-snapshot-save',
      '-no-boot-anim',
      '-no-audio',
    ];

    if (worker > 0) {
      args.push('-read-only');
    }

    if (headless) {
      args.push('-no-window');
    }

    const child = spawn(this.tools.emulator, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: false,
    });

    let spawnError: Error | undefined;
    child.on('error', err => {
      spawnError = err;
    });

    let output = '';
    const keep = (b: Buffer) => {
      output = (output + b.toString()).slice(-2000);
    };
    child.stdout.on('data', keep);
    child.stderr.on('data', keep);

    this.started.push(child);
    await this.waitForBoot(serial, 300_000, () => {
      if (spawnError) {
        return `cannot start the emulator at ${this.tools.emulator}: ${spawnError.message}. Install it with sdkmanager "emulator"`;
      }

      return child.exitCode === null
        ? undefined
        : `emulator exited with code ${String(child.exitCode)}:\n${output}`;
    });
    return serial;
  }

  /**
   * Waits for boot, or fails as soon as exited reports the emulator died.
   */
  async waitForBoot(
    serial: string,
    timeoutMs: number,
    exited: () => string | undefined = () => undefined,
  ): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const died = exited();
      if (died) {
        throw new Error(died);
      }

      const booted = await this.exec(
        this.tools.adb,
        ['-s', serial, 'shell', 'getprop', 'sys.boot_completed'],
        { timeout: 10_000 },
      ).catch(() => '');
      if (booted.trim() === '1') {
        return;
      }

      await sleep(2000);
    }

    throw new Error(
      `${serial} did not finish booting in ${String(timeoutMs / 1000)} s`,
    );
  }

  /**
   * Stops the emulators this process started.
   */
  async stopStarted(): Promise<void> {
    for (const child of this.started) {
      child.kill('SIGTERM');
    }

    this.started.length = 0;
    await Promise.resolve();
  }
}
