import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AgentCall, CallStatus, Session } from '../../../domain/session';
import { texts } from '../../texts';
import { tokens } from '../../tokens/tokens';
import { drawOffice, type OfficeFrame } from '../draw-office';
import type { Actor } from '../office-plan';
import { createOfficeSprites, type OfficeSprites } from '../office-sprites';
import { OfficeScene } from './office-scene';

vi.mock('../draw-office', () => ({ drawOffice: vi.fn() }));
vi.mock('../office-sprites', () => ({ createOfficeSprites: vi.fn() }));

const sprites: OfficeSprites = {
	scene: document.createElement('canvas'),
	orchestrator: document.createElement('canvas'),
	chair: document.createElement('canvas'),
	robot: (): HTMLCanvasElement => document.createElement('canvas'),
};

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

function sessionWith(agentType: string, status: CallStatus): Session {
	const call: AgentCall = {
		id: 'call-1',
		agentType,
		callerId: null,
		status,
		startedAt: '2026-01-01T10:00:00.000Z',
	};
	return { ...session, calls: [call] };
}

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

function canvasOf(container: HTMLElement): HTMLCanvasElement {
	const canvas: HTMLCanvasElement | null = container.querySelector('canvas');
	if (!canvas) throw new Error('no canvas');
	return canvas;
}

function lastFrame(): OfficeFrame {
	const frame: OfficeFrame | undefined = vi.mocked(drawOffice).mock.calls.at(-1)?.[1];
	if (!frame) throw new Error('nothing was drawn');
	return frame;
}

async function setTheme(theme: 'light' | 'dark'): Promise<void> {
	await act(async (): Promise<void> => {
		document.documentElement.dataset['theme'] = theme;
		await Promise.resolve();
	});
}

describe('OfficeScene', () => {
	beforeEach((): void => {
		notifications = [];
		size = { width: 0, height: 0 };
		vi.mocked(drawOffice).mockClear();
		vi.mocked(createOfficeSprites).mockClear();
		vi.mocked(createOfficeSprites).mockReturnValue(sprites);
		vi.stubGlobal('ResizeObserver', FakeResizeObserver);
		vi.stubGlobal('devicePixelRatio', 1);
		vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(
			(): number => size.width,
		);
		vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(
			(): number => size.height,
		);
		vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as never);
	});

	afterEach((): void => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
		delete document.documentElement.dataset['theme'];
	});

	describe('focus', () => {
		beforeEach((): void => {
			render(<OfficeScene session={session} team={team} />);
		});

		it('should not be focusable when the viewport has not been measured', () => {
			expect(office()).not.toHaveAttribute('tabindex');
		});

		it.each([
			['only horizontally', 540, 400],
			['only vertically', 600, 340],
			['in both directions', 500, 300],
			['the width by one pixel', 549, 350],
			['the height by one pixel', 550, 349],
		])(
			'should be focusable when the scene overflows %s',
			(_case: string, width: number, height: number) => {
				resizeTo(width, height);

				expect(office()).toHaveAttribute('tabindex', '0');
				office().focus();
				expect(office()).toHaveFocus();
			},
		);

		it.each([
			['fits the viewport exactly at the smallest scale', 550, 350],
			['fits with room to spare', 600, 400],
			['fits by dropping to one and a quarter', 700, 450],
			['fits by dropping to one and a half', 1000, 600],
			['fits at twice the size', 1100, 700],
			['is one pixel short of the next scale', 1099, 699],
		])(
			'should not be focusable when the scene %s',
			(_case: string, width: number, height: number) => {
				resizeTo(width, height);

				expect(office()).not.toHaveAttribute('tabindex');
				office().focus();
				expect(office()).not.toHaveFocus();
			},
		);

		it('should stop being focusable when a resize removes the overflow', () => {
			resizeTo(500, 300);
			expect(office()).toHaveAttribute('tabindex', '0');

			resizeTo(1200, 800);

			expect(office()).not.toHaveAttribute('tabindex');
		});
	});

	describe('rendering', () => {
		it('should hide the canvas and the labels from assistive technology', () => {
			const { container } = render(<OfficeScene session={session} team={team} />);

			expect(canvasOf(container).closest('[aria-hidden="true"]')).not.toBeNull();
			expect(screen.getByText('alpha').closest('[aria-hidden="true"]')).not.toBeNull();
			expect(office()).not.toHaveAttribute('aria-hidden');
		});

		it.each([
			[0, 0, '550px', '350px'],
			[700, 450, '687.5px', '437.5px'],
			[900, 600, '825px', '525px'],
			[1200, 800, '1100px', '700px'],
		])(
			'should size the stage for a %i x %i viewport as %s x %s',
			(width: number, height: number, expectedWidth: string, expectedHeight: string) => {
				const { container } = render(<OfficeScene session={session} team={team} />);

				resizeTo(width, height);

				expect(canvasOf(container)).toHaveStyle({
					width: expectedWidth,
					height: expectedHeight,
				});
			},
		);

		it.each([
			[1, 1100, 700],
			[2, 2200, 1400],
			[0, 1100, 700],
		])(
			'should size the canvas buffer when the pixel ratio is %i',
			(ratio: number, width: number, height: number) => {
				vi.stubGlobal('devicePixelRatio', ratio);
				const { container } = render(<OfficeScene session={session} team={team} />);

				resizeTo(1100, 700);

				expect(canvasOf(container).width).toBe(width);
				expect(canvasOf(container).height).toBe(height);
			},
		);

		it('should create the sprites only once when it redraws', () => {
			render(<OfficeScene session={session} team={team} />);

			resizeTo(1100, 700);
			resizeTo(600, 400);

			expect(vi.mocked(drawOffice).mock.calls.length).toBeGreaterThan(1);
			expect(createOfficeSprites).toHaveBeenCalledTimes(1);
		});

		it('should draw nothing when there is no 2d context', () => {
			vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

			render(<OfficeScene session={session} team={team} />);

			expect(drawOffice).not.toHaveBeenCalled();
			expect(createOfficeSprites).not.toHaveBeenCalled();
		});

		it('should keep working when ResizeObserver is unavailable', () => {
			vi.stubGlobal('ResizeObserver', undefined);

			const { container } = render(<OfficeScene session={session} team={team} />);

			expect(canvasOf(container)).toHaveStyle({ width: '550px', height: '350px' });
		});
	});

	describe('theme', () => {
		it('should veil the scene with the light token when no theme is set', () => {
			render(<OfficeScene session={session} team={team} />);

			expect(lastFrame().shadeColor).toBe(tokens('light')['scene-shade']);
		});

		it('should veil the scene with the dark token when the dark theme is set', () => {
			document.documentElement.dataset['theme'] = 'dark';

			render(<OfficeScene session={session} team={team} />);

			expect(lastFrame().shadeColor).toBe(tokens('dark')['scene-shade']);
		});

		it('should redraw with the new veil when the theme changes', async () => {
			render(<OfficeScene session={session} team={team} />);

			await setTheme('dark');
			expect(lastFrame().shadeColor).toBe(tokens('dark')['scene-shade']);

			await setTheme('light');
			expect(lastFrame().shadeColor).toBe(tokens('light')['scene-shade']);
		});
	});

	describe('actors', () => {
		it('should draw the agents never called in the lounge', () => {
			render(<OfficeScene session={session} team={team} />);

			expect(lastFrame().actors).toEqual([
				expect.objectContaining({ agentType: 'alpha', pose: 'standing' }),
				expect.objectContaining({ agentType: 'beta', pose: 'standing' }),
			]);
			expect(screen.getAllByText(texts.live.sceneStates.neverCalled)).toHaveLength(2);
		});

		it.each<[CallStatus, Actor['pose'], string]>([
			['running', 'seated', 'ativo'],
			['done', 'standing', 'concluído'],
			['no_signal', 'off', 'sem sinal'],
		])(
			'should draw and label the agent when its call is %s',
			(status: CallStatus, pose: Actor['pose'], text: string) => {
				render(<OfficeScene session={sessionWith('alpha', status)} team={['alpha']} />);

				expect(lastFrame().actors).toEqual([
					expect.objectContaining({ agentType: 'alpha', pose }),
				]);
				expect(screen.getByText(text, { exact: true })).toBeInTheDocument();
			},
		);

		it('should redraw with the new pose when the session changes', () => {
			const { rerender } = render(<OfficeScene session={session} team={['alpha']} />);

			rerender(<OfficeScene session={sessionWith('alpha', 'running')} team={['alpha']} />);

			expect(lastFrame().actors).toEqual([
				expect.objectContaining({ agentType: 'alpha', pose: 'seated' }),
			]);
		});

		it('should draw and label only the robots that fit when the team exceeds the lounge', () => {
			const crowd: string[] = Array.from(
				{ length: 14 },
				(_value: unknown, index: number): string => `agent-${index}`,
			);

			render(<OfficeScene session={session} team={crowd} />);

			expect(lastFrame().actors).toHaveLength(10);
			expect(screen.getAllByText(/^agent-\d+$/)).toHaveLength(10);
		}, 30000);
	});
});
