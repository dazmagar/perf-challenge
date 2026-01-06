module.exports = {
    env: {
        es2021: true,
        node: true,
    },
    extends: ['eslint:recommended', 'prettier'],
    parserOptions: {
        ecmaVersion: 'latest',
        sourceType: 'module',
    },
    plugins: ['prettier', 'import'],
    rules: {
        'prefer-const': ['error'],
        'prefer-template': 'error',
        'no-useless-escape': 'error',
        curly: ['error', 'all'],
        'no-cond-assign': ['error', 'always'],
        'no-return-assign': ['error', 'always'],
        'no-unused-vars': [
            'error',
            {
                argsIgnorePattern: '^_',
                varsIgnorePattern: '^_',
                caughtErrorsIgnorePattern: '^_',
            },
        ],
        'no-console': 'off',
        'no-prototype-builtins': 'off',
        'no-control-regex': 'off',
        'import/order': [
            'error',
            {
                groups: ['builtin', 'external', 'internal', 'parent', 'sibling', 'index'],
                'newlines-between': 'always',
                alphabetize: {
                    order: 'asc',
                    caseInsensitive: true,
                },
            },
        ],
        'import/newline-after-import': ['error', { count: 1 }],
        'no-duplicate-imports': 'error',
        'prettier/prettier': 'error',
        'no-empty': ['error', { allowEmptyCatch: true }],
    },
    overrides: [
        {
            files: ['**/*.test.js', '**/specs/**/*.js'],
            env: {
                mocha: true,
            },
            globals: {
                describe: 'readonly',
                it: 'readonly',
                expect: 'readonly',
                request: 'readonly',
            },
        },
    ],
    ignorePatterns: ['node_modules', '*.json', '*.md', '**/node_modules/**', '**/package-lock.json', '**/dist/**', '**/build/**'],
};
