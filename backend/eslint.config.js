import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['node_modules/', 'coverage/'] },
  js.configs.recommended,
  {
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: globals.node },
    rules: {
      // `next` must stay in Express error handler signatures.
      'no-unused-vars': ['error', { argsIgnorePattern: '^(next|_)' }],
    },
  },
  {
    files: ['src/**/*.js'],
    ignores: ['src/lib/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'MemberExpression[property.name=/RawUnsafe$/]',
          message: 'Unsafe raw queries are banned.',
        },
        {
          selector: 'TemplateElement[value.raw=/set_config|SET +(LOCAL +)?(ROLE|app[.])/i]',
          message: 'Only src/lib may set database context.',
        },
      ],
      'no-restricted-imports': [
        'error',
        {
          paths: ['@prisma/client', '@prisma/adapter-pg', 'pg'].map((name) => ({
            name,
            message: 'Database clients may only be imported inside src/lib.',
          })),
        },
      ],
    },
  },
];
