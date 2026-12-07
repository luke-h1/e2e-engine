import path from 'node:path';

import { App } from './app.ts';
import type { ProjectConfig, ResolvedConfig } from './config.ts';
import { Emulators } from './devices/android.ts';
import { exec, type Exec } from './devices/exec.ts';
import { Simulators } from './devices/ios.ts';
import { AgentDeviceDriver } from './driver.ts';
import type { Session, SessionFactory } from './runner/run.ts';

/**
 * Opens one agent-device session per worker, each on its own device: the
 * named simulator or AVD for worker 0, a copy for every other worker.
 * agent-device boots the device, claims it for the session, and runs its
 * XCTest runner (iOS) or ADB helpers (Android).
 */
export class AgentDeviceSessions implements SessionFactory {
  private readonly config: ResolvedConfig;
  private readonly sims: Simulators;
  private readonly emulators: Emulators;
  private readonly installed = new Set<string>();
  private readonly booted = new Set<string>();
  private readonly run = `${String(process.pid)}-${Date.now().toString(36)}`;

  constructor(config: ResolvedConfig, run: Exec = exec) {
    this.config = config;
    this.sims = new Simulators(run);
    this.emulators = new Emulators(run);
  }

  private async device(
    project: ProjectConfig,
    worker: number,
  ): Promise<string> {
    if ('simulator' in project.device) {
      const sim = await this.sims.forWorker(project.device.simulator, worker);
      if (sim.state !== 'Booted') {
        this.booted.add(sim.udid);
      }

      await this.sims.boot(sim.udid);
      return sim.udid;
    }

    return this.emulators.forWorker(
      project.device.avd,
      worker,
      project.device.headless ?? Boolean(process.env.CI),
    );
  }

  async open(project: ProjectConfig, worker: number): Promise<Session> {
    const id = await this.device(project, worker);
    const driver = AgentDeviceDriver.open(
      `e2e-${project.name}-${String(worker)}-${this.run}`,
      { platform: project.platform, id },
    );
    if (project.app && !this.installed.has(id)) {
      await driver.install(path.resolve(this.config.rootDir, project.app));
      this.installed.add(id);
    }

    const app = new App(driver, {
      platform: project.platform,
      appId: project.appId,
      timeout: this.config.expectTimeout,
      interruptions: project.interruptions,
    });
    return { app, close: () => driver.close() };
  }

  async dispose(): Promise<void> {
    await this.emulators.stopStarted();
    await Promise.all([...this.booted].map(udid => this.sims.shutdown(udid)));
  }
}
