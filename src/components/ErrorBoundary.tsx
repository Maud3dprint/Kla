import React from 'react';
import { RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Une erreur inattendue est survenue.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('KlaSynth ErrorBoundary:', error);
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="h-dvh w-screen bg-[#D8E0E8] text-[#17212E] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl bg-[#EFF3F7] border border-[#BDCAD7] p-6 shadow-xl space-y-4 text-center">
            <h1 className="text-lg font-bold">Oups, KlaSynth a rencontré un souci</h1>
            <p className="text-xs text-[#475569] leading-relaxed">
              Vos morceaux locaux restent sauvegardés sur votre appareil. Rechargez simplement
              l&apos;application pour reprendre la musique.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-bold cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Recharger KlaSynth</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
