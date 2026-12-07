import { execFile } from 'node:child_process';

export type Exec = (
  cmd: string,
  args: string[],
  opts?: { timeout?: number },
) => Promise<string>;

export const exec: Exec = (cmd, args, opts = {}) => {
  return new Promise((resolve, reject) => {
    execFile(
      cmd,
      args,
      { maxBuffer: 64 << 20, timeout: opts.timeout ?? 120_000 },
      (err, stdout, stderr) => {
        if (err) {
          reject(
            new Error(
              `${cmd} ${args.join(' ')}: ${stderr.trim() || err.message}`,
            ),
          );
          return;
        }

        resolve(stdout);
      },
    );
  });
};
