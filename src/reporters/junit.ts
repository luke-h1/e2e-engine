import { mkdir, writeFile } from 'node:fs/promises';
import { counts, type Reporter, type RunResult } from '../runner/results.ts';
import path from 'node:path';

export function escapeXml(s: string): string {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
}

export function toJUnit(run: RunResult): string {
  const byFile = Map.groupBy(run.results, r => r.file);
  const c = counts(run.results);

  const lines = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<testsuites name="${escapeXml(run.project)}" tests="${String(run.results.length)}" failures="${String(c.failed)}" skipped="${String(c.skipped)}" time="${(run.durationMs / 1000).toFixed(3)}">`,
  ];
  for (const [file, results] of byFile) {
    const fc = counts(results);
    const time = results.reduce((t, r) => t + r.durationMs, 0) / 1000;
    lines.push(
      `  <testsuite name="${escapeXml(file)}" tests="${String(results.length)}" failures="${String(fc.failed)}" skipped="${String(fc.skipped)}" time="${time.toFixed(3)}" timestamp="${run.startedAt.toISOString()}">`,
    );
    for (const r of results) {
      const open = `    <testcase classname="${escapeXml(`${run.project}.${path.basename(file)}`)}" name="${escapeXml(r.title.join(' › '))}" time="${(r.durationMs / 1000).toFixed(3)}"`;
      if (r.status === 'passed') {
        lines.push(`${open}/>`);
        continue;
      }

      lines.push(`${open}>`);
      if (r.status === 'skipped') {
        lines.push(`      <skipped/>`);
      } else if (r.status === 'failed') {
        lines.push(
          `      <failure message="${escapeXml(r.error?.message ?? 'failed')}">${escapeXml(r.error?.stack ?? r.error?.message ?? '')}</failure>`,
        );
      } else {
        lines.push(
          `      <system-out>passed on attempt ${String(r.attempts)}; first failure: ${escapeXml(r.error?.message ?? '')}</system-out>`,
        );
      }

      for (const a of r.attachments) {
        lines.push(
          `      <system-out>[[ATTACHMENT|${escapeXml(a.path)}]]</system-out>`,
        );
      }

      lines.push(`    </testcase>`);
    }

    lines.push(`  </testsuite>`);
  }

  lines.push(`</testsuites>`);
  return `${lines.join('\n')}\n`;
}

export class JUnitReporter implements Reporter {
  private readonly outputFile: string;

  constructor(outputFile: string) {
    this.outputFile = outputFile;
  }

  async onEnd(run: RunResult): Promise<void> {
    await mkdir(path.dirname(this.outputFile), { recursive: true });
    await writeFile(this.outputFile, toJUnit(run));
  }
}
