import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
  },
  {
    // shadcn/ui components are vendored by `npx shadcn@latest add`. button.tsx
    // exports `buttonVariants` alongside `Button`, which this rule forbids.
    files: ['src/components/ui/**/*.{ts,tsx}'],
    rules: {
      'react-refresh/only-export-components': 'off',
    },
  },
  {
    /*
     * Feature slices talk to each other through their index.ts and nowhere
     * else. Reaching past it (`@/features/share/shareCodec`) is what turned
     * the old flat folder into 43 files with no visible boundaries, so it is
     * an error rather than a convention. Inside a slice, relative imports are
     * free — that is what lets a slice be moved whole.
     */
    files: ['src/features/*/**/*.{ts,tsx}'],
    // shareCodec.ts is the one file that must reach across with a relative,
    // extension-bearing path: `scripts/check-share-format.mjs` loads it under
    // plain Node, which cannot resolve the `@/` alias. See the note on its
    // import of core/types.ts.
    ignores: ['src/features/share/shareCodec.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          {
            group: ['@/features/*/*'],
            message: "Import another slice through its index.ts, e.g. '@/features/share'.",
          },
          {
            group: ['../*/*'],
            message: 'Cross-slice imports go through the slice index, not a relative deep path.',
          },
        ],
      }],
    },
  },
  {
    /*
     * The dependency runs lib <- core <- features <- app. Anything below the
     * feature layer that imports upward would make the card model depend on
     * the UI that happens to render it today.
     */
    files: ['src/core/**/*.{ts,tsx}', 'src/lib/**/*.{ts,tsx}', 'src/hooks/**/*.{ts,tsx}', 'src/components/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          {
            group: ['@/features', '@/features/*', '@/features/*/**', '@/app', '@/app/**'],
            message: 'Dependency direction is lib <- core <- features <- app.',
          },
        ],
      }],
    },
  },
])
