interface Texts {
	app: {
		name: string;
		title: (screen: string) => string;
		skipToContent: string;
		sections: string;
		rootMissing: string;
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
	kit: {
		selectLabel: (label: string, value: string) => string;
		loading: string;
		avatarNoSignal: (name: string) => string;
		agentModel: (model: string) => string;
		agentTools: (count: number) => string;
		invalidAgent: string;
		copyPath: string;
		popoverLabel: (name: string) => string;
		toastDing: string;
		toastDismiss: string;
	};
	demo: {
		label: string;
		notice: string;
	};
	projects: {
		title: string;
		subtitle: string;
		building: string;
		openOffice: string;
		openHint: string;
		floor: (floor: number) => string;
		agentCount: (count: number) => string;
		checkingFolder: string;
		accessExpired: string;
		unreadableFolder: string;
		add: string;
		nameLabel: string;
		confirm: string;
		cancel: string;
		list: string;
		loading: string;
		opening: string;
		empty: string;
		wrongFolder: (folderName: string) => string;
		globalFolder: string;
		noAgents: (name: string) => string;
		missingFolder: string;
		reauthorize: string;
		expiredBadge: string;
		expiredTitle: string;
		expiredText: (name: string) => string;
		missingBadge: string;
		missingTitle: string;
		missingText: (name: string) => string;
		chooseAgain: string;
		relinkTitle: string;
		relinkQuestion: (name: string) => string;
		otherProject: (name: string) => string;
		remove: string;
		removeQuestion: (name: string) => string;
		confirmRemove: string;
		errorBadge: string;
		errorTitle: string;
		retry: string;
		notFoundTitle: string;
		notFound: string;
		accessTitle: string;
		accessQuestion: (name: string) => string;
		allowAccess: string;
		genericError: string;
	};
	dialog: {
		close: string;
	};
	live: {
		loading: string;
		unavailableTitle: string;
		unavailable: string;
		emptyTitle: string;
		empty: string;
		seeHistory: string;
		errorTitle: string;
		error: string;
		retry: string;
		bar: string;
		project: string;
		session: string;
		sessionOption: (start: string) => string;
		endedSessionOption: (start: string) => string;
		inactiveSessionOption: (start: string) => string;
		teamName: string;
		today: (time: string) => string;
		activeCount: (count: number) => string;
		callCount: (count: number) => string;
		tokenCount: string;
		noSignalCount: string;
		team: string;
		orchestrator: string;
		mainSession: string;
		waitingFor: (count: number) => string;
		groups: Record<'running' | 'waiting' | 'no_signal' | 'done' | 'never_called', string>;
		running: string;
		lastEventAgo: (elapsed: string) => string;
		lostBefore: (action: string) => string;
		noneInFilter: string;
		uncalled: string;
		treeOf: (request: string) => string;
		via: (caller: string) => string;
		finishedIn: (duration: string) => string;
		neverCalled: string;
		office: string;
		sceneStates: Record<'active' | 'done' | 'noSignal' | 'neverCalled', string>;
		calls: string;
		treeTab: string;
		sequenceTab: string;
		tree: string;
		unknownCaller: string;
		sequence: string;
		noCalls: string;
		request: (number: number) => string;
		autoRequest: string;
		unknownRequest: string;
		noCallsInRequest: string;
		parallel: string;
		occurrence: (occurrence: number) => string;
		nested: string;
		calledBy: (caller: string) => string;
		tokens: (total: string) => string;
		tokensUnavailable: string;
		detailsOf: string;
		closeDetails: string;
		tokenParts: Record<'input' | 'output' | 'cacheRead' | 'cacheWrite' | 'total', string>;
		activity: string;
		activityFeed: string;
		collapse: string;
		expand: string;
		noActivity: string;
		calledWith: (caller: string, description: string | undefined) => string;
		started: (agent: string) => string;
		finished: (agent: string) => string;
		lostSignal: (agent: string) => string;
		thousands: (value: string) => string;
		millions: (value: string) => string;
	};
	diff: {
		added: string;
		removed: string;
		summary: (added: number, removed: number) => string;
	};
	monitoring: {
		project: (name: string) => string;
		demoNotice: string;
		checking: string;
		checkAgain: string;
		retry: string;
		stateTitle: string;
		statuses: Record<'not_installed' | 'installed' | 'outdated' | 'problem', string>;
		versions: (installed: string, app: string) => string;
		problems: {
			invalidSettings: (line: number) => string;
			invalidEncoding: string;
			missingHooks: (hooks: string) => string;
			missingCollector: string;
			unknownCollector: string;
		};
		actions: Record<'install' | 'update' | 'repair' | 'remove' | 'cancel', string>;
		previewTitles: Record<'install' | 'update' | 'remove', string>;
		confirm: Record<'install' | 'update' | 'remove', string>;
		applied: Record<'install' | 'update' | 'remove', string>;
		appliedWithProblem: string;
		preparing: string;
		writing: string;
		settingsTitle: string;
		settingsDiff: string;
		settingsUnchanged: string;
		filesTitle: string;
		fileActions: Record<'create' | 'update' | 'delete', string>;
		gitignoreTitle: string;
		deleteHistory: string;
		settingsChanged: string;
		nothingToDo: string;
		readError: string;
		writeError: string;
		openMonitoring: string;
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
		rootMissing: 'Elemento #root não encontrado',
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
	kit: {
		selectLabel: (label: string, value: string) => `${label}: ${value}`,
		loading: 'Carregando',
		avatarNoSignal: (name: string) => `${name}, sem sinal`,
		agentModel: (model: string) => `modelo ${model}`,
		agentTools: (count: number) => (count === 1 ? '1 ferramenta' : `${count} ferramentas`),
		invalidAgent: 'Agente inválido',
		copyPath: 'Copiar caminho',
		popoverLabel: (name: string) => `Detalhes de ${name}`,
		toastDing: 'ding!',
		toastDismiss: 'Dispensar aviso',
	},
	demo: {
		label: 'Demonstração',
		notice: 'Projeto sintético, guardado só na memória desta aba.',
	},
	projects: {
		title: 'Escolha um escritório',
		subtitle:
			'Cada projeto é um andar. Tudo fica no seu computador: o app só lê a pasta que você escolher.',
		building: 'Prédio com um andar por projeto',
		openOffice: 'Abrir escritório',
		openHint: 'Escolha a pasta .claude de um projeto com Claude Code.',
		floor: (floor: number) => `${floor}º`,
		agentCount: (count: number) => (count === 1 ? '1 agente' : `${count} agentes`),
		checkingFolder: 'verificando a pasta…',
		accessExpired: 'permissão da pasta expirou',
		unreadableFolder: 'não foi possível ler a pasta',
		add: 'Adicionar projeto',
		nameLabel: 'Nome do projeto',
		confirm: 'Adicionar',
		cancel: 'Cancelar',
		list: 'Seus projetos',
		loading: 'Carregando projetos…',
		opening: 'Abrindo o projeto…',
		empty: 'Nenhum projeto ainda. Abra o escritório de um projeto para começar.',
		wrongFolder: (folderName: string) =>
			`A pasta "${folderName}" não foi aceita e nada dela foi lido. Escolha a pasta .claude que fica dentro do seu projeto, e não a .claude global do seu usuário. No Linux, use Ctrl+H no seletor para ver pastas ocultas.`,
		globalFolder:
			'Esta é a .claude global do seu usuário e não foi aceita. Nada dela foi aberto nem guardado. Escolha a pasta .claude que fica dentro do seu projeto.',
		noAgents: (name: string) =>
			`Nenhum agente encontrado em ${name}. Crie cada agente como um arquivo .md em .claude/agents/, dentro do seu projeto.`,
		missingFolder: 'pasta não encontrada',
		reauthorize: 'Reautorizar',
		expiredBadge: 'Acesso expirado',
		expiredTitle: 'O navegador fechou o acesso à pasta',
		expiredText: (name: string) =>
			`A pasta .claude do projeto ${name} precisa ser autorizada de novo. É 1 clique.`,
		missingBadge: 'Pasta não encontrada',
		missingTitle: 'A pasta não está mais no lugar',
		missingText: (name: string) =>
			`A pasta .claude do projeto ${name} foi movida ou apagada. Escolha a pasta de novo ou remova o projeto da lista.`,
		chooseAgain: 'Escolher a pasta de novo',
		relinkTitle: 'Liberar acesso',
		relinkQuestion: (name: string) =>
			`A pasta escolhida passa a ser a do projeto ${name}. Libere o acesso para abri-lo.`,
		otherProject: (name: string) =>
			`Essa pasta já é do projeto ${name}. Escolha a pasta .claude do projeto que mudou de lugar.`,
		remove: 'Remover projeto',
		removeQuestion: (name: string) =>
			`O projeto ${name} sai da lista deste navegador. Nenhum arquivo será apagado, e o monitoramento instalado continua no projeto.`,
		confirmRemove: 'Remover da lista',
		errorBadge: 'Erro de leitura',
		errorTitle: 'Não foi possível abrir o projeto',
		retry: 'Tentar de novo',
		notFoundTitle: 'Nenhum escritório aberto',
		notFound:
			'Projeto não encontrado neste navegador. Volte para Projetos e escolha um projeto da lista.',
		accessTitle: 'Liberar acesso',
		accessQuestion: (name: string) =>
			`O projeto ${name} já foi adicionado. Para abri-lo, libere o acesso à pasta .claude dele.`,
		allowAccess: 'Liberar acesso',
		genericError: 'Algo deu errado. Tente de novo.',
	},
	dialog: {
		close: 'Fechar',
	},
	live: {
		loading: 'Carregando as sessões…',
		unavailableTitle: 'Leitura ainda não disponível',
		unavailable:
			'Esta versão ainda não lê os eventos gravados pelo coletor. Nenhuma sessão aparece aqui, mesmo com o monitoramento instalado e o Claude Code trabalhando.',
		emptyTitle: 'Luzes apagadas',
		empty: 'Nenhuma sessão agora. Ela aparece sozinha quando o Claude Code começar.',
		seeHistory: 'Ver histórico',
		errorTitle: 'Não foi possível ler os eventos',
		error: 'Os eventos do projeto sumiram ou estão bloqueados.',
		retry: 'Tentar de novo',
		bar: 'Resumo ao vivo',
		project: 'Projeto',
		session: 'Sessão',
		sessionOption: (start: string) => `${start} · ao vivo`,
		endedSessionOption: (start: string) => `${start} · encerrada`,
		inactiveSessionOption: (start: string) => `${start} · sem atividade`,
		teamName: 'principal',
		today: (time: string) => `hoje ${time}`,
		activeCount: (count: number) => (count === 1 ? 'ativo' : 'ativos'),
		callCount: (count: number) => (count === 1 ? 'chamada' : 'chamadas'),
		tokenCount: 'tokens',
		noSignalCount: 'sem sinal',
		team: 'Time',
		orchestrator: 'orquestrador',
		mainSession: 'Sessão principal',
		waitingFor: (count: number) =>
			count === 1 ? 'Esperando 1 chamada' : `Esperando ${count} chamadas`,
		groups: {
			running: 'Ativos',
			waiting: 'Aguardando',
			no_signal: 'Sem sinal',
			done: 'Concluídos',
			never_called: 'Nunca chamados',
		},
		running: 'Em execução',
		lastEventAgo: (elapsed: string) => `Último evento há ${elapsed}`,
		lostBefore: (action: string) => `${action} · teve chamada sem sinal`,
		noneInFilter: 'Nenhum agente neste filtro.',
		uncalled: 'Ainda não chamados',
		treeOf: (request: string) => `Árvore de chamadas, ${request}`,
		via: (caller: string) => `via ${caller}`,
		finishedIn: (duration: string) => `Terminou em ${duration}`,
		neverCalled: 'Na área de descanso',
		office: 'Escritório',
		sceneStates: {
			active: 'ativo',
			done: 'concluído',
			noSignal: 'sem sinal',
			neverCalled: 'nunca',
		},
		calls: 'Chamadas',
		treeTab: 'Árvore',
		sequenceTab: 'Sequência',
		tree: 'Árvore de chamadas',
		unknownCaller: 'Chamador desconhecido',
		sequence: 'Sequência de chamadas',
		noCalls: 'Nenhum agente foi chamado nesta sessão.',
		request: (number: number) => `Pedido ${number}`,
		autoRequest: 'automático',
		unknownRequest: 'Pedido não identificado',
		noCallsInRequest: 'Nenhuma chamada.',
		parallel: 'em paralelo',
		occurrence: (occurrence: number) => `${occurrence}ª chamada`,
		nested: 'aninhada',
		calledBy: (caller: string) => `Chamado por ${caller}`,
		tokens: (total: string) => `${total} tokens`,
		tokensUnavailable: 'tokens indisponíveis',
		activity: 'Atividade',
		activityFeed: 'Feed de atividade',
		collapse: 'Recolher',
		expand: 'Expandir',
		noActivity: 'Nenhuma atividade nesta sessão.',
		calledWith: (caller: string, description: string | undefined) =>
			description ? `${caller} · ${description}` : caller,
		detailsOf: 'Detalhes de ',
		closeDetails: 'Fechar detalhes',
		tokenParts: {
			input: 'Tokens de entrada',
			output: 'Tokens de saída',
			cacheRead: 'Cache: leitura',
			cacheWrite: 'Cache: escrita',
			total: 'Total',
		},
		started: (agent: string) => `${agent} começou`,
		finished: (agent: string) => `${agent} concluiu`,
		lostSignal: (agent: string) => `${agent} está sem sinal`,
		thousands: (value: string) => `${value} mil`,
		millions: (value: string) => `${value} mi`,
	},
	diff: {
		added: 'Linha adicionada:',
		removed: 'Linha removida:',
		summary: (added: number, removed: number) =>
			`${added === 1 ? '1 linha adicionada' : `${added} linhas adicionadas`}, ${
				removed === 1 ? '1 linha removida' : `${removed} linhas removidas`
			}`,
	},
	monitoring: {
		project: (name: string) => `Projeto ${name}. Nada é alterado sem a sua confirmação.`,
		demoNotice:
			'Modo demonstração: nada é gravado em disco. As mudanças ficam só na memória desta aba.',
		checking: 'Verificando o monitoramento…',
		checkAgain: 'Verificar de novo',
		retry: 'Tentar de novo',
		stateTitle: 'Estado do monitoramento',
		statuses: {
			not_installed: 'Não instalado',
			installed: 'Instalado',
			outdated: 'Desatualizado',
			problem: 'Com problema',
		},
		versions: (installed: string, app: string) =>
			`Coletor do projeto: ${installed}. Coletor deste app: ${app}.`,
		problems: {
			invalidSettings: (line: number) =>
				`O .claude/settings.json tem JSON inválido ou formato inesperado na linha ${line}. Corrija o arquivo e verifique de novo. Nada é gravado enquanto isso.`,
			invalidEncoding:
				'O .claude/settings.json não está em UTF-8. Salve o arquivo como UTF-8 e verifique de novo. Nada é gravado enquanto isso.',
			missingHooks: (hooks: string) => `Faltam hooks no settings.json: ${hooks}.`,
			missingCollector: 'O arquivo .claude/agent-vision/collector.mjs não existe.',
			unknownCollector: 'Não foi possível ler a versão do collector.mjs.',
		},
		actions: {
			install: 'Instalar',
			update: 'Atualizar',
			repair: 'Corrigir instalação',
			remove: 'Remover',
			cancel: 'Cancelar',
		},
		previewTitles: {
			install: 'Prévia da instalação',
			update: 'Prévia da atualização',
			remove: 'Prévia da remoção',
		},
		confirm: {
			install: 'Confirmar instalação',
			update: 'Confirmar atualização',
			remove: 'Confirmar remoção',
		},
		applied: {
			install: 'Instalado: a próxima sessão do Claude Code já será registrada',
			update: 'Monitoramento atualizado: vale a partir da próxima sessão do Claude Code',
			remove: 'Monitoramento removido',
		},
		appliedWithProblem: 'As mudanças foram gravadas, mas o monitoramento ainda tem problemas.',
		preparing: 'Preparando a prévia…',
		writing: 'Gravando…',
		settingsTitle: 'Configuração do Claude Code',
		settingsDiff: 'Mudanças em .claude/settings.json',
		settingsUnchanged: 'O settings.json não muda.',
		filesTitle: 'Arquivos',
		fileActions: { create: 'Criar', update: 'Alterar', delete: 'Apagar' },
		gitignoreTitle: 'Linhas para .claude/agent-vision/.gitignore',
		deleteHistory: 'Apagar também o histórico de execuções',
		settingsChanged:
			'O settings.json mudou depois da prévia. Nada foi gravado. Confira a nova situação.',
		nothingToDo: 'Não há nada a alterar.',
		readError: 'Não foi possível ler a pasta .claude.',
		writeError:
			'Não foi possível gravar na pasta .claude. Parte das mudanças pode ter sido feita: confira o estado.',
		openMonitoring: 'Configurar monitoramento',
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
