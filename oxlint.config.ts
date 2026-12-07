import { defineConfig } from 'oxlint';

const antiSlopRules = [
  'no-chained-type-assertions',
  'no-conditional-empty-object-spread',
  'no-known-value-widening',
  'no-module-mocking',
  'no-object-parameters',
  'no-reflect-apply',
  'no-reflect-get',
  'no-runtime-typeof',
  'no-shape-in-symbol-names',
  'no-unknown-parameters',
  'no-unknown-returns',
  'no-unknown-type-aliases',
  'no-unsafe-dictionary-type',
  'no-widen-then-assert',
  'require-safety-comment-for-type-assertion',
] as const;

export default defineConfig({
  ignorePatterns: [
    '.agents/**',
    '.claude/**',
    '.cursor/**',
    '.worktrees/**',
    'tools/oxlint/**',
    'oxlint.config.ts',
    '**/oxlint.config.ts',
    '**/dist/**',
    '**/build/**',
    '**/coverage/**',
  ],
  jsPlugins: [
    { name: 'anti-slop', specifier: './tools/oxlint/anti-slop/index.ts' },
    { name: 'style', specifier: './tools/oxlint/style/index.ts' },
  ],
  categories: {
    correctness: 'off',
  },
  rules: {
    'style/blank-line-after-block': 'error',
    ...Object.fromEntries(
      antiSlopRules.map(rule => [`anti-slop/${rule}`, 'error']),
    ),
  },
  overrides: [
    {
      files: ['**/__tests__/**', '**/test/**', '**/*.test.ts', '**/*.spec.ts'],
      rules: Object.fromEntries(
        antiSlopRules.map(rule => [`anti-slop/${rule}`, 'off']),
      ),
    },
  ],
});
