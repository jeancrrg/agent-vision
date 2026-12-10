import type { Key, ReactNode } from 'react';
import styles from './table.module.css';

export interface Column<Row> {
	key: string;
	header: string;
	render: (row: Row) => ReactNode;
}

interface TableProps<Row> {
	caption: string;
	columns: Column<Row>[];
	rows: Row[];
	rowKey: (row: Row) => Key;
}

export function Table<Row>({ caption, columns, rows, rowKey }: TableProps<Row>): React.JSX.Element {
	return (
		<table className={styles.table}>
			<caption className={styles.caption}>{caption}</caption>
			<thead>
				<tr>
					{columns.map((column: Column<Row>) => (
						<th key={column.key} scope="col">
							{column.header}
						</th>
					))}
				</tr>
			</thead>
			<tbody>
				{rows.map((row: Row) => (
					<tr key={rowKey(row)}>
						{columns.map((column: Column<Row>) => (
							<td key={column.key}>{column.render(row)}</td>
						))}
					</tr>
				))}
			</tbody>
		</table>
	);
}
