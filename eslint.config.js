const { defineConfig, globalIgnores } = require('eslint/config');
const expo = require('eslint-config-expo/flat');
const prettier = require('eslint-config-prettier/flat');

module.exports = defineConfig([
  expo,
  prettier,
  {
    // Type-aware: catches un-awaited Promises (e.g. expo-file-system 58 copy/move are async).
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['**/__tests__/**', 'src/test/**'],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: process.cwd() } },
    rules: { '@typescript-eslint/no-floating-promises': 'error' },
  },
  globalIgnores(['dist/*', '.expo/*', 'drizzle/*', 'node_modules/*']),
]);
