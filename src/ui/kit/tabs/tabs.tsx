import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import styles from './tabs.module.css';

export interface Tab {
	id: string;
	label: string;
	content: ReactNode;
}

export function Tabs({ label, tabs }: { label: string; tabs: Tab[] }): React.JSX.Element | null {
	const prefix: string = useId();
	const refs: React.RefObject<(HTMLButtonElement | null)[]> = useRef<
		(HTMLButtonElement | null)[]
	>([]);
	const [selectedId, setSelectedId] = useState(tabs[0]?.id);
	const index: number = Math.max(
		0,
		tabs.findIndex((tab: Tab) => tab.id === selectedId),
	);
	const current: Tab | undefined = tabs[index];

	function select(next: number): void {
		const position: number = (next + tabs.length) % tabs.length;
		setSelectedId(tabs[position]?.id);
		refs.current[position]?.focus();
	}

	function onKeyDown(event: KeyboardEvent): void {
		const moves: Record<string, number> = {
			ArrowRight: index + 1,
			ArrowLeft: index - 1,
			Home: 0,
			End: tabs.length - 1,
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
						aria-selected={position === index}
						aria-controls={`${prefix}-panel`}
						tabIndex={position === index ? 0 : -1}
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
