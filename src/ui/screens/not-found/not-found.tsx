import { Link } from 'react-router';
import { texts } from '../../texts';
import { Screen } from '../screen/screen';

export function NotFound(): React.JSX.Element {
	return (
		<Screen title={texts.screens.notFound}>
			<p>
				<Link to="/">{texts.screens.backToProjects}</Link>
			</p>
		</Screen>
	);
}
