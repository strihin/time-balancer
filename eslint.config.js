// @ts-check
import tseslint from 'typescript-eslint';

export default tseslint.config(
  // ── Ignore patterns ─────────────────────────────────────────────────────────
  {
    ignores: ['node_modules/', 'dist/', '.output/', '.input/', 'bin/', 'examples/'],
  },

  // ── TypeScript source files ──────────────────────────────────────────────────
  ...tseslint.configs.recommended,

  {
    files: ['src/**/*.ts', 'tests/**/*.ts'],
    rules: {
      // TypeScript-specific
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
      ],
      '@typescript-eslint/no-non-null-assertion': 'warn',

      // General
      'no-var': 'error',
      'prefer-const': 'error',
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      'eqeqeq': ['error', 'always'],
      'no-duplicate-imports': 'error',
      'object-shorthand': 'error',
      'prefer-template': 'error',
    },
  },

  // ── Test files ───────────────────────────────────────────────────────────────
  {
    files: ['tests/**/*.ts'],
    rules: {
      // Relax some rules in tests
      '@typescript-eslint/no-non-null-assertion': 'off',
      'no-console': 'off',
    },
  },
);
