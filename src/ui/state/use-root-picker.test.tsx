import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi, type Mock } from 'vitest';
import type { PickRootResult, SetupProject } from '../../application/project-catalog';
import {
	deferred,
	fakeCatalog,
	fakeSetup,
	targetOf,
	type Deferred,
	type FakeCatalog,
	type FakeSetup,
} from '../test-support';
import { texts } from '../texts';
import { ProjectsContext } from './projects-context';
import { SetupContext, type PendingSetup, type SetupMode } from './setup-context';
import { useRootPicker, type RootPicker } from './use-root-picker';

interface Hook {
	result: { current: RootPicker };
	unmount: () => void;
	begin: Mock<(pending: PendingSetup) => void>;
}

function mount(catalog: FakeCatalog): Hook {
	const begin: Mock<(pending: PendingSetup) => void> = vi.fn<(pending: PendingSetup) => void>();
	const { result, unmount } = renderHook((): RootPicker => useRootPicker(), {
		wrapper: ({ children }: { children: ReactNode }) => (
			<MemoryRouter initialEntries={['/origem']}>
				<ProjectsContext value={{ catalog }}>
					<SetupContext value={{ pending: null, begin, end: vi.fn() }}>
						{children}
					</SetupContext>
				</ProjectsContext>
			</MemoryRouter>
		),
	});
	return { result, unmount, begin };
}

async function pick(
	hook: Hook,
	target: SetupProject | null = null,
	mode: SetupMode = 'install',
): Promise<void> {
	await act(async () => {
		hook.result.current.pick(target, mode);
		await Promise.resolve();
	});
}

function refusing(result: PickRootResult): FakeCatalog {
	const catalog: FakeCatalog = fakeCatalog();
	catalog.pickRoot.mockResolvedValue(result);
	return catalog;
}

describe('useRootPicker', () => {
	it.each<[string, PickRootResult, string]>([
		['is the .claude one', { status: 'claude_folder' }, texts.setup.claudeFolder],
		['is the global one', { status: 'global_folder' }, texts.setup.globalFolder],
		['is the data folder', { status: 'own_folder' }, texts.setup.ownFolder],
		[
			'has foreign content',
			{ status: 'foreign_content', names: ['a', 'b'] },
			texts.setup.foreignContent('a, b'),
		],
		[
			'belongs to another project',
			{ status: 'other_project', name: 'api' },
			texts.setup.otherProject('api'),
		],
		['is not the project one', { status: 'other_folder' }, texts.setup.otherFolder('loja')],
	])(
		'should refuse with guidance and keep nothing when the folder %s',
		async (_case: string, result: PickRootResult, text: string) => {
			const hook: Hook = mount(refusing(result));

			await pick(hook, targetOf());

			expect(hook.result.current.refusal?.text).toBe(text);
			expect(hook.begin).not.toHaveBeenCalled();
		},
	);

	it('should say nothing was erased when the refusal happens on removal', async () => {
		const hook: Hook = mount(refusing({ status: 'claude_folder' }));

		await pick(hook, targetOf(), 'remove');

		expect(hook.result.current.refusal?.text).toContain('Nada foi apagado.');
	});

	it('should say that the folder could not be checked when the check fails', async () => {
		const catalog: FakeCatalog = fakeCatalog();
		catalog.pickRoot.mockRejectedValue(new Error('detalhe'));
		const hook: Hook = mount(catalog);

		await pick(hook);

		expect(hook.result.current.refusal?.text).toBe(
			'Não foi possível conferir a pasta. Nada foi gravado.',
		);
	});

	it('should show no message when the picker is cancelled', async () => {
		const hook: Hook = mount(fakeCatalog());

		await pick(hook);

		expect(hook.result.current.refusal).toBeNull();
		expect(hook.begin).not.toHaveBeenCalled();
	});

	it('should pick again from the refusal', async () => {
		const catalog: FakeCatalog = refusing({ status: 'global_folder' });
		const hook: Hook = mount(catalog);
		await pick(hook);

		await act(async () => {
			hook.result.current.refusal?.retry();
			await Promise.resolve();
		});

		expect(catalog.pickRoot).toHaveBeenCalledTimes(2);
	});

	it('should open the picker only once while picking', async () => {
		const catalog: FakeCatalog = fakeCatalog();
		catalog.pickRoot.mockReturnValue(new Promise<PickRootResult>(() => undefined));
		const hook: Hook = mount(catalog);

		await pick(hook);
		await pick(hook);

		expect(catalog.pickRoot).toHaveBeenCalledOnce();
	});

	it('should begin the setup with the mode and the origin when a folder is selected', async () => {
		const setup: FakeSetup = fakeSetup();
		const hook: Hook = mount(refusing({ status: 'selected', setup }));

		await pick(hook, targetOf(), 'remove');

		expect(hook.begin).toHaveBeenCalledExactlyOnceWith({
			setup,
			mode: 'remove',
			origin: '/origem',
		});
	});

	it('should release the folder when the screen was left before the selection', async () => {
		const pending: Deferred<PickRootResult> = deferred<PickRootResult>();
		const catalog: FakeCatalog = fakeCatalog();
		catalog.pickRoot.mockReturnValue(pending.promise);
		const setup: FakeSetup = fakeSetup();
		const hook: Hook = mount(catalog);
		await pick(hook);
		hook.unmount();

		await act(async () => {
			pending.resolve({ status: 'selected', setup });
			await pending.promise;
		});

		expect(setup.release).toHaveBeenCalledOnce();
		expect(hook.begin).not.toHaveBeenCalled();
	});
});
