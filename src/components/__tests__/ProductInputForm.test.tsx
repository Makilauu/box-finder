import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ProductInputForm from '../ProductInputForm.tsx';

beforeEach(() => localStorage.clear());

const fillDimensions = async (user: ReturnType<typeof userEvent.setup>) => {
  for (const label of [/length/i, /width/i, /height/i]) {
    const input = screen.getByLabelText(label);
    await user.clear(input);
    await user.type(input, '5');
  }
};

describe('ProductInputForm — sélection de rotation', () => {
  test('length + width sélectionnés sont transmis au submit', async () => {
    const user = userEvent.setup();
    const onSubmit = jest.fn();
    render(<ProductInputForm onProductSubmit={onSubmit} />);

    await fillDimensions(user);

    const combo = screen.getByRole('combobox', { name: /rotation options/i });
    await user.click(combo);
    await user.click(await screen.findByRole('option', { name: 'Rotate on length' }));
    await user.click(combo);
    await user.click(await screen.findByRole('option', { name: 'Rotate on width' }));

    await user.click(screen.getByRole('button', { name: /find optimal packaging solutions/i }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith([
      expect.objectContaining({ rotationOptions: expect.arrayContaining(['length', 'width']) }),
    ]);
  });
});

describe('ProductInputForm — bascule d’unité symétrique', () => {
  test('10 in → cm → in redonne exactement 10', async () => {
    const user = userEvent.setup();
    render(<ProductInputForm onProductSubmit={jest.fn()} />);

    const length = screen.getByLabelText(/length/i) as HTMLInputElement;
    await user.clear(length);
    await user.type(length, '10');

    await user.click(screen.getByRole('button', { name: 'cm' }));
    await user.click(screen.getByRole('button', { name: 'in' }));

    expect((screen.getByLabelText(/length/i) as HTMLInputElement).value).toBe('10');
  });

  test('l’unité choisie est mémorisée après re-montage (retour sur la page Search)', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<ProductInputForm onProductSubmit={jest.fn()} />);

    // Par défaut 'in' est sélectionné ; on choisit 'cm'.
    expect(screen.getByRole('button', { name: 'in' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'cm' }));

    // Simuler la navigation : démontage puis remontage du composant.
    unmount();
    render(<ProductInputForm onProductSubmit={jest.fn()} />);

    // L'unité revient sur 'cm', pas sur le défaut 'in'.
    expect(screen.getByRole('button', { name: 'cm' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'in' })).toHaveAttribute('aria-pressed', 'false');
  });
});

describe('ProductInputForm — validation', () => {
  test('des dimensions à 0 bloquent la soumission', async () => {
    const user = userEvent.setup();
    const onSubmit = jest.fn();
    render(<ProductInputForm onProductSubmit={onSubmit} />);

    // Dimensions laissées à 0 (état initial) : le bouton doit être désactivé,
    // ce qui empêche toute soumission.
    const submit = screen.getByRole('button', { name: /find optimal packaging solutions/i });
    expect(submit).toBeDisabled();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test('des dimensions valides autorisent la soumission', async () => {
    const user = userEvent.setup();
    const onSubmit = jest.fn();
    render(<ProductInputForm onProductSubmit={onSubmit} />);

    await fillDimensions(user);
    const submit = screen.getByRole('button', { name: /find optimal packaging solutions/i });
    expect(submit).toBeEnabled();
    await user.click(submit);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});
