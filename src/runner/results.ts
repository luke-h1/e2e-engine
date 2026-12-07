export type Status = 'passed' | 'failed' | 'skipped' | 'flaky';

export interface Attachment {
  name: string;
  path: string;
  contentType: string;
}

export interface TestResult {
  title: string[];
  file: string;
  project: string;
  status: Status;
  durationMs: number;
  attempts: number;
  error?: { message: string; stack?: string | undefined } | undefined;
  attachments: Attachment[];
  worker: number;
}

export interface RunResult {
  project: string;
  results: TestResult[];
  durationMs: number;
  startedAt: Date;
}

export function counts(results: TestResult[]) {
  const tally = {
    passed: 0,
    failed: 0,
    skipped: 0,
    flaky: 0,
  } satisfies Record<Status, number>;

  for (const result of results) {
    tally[result.status] += 1;
  }

  return tally;
}

export interface Reporter {
  onBegin?: (project: string, total: number) => void;
  onTestEnd?: (result: TestResult) => void;
  onEnd?: (run: RunResult) => Promise<void> | void;
}
