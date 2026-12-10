import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Button, IconButton } from './Button';
import { Card } from './Card';
import { Dialog } from './Dialog';
import { StateBadge } from './StateBadge';
import { Table } from './Table';
import { Tabs } from './Tabs';

describe('US-04: botão', () => {
  it('é type="button" por padrão e dispara o clique', () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Salvar</Button>);

    const button = screen.getByRole('button', { name: 'Salvar' });
    fireEvent.click(button);

    expect(button).toHaveAttribute('type', 'button');
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('desabilitado não dispara', () => {
    const onClick = vi.fn();
    render(
      <Button disabled onClick={onClick}>
        Salvar
      </Button>,
    );

    fireEvent.click(screen.getByRole('button'));

    expect(onClick).not.toHaveBeenCalled();
  });

  it('botão-ícone exige nome acessível', () => {
    render(<IconButton label="Fechar">x</IconButton>);

    expect(screen.getByRole('button', { name: 'Fechar' })).toHaveAttribute('title', 'Fechar');
  });
});

describe('US-04: cartão', () => {
  it('rende o conteúdo', () => {
    render(<Card>conteúdo</Card>);

    expect(screen.getByRole('article')).toHaveTextContent('conteúdo');
  });
});

describe('US-04: badge de estado (RNF21)', () => {
  it.each([
    ['active', 'Ativo'],
    ['done', 'Concluído'],
    ['noSignal', 'Sem sinal'],
    ['idle', 'Aguardando'],
    ['neverCalled', 'Nunca chamado'],
  ] as const)('estado %s mostra ícone e o texto %s', (state, label) => {
    const { container } = render(<StateBadge state={state} />);

    expect(screen.getByText(label)).toBeVisible();
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('aceita outro texto, sem perder o ícone', () => {
    const { container } = render(<StateBadge state="done" label="Concluída" />);

    expect(screen.getByText('Concluída')).toBeVisible();
    expect(container.querySelector('svg')).toBeInTheDocument();
  });
});

describe('US-04: tabela', () => {
  it('tem legenda, cabeçalhos de coluna e linhas', () => {
    render(
      <Table
        caption="Sessões"
        columns={[
          { key: 'name', header: 'Nome', render: (row) => row.name },
          { key: 'calls', header: 'Chamadas', render: (row) => row.calls },
        ]}
        rows={[{ id: '1', name: 'alpha', calls: 5 }]}
        rowKey={(row) => row.id}
      />,
    );

    const table = screen.getByRole('table', { name: 'Sessões' });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((th) => th.textContent),
    ).toEqual(['Nome', 'Chamadas']);
    expect(within(table).getByRole('cell', { name: 'alpha' })).toBeInTheDocument();
  });
});

describe('US-04: abas acessíveis por teclado (RNF20)', () => {
  const tabs = [
    { id: 'tree', label: 'Árvore', content: 'conteúdo árvore' },
    { id: 'seq', label: 'Sequência', content: 'conteúdo sequência' },
    { id: 'log', label: 'Atividade', content: 'conteúdo atividade' },
  ];
  const tab = (name: string) => screen.getByRole('tab', { name });

  it('só a aba selecionada entra na ordem de tabulação e rotula o painel', () => {
    render(<Tabs label="Painéis" tabs={tabs} />);

    expect(screen.getByRole('tablist', { name: 'Painéis' })).toBeInTheDocument();
    expect(tab('Árvore')).toHaveAttribute('aria-selected', 'true');
    expect(tab('Árvore')).toHaveAttribute('tabindex', '0');
    expect(tab('Sequência')).toHaveAttribute('tabindex', '-1');
    expect(screen.getByRole('tabpanel', { name: 'Árvore' })).toHaveTextContent('conteúdo árvore');
    expect(tab('Árvore')).toHaveAttribute('aria-controls', screen.getByRole('tabpanel').id);
  });

  it('setas, Home e End movem o foco e a seleção, dando a volta', () => {
    render(<Tabs label="Painéis" tabs={tabs} />);
    const press = (key: string) => fireEvent.keyDown(document.activeElement!, { key });
    tab('Árvore').focus();

    for (const [key, expected] of [
      ['ArrowRight', 'Sequência'],
      ['End', 'Atividade'],
      ['ArrowRight', 'Árvore'],
      ['ArrowLeft', 'Atividade'],
      ['Home', 'Árvore'],
    ] as const) {
      press(key);
      expect(tab(expected)).toHaveFocus();
      expect(tab(expected)).toHaveAttribute('aria-selected', 'true');
    }
  });

  it('clique troca o painel', () => {
    render(<Tabs label="Painéis" tabs={tabs} />);

    fireEvent.click(tab('Sequência'));

    expect(screen.getByRole('tabpanel')).toHaveTextContent('conteúdo sequência');
  });
});

describe('US-04: diálogo', () => {
  // o jsdom não implementa showModal/close; no navegador o <dialog> nativo prende o foco
  const proto = HTMLDialogElement.prototype;
  beforeAll(() => {
    proto.showModal = function (this: HTMLDialogElement) {
      this.open = true;
    };
    proto.close = function (this: HTMLDialogElement) {
      this.open = false;
      this.dispatchEvent(new Event('close'));
    };
  });

  function Harness() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <Button onClick={() => setOpen(true)}>Abrir</Button>
        <Dialog open={open} title="Confirmar" onClose={() => setOpen(false)}>
          corpo
        </Dialog>
      </>
    );
  }

  it('abre como modal, com título, e fecha pelo botão', () => {
    const showModal = vi.spyOn(proto, 'showModal');
    render(<Harness />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));

    expect(showModal).toHaveBeenCalledOnce();
    expect(screen.getByRole('dialog', { name: 'Confirmar' })).toHaveTextContent('corpo');

    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('Esc (evento cancel) fecha', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));

    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
