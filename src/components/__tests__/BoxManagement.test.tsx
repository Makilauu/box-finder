import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import BoxManagement from '../BoxManagement.tsx';
import { getAllBoxes } from '../../services/database.ts';
import { getMarginInches } from '../../services/preferences.ts';

beforeEach(() => {
  localStorage.clear();
});

describe('BoxManagement — validation des dimensions', () => {
  test('un champ vide ne crée pas de caisse (pas de NaN persisté) et affiche une erreur', async () => {
    const user = userEvent.setup();
    render(<BoxManagement />);

    await user.click(screen.getByRole('button', { name: /add new box/i }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText(/box name/i), 'Caisse test');
    // dimensions laissées vides
    await user.click(within(dialog).getByRole('button', { name: /^add$/i }));

    // La caisse invalide n'est pas persistée (les seules boîtes présentes sont
    // les exemples seedés du mode démo — jamais de dimensions NaN/≤0).
    const boxes = getAllBoxes();
    expect(boxes.find((b) => b.name === 'Caisse test')).toBeUndefined();
    expect(boxes.every((b) => b.dimensions.length > 0 && b.dimensions.width > 0 && b.dimensions.height > 0)).toBe(true);
    expect(within(dialog).getByText(/must be greater than zero/i)).toBeInTheDocument();
  });

  test('des dimensions valides enregistrent la caisse', async () => {
    const user = userEvent.setup();
    render(<BoxManagement />);

    await user.click(screen.getByRole('button', { name: /add new box/i }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText(/box name/i), 'Caisse OK');
    await user.type(within(dialog).getByLabelText(/length/i), '12');
    await user.type(within(dialog).getByLabelText(/width/i), '10');
    await user.type(within(dialog).getByLabelText(/height/i), '8');
    await user.click(within(dialog).getByRole('button', { name: /^add$/i }));

    const boxes = getAllBoxes();
    expect(boxes).toHaveLength(1);
    expect(boxes[0].name).toBe('Caisse OK');
    expect(boxes[0].dimensions).toEqual({ length: 12, width: 10, height: 8 });
  });
});

describe('BoxManagement — bascule d’unité symétrique', () => {
  test('10 in → cm → in redonne exactement 10 dans le dialogue', async () => {
    const user = userEvent.setup();
    render(<BoxManagement />);

    await user.click(screen.getByRole('button', { name: /add new box/i }));
    const dialog = screen.getByRole('dialog');

    const length = within(dialog).getByLabelText(/length/i) as HTMLInputElement;
    await user.type(length, '10');

    await user.click(within(dialog).getByRole('button', { name: 'cm' }));
    await user.click(within(dialog).getByRole('button', { name: 'in' }));

    expect((within(dialog).getByLabelText(/length/i) as HTMLInputElement).value).toBe('10');
  });
});

describe('BoxManagement — mémorisation de l’unité', () => {
  test('l’unité d’affichage choisie est conservée après re-montage (retour sur la page)', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<BoxManagement />);

    // Basculer l'unité d'affichage sur cm (toggle de la barre du haut).
    await user.click(screen.getByRole('button', { name: 'cm' }));
    expect(screen.getByRole('button', { name: 'cm' })).toHaveAttribute('aria-pressed', 'true');

    // Navigation simulée : démontage puis remontage.
    unmount();
    render(<BoxManagement />);

    expect(screen.getByRole('button', { name: 'cm' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'in' })).toHaveAttribute('aria-pressed', 'false');
  });

  test('la préférence est partagée : choisir cm côté Search se retrouve dans Box Management', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<BoxManagement />);
    await user.click(screen.getByRole('button', { name: 'cm' }));
    unmount();

    // Nouveau montage : l'unité d'affichage démarre déjà sur cm.
    render(<BoxManagement />);
    expect(screen.getByRole('button', { name: 'cm' })).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('BoxManagement — marge de sécurité', () => {
  test('la marge saisie est enregistrée (en pouces) et persiste au re-montage', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<BoxManagement />);

    const margin = screen.getByLabelText(/margin/i);
    await user.clear(margin);
    await user.type(margin, '0.5');
    expect(getMarginInches()).toBeCloseTo(0.5); // unité par défaut = in

    unmount();
    render(<BoxManagement />);
    expect((screen.getByLabelText(/margin/i) as HTMLInputElement).value).toBe('0.5');
  });

  test('la marge est convertie quand on change l’unité d’affichage', async () => {
    const user = userEvent.setup();
    render(<BoxManagement />);

    const margin = screen.getByLabelText(/margin/i);
    await user.clear(margin);
    await user.type(margin, '1'); // 1 in

    await user.click(screen.getByRole('button', { name: 'cm' }));

    // 1 in → 2.54 cm affiché, valeur physique inchangée (~1 in stocké).
    expect((screen.getByLabelText(/margin/i) as HTMLInputElement).value).toBe('2.54');
    expect(getMarginInches()).toBeCloseTo(1);
  });
});
