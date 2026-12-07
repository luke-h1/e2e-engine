import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import {
  counts,
  type Reporter,
  type RunResult,
  type TestResult,
} from '../runner/results.ts';

export function escapeHtml(s: string): string {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

async function attachmentsHtml(result: TestResult): Promise<string> {
  const parts: string[] = [];
  for (const attachment of result.attachments) {
    if (attachment.contentType === 'image/png') {
      try {
        const data = (await readFile(attachment.path)).toString('base64');
        parts.push(
          `<figure><img alt="${escapeHtml(attachment.name)}" src="data:image/png;base64,${data}"><figcaption>${escapeHtml(attachment.name)}</figcaption></figure>`,
        );
      } catch {
        parts.push(
          `<p>${escapeHtml(attachment.name)}: ${escapeHtml(attachment.path)} (missing)</p>`,
        );
      }
    } else {
      parts.push(
        `<p>${escapeHtml(attachment.name)}: <code>${escapeHtml(attachment.path)}</code></p>`,
      );
    }
  }

  return parts.join('');
}

export async function toHtml(run: RunResult): Promise<string> {
  const c = counts(run.results);
  const rows: string[] = [];
  const order = { failed: 0, flaky: 1, passed: 2, skipped: 3 } as const;
  const sorted = run.results.toSorted(
    (a, b) => order[a.status] - order[b.status],
  );

  for (const result of sorted) {
    const details =
      result.error || result.attachments.length > 0
        ? `<details${result.status === 'failed' ? ' open' : ''}><summary>details</summary>${result.error ? `<pre>${escapeHtml(result.error.stack ?? result.error.message)}</pre>` : ''}${await attachmentsHtml(result)}</details>`
        : '';
    rows.push(
      `<li class="${result.status}"><span class="status">${result.status}</span> <span class="title">${escapeHtml(result.title.join(' › '))}</span> <span class="meta">${escapeHtml(path.basename(result.file))} · ${(result.durationMs / 1000).toFixed(1)}s${result.attempts > 1 ? ` · ${String(result.attempts)} attempts` : ''}</span>${details}</li>`,
    );
  }

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>E2E report · ${escapeHtml(run.project)}</title>
<style>
:root { --bg: #fff; --fg: #1b1b1f; --muted: #6b6b76; --line: #e4e4e9; --pass: #1a7f37; --fail: #cf222e; --flaky: #9a6700; }
@media (prefers-color-scheme: dark) { :root { --bg: #111114; --fg: #ececf1; --muted: #9a9aa6; --line: #2a2a31; --pass: #3fb950; --fail: #f85149; --flaky: #d29922; } }
body { margin: 0; padding: 24px 16px; background: var(--bg); color: var(--fg); font: 15px/1.5 system-ui, sans-serif; }
main { max-width: 960px; margin: 0 auto; }
h1 { font-size: 20px; margin: 0 0 4px; }
.summary { color: var(--muted); margin-bottom: 20px; }
ul { list-style: none; padding: 0; margin: 0; }
li { border-top: 1px solid var(--line); padding: 10px 0; overflow-wrap: anywhere; }
.status { font-weight: 600; text-transform: uppercase; font-size: 12px; }
.passed .status { color: var(--pass); } .failed .status { color: var(--fail); } .flaky .status { color: var(--flaky); } .skipped .status { color: var(--muted); }
.meta { color: var(--muted); font-size: 13px; }
pre { white-space: pre-wrap; font-size: 13px; background: color-mix(in srgb, var(--fg) 6%, transparent); padding: 8px; border-radius: 6px; }
img { max-width: 240px; border: 1px solid var(--line); border-radius: 8px; }
figure { display: inline-block; margin: 8px 8px 0 0; } figcaption { font-size: 12px; color: var(--muted); }
</style>
</head>
<body><main>
<h1>${escapeHtml(run.project)}</h1>
<p class="summary">${String(c.passed)} passed · ${String(c.failed)} failed · ${String(c.flaky)} flaky · ${String(c.skipped)} skipped · ${(run.durationMs / 1000).toFixed(1)}s · ${run.startedAt.toISOString()}</p>
<ul>${rows.join('\n')}</ul>
</main></body>
</html>
`;
}

export class HtmlReporter implements Reporter {
  private readonly outputDir: string;

  constructor(outputDir: string) {
    this.outputDir = outputDir;
  }

  async onEnd(run: RunResult): Promise<void> {
    await mkdir(this.outputDir, { recursive: true });
    await writeFile(
      path.join(this.outputDir, `${run.project}.html`),
      await toHtml(run),
    );
  }
}
