import logo from '../../assets/logo.svg';
import { texts } from '../../texts';
import styles from './brand.module.css';

export function Brand(): React.JSX.Element {
	return (
		<span className={styles.brand}>
			<img src={logo} alt="" className={styles.logo} />
			<span>{texts.app.name}</span>
		</span>
	);
}
