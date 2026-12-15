#!/usr/bin/env node
import { isAbsolute, relative, resolve } from 'node:path';

const LEAD = 'tech-lead-agent';
const QA = 'qa-engineer-agent';
const DEVOPS = 'devops-engineer-agent';
const REVIEWERS = new Set([
	'code-reviewer-agent',
	'security-reviewer-agent',
	'design-reviewer-agent',
]);

const OWNERS = [
	[
		QA,
		/\.(test|spec)\.[cm]?[jt]sx?$|^(e2e|fixtures|sandbox)\/|^vitest\.setup\.ts$|^docs\/refinements\/manual-test-[^/]*\.md$/,
	],
	[LEAD, /^\.claude\/|^(claude|team)\.md$|^docs\/refinements\/implementation-plan\.md$/],
	['architect-agent', /^docs\/adr\/|^docs\/refinements\/architecture\.md$/],
	[
		'integration-engineer-agent',
		/^src\/(collector|contract|application\/install|adapters\/claude-code)\//,
	],
	['web-engineer-agent', /^(src|docs\/prototypes)\/|^index\.html$/],
	[
		DEVOPS,
		/^(\.github|scripts)\/|^(package(-lock)?\.json|\.nvmrc|eslint\.config\.js|tsconfig[^/]*\.json|(vite|vitest|playwright)\.config\.ts|csp\.ts|vercel\.json|\.gitignore|\.gitattributes|\.editorconfig|\.prettierignore|\.prettierrc\.json)$/,
	],
];

const GUARD_FILES = /^\.claude\/(settings[^/]*\.json$|hooks\/)/;

const GIT_WRITES = new Set([
	'add',
	'am',
	'apply',
	'branch',
	'checkout',
	'cherry-pick',
	'clean',
	'commit',
	'merge',
	'mv',
	'pull',
	'push',
	'rebase',
	'reset',
	'restore',
	'revert',
	'rm',
	'stash',
	'switch',
	'tag',
	'update-index',
	'worktree',
]);

const NPM_INSTALLS = new Set(['add', 'ci', 'i', 'install', 'remove', 'uninstall', 'update']);

const REVIEWER_WRITES = new Set(['cp', 'mkdir', 'mv', 'rm', 'rmdir', 'tee', 'touch', 'truncate']);

class Verdict extends Error {
	constructor(decision, reason) {
		super(reason);
		this.decision = decision;
	}
}

const deny = (reason) => {
	throw new Verdict('deny', reason);
};

const ask = (reason) => {
	throw new Verdict('ask', reason);
};

const toNative = (path) =>
	process.platform === 'win32' ? path.replace(/^\/([a-zA-Z])\//, '$1:/') : path;

const insideRepo = (root, base, path) => {
	const rel = relative(root, resolve(base, toNative(path))).replaceAll('\\', '/');
	return rel === '' || rel.startsWith('../') || rel === '..' || isAbsolute(rel)
		? null
		: rel.toLowerCase();
};

const ownerOf = (rel) => OWNERS.find(([, pattern]) => pattern.test(rel))?.[0] ?? null;

const checkPath = (agent, root, base, path) => {
	if (path.includes('$')) {
		ask(`Destino com variável, não dá para conferir o dono: ${path}`);
	}
	const rel = insideRepo(root, base, path);
	if (rel === null) {
		return;
	}
	const owner = ownerOf(rel);
	if (owner === null) {
		if (REVIEWERS.has(agent)) {
			deny(`${agent} só lê.`);
		}
		ask(`${rel} não tem agente dono. Só o usuário libera.`);
	}
	if (owner !== agent) {
		deny(`${rel} pertence ao ${owner}. ${agent} não pode escrever. Devolva ao tech lead.`);
	}
	if (GUARD_FILES.test(rel)) {
		ask(`${rel} altera a própria trava de permissões.`);
	}
};

const stripHeredocs = (command) =>
	command.replace(/<<-?\s*(['"]?)(\w+)\1([^\n]*)\n[\s\S]*?\n\s*\2(?=\n|$)/g, '$3');

const segmentsOf = (command) => {
	const segments = [];
	let words = [];
	let redirects = [];
	let word = '';
	let started = false;
	let quote = '';
	let redirecting = false;
	const endWord = () => {
		if (!started) {
			return;
		}
		(redirecting ? redirects : words).push(word);
		redirecting = false;
		word = '';
		started = false;
	};
	const endSegment = () => {
		endWord();
		if (words.length > 0 || redirects.length > 0) {
			segments.push({ words, redirects });
		}
		words = [];
		redirects = [];
	};
	const text = stripHeredocs(command);
	for (let index = 0; index < text.length; index += 1) {
		const char = text[index];
		if (quote !== '') {
			if (char === quote) {
				quote = '';
			} else {
				word += char;
			}
		} else if (char === '"' || char === "'") {
			quote = char;
			started = true;
		} else if (char === '>') {
			if (/^\d$/.test(word)) {
				word = '';
				started = false;
			}
			endWord();
			if (text[index + 1] === '&') {
				index += 2;
			} else {
				redirecting = true;
				if (text[index + 1] === '>') {
					index += 1;
				}
			}
		} else if (char === ';' || char === '\n' || char === '|' || char === '&') {
			endSegment();
		} else if (char === '(' || char === ')') {
			endWord();
		} else if (/\s/.test(char)) {
			endWord();
		} else {
			word += char;
			started = true;
		}
	}
	endSegment();
	return segments;
};

const SAFE_PUSH =
	/^\s*(cd [^;&|<>$`\n]+ && )?git push( -u| --set-upstream)? origin feature\/phase-([0-4]|5b?|[67])(-[a-z0-9]+){1,4}( 2>&1)?\s*$/;

const PUBLISHES =
	/\bgit(\.exe)?\b[\s\S]*\b(push|send-pack)\b|\bgh(\.exe)?\b[\s\S]*\b(merge|api)\b/i;

const checkPublish = (agent, command) => {
	const text = command.replace(/[\\`]\r?\n/g, '').replace(/["'`^]/g, '');
	const forms = [text.replaceAll('\\', ''), text.replaceAll('\\', '/')];
	if (!forms.some((form) => PUBLISHES.test(form))) {
		return;
	}
	if (agent !== LEAD) {
		deny(`Push e merge são só do ${LEAD}.`);
	}
	if (!SAFE_PUSH.test(command)) {
		deny(
			'Só é aceito "git push [-u] origin feature/phase-...". Push na master e merge de PR são proibidos.',
		);
	}
	ask('Push exige aprovação do usuário para este push.');
};

const checkGit = (agent, args) => {
	let index = 0;
	while (args[index]?.startsWith('-')) {
		index += /^(-C|-c|--git-dir|--work-tree|--namespace)$/.test(args[index]) ? 2 : 1;
	}
	const subcommand = args[index];
	const rest = args.slice(index + 1);
	const listsOnly =
		(subcommand === 'branch' || subcommand === 'tag') &&
		rest.every((arg) => /^(-a|-r|-v|-vv|-l|--list|--show-current|--all)$/.test(arg));
	const readsStash = subcommand === 'stash' && /^(list|show)$/.test(rest[0] ?? '');
	if (!GIT_WRITES.has(subcommand) || listsOnly || readsStash) {
		return;
	}
	if (agent !== LEAD) {
		deny(`git ${subcommand} é só do ${LEAD}.`);
	}
};

const checkFixers = (agent, root, base, words) => {
	const tool = words.findIndex((word) => /(^|\/)(prettier|eslint)(\.cmd|\.c?js)?$/.test(word));
	if (tool === -1) {
		return;
	}
	const args = words.slice(tool + 1);
	if (!args.some((arg) => arg === '--write' || arg === '-w' || arg === '--fix')) {
		return;
	}
	if (REVIEWERS.has(agent)) {
		deny(`${agent} só lê.`);
	}
	const files = args.filter((arg) => !arg.startsWith('-'));
	if (files.length === 0 || files.some((file) => file.includes('*') || !/\.\w+$/.test(file))) {
		deny('Formate só os próprios arquivos, listados um a um.');
	}
	files.forEach((file) => checkPath(agent, root, base, file));
};

const targetsOf = (name, args) => {
	const plain = args.filter((arg) => !arg.startsWith('-'));
	if (name === 'rm' || name === 'mv' || name === 'tee' || name === 'touch') {
		return plain;
	}
	if (name === 'cp') {
		return plain.slice(-1);
	}
	if (name === 'sed' && args.some((arg) => arg.startsWith('-i'))) {
		return plain.slice(1);
	}
	return [];
};

const checkCommand = (agent, root, cwd, command) => {
	checkPublish(agent, command);
	let base = cwd;
	for (const { words, redirects } of segmentsOf(command)) {
		const start = words.findIndex((word) => !/^\w+=/.test(word));
		const [name = '', ...args] = start === -1 ? [] : words.slice(start);
		if (name === 'cd' && args[0] !== undefined) {
			base = resolve(base, toNative(args[0]));
		}
		const files = redirects.filter((target) => target !== '/dev/null');
		if (REVIEWERS.has(agent)) {
			if (REVIEWER_WRITES.has(name) || (name === 'sed' && targetsOf(name, args).length > 0)) {
				deny(`${agent} só lê.`);
			}
		}
		[...files, ...targetsOf(name, args)].forEach((file) => checkPath(agent, root, base, file));
		if (/(^|\/)git(\.exe)?$/i.test(name)) {
			checkGit(agent, args);
		}
		if (name === 'npm') {
			const changes =
				NPM_INSTALLS.has(args[0]) || (args[0] === 'audit' && args.includes('fix'));
			if (changes && agent !== DEVOPS) {
				deny(`Dependências e lockfile são só do ${DEVOPS}.`);
			}
			if (args[0] === 'run' && args[1] === 'format') {
				deny('npm run format reescreve arquivos de outros donos. Formate só os seus.');
			}
		}
		checkFixers(agent, root, base, words);
	}
};

const emit = (decision, reason) => {
	process.stdout.write(
		JSON.stringify({
			hookSpecificOutput: {
				hookEventName: 'PreToolUse',
				permissionDecision: decision,
				permissionDecisionReason: reason,
			},
		}),
	);
};

const readInput = async () => {
	const chunks = [];
	for await (const chunk of process.stdin) {
		chunks.push(chunk);
	}
	return JSON.parse(Buffer.concat(chunks).toString('utf8'));
};

try {
	const input = await readInput();
	const agent = input.agent_type ?? (input.agent_id ? 'desconhecido' : LEAD);
	const cwd = input.cwd ?? process.cwd();
	const root = process.env.CLAUDE_PROJECT_DIR ?? cwd;
	const tool = input.tool_input ?? {};
	if (input.tool_name === 'Bash' || input.tool_name === 'PowerShell') {
		checkCommand(agent, root, cwd, tool.command ?? '');
	} else {
		checkPath(agent, root, cwd, tool.file_path ?? tool.notebook_path ?? '');
	}
} catch (error) {
	if (error instanceof Verdict) {
		emit(error.decision, error.message);
	} else {
		emit('deny', `Trava de permissões falhou: ${error.message}`);
	}
}
