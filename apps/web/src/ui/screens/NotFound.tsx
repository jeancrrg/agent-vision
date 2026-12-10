import { Link } from 'react-router';
import { texts } from '../i18n';
import { Screen } from './Screen';

export function NotFound() {
  return (
    <Screen title={texts.screens.notFound}>
      <p>
        <Link to="/">{texts.screens.backToProjects}</Link>
      </p>
    </Screen>
  );
}
