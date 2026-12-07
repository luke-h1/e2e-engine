import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

import { createAgentDeviceClient } from 'agent-device';

import { resolveConfig, type Config, type ResolvedConfig } from './config.ts';
import { setExpectTimeout } from './index.ts';
import { ConsoleReporter } from './reporters/console.ts';
import { HtmlReporter } from './reporters/html.ts';
import { JUnitReporter } from './reporters/junit.ts';
import { collect } from './runner/registry.ts';
import type { Reporter } from './runner/results.ts';
import { run } from './runner/run.ts';
import { AgentDeviceSessions } from './session.ts';

const usage = `usage:
  e2e test [files...] --project <name> [--config e2e.config.ts] [--workers n] [--grep text] [--retries n]
  e2e devices`;

async function findSpecs(dir: string, match: RegExp): Promise<string[]> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  return entries
    .filter(e => e.isFile() && match.test(e.name))
    .map(e => path.join(e.parentPath, e.name))
    .sort();
}

function reporters(config: ResolvedConfig): Reporter[] {
  return config.reporters.map(r => {
    if (r === 'console') {
      return new ConsoleReporter();
    }

    const [kind, opts] = r;
    return kind === 'junit'
      ? new JUnitReporter(path.resolve(config.rootDir, opts.outputFile))
      : new HtmlReporter(path.resolve(config.rootDir, opts.outputDir));
  });
}

async function testCommand(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      config: { type: 'string', default: 'e2e.config.ts' },
      project: { type: 'string' },
      workers: { type: 'string' },
      retries: { type: 'string' },
      grep: { type: 'string' },
    },
  });
  const configPath = path.resolve(values.config);
  const loaded: { default: Config } = await import(
    pathToFileURL(configPath).href
  );

  const config = resolveConfig(loaded.default, path.dirname(configPath));

  if (values.workers) {
    config.workers = Number(values.workers);
  }

  if (values.retries) {
    config.retries = Number(values.retries);
  }

  setExpectTimeout(config.expectTimeout);

  const project = values.project
    ? config.projects.find(p => p.name === values.project)
    : config.projects.length === 1
      ? config.projects[0]
      : undefined;

  if (!project) {
    process.stderr.write(
      `choose a project with --project: ${config.projects.map(p => p.name).join(', ')}\n`,
    );
    return 2;
  }

  const files =
    positionals.length > 0
      ? positionals.map(f => path.resolve(f))
      : await findSpecs(
          path.resolve(config.rootDir, config.testDir),
          config.testMatch,
        );

  let cases = await collect(files, f => import(pathToFileURL(f).href));

  if (values.grep) {
    const needle = values.grep.toLowerCase();
    cases = cases.filter(c => c.title.join(' ').toLowerCase().includes(needle));
  }

  if (cases.length === 0) {
    process.stderr.write('no tests found\n');
    return 2;
  }

  const sessions = new AgentDeviceSessions(config);
  try {
    const result = await run(
      cases,
      config,
      project,
      sessions,
      reporters(config),
    );
    return result.results.some(r => r.status === 'failed') ? 1 : 0;
  } finally {
    await sessions.dispose();
  }
}

async function devicesCommand(): Promise<number> {
  for (const d of await createAgentDeviceClient().devices.list()) {
    process.stdout.write(
      `${d.platform.padEnd(8)} ${d.name.padEnd(36)} ${d.booted ? 'booted  ' : '        '} ${d.id}\n`,
    );
  }

  return 0;
}

const [command, ...rest] = process.argv.slice(2);
let code: number;
try {
  switch (command) {
    case 'test':
      code = await testCommand(rest);
      break;
    case 'devices':
      code = await devicesCommand();
      break;
    default:
      process.stderr.write(`${usage}\n`);
      code = 2;
  }
} catch (err) {
  process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
  code = 1;
}

process.exitCode = code;
