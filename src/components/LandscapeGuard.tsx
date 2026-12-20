import {ReactNode, useEffect, useState} from 'react';
import {RotateCw} from 'lucide-react';

interface LandscapeGuardProps {
  children: ReactNode;
}

/**
 * Guides narrow portrait mobile users to rotate to horizontal landscape mode
 * while always providing a clean bypass so users are never locked out.
 */
export function LandscapeGuard({children}: LandscapeGuardProps) {
  const [isNarrowPortrait, setIsNarrowPortrait] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const check = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      setIsNarrowPortrait(w < 640 && h > w * 1.12);
    };
    check();
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);

  return (
    <>
      {children}
      {isNarrowPortrait && !dismissed && (
        <div
          role="dialog"
          aria-label="Modo horizontal recomendado"
          className="fixed inset-0 z-50 bg-[#0B1220]/96 flex items-center justify-center p-6 text-center"
        >
          <div className="max-w-xs rounded-xl bg-[#111D38] border border-[#D4A853]/60 p-6">
            <RotateCw className="w-9 h-9 text-[#D4A853] mx-auto mb-3" aria-hidden="true" />
            <h2 className="font-display text-xl font-semibold text-[#F3F0E8]">
              Gire para o modo horizontal
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#B8C4DB]">
              Mundo Mágico foi otimizado para tela deitada, oferecendo melhor visão do castelo em 3D.
            </p>
            <button
              type="button"
              onClick={() => setDismissed(true)}
              className="mt-4 px-4 py-2 rounded-lg bg-[#D4A853] text-[#0B1220] text-xs font-semibold hover:bg-[#E2BC6D] transition-colors cursor-pointer"
            >
              Continuar mesmo assim
            </button>
          </div>
        </div>
      )}
    </>
  );
}
