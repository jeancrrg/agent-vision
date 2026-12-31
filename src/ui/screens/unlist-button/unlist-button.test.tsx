import { fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeAll, describe, expect, it } from 'vitest';
import { ProjectsContext } from '../../state/projects-context';
import { click, fakeCatalog, stubDialog, type FakeCatalog } from '../../test-support';
import { texts } from '../../texts';
import { UnlistButton } from './unlist-button';

const button = (name: string): HTMLElement => screen.getByRole('button', { name });
const dialog = (): HTMLElement => screen.getByRole('alertdialog', { name: texts.projects.unlist });

async function ask(): Promise<FakeCatalog> {
	const catalog: FakeCatalog = fakeCatalog();
	const router: ReturnType<typeof createMemoryRouter> = createMemoryRouter(
		[
			{ path: '/', element: <p>início</p> },
			{ path: '/p', element: <UnlistButton id="p1" name="loja" /> },
		],
		{ initialEntries: ['/p'] },
	);
	render(
		<ProjectsContext value={{ catalog }}>
			<RouterProvider router={router} />
		</ProjectsContext>,
	);
	await click(button(texts.projects.unlist));
	return catalog;
}

const confirm = (): Promise<void> => {
	const buttons: HTMLElement[] = screen.getAllByRole('button', { name: texts.projects.unlist });
	return click(buttons.at(-1)!);
};

beforeAll(stubDialog);

describe('UnlistButton', () => {
	it('should ask before removing, saying that no file is deleted', async () => {
		const catalog: FakeCatalog = await ask();

		expect(dialog()).toHaveTextContent(texts.projects.unlistText('loja'));
		expect(button(texts.projects.cancel)).toHaveFocus();
		expect(catalog.remove).not.toHaveBeenCalled();
	});

	it('should keep the project when cancelled', async () => {
		const catalog: FakeCatalog = await ask();

		await click(button(texts.projects.cancel));

		expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
		expect(catalog.remove).not.toHaveBeenCalled();
	});

	it('should remove the project once and go to the start when confirmed', async () => {
		const catalog: FakeCatalog = await ask();

		await confirm();

		expect(catalog.remove).toHaveBeenCalledExactlyOnceWith('p1');
		expect(await screen.findByText('início')).toBeVisible();
	});

	it('should disable the actions and ignore closing while removing', async () => {
		const catalog: FakeCatalog = fakeCatalog();
		catalog.remove.mockReturnValue(new Promise<void>(() => undefined));
		render(
			<ProjectsContext value={{ catalog }}>
				<RouterProvider
					router={createMemoryRouter([
						{ path: '/', element: <UnlistButton id="p1" name="loja" /> },
					])}
				/>
			</ProjectsContext>,
		);
		await click(button(texts.projects.unlist));

		await confirm();

		expect(button(texts.projects.cancel)).toBeDisabled();
		fireEvent.click(button(texts.dialog.close));
		expect(dialog()).toBeVisible();
	});

	it('should show a generic error when removing fails', async () => {
		const catalog: FakeCatalog = await ask();
		catalog.remove.mockRejectedValue(new Error('detalhe'));

		await confirm();

		expect(screen.getByRole('alert')).toHaveTextContent(texts.projects.genericError);
		expect(screen.queryByText('detalhe')).not.toBeInTheDocument();
	});
});
