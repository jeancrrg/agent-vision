import { Navigate, type RouteObject } from 'react-router';
import { texts } from '../i18n';
import { NotFound } from '../screens/NotFound';
import { Projects } from '../screens/Projects';
import { EmptyScreen } from '../screens/Screen';
import { Layout } from './Layout';

const screen = (path: string, title: string): RouteObject => ({
  path,
  element: <EmptyScreen key={path} title={title} />,
});

/** Rotas da arquitetura §4.5, em modo hash (ADR-007). */
export const routes: RouteObject[] = [
  {
    element: <Layout />,
    children: [
      { path: '/', element: <Projects /> },
      { path: '*', element: <NotFound /> },
    ],
  },
  {
    // layout próprio para o shell conhecer o :id
    path: '/p/:id',
    element: <Layout />,
    children: [
      { index: true, element: <Navigate to="ao-vivo" replace /> },
      screen('time', texts.screens.team),
      screen('ao-vivo', texts.screens.live),
      screen('historico', texts.screens.history),
      screen('sessao/:sid', texts.screens.session),
      screen('resumo', texts.screens.summary),
      screen('monitoramento', texts.screens.monitoring),
    ],
  },
];
