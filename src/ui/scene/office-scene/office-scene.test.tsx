import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Session } from '../../../domain/session';
import { texts } from '../../texts';
import { OfficeScene } from './office-scene';

vi.mock('../office-art', () => ({
	loadOfficeArt: (): Promise<never> => new Promise<never>((): void => undefined),
}));

const session: Session = {
	id: 'session-1',
	startedAt: '2026-01-01T10:00:00.000Z',
	lastEventAt: '2026-01-01T10:00:00.000Z',
	status: 'active',
	requests: [],
	calls: [],
	tokensTotal: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
};

const team: readonly string[] = ['alpha', 'beta'];

let notifications: (() => void)[] = [];
let size: { width: number; height: number } = { width: 0, height: 0 };

class FakeResizeObserver {
	private readonly notify: () => void;

	constructor(callback: () => void) {
		this.notify = callback;
	}

	observe(): void {
		notifications.push(this.notify);
	}

	unobserve(): void {
		return;
	}

	disconnect(): void {
		notifications = notifications.filter(
			(notify: () => void): boolean => notify !== this.notify,
		);
	}
}

function resizeTo(width: number, height: number): void {
	size = { width, height };
	act((): void => {
		notifications.forEach((notify: () => void): void => notify());
	});
}

function office(): HTMLElement {
	return screen.getByRole('region', { name: texts.live.office });
}

describe('OfficeScene', () => {
	beforeEach((): void => {
		notifications = [];
		size = { width: 0, height: 0 };
		vi.stubGlobal('ResizeObserver', FakeResizeObserver);
		vi.stubGlobal('devicePixelRatio', 1);
		vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(
			(): number => size.width,
		);
		vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(
			(): number => size.height,
		);
		render(<OfficeScene session={session} team={team} />);
	});

	afterEach((): void => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
	});

	it('should not be focusable when the viewport has not been measured', () => {
		expect(office()).not.toHaveAttribute('tabindex');
	});

	it('should be focusable when the scene overflows only horizontally', () => {
		resizeTo(1000, 800);

		expect(office()).toHaveAttribute('tabindex', '0');
		office().focus();
		expect(office()).toHaveFocus();
	});

	it('should be focusable when the scene overflows only vertically', () => {
		resizeTo(1200, 600);

		expect(office()).toHaveAttribute('tabindex', '0');
		office().focus();
		expect(office()).toHaveFocus();
	});

	it('should be focusable when the scene overflows in both directions', () => {
		resizeTo(900, 600);

		expect(office()).toHaveAttribute('tabindex', '0');
	});

	it('should not be focusable when the scene fits with room to spare', () => {
		resizeTo(1200, 800);

		expect(office()).not.toHaveAttribute('tabindex');
		office().focus();
		expect(office()).not.toHaveFocus();
	});

	it('should not be focusable when the scene fits the viewport exactly', () => {
		resizeTo(1100, 700);

		expect(office()).not.toHaveAttribute('tabindex');
	});

	it('should be focusable when the scene overflows the width by one pixel', () => {
		resizeTo(1099, 700);

		expect(office()).toHaveAttribute('tabindex', '0');
	});

	it('should be focusable when the scene overflows the height by one pixel', () => {
		resizeTo(1100, 699);

		expect(office()).toHaveAttribute('tabindex', '0');
	});

	it('should stop being focusable when a resize removes the overflow', () => {
		resizeTo(1000, 800);
		expect(office()).toHaveAttribute('tabindex', '0');

		resizeTo(1200, 800);

		expect(office()).not.toHaveAttribute('tabindex');
	});
});
