#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative } from 'node:path';

const ROOT = process.cwd();
const IGNORED = [
	/^src\/ui\/tokens\//,
	/^src\/ui\/assets\//,
	/^docs\//,
	/(^|\/)node_modules\//,
	/^dist\//,
	/^generated\//,
	/\.test\.tsx?$/,
	/\.spec\.ts$/,
];
const EXTENSIONS = new Set(['.css', '.ts', '.tsx', '.html']);

const FONT_SIZES = new Set([11, 12, 13, 14, 15, 16, 18, 20, 22, 24, 28, 32, 40, 56]);
const SPACING = /^(gap|row-gap|column-gap|padding|margin)(-(top|right|bottom|left|inline|block))?$/;
const COMMENT_LINE = /^\s*(\/\/|\/\*|\*)/;

const rules = [
	{
		id: 'cor-fora-do-token',
		level: 'erro',
		applies: (file) => /\.(css|tsx?|html)$/.test(file),
		check: (line) => {
			const match = line.match(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/);
			if (!match) return null;
			if (COMMENT_LINE.test(line)) return null;
			return `cor literal ${match[0]} — use var(--token) de src/ui/tokens/tokens.css`;
		},
	},
	{
		id: 'recurso-externo',
		level: 'erro',
		applies: () => true,
		check: (line) => {
			const match = line.match(
				/(url\(|src=|href=|from\s+['"])\s*['"]?(https?:)?\/\/[^'")\s]+/,
			);
			if (!match) return null;
			return 'recurso externo — RNF02/ADR-001: tudo empacotado localmente, nada de CDN ou fonte remota';
		},
	},
	{
		id: 'foco-removido',
		level: 'erro',
		applies: (file) => file.endsWith('.css'),
		check: (line) =>
			/outline\s*:\s*(none|0)\b/.test(line)
				? 'outline removido — o anel de foco é obrigatório (2px var(--focus), offset 2px)'
				: null,
	},
	{
		id: 'tamanho-de-fonte',
		level: 'erro',
		applies: (file) => file.endsWith('.css'),
		check: (line) => {
			const match = line.match(/font-size\s*:\s*(\d+(?:\.\d+)?)px/);
			if (!match) return null;
			const value = Number(match[1]);
			return FONT_SIZES.has(value)
				? null
				: `font-size ${value}px fora da escala — use um token --fs-*`;
		},
	},
	{
		id: 'espacamento',
		level: 'erro',
		applies: (file) => file.endsWith('.css'),
		check: (line) => {
			const bad = [];
			let property = '';
			for (const declaration of line.split(';')) {
				const match = declaration.match(/([a-z-]+)\s*:\s*(.+)/);
				if (!match || !SPACING.test(match[1].trim())) continue;
				for (const part of match[2].matchAll(/(\d+(?:\.\d+)?)px/g)) {
					const value = Number(part[1]);
					if (value % 2 !== 0 || value > 64) {
						bad.push(value);
						property = match[1].trim();
					}
				}
			}
			return bad.length
				? `${property}: ${bad.join('px, ')}px fora da escala de 4px (meio passo de 2px só dentro de componente denso)`
				: null;
		},
	},
	{
		id: 'texto-fora-do-modulo',
		level: 'aviso',
		applies: (file) => file.endsWith('.tsx'),
		check: (line) =>
			/['"`][^'"`]*[áàâãéêíóôõúçÁÉÍÓÚÃÕÂÊÔÇ][^'"`]*['"`]/.test(line) &&
			!COMMENT_LINE.test(line)
				? 'texto em pt-BR no componente — RNF19: tudo em src/ui/texts.ts'
				: null,
	},
];

function toPosix(path) {
	return path.replaceAll('\\', '/');
}

function git(args) {
	return execFileSync('git', args, { encoding: 'utf8' }).split('\n').filter(Boolean);
}

function listFiles() {
	const args = process.argv.slice(2);
	if (args.includes('--changed')) {
		const names = [
			...git(['diff', '--name-only', 'HEAD']),
			...git(['diff', '--cached', '--name-only']),
			...git(['ls-files', '--others', '--exclude-standard']),
		];
		return [...new Set(names.map(toPosix))];
	}
	if (args.length) return args.map(toPosix);
	const found = [];
	const walk = (dir) => {
		for (const name of readdirSync(dir)) {
			const path = join(dir, name);
			if (statSync(path).isDirectory()) {
				if (name !== 'node_modules' && name !== '.git') walk(path);
			} else {
				found.push(toPosix(relative(ROOT, path)));
			}
		}
	};
	walk(existsSync(join(ROOT, 'src')) ? join(ROOT, 'src') : ROOT);
	if (existsSync(join(ROOT, 'index.html'))) found.push('index.html');
	return found;
}

const findings = [];
for (const file of listFiles()) {
	if (!EXTENSIONS.has(extname(file)) || IGNORED.some((p) => p.test(file)) || !existsSync(file)) {
		continue;
	}
	const lines = readFileSync(file, 'utf8').split('\n');
	for (const rule of rules) {
		if (!rule.applies(file)) continue;
		lines.forEach((line, index) => {
			const message = rule.check(line);
			if (message) {
				findings.push({
					file,
					number: index + 1,
					level: rule.level,
					id: rule.id,
					message,
					line: line.trim().slice(0, 100),
				});
			}
		});
	}
}

const errors = findings.filter((finding) => finding.level === 'erro');
if (!findings.length) {
	console.log('design-check: nada fora do design system.');
	process.exit(0);
}

let current = '';
for (const finding of findings) {
	if (finding.file !== current) {
		current = finding.file;
		console.log(`\n${finding.file}`);
	}
	console.log(
		`  ${finding.level === 'erro' ? '✗' : '!'} ${finding.number}  [${finding.id}] ${finding.message}`,
	);
	console.log(`      ${finding.line}`);
}
console.log(`\n${errors.length} erro(s), ${findings.length - errors.length} aviso(s).`);
console.log('Regras: docs/design/componentes.md · tokens: src/ui/tokens/tokens.css');
process.exit(errors.length ? 1 : 0);
