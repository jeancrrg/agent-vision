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

let pending: Map<number, FrameRequestCallback> = new Map<number, FrameRequestCallback>();
let handles: number = 0;
let clock: number = 0;

// Runs the animation frames, a tenth of a second apart.
function advance(count: number): void {
	for (let step: number = 0; step < count; step += 1) {
		const callbacks: FrameRequestCallback[] = [...pending.values()];
		pending = new Map<number, FrameRequestCallback>();
		clock += 100;
		act((): void => callbacks.forEach((callback: FrameRequestCallback) => callback(clock)));
	}
}

function runUntil(done: () => boolean): void {
	for (let step: number = 0; step < 500 && !done(); step += 1) advance(1);
	if (!done()) throw new Error('never happened');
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
		pending = new Map<number, FrameRequestCallback>();
		vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback): number => {
			handles += 1;
			pending.set(handles, callback);
			return handles;
		});
		vi.stubGlobal('cancelAnimationFrame', (handle: number): void => {
			pending.delete(handle);
		});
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
			'should label the orchestrator in the scene, out of reach of assistive technology, when %s',
			(_case: string, orchestratorType: string | undefined) => {
				render(<OfficeScene session={{ ...session, orchestratorType }} />);

				const label: HTMLElement = screen.getByText(
					orchestratorType ?? texts.live.orchestrator,
				);
				expect(label.closest('[aria-hidden="true"]')).not.toBeNull();
			},
		);

		it.each<[CallStatus, Actor['pose']]>([
			['running', 'seated'],
			['done', 'standing'],
			['no_signal', 'off'],
		])(
			'should draw the agent with its name and no state label when its call is %s',
			(status: CallStatus, pose: Actor['pose']) => {
				render(<OfficeScene session={sessionWith('alpha', status)} />);

				expect(lastFrame().actors).toEqual([
					expect.objectContaining({ agentType: 'alpha', pose }),
				]);
				expect(screen.getByText('alpha').closest('[aria-hidden="true"]')).not.toBeNull();
				expect(screen.queryByText(/ativo|concluído|sem sinal/i)).not.toBeInTheDocument();
			},
		);

		it('should redraw with the new pose when the session changes', () => {
			const { rerender } = render(<OfficeScene session={sessionWith('alpha', 'done')} />);

			rerender(<OfficeScene session={sessionWith('alpha', 'running')} />);
			runUntil((): boolean => lastFrame().actors[0]?.spot === 'bay');

			expect(lastFrame().actors).toEqual([
				expect.objectContaining({ agentType: 'alpha', spot: 'bay', pose: 'seated' }),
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

	describe('the walk', () => {
		// The lines typed on a monitor, told apart from the name labels by their art size.
		const monitors = (container: HTMLElement): HTMLElement[] => [
			...container.querySelectorAll<HTMLElement>('[style*="--art"]'),
		];
		const spot = (): string | undefined => lastFrame().actors[0]?.spot;

		function called(): ReturnType<typeof render> {
			const view: ReturnType<typeof render> = render(<OfficeScene session={session} />);
			view.rerender(<OfficeScene session={sessionWith('alpha', 'running')} />);
			return view;
		}

		it('should type on the orchestrator monitor only while the robot sits at its desk', () => {
			const { container } = called();
			expect(monitors(container)).toEqual([]);

			runUntil((): boolean => spot() === 'visitor');

			expect(lastFrame().actors[0]).toMatchObject({ x: 386, y: 115, pose: 'seated' });
			expect(monitors(container)).toHaveLength(1);
			expect(monitors(container)[0]).toHaveStyle({ left: '380px', top: '68px' });

			runUntil((): boolean => spot() === 'walking');

			expect(monitors(container)).toEqual([]);
		});

		it('should type on the bay monitor only once the robot sits there', () => {
			const { container } = called();
			runUntil((): boolean => spot() === 'visitor');
			runUntil((): boolean => spot() === 'bay');

			expect(monitors(container)).toHaveLength(1);
			expect(monitors(container)[0]).toHaveStyle({ left: '51px', top: '49px' });
		});

		it('should carry the name label along when the robot walks', () => {
			called();
			const before: string = screen.getByText('alpha').style.cssText;

			advance(8);

			const label: HTMLElement = screen.getByText('alpha');
			expect(label.style.cssText).not.toBe(before);
			expect(parseFloat(label.style.top)).toBeGreaterThanOrEqual(0);
			expect(
				parseFloat(label.style.left) + parseFloat(label.style.width),
			).toBeLessThanOrEqual(550);
		});

		it('should empty the scene and say so when the session ends on the way', () => {
			const view: ReturnType<typeof render> = called();
			advance(5);

			view.rerender(
				<OfficeScene session={{ ...sessionWith('alpha', 'no_signal'), status: 'ended' }} />,
			);

			expect(lastFrame().actors).toEqual([]);
			expect(screen.queryByText('alpha')).not.toBeInTheDocument();
			expect(screen.getByRole('status')).toHaveTextContent(texts.live.sessionEnded);
			expect(pending.size).toBe(0);
		});

		it('should keep the way when the theme changes or the office is resized', async () => {
			called();
			advance(8);
			const before: OfficeFrame['actors'] = lastFrame().actors;

			await setTheme('dark');
			resizeTo(1100, 700);

			expect(lastFrame().actors).toBe(before);
		});

		it('should place the robot with no walk when the screen is opened again', () => {
			const view: ReturnType<typeof render> = called();
			advance(5);
			view.unmount();

			render(<OfficeScene session={sessionWith('alpha', 'running')} />);

			expect(spot()).toBe('bay');
		});
	});

	describe('reduced motion', () => {
		let still: boolean = false;
		let listeners: Set<() => void> = new Set<() => void>();

		// Only the reduced motion query ever matches.
		function fakeQuery(query: string): MediaQueryList {
			const asked: boolean = query === '(prefers-reduced-motion: reduce)';
			return {
				get matches(): boolean {
					return asked && still;
				},
				addEventListener: (_type: string, changed: () => void): void => {
					if (asked) listeners.add(changed);
				},
				removeEventListener: (_type: string, changed: () => void): void => {
					listeners.delete(changed);
				},
			} as unknown as MediaQueryList;
		}

		function prefer(value: boolean): void {
			still = value;
			act((): void => listeners.forEach((changed: () => void): void => changed()));
		}

		beforeEach((): void => {
			still = false;
			listeners = new Set<() => void>();
			vi.stubGlobal('matchMedia', fakeQuery);
		});

		it('should send a called robot straight to its bay without asking for frames', () => {
			still = true;
			const { rerender } = render(<OfficeScene session={session} />);

			rerender(<OfficeScene session={sessionWith('alpha', 'running')} />);

			expect(lastFrame().actors).toEqual([
				expect.objectContaining({ agentType: 'alpha', spot: 'bay', pose: 'seated' }),
			]);
			expect(pending.size).toBe(0);
		});

		it('should stop and resume walking when the preference changes with the screen open', () => {
			const { rerender } = render(<OfficeScene session={session} />);
			rerender(<OfficeScene session={sessionWith('alpha', 'running')} />);
			advance(3);
			expect(lastFrame().actors[0]?.spot).toBe('walking');

			prefer(true);

			expect(lastFrame().actors[0]?.spot).toBe('bay');
			expect(pending.size).toBe(0);

			prefer(false);
			rerender(<OfficeScene session={session} />);
			rerender(<OfficeScene session={{ ...sessionWith('beta', 'running'), id: 'two' }} />);
			const calls: AgentCall[] = [
				...sessionWith('beta', 'running').calls,
				{
					id: 'call-2',
					agentType: 'gamma',
					callerId: null,
					status: 'running',
					startedAt: '2026-01-01T10:00:01.000Z',
				},
			];
			rerender(<OfficeScene session={{ ...session, id: 'two', calls }} />);

			expect(lastFrame().actors).toContainEqual(
				expect.objectContaining({ agentType: 'gamma', spot: 'walking' }),
			);
			expect(pending.size).toBe(1);
		});

		it('should hold the typed lines still in the stylesheet', async () => {
			const { readFile } = await import('node:fs/promises');

			const css: string = await readFile(
				'src/ui/scene/screen-lines/screen-lines.module.css',
				'utf8',
			);

			expect(css).toMatch(
				/@media \(prefers-reduced-motion: reduce\) \{\s*\.line,\s*\.cursor \{\s*animation: none;\s*\}\s*\}/,
			);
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
