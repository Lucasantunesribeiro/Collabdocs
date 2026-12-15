// ESLint 9 (flat config). eslint-config-next 15 ainda é publicado no formato antigo,
// por isso entra pelo FlatCompat.
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { FlatCompat } from '@eslint/eslintrc'

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) })

const config = [
  {
    ignores: [
      '.next/**',
      'node_modules/**',
      '.wrangler/**',
      'dotnet/**',
      'coverage/**',
      'playwright-report/**',
      'test-results/**',
      '.claude/**',
      '.playwright-mcp/**',
      'next-env.d.ts',
      '*.tsbuildinfo',
    ],
  },
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  {
    rules: {
      'react/no-unescaped-entities': 'off',
    },
  },
]

export default config
