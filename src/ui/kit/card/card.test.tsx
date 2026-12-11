import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Card } from './card';

describe('Card', () => {
	it('should render its content', () => {
		render(<Card>conteúdo</Card>);

		expect(screen.getByRole('article')).toHaveTextContent('conteúdo');
	});
});
