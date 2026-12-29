import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { SequenceCall, SequenceItem } from '../../../domain/call-sequence';
import { RequestHeader } from './request-header';

const TIME: string = new Date(2026, 0, 2, 14, 2).toISOString();

function show(kind: SequenceItem['kind'], count: number, number?: number): HTMLElement {
	const request: SequenceItem = {
		kind,
		number,
		time: TIME,
		calls: Array.from({ length: count }, (_: unknown, index: number): SequenceCall => ({
			call: { id: `c${index}`, agentType: 'alpha', status: 'running', startedAt: TIME },
			position: index + 1,
			occurrence: 1,
		})),
	};
	return render(<RequestHeader id="title" request={request} />).container;
}

describe('RequestHeader', () => {
	it.each<[SequenceItem['kind'], number | undefined, string]>([
		['user', 1, 'Pedido 1 · 14:02'],
		['auto', undefined, 'automático · 14:02'],
		['unknown', undefined, 'Pedido não identificado · 14:02'],
	])(
		'should title the block when the request is %s',
		(kind: SequenceItem['kind'], number: number | undefined, title: string) => {
			show(kind, 1, number);

			expect(screen.getByRole('heading', { level: 3, name: title })).toHaveAttribute(
				'id',
				'title',
			);
		},
	);

	it.each([
		[0, '0 chamadas'],
		[1, '1 chamada'],
		[5, '5 chamadas'],
	])(
		'should show the call count when the request has %i calls',
		(count: number, text: string) => {
			show('user', count, 1);

			expect(screen.getByText(text)).toBeVisible();
		},
	);

	it('should draw a decorative icon when the request is automatic', () => {
		const container: HTMLElement = show('auto', 1);

		expect(container.querySelector('h3 svg')).toHaveAttribute('aria-hidden', 'true');
	});

	it('should draw no icon when the request came from the user', () => {
		expect(show('user', 1, 1).querySelector('h3 svg')).not.toBeInTheDocument();
	});
});
