import { useContext, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../../kit/button/button';
import { Dialog } from '../../kit/dialog/dialog';
import { ProjectsContext } from '../../state/projects-context';
import { texts } from '../../texts';

type Step = 'idle' | 'asking' | 'removing' | 'failed';

export function UnlistButton({ id, name }: { id: string; name: string }): React.JSX.Element {
	const { catalog } = useContext(ProjectsContext);
	const navigate: ReturnType<typeof useNavigate> = useNavigate();
	const [step, setStep] = useState<Step>('idle');
	const keepRef: React.RefObject<HTMLButtonElement | null> = useRef<HTMLButtonElement>(null);
	const open: boolean = step === 'asking' || step === 'removing';

	useEffect(() => {
		if (open) keepRef.current?.focus();
	}, [open]);

	async function unlist(): Promise<void> {
		if (!catalog || step !== 'asking') return;
		setStep('removing');
		try {
			await catalog.remove(id);
			await navigate('/');
		} catch {
			setStep('failed');
		}
	}

	return (
		<>
			<Button onClick={() => setStep('asking')}>{texts.projects.unlist}</Button>
			{step === 'failed' ? <p role="alert">{texts.projects.genericError}</p> : null}
			<Dialog
				role="alertdialog"
				open={open}
				title={texts.projects.unlist}
				onClose={() => {
					if (step === 'asking') setStep('idle');
				}}
				actions={
					<>
						<Button
							ref={keepRef}
							disabled={step === 'removing'}
							onClick={() => setStep('idle')}
						>
							{texts.projects.cancel}
						</Button>
						<Button
							variant="primary"
							disabled={step === 'removing'}
							onClick={() => void unlist()}
						>
							{texts.projects.unlist}
						</Button>
					</>
				}
			>
				<p>{texts.projects.unlistText(name)}</p>
			</Dialog>
		</>
	);
}
