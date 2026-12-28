import { Component, type ReactNode } from 'react';
import { Button } from '../ui/Button.tsx';

/** Shown instead of a blank page when a screen fails. Both languages: the failure may come from the settings. */
export class ErrorBoundary extends Component<{ children: ReactNode; /** Opened from a link: nothing of the reader is saved here. */ received?: boolean }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main style={{ maxWidth: 640, margin: 'auto', padding: 24, display: 'grid', gap: 16 }}>
        <h1>This page stopped working</h1>
        {this.props.received ? (
          <>
            <p>Reload the page. If it stops again, answer the person who sent you this link.</p>
            <p lang="fr">Cette page s’est arrêtée. Rechargez-la. Si cela recommence, répondez à la personne qui vous a envoyé ce lien.</p>
          </>
        ) : (
          <>
            <p>Your boxes and your order are saved. Reload the page to go on.</p>
            <p lang="fr">Cette page s’est arrêtée. Vos boîtes et votre commande sont enregistrées : rechargez la page.</p>
          </>
        )}
        <p><Button look="solid" onClick={() => window.location.reload()}>Reload / Recharger</Button></p>
      </main>
    );
  }
}
