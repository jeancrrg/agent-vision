import type { BrowserContext, Locator, Page, Worker as PageWorker } from '@playwright/test';
import {
	addLiveProject,
	agentFiles,
	appendText,
	callStartLines,
	callStopLine,
	counters,
	emptyTitle,
	errorTitle,
	EVENTS_FOLDER,
	eventLine,
	goToLive,
	holdsWithout,
	injectListingFailure,
	leaveLive,
	node,
	PROJECT_FOLDER,
	REALTIME_MS,
	removeEntry,
	sequence,
	sessionLines,
	setVisibility,
	showTab,
	team,
	tree,
	useDarkTheme,
} from './live-real-harness';
import {
	choose,
	openOffice,
	readDisk,
	replaceDirectoryPicker,
	seed,
	type Disk,
} from './projects-harness';
import { expect, expectNoSeriousViolations, test } from './support';

const SESSION: string = 's-real';
const EVENTS_FILE: string = `${EVENTS_FOLDER}/${SESSION}.jsonl`;
const TOKENS: { input: number; output: number; cacheRead: number; cacheWrite: number } = {
	input: 1000,
	output: 500,
	cacheRead: 2000,
	cacheWrite: 500,
};

function runningSession(): string {
	return (
		sessionLines(SESSION, 120, 'p1') +
		callStartLines({
			session: SESSION,
			agentId: 'a1',
			agentType: 'alpha',
			callerId: null,
			description: 'Mapear o fluxo real',
			secondsAgo: 100,
			promptId: 'p1',
		}) +
		callStopLine(SESSION, 'a1', 40, TOKENS) +
		callStartLines({
			session: SESSION,
			agentId: 'a2',
			agentType: 'alpha',
			callerId: null,
			description: 'Revisar a entrega real',
			secondsAgo: 60,
			promptId: 'p1',
		}) +
		callStartLines({
			session: SESSION,
			agentId: 'a3',
			agentType: 'beta',
			callerId: 'a2',
			description: 'Conferir o resultado real',
			secondsAgo: 30,
			promptId: 'p1',
		})
	);
}

async function openLiveWithSession(context: BrowserContext, page: Page): Promise<void> {
	await addLiveProject(context, page, { [EVENTS_FILE]: runningSession() });
	await goToLive(page);
	await expect(tree(page)).toBeVisible();
}

test('should show the team, tree and sequence from the real folder when the worker reads it', async ({
	context,
	page,
}: {
	context: BrowserContext;
	page: Page;
}): Promise<void> => {
	await addLiveProject(context, page, { [EVENTS_FILE]: runningSession() });
	const before: Disk = await readDisk(page);
	const created: Promise<PageWorker> = page.waitForEvent('worker');

	await goToLive(page);

	const worker: PageWorker = await created;
	expect(worker.url()).toMatch(/live\.worker/);
	await expect(tree(page)).toBeVisible();
	await expect(counters(page)).toHaveText(['2 ativos', '3 chamadas', '4,0 mil tokens']);
	await expect(tree(page).getByRole('treeitem')).toHaveText([
		/^orquestrador/,
		/^alpha.*Mapear o fluxo real/,
		/^alpha.*Revisar a entrega real/,
		/^beta.*Conferir o resultado real/,
	]);
	await expect(node(page, 'Mapear o fluxo real')).toContainText('Concluído');
	await expect(node(page, 'Mapear o fluxo real')).toContainText('4,0 mil tokens');
	await expect(node(page, 'Revisar a entrega real')).toContainText('Ativo');
	await showTab(page, 'Sequência');
	await expect(sequence(page).getByRole('button')).toHaveText([
		/^1\s*alpha.*Mapear o fluxo real/,
		/^2\s*alpha.*Revisar a entrega real/,
		/^3\s*beta.*Conferir o resultado real.*via alpha.*aninhada/,
	]);
	await expect(team(page).getByRole('group', { name: 'Nunca chamados · 1' })).toContainText(
		/gamma\s*Na área de descanso/,
	);
	await expect(team(page).getByRole('button', { name: /^beta/ })).toContainText(
		'Conferir o resultado real',
	);
	expect(page.workers()).toHaveLength(1);
	expect(await readDisk(page)).toEqual(before);
});

test('should show new events within three seconds when they are appended while the screen is open', async ({
	context,
	page,
}: {
	context: BrowserContext;
	page: Page;
}): Promise<void> => {
	const session: string = 's-tempo';
	const file: string = `${EVENTS_FOLDER}/${session}.jsonl`;
	await addLiveProject(context, page, {
		[file]:
			sessionLines(session, 30, 'p1') +
			callStartLines({
				session,
				agentId: 'a1',
				agentType: 'alpha',
				callerId: null,
				description: 'Primeira tarefa',
				secondsAgo: 20,
				promptId: 'p1',
			}),
	});
	await goToLive(page);
	await expect(node(page, 'Primeira tarefa')).toContainText('Ativo');
	await expect(counters(page)).toHaveText(['1 ativo', '1 chamada', '0 tokens']);
	const log: Locator = page.getByRole('log');

	await appendText(page, file, callStopLine(session, 'a1', 0, TOKENS));
	await expect(node(page, 'Primeira tarefa')).toContainText('Concluído', {
		timeout: REALTIME_MS,
	});
	await expect(counters(page).nth(2)).toHaveText('4,0 mil tokens');
	await expect(log).toContainText('alpha concluiu');
	const toast: Locator = page.getByRole('status').filter({ hasText: 'ding!' });
	await expect(toast).toContainText(/alpha.*Terminou em/);
	await expect(toast).toHaveAttribute('aria-live', 'off');
	await expect(
		page.locator('[aria-live="polite"]').filter({ hasText: 'alpha concluiu' }),
	).toHaveCount(1);
	await toast.getByRole('button', { name: 'Dispensar aviso' }).click();
	await expect(toast).toHaveCount(0);

	await appendText(
		page,
		file,
		callStartLines({
			session,
			agentId: 'b1',
			agentType: 'beta',
			callerId: null,
			description: 'Tarefa paralela beta',
			secondsAgo: 0,
			promptId: 'p1',
		}) +
			callStartLines({
				session,
				agentId: 'g1',
				agentType: 'gamma',
				callerId: null,
				description: 'Tarefa paralela gamma',
				secondsAgo: 0,
				promptId: 'p1',
			}),
	);
	await expect(node(page, 'Tarefa paralela gamma')).toContainText('Ativo', {
		timeout: REALTIME_MS,
	});
	await expect(node(page, 'Tarefa paralela beta')).toContainText('Ativo');
	await showTab(page, 'Sequência');
	await expect(sequence(page).getByRole('list', { name: 'em paralelo' })).toHaveCount(0);
	await expect(sequence(page).getByRole('button', { name: /em paralelo/ })).toHaveText([
		/Tarefa paralela (beta|gamma).*em paralelo/,
		/Tarefa paralela (beta|gamma).*em paralelo/,
	]);
	await expect(
		sequence(page).getByRole('button').filter({ hasText: 'Primeira tarefa' }),
	).not.toContainText('em paralelo');
	await expect(counters(page).first()).toHaveText('2 ativos');
	await expect(log).toContainText('beta começou');

	await appendText(
		page,
		file,
		callStartLines({
			session,
			agentId: 'n1',
			agentType: 'alpha',
			callerId: 'b1',
			description: 'Subagente aninhado',
			secondsAgo: 0,
			promptId: 'p1',
		}),
	);
	await expect(
		sequence(page).getByRole('button').filter({ hasText: 'Subagente aninhado' }),
	).toContainText('via beta', { timeout: REALTIME_MS });
	await expect(
		sequence(page).getByRole('button').filter({ hasText: 'Subagente aninhado' }),
	).toContainText('aninhada');

	await showTab(page, 'Árvore');

	await appendText(page, file, callStopLine(session, 'n1', 0, null));
	await expect(node(page, 'Subagente aninhado')).toContainText('tokens indisponíveis', {
		timeout: REALTIME_MS,
	});
	await expectNoSeriousViolations(page);
});

test('should mark the call without signal with icon and text when the session is silent for 15 minutes', async ({
	context,
	page,
}: {
	context: BrowserContext;
	page: Page;
}): Promise<void> => {
	const session: string = 's-silencio';
	await addLiveProject(context, page, {
		[`${EVENTS_FOLDER}/${session}.jsonl`]:
			sessionLines(session, 1200, 'p1') +
			callStartLines({
				session,
				agentId: 'a1',
				agentType: 'alpha',
				callerId: null,
				description: 'Tarefa sem resposta',
				secondsAgo: 1190,
				promptId: 'p1',
			}),
	});

	await goToLive(page);

	await expect(node(page, 'Tarefa sem resposta')).toContainText('Sem sinal');
	const lost: Locator = counters(page).filter({ hasText: 'sem sinal' });
	await expect(lost).toHaveText('1 sem sinal');
	await expect(lost.locator('svg')).toHaveCount(1);
	await expect(counters(page).first()).toHaveText('0 ativos');
	await expect(
		team(page)
			.getByRole('group', { name: 'Sem sinal · 1' })
			.getByRole('button', { name: /^alpha/ }),
	).toContainText(/Último evento há/);
	await expectNoSeriousViolations(page);
});

test('should show the empty state and not an error when the folder has no events', async ({
	context,
	page,
}: {
	context: BrowserContext;
	page: Page;
}): Promise<void> => {
	await addLiveProject(context, page, {});

	await goToLive(page);

	await expect(emptyTitle(page)).toBeVisible();
	await expect(errorTitle(page)).toHaveCount(0);
	await expect(page.getByRole('alert')).toHaveCount(0);

	await appendText(
		page,
		EVENTS_FILE,
		sessionLines(SESSION, 5, 'p1') +
			callStartLines({
				session: SESSION,
				agentId: 'a1',
				agentType: 'alpha',
				callerId: null,
				description: 'Primeira chamada do dia',
				secondsAgo: 2,
				promptId: 'p1',
			}),
	);
	await expect(node(page, 'Primeira chamada do dia')).toBeVisible({ timeout: REALTIME_MS });
	await expect(emptyTitle(page)).toHaveCount(0);
});

for (const theme of ['light', 'dark'] as const) {
	test(`should have no serious accessibility violations when the screen has data and the theme is ${theme}`, async ({
		context,
		page,
	}: {
		context: BrowserContext;
		page: Page;
	}): Promise<void> => {
		await openLiveWithSession(context, page);
		if (theme === 'dark') await useDarkTheme(page);
		await expect(page.locator('html')).toHaveAttribute('data-theme', theme);

		await expectNoSeriousViolations(page);

		await node(page, 'Mapear o fluxo real').click();
		await expect(page.getByRole('dialog', { name: 'Detalhes de alpha' })).toBeVisible();
		await expectNoSeriousViolations(page);
	});

	test(`should have no serious accessibility violations when the screen is empty and the theme is ${theme}`, async ({
		context,
		page,
	}: {
		context: BrowserContext;
		page: Page;
	}): Promise<void> => {
		await addLiveProject(context, page, {});
		await goToLive(page);
		await expect(emptyTitle(page)).toBeVisible();
		if (theme === 'dark') await useDarkTheme(page);
		await expect(page.locator('html')).toHaveAttribute('data-theme', theme);

		await expectNoSeriousViolations(page);
	});
}

test('should refuse a folder not named .claude without starting the worker when the project is added', async ({
	context,
	page,
}: {
	context: BrowserContext;
	page: Page;
}): Promise<void> => {
	await replaceDirectoryPicker(context);
	await page.goto('/');
	await expect(page.getByText(/Nenhum projeto ainda/)).toBeVisible();
	await seed(page, { ...agentFiles('alpha'), 'dados/agents/alpha.md': 'sintético' });
	await choose(page, 'dados');

	await openOffice(page).click();

	await expect(page.getByRole('alert')).toContainText('não foi aceita e nada dela foi lido');
	expect(page.workers()).toHaveLength(0);
});

test('should answer with an error when the worker receives a handle not named .claude', async ({
	context,
	page,
}: {
	context: BrowserContext;
	page: Page;
}): Promise<void> => {
	await openLiveWithSession(context, page);
	await seed(page, { 'dados/agents/alpha.md': 'sintético' });
	const url: string | undefined = page.workers()[0]?.url();
	expect(url).toBeDefined();

	const answer: unknown = await page.evaluate(async (script: string): Promise<unknown> => {
		const root: FileSystemDirectoryHandle = await navigator.storage.getDirectory();
		const other: FileSystemDirectoryHandle = await root.getDirectoryHandle('dados');
		const probe: Worker = new Worker(script, { type: 'module' });
		const reply: Promise<unknown> = new Promise<unknown>(
			(resolve: (value: unknown) => void) => {
				probe.onmessage = (event: MessageEvent<unknown>): void => resolve(event.data);
			},
		);
		probe.postMessage({ type: 'open', handle: other });
		const data: unknown = await reply;
		probe.terminate();
		return data;
	}, url ?? '');

	expect(answer).toEqual({ type: 'update', update: { status: 'error' } });
});

test('should pause the reading when the tab is hidden and resume it when the tab is visible again', async ({
	context,
	page,
}: {
	context: BrowserContext;
	page: Page;
}): Promise<void> => {
	await openLiveWithSession(context, page);
	await expect(node(page, 'Conferir o resultado real')).toBeVisible();

	await setVisibility(page, 'hidden');
	await appendText(
		page,
		EVENTS_FILE,
		callStartLines({
			session: SESSION,
			agentId: 'a4',
			agentType: 'gamma',
			callerId: null,
			description: 'Chamada durante a pausa',
			secondsAgo: 0,
			promptId: 'p1',
		}),
	);

	expect(await holdsWithout(page, 'Chamada durante a pausa', 3500)).toBe(true);

	await setVisibility(page, 'visible');

	await expect(node(page, 'Chamada durante a pausa')).toBeVisible({ timeout: REALTIME_MS });
});

test('should keep the screen working when files have invalid names or invalid lines', async ({
	context,
	page,
}: {
	context: BrowserContext;
	page: Page;
}): Promise<void> => {
	const valid: string =
		'{quebrado\n{"v":1}\n[]\ntexto solto\n\n' +
		runningSession() +
		'{"v":1,"id":"x","event":"request"}\n';
	await addLiveProject(context, page, {
		[EVENTS_FILE]: valid,
		[`${EVENTS_FOLDER}/notas.txt`]: 'não é evento',
		[`${EVENTS_FOLDER}/MAIUSCULA.JSONL`]: runningSession(),
		[`${EVENTS_FOLDER}/pasta.jsonl/`]: '',
		[`${EVENTS_FOLDER}/binario.jsonl`]: [0xff, 0xfe, 0x00, 0x0a, 0xc3, 0x28, 0x0a],
		[`${EVENTS_FOLDER}/vazio.jsonl`]: '',
	});

	await goToLive(page);

	await expect(counters(page)).toHaveText(['2 ativos', '3 chamadas', '4,0 mil tokens']);
	await expect(page.getByRole('alert')).toHaveCount(0);

	await appendText(page, EVENTS_FILE, '{"cortada":\n');
	await appendText(
		page,
		EVENTS_FILE,
		callStartLines({
			session: SESSION,
			agentId: 'a9',
			agentType: 'gamma',
			callerId: null,
			description: 'Chamada depois da linha ruim',
			secondsAgo: 0,
			promptId: 'p1',
		}),
	);
	await expect(node(page, 'Chamada depois da linha ruim')).toBeVisible({ timeout: REALTIME_MS });
	await expect(page.getByRole('alert')).toHaveCount(0);
});

test('should stop the worker when the user leaves the live screen', async ({
	context,
	page,
}: {
	context: BrowserContext;
	page: Page;
}): Promise<void> => {
	await addLiveProject(context, page, { [EVENTS_FILE]: runningSession() });
	const created: Promise<PageWorker> = page.waitForEvent('worker');
	await goToLive(page);
	const worker: PageWorker = await created;
	await expect(tree(page)).toBeVisible();
	const closed: Promise<PageWorker> = worker.waitForEvent('close');

	await leaveLive(page);

	await closed;
	expect(page.workers()).toHaveLength(0);

	const recreated: Promise<PageWorker> = page.waitForEvent('worker');
	await page
		.getByRole('navigation', { name: 'Seções' })
		.getByRole('link', { name: 'Ao vivo', exact: true })
		.click();
	expect((await recreated).url()).toMatch(/live\.worker/);
	await expect(tree(page)).toBeVisible();
});

test('should show the error state and read again when the worker fails and the user tries again', async ({
	context,
	page,
}: {
	context: BrowserContext;
	page: Page;
}): Promise<void> => {
	await injectListingFailure(context);
	await addLiveProject(context, page, {
		[EVENTS_FILE]: runningSession(),
		[`${EVENTS_FOLDER}/bloqueado.jsonl`]: '',
	});

	await goToLive(page);

	await expect(errorTitle(page)).toBeVisible();
	await expect(page.getByRole('alert')).toContainText(
		'Os eventos do projeto sumiram ou estão bloqueados.',
	);
	await expectNoSeriousViolations(page);

	await removeEntry(page, `${EVENTS_FOLDER}/bloqueado.jsonl`);
	await page.getByRole('button', { name: 'Tentar de novo' }).click();

	await expect(tree(page)).toBeVisible();
	await expect(counters(page).first()).toHaveText('2 ativos');
	await expect(errorTitle(page)).toHaveCount(0);
});

test('should not write anything in the project folder when the screen reads new events', async ({
	context,
	page,
}: {
	context: BrowserContext;
	page: Page;
}): Promise<void> => {
	await addLiveProject(context, page, {
		[EVENTS_FILE]: runningSession(),
		[`${PROJECT_FOLDER}/settings.json`]: '{}\n',
	});
	await goToLive(page);
	await expect(tree(page)).toBeVisible();
	await showTab(page, 'Sequência');
	const before: Disk = await readDisk(page);

	await appendText(
		page,
		EVENTS_FILE,
		eventLine(SESSION, 0, { event: 'request', auto: true, promptId: 'p2' }),
	);
	await expect(sequence(page).getByRole('heading', { level: 3, name: /automático/ })).toBeVisible(
		{
			timeout: REALTIME_MS,
		},
	);

	const after: Disk = await readDisk(page);
	const withoutEvents = (disk: Disk): Disk =>
		Object.fromEntries(
			Object.entries(disk).filter(
				([path]: [string, string]): boolean => path !== EVENTS_FILE,
			),
		);
	expect(after[EVENTS_FILE]).not.toBe(before[EVENTS_FILE]);
	expect(withoutEvents(after)).toEqual(withoutEvents(before));
});
