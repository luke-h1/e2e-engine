export interface WaitOptions {
  timeout: number;
  interval?: number;
}

export class TimeoutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TimeoutError';
  }
}

const sleep = (ms: number) =>
  new Promise<void>(resolve => setTimeout(resolve, ms));

export async function poll<T>(
  what: string,
  opts: WaitOptions,
  check: () => Promise<
    { done: true; value: T } | { done: false; reason: string }
  >,
): Promise<T> {
  const deadline = Date.now() + opts.timeout;

  let interval = 50;
  let reason: string;
  for (;;) {
    const r = await check();
    if (r.done) {
      return r.value;
    }

    reason = r.reason;
    if (Date.now() >= deadline) {
      throw new TimeoutError(
        `${what}: timed out after ${String(opts.timeout)} ms: ${reason}`,
      );
    }

    await sleep(Math.min(interval, Math.max(0, deadline - Date.now())));
    interval = Math.min(interval * 2, opts.interval ?? 500);
  }
}
