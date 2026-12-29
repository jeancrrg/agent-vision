import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi, type Mock } from 'vitest';
import { SelectField, type SelectOption } from './select-field';

const options: readonly SelectOption[] = [
	{ id: 'one', label: 'primeiro' },
	{ id: 'two', label: 'segundo' },
	{ id: 'three', label: 'terceiro' },
];

type OnChange = Mock<(id: string) => void>;

interface Shown {
	onChange: OnChange;
	select: () => HTMLSelectElement;
}

function show(confirm: boolean): Shown {
	const onChange: OnChange = vi.fn<(id: string) => void>();
	render(
		<SelectField
			label="Projeto"
			value="one"
			options={options}
			size="md"
			confirm={confirm}
			onChange={onChange}
		/>,
	);
	return {
		onChange,
		select: (): HTMLSelectElement => screen.getByRole('combobox', { name: 'Projeto' }),
	};
}

function browse(select: HTMLSelectElement, key: string, id: string): void {
	fireEvent.keyDown(select, { key });
	fireEvent.change(select, { target: { value: id } });
}

describe('SelectField', () => {
	it('should show a fixed value without a control when there are no options', () => {
		render(<SelectField label="Time" value="principal" size="sm" />);

		expect(screen.getByRole('paragraph')).toHaveTextContent('Time principal');
		expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
		expect(screen.queryByRole('button')).not.toBeInTheDocument();
	});

	it('should expose a single named native select with the current label as title', () => {
		const { select }: Shown = show(false);

		expect(screen.getAllByRole('combobox')).toHaveLength(1);
		expect(select()).toHaveValue('one');
		expect(select()).toHaveAttribute('title', 'primeiro');
		expect(screen.queryByRole('button')).not.toBeInTheDocument();
	});

	it('should report at once when confirmation is off, even by arrow key', () => {
		const { onChange, select }: Shown = show(false);

		browse(select(), 'ArrowDown', 'two');

		expect(onChange).toHaveBeenCalledExactlyOnceWith('two');
	});

	it.each([
		'ArrowDown',
		'ArrowUp',
		'ArrowLeft',
		'ArrowRight',
		'Home',
		'End',
		'PageDown',
		'PageUp',
		's',
	])('should not report when the value is browsed with %s', (key: string) => {
		const { onChange, select }: Shown = show(true);

		browse(select(), key, 'two');

		expect(onChange).not.toHaveBeenCalled();
		expect(select()).toHaveValue('two');
		expect(select()).toHaveAttribute('title', 'segundo');
	});

	it('should report only the last browsed value when Enter is pressed', () => {
		const { onChange, select }: Shown = show(true);

		browse(select(), 'ArrowDown', 'two');
		browse(select(), 'ArrowDown', 'three');
		const allowed: boolean = fireEvent.keyDown(select(), { key: 'Enter' });

		expect(allowed).toBe(false);
		expect(onChange).toHaveBeenCalledExactlyOnceWith('three');
	});

	it('should not capture Enter when nothing is pending', () => {
		const { onChange, select }: Shown = show(true);

		expect(fireEvent.keyDown(select(), { key: 'Enter' })).toBe(true);
		expect(onChange).not.toHaveBeenCalled();
	});

	it('should not report when Enter confirms the value that is already applied', () => {
		const { onChange, select }: Shown = show(true);

		browse(select(), 'ArrowDown', 'two');
		browse(select(), 'ArrowUp', 'one');
		fireEvent.keyDown(select(), { key: 'Enter' });

		expect(onChange).not.toHaveBeenCalled();
	});

	it.each(['Escape', 'Tab'])(
		'should restore the applied value when %s is pressed',
		(key: string) => {
			const { onChange, select }: Shown = show(true);
			browse(select(), 'ArrowDown', 'two');

			fireEvent.keyDown(select(), { key });

			expect(select()).toHaveValue('one');
			fireEvent.keyDown(select(), { key: 'Enter' });
			expect(onChange).not.toHaveBeenCalled();
		},
	);

	it('should keep the pending value when Shift is pressed', () => {
		const { select }: Shown = show(true);
		browse(select(), 'ArrowDown', 'two');

		fireEvent.keyDown(select(), { key: 'Shift' });

		expect(select()).toHaveValue('two');
	});

	it('should restore the applied value when the field loses the focus', () => {
		const { onChange, select }: Shown = show(true);
		browse(select(), 'ArrowDown', 'two');

		fireEvent.blur(select());

		expect(select()).toHaveValue('one');
		expect(onChange).not.toHaveBeenCalled();
	});

	it('should report at once when the value is picked with the pointer', () => {
		const { onChange, select }: Shown = show(true);
		browse(select(), 'ArrowDown', 'two');

		fireEvent.pointerDown(select());
		fireEvent.change(select(), { target: { value: 'three' } });

		expect(onChange).toHaveBeenCalledExactlyOnceWith('three');
	});

	it.each([
		['Space', { key: ' ' }],
		['Alt+ArrowDown', { key: 'ArrowDown', altKey: true }],
	])(
		'should report at once when the value is picked from the list opened with %s',
		(_: string, init: { key: string; altKey?: boolean }) => {
			const { onChange, select }: Shown = show(true);

			fireEvent.keyDown(select(), init);
			fireEvent.change(select(), { target: { value: 'two' } });

			expect(onChange).toHaveBeenCalledExactlyOnceWith('two');
		},
	);
});
