import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi, type Mock } from 'vitest';
import { FeedItem } from './feed-item';

describe('FeedItem', () => {
	it('should name the button with time, agent and message', () => {
		render(<FeedItem agentType="alpha" time="10:42" name="alpha" message="começou" />);

		expect(screen.getByRole('button', { name: '10:42 alpha começou' })).toHaveAttribute(
			'type',
			'button',
		);
	});

	it('should show the agent name in bold with the agent color', () => {
		render(<FeedItem agentType="alpha" color={4} time="10:42" name="alpha" message="ok" />);

		const name: HTMLElement = screen.getByText('alpha');
		expect(name.tagName).toBe('STRONG');
		expect(name).toHaveAttribute('data-agent-color', '4');
	});

	it('should keep the full message as title when it is truncated visually', () => {
		const message: string = 'mensagem sintética '.repeat(30).trim();
		render(<FeedItem agentType="alpha" time="10:42" name="alpha" message={message} />);

		expect(screen.getByTitle(message)).toHaveTextContent(message);
	});

	it('should mark the item as current only when selected', () => {
		const { rerender } = render(
			<FeedItem agentType="alpha" time="10:42" name="alpha" message="ok" />,
		);
		expect(screen.getByRole('button')).not.toHaveAttribute('aria-current');

		rerender(<FeedItem agentType="alpha" time="10:42" name="alpha" message="ok" selected />);

		expect(screen.getByRole('button')).toHaveAttribute('aria-current', 'true');
	});

	it('should call onClick when clicked and stay silent when disabled', () => {
		const onClick: Mock<() => void> = vi.fn();
		const { rerender } = render(
			<FeedItem agentType="alpha" time="10:42" name="alpha" message="ok" onClick={onClick} />,
		);
		fireEvent.click(screen.getByRole('button'));
		expect(onClick).toHaveBeenCalledOnce();

		rerender(
			<FeedItem
				agentType="alpha"
				time="10:42"
				name="alpha"
				message="ok"
				disabled
				onClick={onClick}
			/>,
		);
		fireEvent.click(screen.getByRole('button'));

		expect(screen.getByRole('button')).toBeDisabled();
		expect(onClick).toHaveBeenCalledOnce();
	});
});
