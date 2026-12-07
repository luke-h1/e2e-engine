import type { Exec } from './exec.ts';

export interface Simulator {
  udid: string;
  name: string;
  state: string;
  runtime: string;
  deviceTypeIdentifier: string;
}

interface SimctlDevice
  extends
    Pick<Simulator, 'udid' | 'name' | 'state'>,
    Partial<Pick<Simulator, 'deviceTypeIdentifier'>> {
  isAvailable?: boolean;
}

interface SimctlList {
  devices: Record<string, SimctlDevice[]>;
}

/**
 * Drive an IOS simulator(s) through xcrun simctl
 */
export class Simulators {
  private readonly exec: Exec;

  constructor(exec: Exec) {
    this.exec = exec;
  }

  private simctl(...args: string[]): Promise<string> {
    return this.exec('xcrun', ['simctl', ...args], { timeout: 300_000 });
  }

  async list(): Promise<Simulator[]> {
    // SAFETY: `simctl list -j` emits this documented shape.
    const parsed = JSON.parse(
      await this.simctl('list', 'devices', 'available', '-j'),
    ) as SimctlList;
    return Object.entries(parsed.devices).flatMap(([runtime, devices]) =>
      devices
        .filter(d => d.isAvailable !== false)
        .map(d => ({
          udid: d.udid,
          name: d.name,
          state: d.state,
          runtime,
          deviceTypeIdentifier: d.deviceTypeIdentifier ?? '',
        })),
    );
  }

  /**
   * Returns the simulator for a worker: the named one for worker 0, and a
   * dedicated copy for each other worker, created on first use and kept so
   * later runs start faster. Two sessions *cannot* share a simulator.
   */
  async forWorker(name: string, worker: number): Promise<Simulator> {
    const all = await this.list();
    const base = all.find(s => s.name === name);
    if (!base) {
      throw new Error(
        `no simulator named ${JSON.stringify(name)}; xcrun simctl list devices shows the available ones`,
      );
    }

    if (worker === 0) {
      return base;
    }

    const cloneName = `${name} (e2e ${String(worker)})`;
    const existing = all.find(s => s.name === cloneName);
    if (existing) {
      return existing;
    }

    const udid = (
      await this.simctl(
        'create',
        cloneName,
        base.deviceTypeIdentifier,
        base.runtime,
      )
    ).trim();
    return { ...base, udid, name: cloneName, state: 'Shutdown' };
  }

  async boot(udid: string): Promise<void> {
    await this.simctl('bootstatus', udid, '-b');
  }

  async shutdown(udid: string): Promise<void> {
    await this.simctl('shutdown', udid).catch(() => undefined);
  }
}
