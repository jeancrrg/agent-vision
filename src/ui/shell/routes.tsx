import { Navigate, type RouteObject } from 'react-router';
import { texts } from '../texts';
import { Live } from '../screens/live/live';
import { Monitoring } from '../screens/monitoring/monitoring';
import { NotFound } from '../screens/not-found/not-found';
import { ProjectGate } from '../screens/project-gate/project-gate';
import { Projects } from '../screens/projects/projects';
import { EmptyScreen } from '../screens/screen/screen';
import { Layout } from './layout/layout';

const screen = (path: string, title: string): RouteObject => ({
	path,
	handle: title,
	element: <EmptyScreen key={path} title={title} />,
});

export const routes: RouteObject[] = [
	{
		element: <Layout />,
		children: [
			{ path: '/', element: <Projects /> },
			{ path: '*', element: <NotFound /> },
		],
	},
	{
		path: '/p/:id',
		element: <Layout />,
		children: [
			{ index: true, element: <Navigate to="ao-vivo" replace /> },
			{
				element: <ProjectGate />,
				children: [
					screen('time', texts.screens.team),
					{ path: 'ao-vivo', handle: texts.screens.live, element: <Live /> },
					screen('historico', texts.screens.history),
					screen('sessao/:sid', texts.screens.session),
					screen('resumo', texts.screens.summary),
					{
						path: 'monitoramento',
						handle: texts.screens.monitoring,
						element: <Monitoring />,
					},
				],
			},
		],
	},
];
