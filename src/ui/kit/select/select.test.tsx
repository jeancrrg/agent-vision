import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi, type Mock } from 'vitest';
import { Select } from './select';

describe('Select', () => {
	it('should name the trigger with label and value and announce a collapsed listbox', () => {
		render(<Select label="Projeto" value="alpha" />);

		const trigger: HTMLElement = screen.getByRole('button', { name: 'Projeto: alpha' });
		expect(trigger).toHaveAttribute('aria-haspopup', 'listbox');
		expect(trigger).toHaveAttribute('aria-expanded', 'false');
		expect(trigger).toHaveAttribute('type', 'button');
	});

	it('should show label, value and a decorative chevron', () => {
		render(<Select label="Time" value="beta" />);

		expect(screen.getByText('Time')).toBeVisible();
		expect(screen.getByText('beta')).toBeVisible();
		expect(screen.getByRole('button').querySelector('svg')).toHaveAttribute(
			'aria-hidden',
			'true',
		);
	});

	it('should announce it is expanded when open', () => {
		render(<Select label="Sessão" value="s1" open />);

		expect(screen.getByRole('button', { expanded: true })).toBeInTheDocument();
	});

	it('should call onClick when activated', () => {
		const onClick: Mock<() => void> = vi.fn();
		render(<Select label="Sessão" value="s1" onClick={onClick} />);

		fireEvent.click(screen.getByRole('button'));

		expect(onClick).toHaveBeenCalledOnce();
	});

	it('should be disabled natively and not call onClick when disabled', () => {
		const onClick: Mock<() => void> = vi.fn();
		render(<Select label="Sessão" value="s1" disabled onClick={onClick} />);

		fireEvent.click(screen.getByRole('button'));

		expect(screen.getByRole('button')).toBeDisabled();
		expect(onClick).not.toHaveBeenCalled();
	});
});
