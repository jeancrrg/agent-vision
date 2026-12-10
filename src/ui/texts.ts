interface Texts {
	app: {
		name: string;
		title: (screen: string) => string;
		skipToContent: string;
		sections: string;
		useLightTheme: string;
		useDarkTheme: string;
	};
	screens: Record<
		| 'projects'
		| 'live'
		| 'team'
		| 'history'
		| 'session'
		| 'summary'
		| 'monitoring'
		| 'notFound'
		| 'empty'
		| 'backToProjects',
		string
	>;
	nav: Record<'live' | 'team' | 'history' | 'summary' | 'monitoring', string>;
	states: Record<'active' | 'done' | 'noSignal' | 'idle' | 'neverCalled', string>;
	demo: {
		label: string;
		agentsFound: (count: number) => string;
		notice: string;
	};
	dialog: {
		close: string;
	};
	unsupported: Record<
		| 'badge'
		| 'title'
		| 'explanation'
		| 'illustration'
		| 'copyAddress'
		| 'copied'
		| 'copyFailed',
		string
	>;
}

export const texts: Texts = {
	app: {
		name: 'agent-vision',
		title: (screen: string) => `${screen} · agent-vision`,
		skipToContent: 'Pular para o conteúdo',
		sections: 'Seções',
		useLightTheme: 'Usar tema claro',
		useDarkTheme: 'Usar tema escuro',
	},
	screens: {
		projects: 'Projetos',
		live: 'Ao vivo',
		team: 'Time',
		history: 'Histórico',
		session: 'Sessão',
		summary: 'Resumo do time',
		monitoring: 'Monitoramento',
		notFound: 'Página não encontrada',
		empty: 'Esta tela ainda não tem conteúdo.',
		backToProjects: 'Voltar para Projetos',
	},
	nav: {
		live: 'Ao vivo',
		team: 'Time',
		history: 'Histórico',
		summary: 'Resumo',
		monitoring: 'Monitoramento',
	},
	states: {
		active: 'Ativo',
		done: 'Concluído',
		noSignal: 'Sem sinal',
		idle: 'Aguardando',
		neverCalled: 'Nunca chamado',
	},
	demo: {
		label: 'Demonstração',
		agentsFound: (count: number) =>
			count === 1 ? '1 agente encontrado' : `${count} agentes encontrados`,
		notice: 'Projeto sintético, guardado só na memória desta aba.',
	},
	dialog: {
		close: 'Fechar',
	},
	unsupported: {
		badge: 'Navegador sem suporte',
		title: 'Este escritório só abre no Chrome ou no Edge',
		explanation:
			'O agent-vision lê a pasta .claude do projeto pela File System Access API, disponível no Chrome e no Edge para computador. Abra este mesmo endereço em um deles, no Windows ou Linux.',
		illustration: 'Escritório fechado: luzes apagadas e todos os robôs desligados.',
		copyAddress: 'Copiar endereço',
		copied: 'Endereço copiado.',
		copyFailed: 'Não foi possível copiar. Copie o endereço da barra de endereços.',
	},
};
