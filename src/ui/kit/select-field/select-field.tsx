import { useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { Select } from '../select/select';
import styles from './select-field.module.css';

export interface SelectOption {
	id: string;
	label: string;
}

interface SelectFieldProps {
	label: string;
	value: string;
	options?: readonly SelectOption[] | undefined;
	size: 'sm' | 'md' | 'lg';
	confirm?: boolean;
	onChange?: ((id: string) => void) | undefined;
}

const browsingKeys: ReadonlySet<string> = new Set<string>([
	'ArrowUp',
	'ArrowDown',
	'ArrowLeft',
	'ArrowRight',
	'Home',
	'End',
	'PageUp',
	'PageDown',
]);

function browses({ key, altKey, ctrlKey, metaKey }: KeyboardEvent): boolean {
	if (altKey || ctrlKey || metaKey) return false;
	return browsingKeys.has(key) || (key.length === 1 && key !== ' ');
}

export function SelectField({
	label,
	value,
	options,
	size,
	confirm = false,
	onChange,
}: SelectFieldProps): React.JSX.Element {
	const byKeyboard: RefObject<boolean> = useRef<boolean>(false);
	const [pending, setPending] = useState<string | null>(null);

	if (!options) {
		return (
			<p className={`${styles.field} ${styles.fixed} ${styles[size]}`}>
				<span className={styles.label}>{label}</span>{' '}
				<span className={styles.value}>{value}</span>
			</p>
		);
	}
	const shown: string = pending ?? value;
	const current: string =
		options.find((option: SelectOption): boolean => option.id === shown)?.label ?? '';

	function discard(): void {
		byKeyboard.current = false;
		setPending(null);
	}

	function commit(id: string): void {
		discard();
		if (id !== value) onChange?.(id);
	}

	function onKeyDown(event: KeyboardEvent<HTMLSelectElement>): void {
		if (!confirm) return;
		if (event.key === 'Enter') {
			if (pending === null) return;
			event.preventDefault();
			commit(pending);
		} else if (browses(event)) byKeyboard.current = true;
		else if (event.key !== 'Shift') discard();
	}

	function choose(id: string): void {
		if (!confirm) onChange?.(id);
		else if (byKeyboard.current) setPending(id);
		else commit(id);
	}

	return (
		<div className={`${styles.field} ${styles[size]}`}>
			<div aria-hidden="true" className={styles.visual}>
				<Select label={label} value={current} tabIndex={-1} className={styles.trigger} />
			</div>
			<select
				aria-label={label}
				title={current}
				value={shown}
				className={styles.native}
				onPointerDown={discard}
				onBlur={discard}
				onKeyDown={onKeyDown}
				onChange={(event: React.ChangeEvent<HTMLSelectElement>) =>
					choose(event.target.value)
				}
			>
				{options.map((option: SelectOption) => (
					<option key={option.id} value={option.id}>
						{option.label}
					</option>
				))}
			</select>
		</div>
	);
}
