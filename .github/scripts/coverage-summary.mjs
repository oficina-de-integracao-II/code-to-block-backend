/**
 * Imprime em Markdown a cobertura por módulo, a partir do relatório
 * `json-summary` do Vitest. Usado no resumo do CI.
 */
import { readFileSync } from 'node:fs';
import { relative, sep } from 'node:path';

const METRICS = ['statements', 'branches', 'functions', 'lines'];
const MODULES = ['auth', 'functions', 'projects'];

const { total, ...files } = JSON.parse(
  readFileSync('coverage/coverage-summary.json', 'utf8'),
);

/** Trunca em duas casas, como o relatório do Vitest. */
const percent = (covered, count) => {
  const ratio = count === 0 ? 1 : covered / count;
  return `${(Math.floor(ratio * 10_000) / 100).toFixed(2)}%`;
};

function row(label, entries) {
  const cells = METRICS.map((metric) => {
    const sum = (key) =>
      entries.reduce((acc, entry) => acc + entry[metric][key], 0);
    return percent(sum('covered'), sum('total'));
  });
  return `| ${label} | ${cells.join(' | ')} |`;
}

function moduleEntries(name) {
  const prefix = ['src', name, ''].join(sep);
  return Object.entries(files)
    .filter(([file]) => relative(process.cwd(), file).startsWith(prefix))
    .map(([, entry]) => entry);
}

console.log(
  [
    '## Cobertura dos testes unitários',
    '',
    '| Escopo | Statements | Branches | Funções | Linhas |',
    '|---|---|---|---|---|',
    ...MODULES.map((name) => row(`\`src/${name}/\``, moduleEntries(name))),
    row('**Total**', [total]),
  ].join('\n'),
);
