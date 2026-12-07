import {
  counts,
  type Reporter,
  type RunResult,
  type TestResult,
} from '../runner/results.ts';

const marks = {
  passed: 'ok   ',
  failed: 'FAIL ',
  skipped: 'skip ',
  flaky: 'flaky',
} as const;

export class ConsoleReporter implements Reporter {
  private readonly write: (line: string) => void;

  constructor(
    write: (line: string) => void = line => {
      process.stdout.write(`${line}\n`);
    },
  ) {
    this.write = write;
  }

  onBegin(project: string, total: number): void {
    this.write(`Running ${String(total)} tests on ${project}`);
  }

  onTestEnd(result: TestResult): void {
    const time =
      result.status === 'skipped'
        ? ''
        : ` (${(result.durationMs / 1000).toFixed(1)}s)`;
    this.write(`${marks[result.status]} ${result.title.join(' › ')}${time}`);

    if (result.status === 'failed' && result.error) {
      this.write(`      ${result.error.message}`);
      for (const a of result.attachments) {
        this.write(`      ${a.name}: ${a.path}`);
      }
    }
  }
  onEnd(run: RunResult): void {
    const c = counts(run.results);
    this.write(
      `\n${String(c.passed)} passed, ${String(c.failed)} failed, ${String(c.flaky)} flaky, ${String(c.skipped)} skipped in ${(run.durationMs / 1000).toFixed(1)}s`,
    );
  }
}
