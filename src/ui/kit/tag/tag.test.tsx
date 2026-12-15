import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Tag } from './tag';

describe('Tag', () => {
	it.each(['em paralelo', '2ª chamada', 'aninhada', 'automático'])(
		'should show the text %s',
		(text: string) => {
			render(<Tag>{text}</Tag>);

			expect(screen.getByText(text)).toBeVisible();
		},
	);

	it('should not be interactive', () => {
		render(<Tag>aninhada</Tag>);

		expect(screen.queryByRole('button')).not.toBeInTheDocument();
		expect(screen.getByText('aninhada')).not.toHaveAttribute('tabindex');
	});
});
