import styles from './brand.module.css';

export function Wordmark({ label }: { label: string }): React.JSX.Element {
	return (
		<svg
			role="img"
			aria-label={label}
			width="142"
			height="18"
			viewBox="0 0 71 9"
			shapeRendering="crispEdges"
			className={styles.wordmark}
		>
			<path
				fill="currentColor"
				d="M44 0h1v1h-1zM56 0h1v1h-1zM25 0h1v2h-1zM1 2h3v1h-3zM7 2h4v1h-4zM13 2h3v1h-3zM18 2h4v1h-4zM24 2h4v1h-4zM49 2h4v1h-4zM61 2h3v1h-3zM66 2h4v1h-4zM4 3h1v1h-1zM12 3h1v1h-1zM16 3h1v1h-1zM48 3h1v1h-1zM36 2h1v3h-1zM40 2h1v3h-1zM6 3h1v2h-1zM10 3h1v2h-1zM1 4h4v1h-4zM12 4h5v1h-5zM31 4h3v1h-3zM49 4h3v1h-3zM25 3h1v3h-1zM60 3h1v3h-1zM64 3h1v3h-1zM0 5h1v1h-1zM4 5h1v1h-1zM7 5h4v1h-4zM12 5h1v1h-1zM37 5h1v1h-1zM39 5h1v1h-1zM52 5h1v1h-1zM44 2h1v5h-1zM56 2h1v5h-1zM18 3h1v4h-1zM22 3h1v4h-1zM66 3h1v4h-1zM70 3h1v4h-1zM1 6h4v1h-4zM13 6h3v1h-3zM26 6h3v1h-3zM38 6h1v1h-1zM48 6h4v1h-4zM61 6h3v1h-3zM10 6h1v2h-1zM6 7h1v1h-1zM7 8h3v1h-3z"
			/>
		</svg>
	);
}
