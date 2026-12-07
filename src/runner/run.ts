import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

import type { App } from '../app.ts';
import type { ProjectConfig, ResolvedConfig } from '../config.ts';
import type { Fixtures, TestCase } from './registry.ts';
import type { Attachment, Reporter, RunResult, TestResult } from './results.ts';

export interface Session {
  app: App;
  close(): Promise<void>;
}

export interface SessionFactory {
  open(project: ProjectConfig, worker: number): Promise<Session>;
}

class TestTimeout extends Error {
  constructor(ms: number) {
    super(`test timed out after ${String(ms)} ms`);
    this.name = 'TestTimeout';
  }
}

function slug(parts: string[]): string {
  return parts
    .join(' ')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new TestTimeout(ms));
    }, ms);
  });
  return Promise.race([p, timeout]).finally(() => {
    clearTimeout(timer);
  });
}

/**
 * Runs tests on as many workers as the config allows, each with its own
 * device and session. Workers pull from one queue, so a slow test does not
 * hold up others.
 */
export async function run(
  cases: TestCase[],
  config: ResolvedConfig,
  project: ProjectConfig,
  factory: SessionFactory,
  reporters: Reporter[],
): Promise<RunResult> {
  const startedAt = new Date();
  const hasOnly = cases.some(c => c.mode === 'only');
  const results: TestResult[] = [];
  const queue: TestCase[] = [];
  for (const c of cases) {
    if (c.mode === 'skip' || (hasOnly && c.mode !== 'only')) {
      results.push({
        title: c.title,
        file: c.file,
        project: project.name,
        status: 'skipped',
        durationMs: 0,
        attempts: 0,
        attachments: [],
        worker: -1,
      });
    } else {
      queue.push(c);
    }
  }

  for (const r of reporters) {
    r.onBegin?.(project.name, cases.length);
  }

  for (const s of results) {
    for (const r of reporters) {
      r.onTestEnd?.(s);
    }
  }

  const report = (result: TestResult) => {
    results.push(result);
    for (const r of reporters) {
      r.onTestEnd?.(result);
    }
  };

  const workers = Math.max(1, Math.min(config.workers, queue.length));
  await Promise.all(Array.from({ length: workers }, (_, i) => worker(i)));

  async function worker(index: number): Promise<void> {
    let session: Session | undefined;
    const open = async () => {
      session = await factory.open(project, index);
      return session;
    };
    try {
      for (let c = queue.shift(); c; c = queue.shift()) {
        report(
          await runCase(
            c,
            index,
            () => (session ? Promise.resolve(session) : open()),
            async () => {
              // A test that timed out may still be driving the app, so its
              // session is thrown away rather than shared with the next test.
              const old = session;
              session = undefined;
              await old?.close().catch(() => undefined);
            },
          ),
        );
      }
    } finally {
      await session?.close().catch(() => undefined);
    }
  }

  async function runCase(
    c: TestCase,
    index: number,
    getSession: () => Promise<Session>,
    discard: () => Promise<void>,
  ): Promise<TestResult> {
    const start = Date.now();
    const attachments: Attachment[] = [];
    let lastError: Error | undefined;
    const maxAttempts = config.retries + 1;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      let s: Session | undefined;
      try {
        s = await getSession();
        const fixtures: Fixtures = {
          app: s.app,
          platform: project.platform,
          project,
        };
        const body = async () => {
          if ((project.reset ?? 'relaunch') === 'relaunch') {
            await s?.app.relaunch();
          }

          if (project.launchUrl) {
            await s?.app.openUrl(project.launchUrl);
          }

          for (const h of c.beforeEach) {
            await h(fixtures);
          }

          try {
            await c.fn(fixtures);
          } finally {
            for (const h of c.afterEach) {
              await h(fixtures);
            }
          }
        };
        await withTimeout(body(), config.timeout);
        return {
          title: c.title,
          file: c.file,
          project: project.name,
          status: attempt === 1 ? 'passed' : 'flaky',
          durationMs: Date.now() - start,
          attempts: attempt,
          attachments,
          worker: index,
          error: lastError && { message: lastError.message },
        };
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
        if (s) {
          attachments.push(...(await capture(s, c, attempt)));
        }

        if (err instanceof TestTimeout || !s) {
          await discard();
        }
      }
    }

    const error = lastError ?? new Error('unknown failure');
    return {
      title: c.title,
      file: c.file,
      project: project.name,
      status: 'failed',
      durationMs: Date.now() - start,
      attempts: maxAttempts,
      attachments,
      worker: index,
      error: {
        message: error.message,
        stack: error.stack,
      },
    };
  }

  async function capture(
    s: Session,
    c: TestCase,
    attempt: number,
  ): Promise<Attachment[]> {
    const dir = path.resolve(
      config.rootDir,
      config.outputDir,
      project.name,
      slug(c.title),
    );
    const png = path.join(dir, `attempt-${String(attempt)}.png`);
    const tree = path.join(dir, `attempt-${String(attempt)}.json`);
    try {
      await mkdir(dir, { recursive: true });
      await Promise.all([
        s.app.screenshot(png),
        s.app.snapshot().then(json => writeFile(tree, json)),
      ]);
    } catch {
      return [];
    }

    return [
      {
        name: `screenshot (attempt ${String(attempt)})`,
        path: png,
        contentType: 'image/png',
      },
      {
        name: `accessibility tree (attempt ${String(attempt)})`,
        path: tree,
        contentType: 'application/json',
      },
    ];
  }

  const result: RunResult = {
    project: project.name,
    results,
    durationMs: Date.now() - startedAt.getTime(),
    startedAt,
  };
  for (const r of reporters) {
    await r.onEnd?.(result);
  }

  return result;
}
