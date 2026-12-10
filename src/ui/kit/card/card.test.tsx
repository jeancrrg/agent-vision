import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Card } from './card';

describe('US-04: cartão', () => {
	it('rende o conteúdo', () => {
		render(<Card>conteúdo</Card>);

		expect(screen.getByRole('article')).toHaveTextContent('conteúdo');
	});
});
