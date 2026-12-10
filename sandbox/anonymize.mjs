// Turns raw .spike/ payloads into committable fixtures in ../fixtures/hooks/<platform>/.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, userInfo } from 'node:os';
import { fileURLToPath } from 'node:url';

const BACKSLASH = String.fromCharCode(92);
const trimSeparator = (path) => (path.endsWith('/') || path.endsWith(BACKSLASH) ? path.slice(0, -1) : path);
const sandbox = trimSeparator(fileURLToPath(new URL('.', import.meta.url)));
const slug = (path) => path.replace(/[^a-zA-Z0-9]/g, '-');
const variants = (path) => [path, path.replaceAll(BACKSLASH, '/'), path.replaceAll('/', BACKSLASH), slug(path)];

const replacements = [
  ...variants(sandbox).map((v, i) => [v, i === 3 ? '-work-sandbox' : '/work/sandbox']),
  ...variants(homedir()).map((v, i) => [v, i === 3 ? '-home-dev' : '/home/dev']),
  [userInfo().username, 'dev'],
];

const clean = (value) => {
  if (typeof value === 'string') {
    return replacements.reduce((s, [from, to]) => s.replaceAll(from, to), value);
  }
  if (Array.isArray(value)) return value.map(clean);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, clean(v)]));
  }
  return value;
};

const scenarios = {
  s1: 'simple', s2: 'parallel', s3: 'background', s4: 'nested', s5: 'interrupted',
};
const out = fileURLToPath(new URL(`../fixtures/hooks/${process.platform}/`, import.meta.url));
mkdirSync(out, { recursive: true });

for (const [run, name] of Object.entries(scenarios)) {
  const dir = new URL(`./.spike/${run}/`, import.meta.url);
  const lines = readdirSync(dir)
    .filter((f) => f.endsWith('.json') && !/-(exec|powershell)\.json$/.test(f))
    .sort()
    .map((f) => {
      const { hook, receivedAt, payload } = JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
      return JSON.stringify(clean({ hook, receivedAt, payload }));
    });
  writeFileSync(`${out}${run}-${name}.jsonl`, lines.join('\n') + '\n');
}
