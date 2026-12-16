import type { ReactNode } from 'react';
import styles from './icons.module.css';

function Icon({
	children,
	size = 'sm',
}: {
	children: ReactNode;
	size?: 'sm' | 'chevron' | 'base' | 'md';
}): React.JSX.Element {
	return (
		<svg
			aria-hidden="true"
			focusable="false"
			className={`${styles.icon} ${styles[size]}`}
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			strokeLinejoin="round"
		>
			{children}
		</svg>
	);
}

export const PlayIcon = (): React.JSX.Element => (
	<Icon>
		<path d="M7 5l12 7-12 7z" fill="currentColor" />
	</Icon>
);

export const CheckIcon = (): React.JSX.Element => (
	<Icon>
		<path d="M4 12.5l5 5L20 6.5" strokeWidth="2.6" />
	</Icon>
);

export const WarningIcon = (): React.JSX.Element => (
	<Icon>
		<path d="M12 3.5L22 20.5H2z" />
		<path d="M12 10v5M12 17.8v.4" />
	</Icon>
);

export const PauseIcon = (): React.JSX.Element => (
	<Icon>
		<path d="M8 5v14M16 5v14" strokeWidth="3.2" />
	</Icon>
);

export const DashedCircleIcon = (): React.JSX.Element => (
	<Icon>
		<circle cx="12" cy="12" r="8.5" strokeDasharray="3 3.6" />
	</Icon>
);

export const CloseIcon = (): React.JSX.Element => (
	<Icon size="md">
		<path d="M6 6l12 12M18 6L6 18" />
	</Icon>
);

export const CopyIcon = (): React.JSX.Element => (
	<Icon size="md">
		<path d="M9 9h11v11H9zM5 15H4V4h11v1" />
	</Icon>
);

export const FolderIcon = (): React.JSX.Element => (
	<Icon size="base">
		<path d="M3 6h6l2 2h10v11H3z" />
	</Icon>
);

export const MoonIcon = (): React.JSX.Element => (
	<Icon size="md">
		<path d="M20 14.5A8.5 8.5 0 019.5 4 8.5 8.5 0 1020 14.5z" />
	</Icon>
);

export const SunIcon = (): React.JSX.Element => (
	<Icon size="md">
		<circle cx="12" cy="12" r="4" />
		<path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" />
	</Icon>
);

export const RepeatIcon = (): React.JSX.Element => (
	<Icon>
		<path d="M20 11a8 8 0 10-2 6M20 4v7h-7" />
	</Icon>
);

export const BranchIcon = (): React.JSX.Element => (
	<Icon>
		<path d="M6 4v16M6 8h12M6 16h12" />
	</Icon>
);

export const ChevronDownIcon = (): React.JSX.Element => (
	<Icon size="chevron">
		<path d="M6 9l6 6 6-6" />
	</Icon>
);
