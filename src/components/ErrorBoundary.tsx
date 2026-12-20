import {Component, ErrorInfo, ReactNode} from 'react';
import {AlertTriangle, RotateCcw} from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorDetail: string | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    errorDetail: null,
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let friendly = 'Ocorreu um erro inesperado ao carregar o aplicativo.';
    if (error.message.includes('Missing or insufficient permissions')) {
      friendly = 'Sem permissão para acessar os dados solicitados. Verifique sua conta e tente novamente.';
    } else if (error.message.includes('Quota exceeded')) {
      friendly = 'O limite diário gratuito do banco de dados foi atingido. Tente novamente amanhã.';
    }
    return {hasError: true, errorDetail: friendly};
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Erro capturado pela ErrorBoundary:', error, info);
  }

  private handleReload = (): void => {
    window.location.reload();
  };

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0B1220] text-[#F3F0E8] flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-[#111A2C] border border-[#D4A853]/20 rounded-xl p-8 text-center">
            <AlertTriangle className="w-8 h-8 text-[#D4A853] mx-auto mb-4" aria-hidden="true" />
            <h1 className="font-display text-2xl font-semibold tracking-wide text-[#F3F0E8]">
              Algo interrompeu sua jornada
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#B2BDD0]">
              {this.state.errorDetail}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="mt-6 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#D4A853] text-[#0B1220] text-sm font-semibold hover:bg-[#E2BC6D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Recarregar página
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
