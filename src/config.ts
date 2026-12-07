import type { Interruption } from './app.ts';
import type { Platform } from './locator.ts';

export interface IOSDevice {
  /**
   * A simulator name, such as "iPhone 18 Pro"
   */
  simulator: string;
}

export interface AndroidDevice {
  /**
   * An Android Virtual Device name
   */
  avd: string;
  headless?: boolean;
}

export interface ProjectConfig {
  name: string;
  platform: Platform;
  /**
   * The bundle id (iOS) or package name (Android).
   */
  appId: string;
  /**
   * Path to the .app (iOS simulator build) or .apk to install.
   */
  app?: string;
  device: IOSDevice | AndroidDevice;
  /**
   * How each test starts: "relaunch" kills and starts the app (fast and
   * the default), "none" leaves it as the last test left it.
   */
  reset?: 'relaunch' | 'none';
  /**
   * A deep link to open after launch, such as an Expo route.
   */
  launchUrl?: string;
  /**
   * System prompts to dismiss; replaces the platform's defaults.
   */
  interruptions?: Interruption[];
}

export type ReporterConfig =
  | 'console'
  | ['junit', { outputFile: string }]
  | ['html', { outputDir: string }];

export interface Config {
  testDir: string;
  testMatch?: RegExp;
  /**
   * Per test, in milliseconds.
   */
  timeout?: number;
  /** 
   * How long actions and assertions wait for an element. 
   */
  expectTimeout?: number;
  retries?: number;
  workers?: number;
  /** 
   * Where failure screenshots and view hierarchies go. 
   */
  outputDir?: string;
  reporters?: ReporterConfig[];
  projects: ProjectConfig[];
}

export interface ResolvedConfig extends Required<Omit<Config, 'projects'>> {
  projects: ProjectConfig[];
  rootDir: string;
}

export function defineConfig(config: Config): Config {
  return config;
}

export function resolveConfig(config: Config, rootDir: string): ResolvedConfig {
  if (config.projects.length === 0) {
    throw new Error('config: at least one project is required');
  }

  const names = new Set<string>();
  for (const p of config.projects) {
    if (names.has(p.name)) {
      throw new Error(
        `config: project name ${JSON.stringify(p.name)} is used twice`,
      );
    }

    names.add(p.name);
    const isIOS = 'simulator' in p.device;
    if ((p.platform === 'ios') !== isIOS) {
      throw new Error(
        `config: project ${p.name} is ${p.platform} but its device is for the other platform`,
      );
    }
  }

  return {
    testDir: config.testDir,
    testMatch: config.testMatch ?? /\.spec\.ts$/,
    timeout: config.timeout ?? 120_000,
    expectTimeout: config.expectTimeout ?? 10_000,
    retries: config.retries ?? 0,
    workers: config.workers ?? 1,
    outputDir: config.outputDir ?? 'reports/artifacts',
    reporters: config.reporters ?? ['console'],
    projects: config.projects,
    rootDir,
  };
}
