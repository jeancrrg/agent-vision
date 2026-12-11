import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMemoryProjectFolder } from '../../../adapters/fs-memory/memory-project-folder';
import type { MemoryProjectFolder } from '../../../adapters/fs-memory/memory-project-folder';
import { createMonitoringInstaller } from '../../../application/install/monitoring-installer';
import type {
	ChangePlan,
	MonitoringInstaller,
	PlanResult,
} from '../../../application/install/types';
import type { OpenResult, ProjectCatalog } from '../../../application/project-catalog';
import type { ProjectFolder } from '../../../ports/project-folder';
import { App } from '../../shell/app/app';

const THIRD_PARTY: string = `{
	"hooks": {
		"Stop": [{ "hooks": [{ "type": "command", "command": "echo terceiro" }] }]
	}
}
`;
const OLD_COLLECTOR: string = '// agent-vision collector 0.0.1\n';
const INSTALLED_MESSAGE: string = 'Instalado: a próxima sessão do Claude Code já será registrada';

async function currentCollector(): Promise<string> {
	const empty: MemoryProjectFolder = createMemoryProjectFolder('vazio');
	const { appVersion } = await createMonitoringInstaller(empty, '').describe();
	return `// agent-vision collector ${appVersion}\n`;
}

async function installWith(folder: ProjectFolder, collector: string): Promise<void> {
	const installer: MonitoringInstaller = createMonitoringInstaller(folder, collector);
	const result: PlanResult = await installer.planInstall();
	if (result.status !== 'ready') throw new Error('sem prévia');
	const plan: ChangePlan = result.plan;
	await installer.apply(plan, { gitignoreLines: plan.gitignoreLines });
}

async function open(folder: ProjectFolder, id: string = 'demo'): Promise<void> {
	const installer: MonitoringInstaller = createMonitoringInstaller(
		folder,
		await currentCollector(),
	);
	window.location.hash = `#/p/${id}/monitoramento`;
	render(<App supported demo={{ id: 'demo', name: 'projeto-demo', agentCount: 0, installer }} />);
}

const button = (name: string): HTMLElement => screen.getByRole('button', { name });
const findButton = (name: string): Promise<HTMLElement> => screen.findByRole('button', { name });
function noButton(name: string): void {
	expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
}
const status = (): HTMLElement => screen.getByRole('article', { name: 'Estado do monitoramento' });
const preview = (name: string): Promise<HTMLElement> => screen.findByRole('article', { name });
const click = async (name: string): Promise<void> => {
	fireEvent.click(await findButton(name));
};

let folder: MemoryProjectFolder;

beforeEach(() => {
	folder = createMemoryProjectFolder('projeto-demo');
});

afterEach(() => {
	window.location.hash = '';
});

describe('Monitoring status', () => {
	it('should display a loading state before the status', async () => {
		await open(folder);

		expect(screen.getByText('Verificando o monitoramento…')).toBeVisible();
		expect(await findButton('Instalar')).toBeEnabled();
	});

	it('should display not installed and offer only install when there is no monitoring', async () => {
		await open(folder);

		await findButton('Instalar');
		expect(status()).toHaveTextContent('Não instalado');
		noButton('Remover');
		noButton('Atualizar');
		expect(screen.getByText(/nada é gravado em disco/)).toBeVisible();
	});

	it('should offer only removal when installed', async () => {
		await installWith(folder, await currentCollector());
		await open(folder);

		await findButton('Remover');
		expect(status()).toHaveTextContent('Instalado');
		noButton('Instalar');
		noButton('Atualizar');
	});

	it('should display outdated and offer update and removal when the collector is old', async () => {
		await installWith(folder, OLD_COLLECTOR);
		await open(folder);

		await findButton('Atualizar');
		expect(button('Remover')).toBeEnabled();
		expect(status()).toHaveTextContent('Desatualizado');
		expect(status()).toHaveTextContent('0.0.1');
	});

	it('should list the problems and offer repair and removal when the installation is broken', async () => {
		await installWith(folder, await currentCollector());
		await folder.remove('agent-vision/collector.mjs');
		await open(folder);

		await findButton('Corrigir instalação');
		expect(button('Remover')).toBeEnabled();
		expect(status()).toHaveTextContent('Com problema');
		expect(within(status()).getByRole('listitem')).toHaveTextContent(
			'O arquivo .claude/agent-vision/collector.mjs não existe.',
		);
	});

	it('should display the error line and offer no write action when the JSON is invalid', async () => {
		await folder.writeText('settings.json', '{\n\t"a": 1,\n}\n');
		await open(folder);

		await findButton('Verificar de novo');
		expect(status()).toHaveTextContent('Com problema');
		expect(status()).toHaveTextContent(/JSON inválido ou formato inesperado na linha 3\./);
		noButton('Instalar');
		noButton('Remover');
	});

	it('should display an error and allow retrying when reading fails', async () => {
		let fail: boolean = true;
		await open({
			...folder,
			readText: (path: string) =>
				fail ? Promise.reject(new Error('negado')) : folder.readText(path),
		});

		expect(await screen.findByRole('alert')).toHaveTextContent(
			'Não foi possível ler a pasta .claude.',
		);
		fail = false;
		fireEvent.click(button('Tentar de novo'));

		expect(await findButton('Instalar')).toBeEnabled();
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it('should inform that the project was not found when outside the demo project', async () => {
		await open(folder, 'abc');

		expect(screen.getByRole('heading', { level: 1, name: 'Monitoramento' })).toBeVisible();
		expect(screen.getByText(/Projeto não encontrado neste navegador/)).toBeVisible();
		expect(screen.getByRole('link', { name: 'Voltar para Projetos' })).toBeVisible();
		noButton('Instalar');
	});

	it('should be reachable from the demo project card', async () => {
		await open(folder);
		fireEvent.click(screen.getByRole('link', { name: 'agent-vision' }), { button: 0 });

		fireEvent.click(await screen.findByRole('link', { name: 'Configurar monitoramento' }), {
			button: 0,
		});

		expect(await findButton('Instalar')).toBeEnabled();
		expect(window.location.hash).toBe('#/p/demo/monitoramento');
	});
});

describe('Monitoring with files that are not UTF-8', () => {
	const message: string =
		'O .claude/settings.json não está em UTF-8. Salve o arquivo como UTF-8 e verifique de novo. Nada é gravado enquanto isso.';
	const broken: Uint8Array = new Uint8Array([0x7b, 0xe9, 0x7d]);

	it('should offer only to check again when settings.json is not UTF-8', async () => {
		folder = createMemoryProjectFolder('projeto-demo', { 'settings.json': broken });
		await open(folder);

		await findButton('Verificar de novo');
		expect(status()).toHaveTextContent('Com problema');
		expect(within(status()).getByRole('listitem')).toHaveTextContent(message);
		noButton('Instalar');
		noButton('Corrigir instalação');
		noButton('Atualizar');
		noButton('Remover');
		await expect(folder.readBytes('settings.json', 0)).resolves.toEqual(broken);
		await expect(folder.list('agent-vision')).resolves.toEqual([]);

		await folder.writeText('settings.json', '{}');
		await click('Verificar de novo');

		expect(await findButton('Instalar')).toBeEnabled();
		expect(status()).not.toHaveTextContent('UTF-8');
		await waitFor(() => expect(status().parentElement).toHaveFocus());
	});

	it('should write nothing and show the problem when the file changes before confirming', async () => {
		const other: MemoryProjectFolder = createMemoryProjectFolder('outro', {
			'settings.json': broken,
		});
		let corrupted: boolean = false;
		await open({
			...folder,
			readText: (path: string) =>
				corrupted && path === 'settings.json'
					? other.readText(path)
					: folder.readText(path),
		});
		await click('Instalar');
		await findButton('Confirmar instalação');
		corrupted = true;

		await click('Confirmar instalação');

		await findButton('Verificar de novo');
		expect(screen.getByRole('alert')).toHaveTextContent('Nada foi gravado.');
		expect(status()).toHaveTextContent(message);
		expect(screen.queryByRole('article', { name: /Prévia/ })).not.toBeInTheDocument();
		await expect(folder.list('')).resolves.toEqual([]);
	});

	it('should not offer .gitignore lines when that file is not UTF-8', async () => {
		folder = createMemoryProjectFolder('projeto-demo', { 'agent-vision/.gitignore': broken });
		await open(folder);

		await click('Instalar');

		const panel: HTMLElement = await preview('Prévia da instalação');
		expect(within(panel).queryByRole('checkbox')).not.toBeInTheDocument();
		expect(panel).not.toHaveTextContent('.gitignore');
		await click('Confirmar instalação');
		await screen.findByText(INSTALLED_MESSAGE);
		await expect(folder.readBytes('agent-vision/.gitignore', 0)).resolves.toEqual(broken);
	});

	it('should offer to repair the installation when the collector is not UTF-8', async () => {
		await installWith(folder, await currentCollector());
		folder = createMemoryProjectFolder('projeto-demo', {
			'settings.json': (await folder.readText('settings.json'))!,
			'agent-vision/collector.mjs': broken,
		});
		await open(folder);

		await findButton('Corrigir instalação');
		expect(status()).toHaveTextContent('Não foi possível ler a versão do collector.mjs.');
		await click('Corrigir instalação');
		await click('Confirmar atualização');

		await screen.findByText(/Monitoramento atualizado/);
		await expect(folder.readText('agent-vision/collector.mjs')).resolves.toBe(
			await currentCollector(),
		);
	});
});

describe('Monitoring install', () => {
	it('should show a focused preview without writing when install is requested', async () => {
		await folder.writeText('settings.json', THIRD_PARTY);
		await open(folder);

		await click('Instalar');

		const panel: HTMLElement = await preview('Prévia da instalação');
		await waitFor(() => expect(panel).toHaveFocus());
		const diff: HTMLElement = within(panel).getByRole('region', {
			name: 'Mudanças em .claude/settings.json',
		});
		expect(diff).toHaveTextContent('Linha adicionada:');
		expect(diff).toHaveTextContent('echo terceiro');
		const files: HTMLElement = within(panel).getByRole('list', { name: 'Arquivos' });
		expect(files).toHaveTextContent('Criar .claude/agent-vision/collector.mjs');
		expect(files).toHaveTextContent('Criar .claude/agent-vision/events');
		expect(files).toHaveTextContent('Alterar .claude/settings.json');
		for (const box of within(panel).getAllByRole('checkbox')) expect(box).toBeChecked();
		noButton('Instalar');
		await expect(folder.readText('settings.json')).resolves.toBe(THIRD_PARTY);
		await expect(folder.list('agent-vision')).resolves.toEqual([]);
	});

	it('should close the preview without writing and restore focus to the status when cancelled', async () => {
		await open(folder);
		await click('Instalar');

		await click('Cancelar');

		expect(screen.queryByRole('article', { name: /Prévia/ })).not.toBeInTheDocument();
		await waitFor(() => expect(status().parentElement).toHaveFocus());
		await expect(folder.list('')).resolves.toEqual([]);
	});

	it('should install, announce success and focus the result when confirmed', async () => {
		await open(folder);
		await click('Instalar');

		await click('Confirmar instalação');

		expect(await screen.findByText(INSTALLED_MESSAGE)).toBeVisible();
		expect(screen.getByRole('status')).toHaveTextContent(INSTALLED_MESSAGE);
		expect(status()).toHaveTextContent('Instalado');
		await waitFor(() => expect(status().parentElement).toHaveFocus());
		await expect(folder.readText('agent-vision/.gitignore')).resolves.toContain('events/');
	});

	it('should write only the checked lines to .gitignore', async () => {
		await open(folder);
		await click('Instalar');

		fireEvent.click(await screen.findByRole('checkbox', { name: 'events/' }));
		await click('Confirmar instalação');

		await screen.findByText(INSTALLED_MESSAGE);
		const ignored: string = (await folder.readText('agent-vision/.gitignore')) ?? '';
		expect(ignored).not.toContain('events/');
		expect(ignored).toContain('collector-errors.log');
	});

	it('should neither list nor create .gitignore when no line is checked', async () => {
		await open(folder);
		await click('Instalar');

		const panel: HTMLElement = await preview('Prévia da instalação');
		for (const box of within(panel).getAllByRole('checkbox')) fireEvent.click(box);

		expect(within(panel).getByRole('list', { name: 'Arquivos' })).not.toHaveTextContent(
			'.gitignore',
		);
		await click('Confirmar instalação');
		await screen.findByText(INSTALLED_MESSAGE);
		await expect(folder.readText('agent-vision/.gitignore')).resolves.toBeNull();
	});

	it('should warn, show a new preview and write nothing when settings.json changed', async () => {
		await folder.writeText('settings.json', THIRD_PARTY);
		await open(folder);
		await click('Instalar');
		await findButton('Confirmar instalação');
		const changed: string = '{\n\t"model": "novo"\n}\n';
		await folder.writeText('settings.json', changed);

		await click('Confirmar instalação');

		expect(await screen.findByRole('alert')).toHaveTextContent(
			'O settings.json mudou depois da prévia. Nada foi gravado.',
		);
		const panel: HTMLElement = await preview('Prévia da instalação');
		expect(panel).toHaveTextContent('"model": "novo"');
		await waitFor(() => expect(panel).toHaveFocus());
		await expect(folder.readText('settings.json')).resolves.toBe(changed);
		await expect(folder.list('agent-vision')).resolves.toEqual([]);
	});

	it('should block and show the error line when settings.json became invalid', async () => {
		await open(folder);
		await click('Instalar');
		await findButton('Confirmar instalação');
		await folder.writeText('settings.json', '{');

		await click('Confirmar instalação');

		await findButton('Verificar de novo');
		expect(screen.getByRole('alert')).toHaveTextContent('Nada foi gravado.');
		expect(status()).toHaveTextContent(/na linha 1\./);
		expect(screen.queryByRole('article', { name: /Prévia/ })).not.toBeInTheDocument();
	});

	it('should display an error without technical details when writing fails', async () => {
		await open({
			...folder,
			writeText: () => Promise.reject(new Error('detalhe técnico')),
		});
		await click('Instalar');

		await click('Confirmar instalação');

		const alert: HTMLElement = await screen.findByRole('alert');
		expect(alert).toHaveTextContent('Não foi possível gravar na pasta .claude.');
		expect(alert).not.toHaveTextContent('detalhe técnico');
		expect(await findButton('Instalar')).toBeEnabled();
	});
});

describe('Monitoring collector update', () => {
	it('should show the changes and update the collector when confirmed', async () => {
		await installWith(folder, OLD_COLLECTOR);
		await open(folder);

		await click('Atualizar');
		const panel: HTMLElement = await preview('Prévia da atualização');
		expect(panel).toHaveTextContent('O settings.json não muda.');
		expect(panel).toHaveTextContent('Alterar .claude/agent-vision/collector.mjs');
		await click('Confirmar atualização');

		await screen.findByText(/Monitoramento atualizado/);
		await expect(folder.readText('agent-vision/collector.mjs')).resolves.toBe(
			await currentCollector(),
		);
	});
});

describe('Monitoring removal', () => {
	const history: string = 'Apagar também o histórico de execuções';

	beforeEach(async () => {
		await folder.writeText('settings.json', THIRD_PARTY);
		await installWith(folder, await currentCollector());
	});

	it('should keep the history by default and preserve third-party hooks', async () => {
		await open(folder);
		await click('Remover');

		const panel: HTMLElement = await preview('Prévia da remoção');
		expect(screen.getByRole('checkbox', { name: history })).not.toBeChecked();
		expect(panel).toHaveTextContent('Linha removida:');
		expect(panel).not.toHaveTextContent('Apagar .claude/agent-vision/events');
		await click('Confirmar remoção');

		await screen.findByText(/Monitoramento removido/);
		expect(status()).toHaveTextContent('Não instalado');
		await expect(folder.readText('settings.json')).resolves.toBe(THIRD_PARTY);
		await expect(folder.list('agent-vision')).resolves.toContainEqual({
			name: 'events',
			kind: 'directory',
		});
	});

	it('should preview and delete the history when the option is checked', async () => {
		await open(folder);
		await click('Remover');
		const panel: HTMLElement = await preview('Prévia da remoção');

		fireEvent.click(screen.getByRole('checkbox', { name: history }));

		await waitFor(() => expect(panel).toHaveTextContent('Apagar .claude/agent-vision/events'));
		expect(screen.getByRole('checkbox', { name: history })).toBeChecked();
		await waitFor(() => expect(button('Confirmar remoção')).toBeEnabled());
		await click('Confirmar remoção');

		await screen.findByText(/Monitoramento removido/);
		const left: { name: string }[] = await folder.list('agent-vision');
		expect(left.map((entry: { name: string }) => entry.name)).not.toContain('events');
	});

	it('should keep the history choice in the new preview when settings.json changed', async () => {
		await open(folder);
		await click('Remover');
		await preview('Prévia da remoção');
		fireEvent.click(screen.getByRole('checkbox', { name: history }));
		await waitFor(() => expect(button('Confirmar remoção')).toBeEnabled());
		const changed: string = (await folder.readText('settings.json')) + '\n';
		await folder.writeText('settings.json', changed);

		await click('Confirmar remoção');

		expect(await screen.findByRole('alert')).toHaveTextContent('Nada foi gravado.');
		expect(screen.getByRole('checkbox', { name: history })).toBeChecked();
		await expect(folder.readText('settings.json')).resolves.toBe(changed);
	});
});

describe('Monitoring of a saved project', () => {
	function openSaved(result: () => Promise<OpenResult>): void {
		const catalog: ProjectCatalog = {
			list: () => Promise.resolve([]),
			pick: () => Promise.resolve({ status: 'cancelled' }),
			open: result,
			relink: () => Promise.resolve({ status: 'cancelled' }),
			remove: () => Promise.resolve(),
			lastOpened: () => Promise.resolve(null),
			markOpened: () => Promise.resolve(),
		};
		window.location.hash = '#/p/p1/monitoramento';
		render(<App supported catalog={catalog} />);
	}

	it('should display a loading state with a way back while the project is opened', () => {
		openSaved(() => new Promise<OpenResult>(() => undefined));

		expect(screen.getByRole('status')).toHaveTextContent('Abrindo o projeto…');
		expect(screen.getByRole('link', { name: 'Voltar para Projetos' })).toBeVisible();
		noButton('Instalar');
	});

	it('should display the project without the demo notice when it is ready', async () => {
		const installer: MonitoringInstaller = createMonitoringInstaller(
			folder,
			await currentCollector(),
		);
		openSaved(() =>
			Promise.resolve({
				status: 'ready',
				project: { id: 'p1', name: 'loja', agentCount: 0, installer },
			}),
		);

		expect(await findButton('Instalar')).toBeEnabled();
		expect(screen.getByText(/Projeto loja\./)).toBeVisible();
		expect(screen.queryByText(/Modo demonstração/)).not.toBeInTheDocument();
	});

	it.each<[string, OpenResult]>([
		[
			'precisa ser autorizada de novo',
			{
				status: 'access_required',
				reauthorization: { id: 'p1', name: 'loja', confirm: () => Promise.resolve(false) },
			},
		],
		['foi movida ou apagada', { status: 'folder_missing', name: 'loja' }],
		['Projeto não encontrado neste navegador', { status: 'not_found' }],
	])(
		'should display "%s" with a way back and no write action',
		async (text: string, result: OpenResult) => {
			openSaved(() => Promise.resolve(result));

			expect(await screen.findByText(new RegExp(text))).toBeVisible();
			expect(screen.getByRole('link', { name: 'Voltar para Projetos' })).toBeVisible();
			noButton('Instalar');
			noButton('Remover');
		},
	);

	it('should display a generic error when the project cannot be opened', async () => {
		openSaved(() => Promise.reject(new Error('detalhe')));

		expect(await screen.findByRole('alert')).toHaveTextContent('Algo deu errado.');
		expect(screen.queryByText('detalhe')).not.toBeInTheDocument();
		noButton('Instalar');
	});
});
