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
			render(<OfficeScene session={session} />);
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
		it('should hide the canvas from assistive technology', () => {
			const { container } = render(<OfficeScene session={session} />);

			expect(canvasOf(container).closest('[aria-hidden="true"]')).not.toBeNull();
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
				const { container } = render(<OfficeScene session={session} />);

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
				const { container } = render(<OfficeScene session={session} />);

				resizeTo(1100, 700);

				expect(canvasOf(container).width).toBe(width);
				expect(canvasOf(container).height).toBe(height);
			},
		);

		it('should create the sprites only once when it redraws', () => {
			render(<OfficeScene session={session} />);

			resizeTo(1100, 700);
			resizeTo(600, 400);

			expect(vi.mocked(drawOffice).mock.calls.length).toBeGreaterThan(1);
			expect(createOfficeSprites).toHaveBeenCalledTimes(1);
		});

		it('should draw nothing when there is no 2d context', () => {
			vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

			render(<OfficeScene session={session} />);

			expect(drawOffice).not.toHaveBeenCalled();
			expect(createOfficeSprites).not.toHaveBeenCalled();
		});

		it('should keep working when ResizeObserver is unavailable', () => {
			vi.stubGlobal('ResizeObserver', undefined);

			const { container } = render(<OfficeScene session={session} />);

			expect(canvasOf(container)).toHaveStyle({ width: '550px', height: '350px' });
		});
	});

	describe('theme', () => {
		it('should veil the scene with the light token when no theme is set', () => {
			render(<OfficeScene session={session} />);

			expect(lastFrame().shadeColor).toBe(tokens('light')['scene-shade']);
		});

		it('should veil the scene with the dark token when the dark theme is set', () => {
			document.documentElement.dataset['theme'] = 'dark';

			render(<OfficeScene session={session} />);

			expect(lastFrame().shadeColor).toBe(tokens('dark')['scene-shade']);
		});

		it('should redraw with the new veil when the theme changes', async () => {
			render(<OfficeScene session={session} />);

			await setTheme('dark');
			expect(lastFrame().shadeColor).toBe(tokens('dark')['scene-shade']);

			await setTheme('light');
			expect(lastFrame().shadeColor).toBe(tokens('light')['scene-shade']);
		});
	});

	describe('actors', () => {
		it('should draw only the orchestrator when the session has no calls', () => {
			render(<OfficeScene session={session} />);

			expect(lastFrame().actors).toEqual([]);
			expect(lastFrame().vacant).toBe(false);
			expect(screen.queryByRole('status')).not.toBeInTheDocument();
		});

		it.each([
			['the session defines one', 'tech-lead-agent'],
			['the session defines none', undefined],
		])(
			'should not write the orchestrator name in the scene when %s',
			(_case: string, orchestratorType: string | undefined) => {
				render(<OfficeScene session={{ ...session, orchestratorType }} />);

				expect(screen.queryByText('tech-lead-agent')).not.toBeInTheDocument();
				expect(screen.queryByText(texts.live.orchestrator)).not.toBeInTheDocument();
			},
		);

		it.each<[CallStatus, Actor['pose']]>([
			['running', 'seated'],
			['done', 'standing'],
			['no_signal', 'off'],
		])(
			'should draw the agent without name nor state labels when its call is %s',
			(status: CallStatus, pose: Actor['pose']) => {
				render(<OfficeScene session={sessionWith('alpha', status)} />);

				expect(lastFrame().actors).toEqual([
					expect.objectContaining({ agentType: 'alpha', pose }),
				]);
				expect(screen.queryByText('alpha')).not.toBeInTheDocument();
				expect(screen.queryByText(/ativo|concluído|sem sinal/i)).not.toBeInTheDocument();
			},
		);

		it('should redraw with the new pose when the session changes', () => {
			const { rerender } = render(<OfficeScene session={sessionWith('alpha', 'done')} />);

			rerender(<OfficeScene session={sessionWith('alpha', 'running')} />);

			expect(lastFrame().actors).toEqual([
				expect.objectContaining({ agentType: 'alpha', pose: 'seated' }),
			]);
		});

		it('should show how many agents are out of the scene', () => {
			const calls: AgentCall[] = Array.from(
				{ length: 13 },
				(_value: unknown, index: number): AgentCall => ({
					id: `call-${index}`,
					agentType: `agent-${index}`,
					status: 'running',
					startedAt: '2026-01-01T10:00:00.000Z',
				}),
			);

			render(<OfficeScene session={{ ...session, calls }} />);

			expect(lastFrame().actors).toHaveLength(9);
			expect(screen.getByText('+4')).toBeVisible();
			expect(screen.getByText(texts.live.outOfScene(4))).toBeInTheDocument();
		});
	});

	describe('lights off', () => {
		it.each<[string, Session | null]>([
			['there is no session', null],
			['the session ended', { ...sessionWith('alpha', 'no_signal'), status: 'ended' }],
		])(
			'should darken the office without robots when %s',
			(_case: string, shown: Session | null) => {
				render(<OfficeScene session={shown} />);

				expect(lastFrame().vacant).toBe(true);
				expect(lastFrame().actors).toEqual([]);
			},
		);

		it('should say that the session shows up by itself when nothing is running', () => {
			render(<OfficeScene session={null} />);

			expect(screen.getByRole('status')).toHaveTextContent(texts.live.empty);
		});

		it('should show the given text instead when the project cannot record sessions', () => {
			render(
				<OfficeScene
					session={sessionWith('alpha', 'running')}
					lightsOff
					emptyText={texts.live.emptyNotConfigured}
				/>,
			);

			expect(screen.getByRole('status')).toHaveTextContent(texts.live.emptyNotConfigured);
			expect(screen.getByRole('status')).not.toHaveTextContent(texts.live.empty);
		});
	});
});
