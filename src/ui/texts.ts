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
		'projects' | 'live' | 'summary' | 'monitoring' | 'notFound' | 'empty' | 'backToProjects',
		string
	>;
	nav: Record<'live' | 'summary', string>;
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
		floor: (floor: number) => string;
		add: string;
		addHint: string;
		list: string;
		loading: string;
		empty: string;
		loadError: string;
		added: (name: string) => string;
		removed: string;
		openLive: string;
		openLiveOf: (name: string) => string;
		settings: string;
		settingsOf: (name: string) => string;
		statuses: Record<
			| 'configured'
			| 'collectorOutdated'
			| 'collectorChanged'
			| 'collectorMissing'
			| 'notConfigured'
			| 'setupAgain'
			| 'accessExpired'
			| 'folderMissing'
			| 'reload'
			| 'checking'
			| 'readError',
			string
		>;
		opening: string;
		reauthorize: string;
		expiredTitle: string;
		expiredText: (name: string) => string;
		missingTitle: string;
		missingText: (name: string) => string;
		oldAccessTitle: string;
		oldAccessText: (name: string) => string;
		unconfiguredTitle: string;
		configure: string;
		configureAgain: string;
		unlist: string;
		unlistText: (name: string) => string;
		cancel: string;
		errorTitle: string;
		retry: string;
		notFoundTitle: string;
		notFound: string;
		genericError: string;
	};
	setup: {
		previewTitle: string;
		removalTitle: string;
		chosenFolder: (name: string) => string;
		nameLabel: string;
		nameRequired: string;
		noSettings: string;
		fileTitles: Record<'create' | 'update' | 'delete', string>;
		fileActions: Record<'create' | 'update' | 'delete', string>;
		addedLines: string;
		removedLines: string;
		hooksNote: string;
		denyNote: string;
		backupNote: string;
		gitNote: string;
		descriptionNote: string;
		windowsNote: string;
		permissionNote: string;
		configure: string;
		cancel: string;
		preparing: string;
		configuring: string;
		removing: string;
		nothingToDo: string;
		addToList: string;
		doneTitle: string;
		doneText: string;
		backToProjects: string;
		closeSessions: string;
		keepHistory: string;
		eraseWarning: string;
		remove: string;
		removedKeepingHistory: string;
		claudeFolder: string;
		globalFolder: string;
		ownFolder: string;
		foreignContent: (names: string) => string;
		otherProject: (name: string) => string;
		otherFolder: (name: string) => string;
		checkFailed: string;
		chooseOther: string;
		invalidSettings: (line: number, message: string) => string;
		invalidEncoding: string;
		settingsChanged: string;
		incompleteInstall: string;
		incompleteRemoval: string;
		unverifiedTitle: string;
		unverified: (path: string) => string;
		backupKept: string;
		checkBackupBeforeRetry: string;
		backupTitle: string;
		backupExists: string;
		copied: string;
		copyFailed: string;
		staleTitle: string;
		stale: string;
		reload: string;
		retry: string;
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
		emptyNotConfigured: string;
		emptyMissingCollector: string;
		emptyMissingCollectorStale: string;
		notShowingUp: string;
		changeProject: string;
		errorTitle: string;
		error: string;
		retry: string;
		reopen: string;
		bar: string;
		project: string;
		session: string;
		sessionOption: (start: string) => string;
		endedSessionOption: (start: string) => string;
		inactiveSessionOption: (start: string) => string;
		sessionSwitched: (previous: string, next: string, team: string) => string;
		skippedFiles: string;
		today: (time: string) => string;
		activeCount: (count: number) => string;
		callCount: (count: number) => string;
		tokenCount: string;
		noSignalCount: string;
		team: string;
		orchestrator: string;
		mainSession: string;
		waitingFor: (count: number) => string;
		groups: Record<'running' | 'waiting' | 'no_signal' | 'done', string>;
		running: string;
		lastEventAgo: (elapsed: string) => string;
		lostBefore: (action: string) => string;
		noneInFilter: string;
		treeOf: (request: string) => string;
		via: (caller: string) => string;
		finishedIn: (duration: string) => string;
		office: string;
		sessionEnded: string;
		sessionIdle: string;
		outOfScene: (count: number) => string;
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
		stateTitle: string;
		rootNote: string;
		notConfigured: string;
		hooksOutdated: string;
		updateCollector: string;
		updateText: string;
		update: string;
		updated: string;
		permissionHint: string;
		missingTitle: string;
		missingText: string;
		missingStaleText: string;
		changedTitle: string;
		changedText: string;
		restore: string;
		accessDenied: string;
		unverified: string;
		needsRoot: string;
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
		summary: 'Resumo do time',
		monitoring: 'Configuração',
		notFound: 'Página não encontrada',
		empty: 'Esta tela ainda não tem conteúdo.',
		backToProjects: 'Voltar para Projetos',
	},
	nav: {
		live: 'Ao vivo',
		summary: 'Resumo',
	},
	states: {
		active: 'Ativo',
		done: 'Concluído',
		noSignal: 'Sem sinal',
		idle: 'Esperando agentes',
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
		subtitle: 'Cada projeto é um andar. Tudo fica no seu computador.',
		building: 'Prédio com um andar por projeto',
		floor: (floor: number) => `${floor}º`,
		add: 'Adicionar projeto',
		addHint: 'Escolha a pasta raiz do projeto, aquela onde você abre o Claude Code.',
		list: 'Seus projetos',
		loading: 'Carregando projetos…',
		empty: 'Nenhum projeto ainda. Adicione um projeto para começar.',
		loadError: 'Não foi possível carregar os projetos. Recarregue a página.',
		added: (name: string) => `Projeto ${name} adicionado.`,
		removed: 'Projeto removido.',
		openLive: 'Abrir Ao vivo',
		openLiveOf: (name: string) => `Abrir Ao vivo de ${name}`,
		settings: 'Configuração',
		settingsOf: (name: string) => `Configuração de ${name}`,
		statuses: {
			configured: 'Configurado',
			collectorOutdated: 'Coletor desatualizado',
			collectorChanged: 'Coletor alterado',
			collectorMissing: 'Coletor ausente',
			notConfigured: 'Não configurado',
			setupAgain: 'Precisa configurar de novo',
			accessExpired: 'Acesso expirado',
			folderMissing: 'Pasta não encontrada',
			reload: 'Recarregue a página',
			checking: 'Verificando a pasta…',
			readError: 'Erro de leitura',
		},
		opening: 'Abrindo o projeto…',
		reauthorize: 'Reautorizar',
		expiredTitle: 'O navegador fechou o acesso à pasta',
		expiredText: (name: string) =>
			`Autorize de novo a pasta de dados do projeto ${name}. É um clique.`,
		missingTitle: 'A pasta de dados não está mais lá',
		missingText: (name: string) => `Não encontramos a pasta agent-vision do projeto ${name}.`,
		oldAccessTitle: 'Precisa configurar de novo',
		oldAccessText: (name: string) =>
			`O projeto ${name} foi salvo em um formato antigo. Escolha a pasta raiz para configurar.`,
		unconfiguredTitle: 'Projeto não configurado',
		configure: 'Configurar',
		configureAgain: 'Configurar de novo',
		unlist: 'Tirar da lista',
		unlistText: (name: string) =>
			`O projeto ${name} sai da lista deste navegador. Nenhum arquivo é apagado. Se ainda estiver configurado, o registro continua.`,
		cancel: 'Cancelar',
		errorTitle: 'Não foi possível abrir o projeto',
		retry: 'Tentar de novo',
		notFoundTitle: 'Nenhum escritório aberto',
		notFound:
			'Projeto não encontrado neste navegador. Volte para Projetos e escolha um projeto da lista.',
		genericError: 'Algo deu errado. Tente de novo.',
	},
	setup: {
		previewTitle: 'Prévia da configuração',
		removalTitle: 'Prévia da remoção',
		chosenFolder: (name: string) => `Pasta escolhida: ${name}`,
		nameLabel: 'Nome do projeto',
		nameRequired: 'Informe o nome do projeto.',
		noSettings:
			'Esta pasta ainda não tem .claude/settings.local.json. Confira se é a pasta onde você abre o Claude Code.',
		fileTitles: {
			create: 'Arquivos a criar',
			update: 'Arquivos a alterar',
			delete: 'Arquivos a apagar',
		},
		fileActions: { create: 'Criar', update: 'Alterar', delete: 'Apagar' },
		addedLines: 'Linhas acrescentadas em .claude/settings.local.json',
		removedLines: 'Linhas retiradas de .claude/settings.local.json',
		hooksNote:
			'Registro: o Claude Code avisa o coletor quando uma sessão ou um agente começa e termina.',
		denyNote:
			'Proteção: uma regra impede o Claude Code de editar a pasta agent-vision com as ferramentas de edição. Comandos de terminal não são cobertos por ela.',
		backupNote:
			'Antes de alterar o settings.local.json, fazemos uma cópia temporária em agent-vision/. Ela é apagada depois que a gravação é conferida.',
		gitNote: 'Mantenha o settings.local.json fora do git.',
		descriptionNote:
			'É gravada a descrição curta de cada chamada de agente, com até 200 caracteres. Pedidos, respostas e código não são gravados.',
		windowsNote: 'No Windows, uma sessão aberta em subpasta ou worktree não é registrada.',
		permissionNote:
			'Quando o navegador pedir acesso à pasta raiz, não marque “Permitir em todas as visitas”. A raiz só é necessária para configurar e remover.',
		configure: 'Configurar',
		cancel: 'Cancelar',
		preparing: 'Preparando a prévia…',
		configuring: 'Configurando…',
		removing: 'Removendo…',
		nothingToDo: 'Nada a alterar. Este projeto já está configurado.',
		addToList: 'Adicionar à lista',
		doneTitle: 'Projeto configurado',
		doneText:
			'Sessões do Claude Code que já estavam abertas não são registradas. Abra uma sessão nova e faça um pedido; ela aparece sozinha no Ao vivo.',
		backToProjects: 'Voltar para Projetos',
		closeSessions: 'Feche as sessões abertas do Claude Code antes de confirmar.',
		keepHistory: 'Manter histórico',
		eraseWarning:
			'O histórico será apagado e não pode ser recuperado. Arquivos que não são do agent-vision continuam na pasta.',
		remove: 'Remover',
		removedKeepingHistory:
			'Configuração removida. O histórico foi mantido; hoje só as sessões do dia aparecem aqui.',
		claudeFolder:
			'Essa é a pasta .claude. Escolha a pasta acima dela, a raiz do projeto. Nada foi gravado.',
		globalFolder:
			'Essa pasta guarda a configuração global do Claude Code, do seu usuário. Escolha a pasta de um projeto. Os arquivos pessoais não foram abertos e nada foi gravado.',
		ownFolder:
			'Essa é a pasta de dados do agent-vision. Escolha a pasta acima dela. Nada foi gravado.',
		foreignContent: (names: string) =>
			`Já existem nesta raiz itens que não são do site ou estão com outro nome ou tipo: ${names}. Nada foi alterado. Mova ou renomeie esses itens e tente de novo.`,
		otherProject: (name: string) => `Essa é a pasta do projeto ${name}. Nada foi alterado.`,
		otherFolder: (name: string) =>
			`A pasta escolhida não é a do projeto ${name}. Nada foi alterado.`,
		checkFailed: 'Não foi possível conferir a pasta. Nada foi gravado.',
		chooseOther: 'Escolher outra pasta',
		invalidSettings: (line: number, message: string) =>
			`O .claude/settings.local.json tem um erro na linha ${line}: ${message}. Corrija o arquivo e tente de novo. Nada foi gravado.`,
		invalidEncoding:
			'O .claude/settings.local.json não está em UTF-8. Salve como UTF-8 e tente de novo. Nada foi gravado.',
		settingsChanged:
			'O settings.local.json ou a pasta agent-vision mudou depois da prévia. Seu arquivo não foi sobrescrito. Confira a nova prévia.',
		incompleteInstall:
			'A configuração ficou incompleta: não foi possível gravar todos os arquivos. Nenhum hook aponta para um coletor inexistente. Tente configurar de novo.',
		incompleteRemoval:
			'A remoção ficou incompleta. Os hooks e arquivos que sobraram saem ao tentar de novo.',
		unverifiedTitle: 'Não foi possível conferir a gravação',
		unverified: (path: string) => `O arquivo ${path} não ficou como o esperado.`,
		backupKept: 'A cópia do arquivo original está em agent-vision/settings.local.json.bak.',
		checkBackupBeforeRetry: 'Confira e apague a cópia antes de tentar de novo.',
		backupTitle: 'Há uma cópia de segurança anterior',
		backupExists:
			'Uma gravação anterior deixou uma cópia em agent-vision/settings.local.json.bak. Ela pode ser a única versão boa do seu settings.local.json. Confira, restaure se precisar, apague a cópia e tente de novo. Nada foi gravado.',
		copied: 'Caminho copiado.',
		copyFailed: 'Não foi possível copiar o caminho.',
		staleTitle: 'Recarregue a página',
		stale: 'Este projeto foi configurado por uma versão mais nova do site. Recarregue antes de alterar. Nada foi gravado.',
		reload: 'Recarregar a página',
		retry: 'Tentar de novo',
	},
	dialog: {
		close: 'Fechar',
	},
	live: {
		loading: 'Carregando as sessões…',
		unavailableTitle: 'Leitura ainda não disponível',
		unavailable:
			'Esta versão ainda não lê os eventos gravados pelo coletor. Nenhuma sessão aparece aqui, mesmo com o projeto configurado e o Claude Code trabalhando.',
		emptyTitle: 'Luzes apagadas',
		empty: 'Nenhuma sessão em andamento. Ela aparece sozinha quando o Claude Code começar.',
		emptyNotConfigured:
			'Nenhuma sessão em andamento. Configure o projeto primeiro: sem isso, novas sessões não são registradas.',
		emptyMissingCollector:
			'Nenhuma sessão em andamento. Restaure o coletor primeiro: sem ele, novas sessões não são registradas.',
		emptyMissingCollectorStale:
			'Nenhuma sessão em andamento. Recarregue a página primeiro: o coletor precisa ser restaurado.',
		notShowingUp:
			'Não apareceu? Abra uma sessão nova na pasta raiz configurada. Subpastas e worktrees não são registradas no Windows.',
		changeProject: 'Trocar de projeto',
		errorTitle: 'Não foi possível ler os eventos',
		error: 'Os eventos do projeto sumiram ou estão bloqueados.',
		retry: 'Tentar de novo',
		reopen: 'Abrir o projeto de novo',
		bar: 'Resumo ao vivo',
		project: 'Projeto',
		session: 'Sessão',
		sessionOption: (start: string) => `${start} · ao vivo`,
		endedSessionOption: (start: string) => `${start} · encerrada`,
		inactiveSessionOption: (start: string) => `${start} · sem atividade`,
		sessionSwitched: (previous: string, next: string, team: string) =>
			`A sessão das ${previous} saiu de andamento. Mostrando a sessão das ${next}, time ${team}.`,
		skippedFiles:
			'Alguns arquivos de eventos não foram lidos porque passam do limite de tamanho ou de quantidade. Sessões, chamadas e tokens podem estar incompletos.',
		today: (time: string) => `hoje ${time}`,
		activeCount: (count: number) => (count === 1 ? 'ativo' : 'ativos'),
		callCount: (count: number) => (count === 1 ? 'chamada' : 'chamadas'),
		tokenCount: 'tokens',
		noSignalCount: 'sem sinal',
		team: 'Time',
		orchestrator: 'Orquestrador',
		mainSession: 'Sessão principal',
		waitingFor: (count: number) =>
			count === 1 ? 'Esperando 1 chamada' : `Esperando ${count} chamadas`,
		groups: {
			running: 'Ativos',
			waiting: 'Esperando agentes',
			no_signal: 'Sem sinal',
			done: 'Concluídos',
		},
		running: 'Em execução',
		lastEventAgo: (elapsed: string) => `Último evento há ${elapsed}`,
		lostBefore: (action: string) => `${action} · teve chamada sem sinal`,
		noneInFilter: 'Nenhum agente neste filtro.',
		treeOf: (request: string) => `Árvore de chamadas, ${request}`,
		via: (caller: string) => `via ${caller}`,
		finishedIn: (duration: string) => `Terminou em ${duration}`,
		office: 'Escritório',
		sessionEnded: 'Sessão encerrada. A árvore, a sequência e os tokens continuam disponíveis.',
		sessionIdle:
			'Sessão sem atividade há mais de 30 minutos. Ela volta sozinha se receber um evento.',
		outOfScene: (count: number) =>
			count === 1 ? '1 agente fora da cena' : `${count} agentes fora da cena`,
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
		stateTitle: 'Situação',
		rootNote: 'A raiz do projeto só é pedida para configurar ou remover.',
		notConfigured:
			'Projeto não configurado. Novas sessões não são registradas. O histórico foi mantido; hoje só as sessões do dia aparecem aqui.',
		hooksOutdated: 'Esta versão também muda os hooks. Escolha a pasta raiz para ver a prévia.',
		updateCollector: 'Atualizar coletor',
		updateText: 'Só o arquivo collector.mjs muda. Não é preciso escolher a raiz.',
		update: 'Atualizar',
		updated: 'Coletor atualizado. Vale a partir da próxima sessão.',
		permissionHint:
			'O navegador vai pedir para alterar só a pasta agent-vision. Escolha permitir apenas desta vez.',
		missingTitle: 'O coletor sumiu',
		missingText:
			'O arquivo collector.mjs não está em agent-vision/. Novas sessões não são registradas até restaurar.',
		missingStaleText:
			'O arquivo collector.mjs não está em agent-vision/. Novas sessões não são registradas. Recarregue a página para poder restaurar.',
		changedTitle: 'O coletor foi alterado',
		changedText:
			'O arquivo collector.mjs não é o que o site gravou. Pode ser uma alteração indevida ou uma versão mais nova do site em outro navegador. Recarregue a página antes de restaurar.',
		restore: 'Restaurar coletor',
		accessDenied:
			'O navegador não liberou a alteração da pasta agent-vision. Nada foi gravado.',
		unverified: 'Não foi possível conferir a gravação do arquivo agent-vision/collector.mjs.',
		needsRoot: 'Para atualizar, é preciso configurar de novo pela pasta raiz.',
	},
	unsupported: {
		badge: 'Navegador sem suporte',
		title: 'Este escritório só abre no Chrome ou no Edge',
		explanation:
			'O agent-vision lê e grava arquivos do projeto pela File System Access API, disponível no Chrome e no Edge para computador. Abra este endereço em um deles, no Windows ou Linux.',
		illustration: 'Escritório fechado: luzes apagadas e todos os robôs desligados.',
		copyAddress: 'Copiar endereço',
		copied: 'Endereço copiado.',
		copyFailed: 'Não foi possível copiar. Copie o endereço da barra de endereços.',
	},
};
