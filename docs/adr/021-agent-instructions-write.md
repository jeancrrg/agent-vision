# ADR-021: Escrita das instruções do agente em `.claude/agents/`

**Status:** Aceito · 2026-12-15 (questões 1 e 2 respondidas pelo usuário; ver Decisão 10 e 7)

## Contexto
O design system define, na prancha Time, o campo de instruções do agente com leitura, edição e "Sem permissão de escrita" (`componentes.md`, "Campo de texto"; `telas/time.md`), e o estado "Instruções mudaram no disco" (`telas/estados.md`). O plano 3.1 (§10.3, D1) aceitou que o app grave em `.claude/agents/<nome>.md` (US-26). Hoje o app escreve só em `settings.json` e `agent-vision/` (RNF04, RN-14, ADR-017) e a escrita é concentrada em `application/install/` (architecture.md §5.2). Esta é a primeira escrita em arquivo que é do usuário e não do app, por isso o risco de sobrescrever trabalho dele é real: o `.md` pode ser editado fora do app (editor, Claude Code) durante a edição.

## Decisão
1. **Continua dentro da `.claude`.** ADR-017 e RN-14 seguem: nenhum acesso fora dela. Muda só a lista de escrita permitida, que ganha `agents/<nome>.md`. Quem altera o texto de RNF04 e RN-14 é o usuário (`requirements.md`).
2. **Escopo da escrita.** Só o arquivo do agente aberto na tela Time, que já existe. Nada de criar, renomear ou apagar agente, nem escrever em outro arquivo de `agents/`. Arquivo que não existe mais devolve `not_found` e nada é gravado.
3. **Gatilho.** Só a ação explícita: clique em *Salvar* ou `Ctrl+S` com o campo em edição. `Esc` e *Descartar* não gravam. Nenhuma gravação automática, por tempo ou ao sair do campo.
4. **Conflito de edição.** Ao abrir o campo para leitura, a tela guarda o texto e a versão do arquivo (`lastModified` e `size`). Antes de gravar, o adaptador lê a versão atual; se difere da guardada, não grava e devolve `conflict`. A tela mostra o estado "Instruções mudaram no disco" com *Recarregar do disco*; o texto digitado não é perdido sem o usuário recarregar. Limite aceito: o navegador não tem escrita condicional, então resta uma janela entre a conferência e a gravação (milissegundos); isso é dito, não escondido.
5. **Sem permissão.** Se a gravação é negada (`NotAllowedError` ou `SecurityError` no `fs-access`), devolve `no_permission`. A tela mostra "Sem permissão de escrita" com *Reautorizar*, que chama `FolderGrant.requestAccess` (§4.7) como primeira operação assíncrona do clique. O texto digitado permanece.
6. **Nome validado (RNF31).** O nome do arquivo recebido pela porta é só o nome-base: termina em `.md`, sem separador, sem `..`, sem caminho absoluto, sem nome vazio ou só ponto. O caminho é montado pelo adaptador como `agents/<nome>`, nunca recebido pronto; subpasta de `agents/` é recusada. Falha devolve `invalid_name`. A validação fica em `domain/` (`agent-file-name.ts`), junto de `folder-path.ts`, e o `fs-access` continua validando o caminho relativo como segunda barreira.
7. **Conteúdo.** Grava exatamente o texto digitado pelo usuário, nada derivado de sessão, evento ou transcript (RN-07, RNF01 seguem). Preservação: BOM mantido (§4.8); arquivo que não é UTF-8 (`InvalidEncodingError`) abre o campo só para leitura, com a mensagem de §6, sem gravar; quebra de linha original preservada: o `<textarea>` normaliza para `\n`, então o adaptador regrava com `\r\n` se o arquivo lido usava `\r\n` em todas as quebras (CRLF regravado como CRLF). Decisão do usuário (questão 2).
8. **Porta de escrita.** `ports/agent-instructions.ts`, sem tipo do navegador (ADR-006):
```ts
interface AgentFileVersion {
	readonly lastModified: number;
	readonly size: number;
}

interface AgentInstructions {
	readonly text: string;
	readonly version: AgentFileVersion;
}

type ReadInstructionsResult =
	| { status: 'ready'; instructions: AgentInstructions }
	| { status: 'not_found' }
	| { status: 'invalid_name' }
	| { status: 'invalid_encoding' };

type SaveInstructionsResult =
	| { status: 'saved'; version: AgentFileVersion }
	| { status: 'conflict' }
	| { status: 'no_permission' }
	| { status: 'not_found' }
	| { status: 'invalid_name' }
	| { status: 'invalid_encoding' };

interface AgentInstructionsStore {
	read(fileName: string): Promise<ReadInstructionsResult>;
	save(fileName: string, text: string, base: AgentFileVersion): Promise<SaveInstructionsResult>;
}
```
   - Implementação única em `adapters/claude-code/agent-instructions-store.ts`, sobre `ProjectFolder` (`stat`, `readText`, `writeText`), portanto funciona igual no `fs-access` e no `fs-memory` e a porta não cita a File System Access API. `ProjectFolder.writeText` passa a rejeitar com `WriteDeniedError` (novo, em `domain/`, no estilo de `InvalidEncodingError`), que o `fs-access` produz a partir de `NotAllowedError` e `SecurityError`.
   - `application/agents/` tem o caso de uso (`openInstructions`, `saveInstructions`) que só chama a porta. É o único chamador de `save`, assim como `application/install/` é o único que grava `settings.json` (RNF04); a lista de escrita de §5.2 e §7 passa a ter dois serviços, cada um com a sua lista exata.
   - `domain/` não muda além do nome de arquivo e do erro; a leitura do time (RF05) segue como está.
9. **Cor do agente não é gravada** no arquivo (`componentes.md`): fica no app, por projeto, fora desta decisão.
10. **Confirmação.** Clique em *Salvar* ou `Ctrl+S` basta, sem diálogo de diff (decisão do usuário, questão 1). A ação explícita do usuário é a confirmação prevista em RNF04 para este caso. O rodapé "Ctrl+S salva · Esc cancela" e o caminho do arquivo ficam visíveis no campo, como no design aprovado. `componentes.md` ("Nenhuma escrita em disco acontece sem passar por aqui") e RNF04 precisam de texto novo que reconheça essa exceção para `agents/`; isso é do usuário em `requirements.md`.

## Decisões do usuário (2026-12-15)
1. Clique em *Salvar* ou `Ctrl+S` basta; não há diálogo de confirmação com diff. Alternativa B (diálogo com diff) descartada por escolha do usuário.
2. Quebra de linha original preservada: CRLF regravado como CRLF, LF como LF.

## Alternativas consideradas
| Alternativa | Por que não |
|---|---|
| Porta genérica "gravar qualquer caminho" usada pela interface | Perde a lista exata de escrita (RNF04); a porta própria só sabe gravar um `.md` de `agents/` |
| Reutilizar `application/install/` | Mistura duas responsabilidades; o instalador tem prévia e plano próprios |
| Comparar o conteúdo inteiro em vez de `lastModified` e `size` | Mais robusto contra mudança sem mudar tamanho e data, mas relê o arquivo duas vezes; o intervalo de data do sistema de arquivos basta, e a janela residual existe nos dois casos |
| Gravar por arquivo temporário e renomear | A File System Access API só tem `createWritable`, que já grava de forma atômica ao fechar; não há renomear |
| Gravação automática (autosave) | Contraria o design e escreve em arquivo do usuário sem ato dele |
| Não editar no app (só ler) | Decisão D1 do usuário foi aceitar a edição |

## Consequências
- (+) O limite de escrita continua imposto por porta estreita e lista exata; `application/` não conhece a File System Access API.
- (+) Mudança no disco nunca é sobrescrita em silêncio.
- (−) Primeira escrita em arquivo que pertence ao usuário e é lido pelo Claude Code: um erro aqui altera o comportamento do time dele.
- (−) A janela entre conferência e gravação não é eliminável no navegador.
- (−) RNF04 e RN-14 precisam de texto novo (`requirements.md`, do usuário), que reconheça *Salvar* como confirmação em `agents/`.
- (−) `ProjectFolder.writeText` ganha um erro novo (`WriteDeniedError`) em `fs-access` e `fs-memory`.
