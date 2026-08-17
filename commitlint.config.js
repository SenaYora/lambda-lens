export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'scope-enum': [
      2,
      'always',
      ['core', 'diagram', 'transpiler', 'app', 'docs', 'repo', 'deps'],
    ],
  },
};
