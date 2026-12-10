import logo from '../assets/logo.svg';
import { texts } from '../i18n';
import styles from './Shell.module.css';

export function Brand() {
  return (
    <span className={styles.brand}>
      <img src={logo} alt="" className={styles.logo} />
      <span>{texts.app.name}</span>
    </span>
  );
}
