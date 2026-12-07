import type { App } from '../app.ts';
import type { ProjectConfig } from '../config.ts';
import type { Platform } from '../locator.ts';

export interface Fixtures {
  app: App;
  platform: Platform;
  project: ProjectConfig;
}

export type TestFn = (fixtures: Fixtures) => Promise<void>;

export interface TestCase {
  title: string[];
  file: string;
  fn: TestFn;
  mode: 'run' | 'skip' | 'only';
  beforeEach: TestFn[];
  afterEach: TestFn[];
}

interface Suite extends Pick<TestCase, 'mode' | 'afterEach' | 'beforeEach'> {
  title: string;
}

let current: { file: string; stack: Suite[]; cases: TestCase[] } | undefined;

function collector() {
  if (!current) {
    throw new Error(
      'test() and describe() can only be called while the runner loads a spec file',
    );
  }

  return current;
}

function add(title: string, fn: TestFn, mode: TestCase['mode']): void {
  const c = collector();
  const inherited = c.stack.find(s => s.mode !== 'run')?.mode;
  c.cases.push({
    title: [...c.stack.map(s => s.title), title],
    file: c.file,
    fn,
    mode: mode === 'run' && inherited ? inherited : mode,
    beforeEach: c.stack.flatMap(s => s.beforeEach),
    afterEach: c.stack.toReversed().flatMap(s => s.afterEach),
  });
}

function describe(
  title: string,
  body: () => void,
  mode: Suite['mode'] = 'run',
): void {
  const c = collector();
  c.stack.push({ title, beforeEach: [], afterEach: [], mode });
  try {
    body();
  } finally {
    c.stack.pop();
  }
}

function hookSuite(): Suite {
  const c = collector();
  const top = c.stack.at(-1);
  if (!top) {
    const root: Suite = {
      title: '',
      beforeEach: [],
      afterEach: [],
      mode: 'run',
    };
    c.stack.push(root);
    return root;
  }

  return top;
}

export const test = Object.assign(
  (title: string, fn: TestFn) => {
    add(title, fn, 'run');
  },
  {
    only: (title: string, fn: TestFn) => {
      add(title, fn, 'only');
    },
    skip: (title: string, fn: TestFn) => {
      add(title, fn, 'skip');
    },
    describe: Object.assign(
      (title: string, body: () => void) => {
        describe(title, body);
      },
      {
        only: (title: string, body: () => void) => {
          describe(title, body, 'only');
        },
        skip: (title: string, body: () => void) => {
          describe(title, body, 'skip');
        },
      },
    ),
    beforeEach: (fn: TestFn) => {
      hookSuite().beforeEach.push(fn);
    },
    afterEach: (fn: TestFn) => {
      hookSuite().afterEach.push(fn);
    },
  },
);

export async function collect(
  files: string[],
  load: (file: string) => Promise<object>,
): Promise<TestCase[]> {
  const all: TestCase[] = [];
  for (const file of files) {
    current = { file, stack: [], cases: [] };
    try {
      await load(file);
      all.push(
        ...current.cases.map(c => ({
          ...c,
          title: c.title.filter(t => t !== ''),
        })),
      );
    } finally {
      current = undefined;
    }
  }

  return all;
}
