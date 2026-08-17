export default {
  '*.{js,mjs,cjs,jsx,ts,mts,cts,tsx}': [
    'eslint --no-warn-ignored',
    'prettier --check',
  ],
  '*.{json,md,css,html,yml,yaml}': ['prettier --check --ignore-unknown'],
};
