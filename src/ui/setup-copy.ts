import type { PickRootResult, SetupProject } from '../application/project-catalog';
import type { SetupMode } from './state/setup-context';
import { texts } from './texts';

export type RootRefusal = Exclude<PickRootResult, { status: 'selected' | 'cancelled' }>;

export function inMode(text: string, mode: SetupMode): string {
	return mode === 'remove'
		? text.replace(/(nada foi )(gravado|alterado)\./i, '$1apagado.')
		: text;
}

export function refusalText(refusal: RootRefusal, target: SetupProject | null): string {
	switch (refusal.status) {
		case 'claude_folder':
			return texts.setup.claudeFolder;
		case 'global_folder':
			return texts.setup.globalFolder;
		case 'own_folder':
			return texts.setup.ownFolder;
		case 'foreign_content':
			return texts.setup.foreignContent(refusal.names.join(', '));
		case 'other_project':
			return texts.setup.otherProject(refusal.name);
		case 'other_folder':
			return texts.setup.otherFolder(target?.name ?? '');
	}
}
