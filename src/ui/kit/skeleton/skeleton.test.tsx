import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Skeleton } from './skeleton';

type Shape = Parameters<typeof Skeleton>[0]['shape'];

describe('Skeleton', () => {
	it.each<[Shape, number]>([
		['text', 3],
		['avatar-lines', 3],
		['control', 1],
		['card', 1],
		['chips', 2],
	])(
		'should be a loading status with only hidden blocks when the shape is %s',
		(shape: Shape, blocks: number) => {
			render(<Skeleton shape={shape} />);

			const status: HTMLElement = screen.getByRole('status', { name: 'Carregando' });
			expect(status.children).toHaveLength(blocks);
			for (const block of status.children) {
				expect(block).toHaveAttribute('aria-hidden', 'true');
			}
			expect(status).toHaveTextContent('');
		},
	);

	it('should use the given label as accessible name', () => {
		render(<Skeleton shape="card" label="Carregando o time" />);

		expect(screen.getByRole('status', { name: 'Carregando o time' })).toBeInTheDocument();
	});
});
