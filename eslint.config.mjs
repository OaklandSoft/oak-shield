// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// "npm run lint": mistakes that are easy to miss in review, and, in the extension, the ways a page's
// text could end up run as code or as HTML. Development only: none of this goes in the extension.
// Undefined names are left to "npm run typecheck" and the tests.

// Mistakes, in every file.
const correctness = {
  'no-async-promise-executor': 'error',
  'no-compare-neg-zero': 'error',
  'no-cond-assign': 'error',
  'no-const-assign': 'error',
  'no-constant-binary-expression': 'error',
  'no-debugger': 'error',
  'no-dupe-class-members': 'error',
  'no-dupe-else-if': 'error',
  'no-dupe-keys': 'error',
  'no-duplicate-case': 'error',
  'no-empty-character-class': 'error',
  'no-fallthrough': 'error',
  'no-func-assign': 'error',
  'no-import-assign': 'error',
  'no-invalid-regexp': 'error',
  'no-loss-of-precision': 'error',
  'no-redeclare': 'error',
  'no-self-assign': 'error',
  'no-self-compare': 'error',
  'no-shadow-restricted-names': 'error',
  'no-sparse-arrays': 'error',
  'no-unreachable': 'error',
  'no-unsafe-finally': 'error',
  'no-unsafe-negation': 'error',
  'no-unsafe-optional-chaining': 'error',
  'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none', varsIgnorePattern: '^_', ignoreRestSiblings: true }],
  'no-useless-backreference': 'error',
  'use-isnan': 'error',
  'valid-typeof': 'error',
};

// What a page could abuse: text run as code, or turned into HTML. Text from pages always goes in
// with textContent; the guard that watches these properties on pages only redefines them.
const HTML_SINKS = 'innerHTML|outerHTML|srcdoc';
const security = {
  'no-eval': 'error',
  'no-implied-eval': 'error',
  'no-new-func': 'error',
  'no-script-url': 'error',
  'no-restricted-syntax': ['error',
    { selector: `AssignmentExpression[left.property.name=/^(${HTML_SINKS})$/]`, message: 'Use textContent or build the elements: never HTML from text.' },
    { selector: `CallExpression[callee.property.name=/^(insertAdjacentHTML|createContextualFragment|setHTMLUnsafe|parseHTMLUnsafe)$/]`, message: 'Never HTML from text: build the elements.' },
    { selector: "CallExpression[callee.object.name='document'][callee.property.name=/^(write|writeln)$/]", message: 'document.write is not allowed.' },
    { selector: "CallExpression[callee.property.name='setAttribute'][arguments.0.value=/^(on|srcdoc$)/i]", message: 'No event handlers or srcdoc from text.' },
  ],
};

// The globals the security rules look for (eval through window, setTimeout with a string…).
const globals = Object.fromEntries(['window', 'self', 'globalThis', 'setTimeout', 'setInterval', 'execScript', 'Function', 'eval']
  .map((g) => [g, 'readonly']));
const base = { ecmaVersion: 'latest', globals };

export default [
  { ignores: ['node_modules/**', 'dist/**', 'extension/generated/**', 'extension/rules/**', 'tests/lab/pages/**'] },
  { files: ['**/*.js', '**/*.mjs'], languageOptions: { ...base, sourceType: 'module' }, rules: correctness },
  // Content scripts and the shared files they use are classic scripts (one shared scope per frame).
  { files: ['extension/content/**/*.js', 'extension/shared/**/*.js'], languageOptions: { ...base, sourceType: 'script' } },
  { files: ['extension/**/*.js'], rules: security },
];
