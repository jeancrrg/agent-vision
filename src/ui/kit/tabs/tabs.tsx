import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import styles from './tabs.module.css';

export interface Tab {
	id: string;
	label: string;
	content: ReactNode;
	disabled?: boolean;
}

export function Tabs({ label, tabs }: { label: string; tabs: Tab[] }): React.JSX.Element | null {
	const prefix: string = useId();
	const refs: React.RefObject<(HTMLButtonElement | null)[]> = useRef<
		(HTMLButtonElement | null)[]
	>([]);
	const [selectedId, setSelectedId] = useState<string | undefined>(undefined);
	const enabled: Tab[] = tabs.filter((tab: Tab) => !tab.disabled);
	const current: Tab | undefined =
		enabled.find((tab: Tab) => tab.id === selectedId) ?? enabled[0];
	const index: number = enabled.findIndex((tab: Tab) => tab.id === current?.id);

	function select(next: number): void {
		const target: Tab | undefined = enabled[(next + enabled.length) % enabled.length];
		if (!target) return;
		setSelectedId(target.id);
		refs.current[tabs.indexOf(target)]?.focus();
	}

	function onKeyDown(event: KeyboardEvent): void {
		const moves: Record<string, number> = {
			ArrowRight: index + 1,
			ArrowLeft: index - 1,
			Home: 0,
			End: enabled.length - 1,
		};
		const next: number | undefined = moves[event.key];
		if (next === undefined) return;
		event.preventDefault();
		select(next);
	}

	if (!current) return null;

	return (
		<div>
			<div role="tablist" aria-label={label} className={styles.list}>
				{tabs.map((tab: Tab, position: number) => (
					<button
						key={tab.id}
						ref={(element: HTMLButtonElement | null) => {
							refs.current[position] = element;
						}}
						type="button"
						role="tab"
						id={`${prefix}-tab-${tab.id}`}
						aria-selected={tab.id === current.id}
						disabled={tab.disabled}
						aria-controls={`${prefix}-panel`}
						tabIndex={tab.id === current.id ? 0 : -1}
						className={styles.tab}
						onClick={() => setSelectedId(tab.id)}
						onKeyDown={onKeyDown}
					>
						{tab.label}
					</button>
				))}
			</div>
			<div
				role="tabpanel"
				id={`${prefix}-panel`}
				aria-labelledby={`${prefix}-tab-${current.id}`}
				tabIndex={0}
				className={styles.panel}
			>
				{current.content}
			</div>
		</div>
	);
}
