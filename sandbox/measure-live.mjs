import { randomBytes } from 'node:crypto';
import { chromium } from '@playwright/test';

const BASE = process.env.MEASURE_BASE ?? 'http://localhost:4174';
const ITERATIONS = Number(process.env.MEASURE_ITERATIONS ?? 20);
const ONLY = process.env.MEASURE_ONLY ? process.env.MEASURE_ONLY.split(',') : null;
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const PROJECT = 'loja/.claude';
const EVENTS = `${PROJECT}/agent-vision/events`;
const TOKENS = { input: 1200, output: 300, cacheRead: 8000, cacheWrite: 500 };

function ulid(time) {
	let remaining = time;
	let prefix = '';
	for (let index = 0; index < 10; index += 1) {
		prefix = ALPHABET.charAt(remaining % 32) + prefix;
		remaining = Math.floor(remaining / 32);
	}
	return (
		prefix +
		Array.from(randomBytes(16), (byte) => ALPHABET.charAt(byte % 32)).join('')
	);
}

function line(session, time, detail) {
	return `${JSON.stringify({
		v: 1,
		id: ulid(time),
		time: new Date(time).toISOString(),
		source: 'claude-code',
		collector: '0.0.0',
		session,
		...detail,
	})}\n`;
}

function sessionText({ session, startMs, endMs, calls, running }) {
	const parts = [line(session, startMs, { event: 'session_start', reason: 'startup' })];
	const step = (endMs - startMs) / (calls + 1);
	for (let index = 0; index < calls; index += 1) {
		const time = Math.floor(startMs + (index + 1) * step);
		const promptId = `p${Math.floor(index / 20)}`;
		if (index % 20 === 0) {
			parts.push(line(session, time - 5, { event: 'request', auto: false, promptId }));
		}
		const agentId = `${session}-a${index}`;
		const toolUseId = `tool-${agentId}`;
		const agentType = ['alpha', 'beta', 'gamma'][index % 3];
		const callerId = index % 5 === 4 ? `${session}-a${index - 1}` : null;
		parts.push(
			line(session, time, {
				event: 'agent_call',
				toolUseId,
				agentType,
				callerId,
				description: `Tarefa sintetica ${index}`,
				promptId,
			}),
			line(session, time + 1, { event: 'agent_link', toolUseId, agentId, agentType }),
			line(session, time + 2, { event: 'agent_start', agentId, agentType, promptId }),
		);
		if (index < calls - running) {
			parts.push(
				line(session, time + 3 + Math.floor(step / 2), {
					event: 'agent_stop',
					agentId,
					tokens: TOKENS,
				}),
			);
		}
	}
	return parts.join('');
}

async function appendText(page, path, text) {
	return page.evaluate(
		async ([target, content]) => {
			const parts = target.split('/');
			const name = parts.pop();
			let directory = await navigator.storage.getDirectory();
			for (const part of parts) directory = await directory.getDirectoryHandle(part, { create: true });
			const file = await directory.getFileHandle(name, { create: true });
			const size = (await file.getFile()).size;
			const writable = await file.createWritable({ keepExistingData: true });
			await writable.write({ type: 'write', position: size, data: content });
			await writable.close();
			return Date.now();
		},
		[path, text],
	);
}

async function appendChunked(page, path, text) {
	const chunk = 2_000_000;
	for (let offset = 0; offset < text.length; offset += chunk) {
		await appendText(page, path, text.slice(offset, offset + chunk));
	}
}

const WORKER_PRELUDE = `
self.__m = { polls: [], first: null, openAt: null, pollStart: null };
const nativeSet = self.setTimeout;
self.setTimeout = function (fn, ms, ...rest) {
	if (ms === 2000) {
		if (self.__m.pollStart !== null) {
			self.__m.polls.push(performance.now() - self.__m.pollStart);
			self.__m.pollStart = null;
		}
		return nativeSet.call(self, () => {
			self.__m.pollStart = performance.now();
			fn(...rest);
		}, ms);
	}
	return nativeSet.call(self, fn, ms, ...rest);
};
self.addEventListener('message', (event) => {
	if (event.data && event.data.type === 'open') {
		self.__m.openAt = performance.now();
		self.__m.pollStart = self.__m.openAt;
	}
});
const nativePost = self.postMessage.bind(self);
self.postMessage = function (message, ...rest) {
	if (self.__m.first === null && self.__m.openAt !== null) {
		self.__m.first = performance.now() - self.__m.openAt;
	}
	return nativePost(message, ...rest);
};
`;

const PAGE_PRELUDE = () => {
	window.__long = [];
	window.__clicks = [];
	window.__shown = null;
	try {
		new PerformanceObserver((list) => {
			for (const entry of list.getEntries()) {
				window.__long.push({ start: entry.startTime, duration: entry.duration });
			}
		}).observe({ type: 'longtask', buffered: true });
	} catch {
		window.__long = null;
	}
	document.addEventListener('click', () => window.__clicks.push(performance.now()), true);
	new MutationObserver(() => {
		if (window.__shown === null && document.querySelector('[data-call-id]')) {
			window.__shown = performance.now();
		}
	}).observe(document, { childList: true, subtree: true });
	Reflect.set(window, 'showDirectoryPicker', async () => {
		let directory = await navigator.storage.getDirectory();
		for (const part of sessionStorage.getItem('qa-pick').split('/')) {
			directory = await directory.getDirectoryHandle(part);
		}
		return directory;
	});
};

function percentile(values, fraction) {
	if (values.length === 0) return null;
	const sorted = [...values].sort((a, b) => a - b);
	return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)];
}

function round(value) {
	return value === null ? null : Math.round(value * 10) / 10;
}

function stats(values) {
	return {
		n: values.length,
		p50: round(percentile(values, 0.5)),
		p95: round(percentile(values, 0.95)),
		max: round(values.length ? Math.max(...values) : null),
	};
}

async function seedBasics(page, populate) {
	await page.goto(`${BASE}/`);
	await page.getByText(/Nenhum projeto ainda/).waitFor();
	for (const name of ['alpha', 'beta', 'gamma']) {
		await appendText(page, `${PROJECT}/agents/${name}.md`, `---\nname: ${name}\n---\nsintetico\n`);
	}
	await populate(page);
	await page.evaluate(() => sessionStorage.setItem('qa-pick', 'loja/.claude'));
	await page.getByRole('button', { name: 'Abrir escritório' }).click();
	await page.getByRole('textbox', { name: 'Nome do projeto' }).fill('loja');
	await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
	await page.getByRole('article', { name: 'loja' }).waitFor();
}

async function latencyRun(page, count) {
	const values = [];
	for (let index = 0; index < count; index += 1) {
		await page.waitForTimeout(Math.floor(Math.random() * 2000));
		const agentId = `lat-${index}`;
		const now = Date.now();
		const text =
			line('s-live', now, {
				event: 'agent_call',
				toolUseId: `tool-${agentId}`,
				agentType: 'alpha',
				callerId: null,
				description: `Latencia ${index}`,
				promptId: 'p-lat',
			}) +
			line('s-live', now + 1, {
				event: 'agent_link',
				toolUseId: `tool-${agentId}`,
				agentId,
				agentType: 'alpha',
			}) +
			line('s-live', now + 2, { event: 'agent_start', agentId, agentType: 'alpha', promptId: 'p-lat' });
		const wrote = await appendText(page, `${EVENTS}/s-live.jsonl`, text);
		const arrived = await page.evaluate(
			(id) =>
				new Promise((resolve) => {
					const done = () => resolve(Date.now());
					if (document.querySelector(`[data-call-id="${id}"]`)) return done();
					const observer = new MutationObserver(() => {
						if (document.querySelector(`[data-call-id="${id}"]`)) {
							observer.disconnect();
							done();
						}
					});
					observer.observe(document, { childList: true, subtree: true });
				}),
			agentId,
		);
		values.push(arrived - wrote);
	}
	return values;
}

async function runScenario(browser, scenario) {
	const context = await browser.newContext({ locale: 'pt-BR' });
	await context.addInitScript(PAGE_PRELUDE);
	await context.route(/\/assets\/live\.worker[^/]*\.js/, async (route) => {
		const response = await route.fetch();
		await route.fulfill({ response, body: `${WORKER_PRELUDE}\n${await response.text()}` });
	});
	const page = await context.newPage();
	const bytes = { total: 0 };
	await seedBasics(page, async (target) => {
		const files = scenario.files();
		for (const [path, text] of files) {
			bytes.total += Buffer.byteLength(text);
			await appendChunked(target, `${EVENTS}/${path}`, text);
		}
	});
	await page.getByRole('link', { name: 'Configurar monitoramento' }).click();
	const created = page.waitForEvent('worker');
	await page
		.getByRole('navigation', { name: 'Seções' })
		.getByRole('link', { name: 'Ao vivo', exact: true })
		.click();
	const worker = await created;
	await page.waitForFunction(() => window.__shown !== null, null, { timeout: 180_000 });
	const marks = await page.evaluate(() => {
		const click = window.__clicks.filter((time) => time <= window.__shown).at(-1);
		return { click, shown: window.__shown };
	});
	const firstRender = marks.shown - marks.click;
	await page.waitForTimeout(6000);
	const latencies = scenario.latency ? await latencyRun(page, ITERATIONS) : [];
	await page.waitForTimeout(2500);
	const metrics = await worker.evaluate(() => ({
		first: self.__m.first,
		polls: self.__m.polls,
		heap: performance.memory ? performance.memory.usedJSHeapSize : null,
	}));
	const main = await page.evaluate(() => ({
		long: window.__long,
		heap: performance.memory ? performance.memory.usedJSHeapSize : null,
		nodes: document.querySelectorAll('[data-call-id]').length,
	}));
	await context.close();
	const since = (entry) => entry.start >= marks.click;
	const longDurations = main.long ? main.long.filter(since).map((entry) => entry.duration) : null;
	const loadDurations = main.long
		? main.long.filter((entry) => since(entry) && entry.start < marks.shown + 1000).map((entry) => entry.duration)
		: null;
	const steadyDurations = main.long
		? main.long.filter((entry) => entry.start >= marks.shown + 1000).map((entry) => entry.duration)
		: null;
	const summary = (values) =>
		values && {
			count: values.length,
			maxMs: round(values.length ? Math.max(...values) : 0),
			totalMs: round(values.reduce((sum, value) => sum + value, 0)),
		};
	const [firstPoll, ...rest] = metrics.polls;
	return {
		scenario: scenario.name,
		eventBytes: bytes.total,
		firstRenderMs: round(firstRender),
		workerFirstUpdateMs: round(metrics.first),
		workerFirstPollMs: round(firstPoll),
		workerPollsAfterFirst: stats(rest),
		mainLongTasksSinceOpen: summary(longDurations),
		mainLongTasksWhileOpening: summary(loadDurations),
		mainLongTasksSteady: summary(steadyDurations),
		latencyMs: scenario.latency ? stats(latencies) : null,
		latencyOver3000: latencies.filter((value) => value > 3000).length,
		workerHeapMB: metrics.heap && round(metrics.heap / 1048576),
		mainHeapMB: main.heap && round(main.heap / 1048576),
		callButtonsInDom: main.nodes,
	};
}

function active(calls, running = 3) {
	const now = Date.now();
	return [
		[
			's-live.jsonl',
			sessionText({
				session: 's-live',
				startMs: now - 25 * 60_000,
				endMs: now - 3000,
				calls,
				running,
			}),
		],
	];
}

const scenarios = [
	{ name: 'baseline-8-calls', latency: true, files: () => active(8, 2) },
	{ name: 'active-500-calls', latency: true, files: () => active(500) },
	{ name: 'active-5000-calls', latency: true, files: () => active(5000) },
	{ name: 'active-25000-calls', latency: false, files: () => active(25000) },
	{
		name: 'history-400-files',
		latency: true,
		files: () => {
			const now = Date.now();
			const files = active(8, 2);
			for (let index = 0; index < 400; index += 1) {
				files.push([
					`old-${index}.jsonl`,
					sessionText({
						session: `old-${index}`,
						startMs: now - 6 * 3_600_000 - index * 60_000,
						endMs: now - 5 * 3_600_000 - index * 60_000,
						calls: 125,
						running: 0,
					}),
				]);
			}
			return files;
		},
	},
];

const browser = await chromium.launch();
const version = browser.version();
const results = [];
for (const scenario of scenarios) {
	if (ONLY && !ONLY.includes(scenario.name)) continue;
	try {
		results.push(await runScenario(browser, scenario));
	} catch (error) {
		results.push({ scenario: scenario.name, error: String(error).slice(0, 300) });
	}
	console.log(JSON.stringify(results.at(-1)));
}
await browser.close();
console.log(JSON.stringify({ chrome: version, node: process.version, platform: process.platform }));
