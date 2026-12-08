import { useState } from 'react';
import { Check, Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../core/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        title="Instalar a Mina como aplicativo"
        className="inline-flex h-9 sm:h-10 items-center gap-1.5 rounded-xl border border-[#F5A8D5]/45 bg-[#8B5CF6]/28 px-2.5 sm:px-3 text-xs font-medium text-[#F5F0FF] whitespace-nowrap shrink-0 backdrop-blur-xl transition-colors hover:bg-[#8B5CF6]/42 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A8D5]"
      >
        <Download className="h-3.5 w-3.5 text-[#F5A8D5]" aria-hidden="true" />
        <span className="hidden sm:inline">Instalar</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          title="Como instalar no iPhone ou iPad"
          className="inline-flex h-9 sm:h-10 items-center gap-1.5 rounded-xl border border-[#C4A7FF]/30 bg-[#150E2D]/74 px-2.5 sm:px-3 text-xs font-medium text-[#E5DAFF] whitespace-nowrap shrink-0 backdrop-blur-xl transition-colors hover:border-[#F5A8D5]/45 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A8D5]"
        >
          <Download className="h-3.5 w-3.5 text-[#F5A8D5]" aria-hidden="true" />
          <span className="hidden sm:inline">Instalar no iOS</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-2xl border border-[#C4A7FF]/30 bg-[#140D28] p-5 text-[#F5F0FF] shadow-[0_20px_50px_rgba(6,4,14,0.85)]">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-semibold">
                  Instalar no iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Fechar instruções"
                  className="rounded-lg p-1 text-[#C4A7FF] hover:text-white"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-xs sm:text-sm text-[#E5DAFF]/85">
                <li className="flex items-start gap-2">
                  <span className="font-semibold text-[#F5A8D5]">1.</span>
                  <span>
                    Toque no botão{' '}
                    <span className="inline-flex items-center gap-1 font-semibold text-white">
                      Compartilhar <Share className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>{' '}
                    na barra do Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-semibold text-[#F5A8D5]">2.</span>
                  <span>
                    Role para baixo e toque em{' '}
                    <strong className="text-white">Adicionar à Tela de Início</strong>.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full rounded-xl border border-[#F5A8D5]/40 bg-[#8B5CF6]/30 py-2 text-xs font-semibold text-white hover:bg-[#8B5CF6]/45"
              >
                Entendi
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function PWAInstallSettingsCard() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  return (
    <section className="rounded-2xl border border-[#C4A7FF]/14 bg-[#120D24]/78 p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Smartphone
            className="h-4 w-4 shrink-0 text-[#F5A8D5]"
            aria-hidden="true"
          />
          <div>
            <h3 className="font-display text-sm font-semibold text-[#F5F0FF]">
              Aplicativo instalável (PWA)
            </h3>
            <p className="mt-0.5 text-xs text-[#C4A7FF]/75">
              Use a Mina em janela própria na tela inicial do celular ou computador com cache local da interface.
            </p>
          </div>
        </div>

        {isInstalled ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300">
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Instalado em modo app</span>
          </span>
        ) : isInstallable ? (
          <button
            type="button"
            onClick={() => void install()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#F5A8D5]/45 bg-[#8B5CF6]/28 px-3.5 py-2 text-xs font-semibold text-[#F5F0FF] whitespace-nowrap hover:bg-[#8B5CF6]/42"
          >
            <Download className="h-3.5 w-3.5 text-[#F5A8D5]" aria-hidden="true" />
            <span>Instalar aplicativo</span>
          </button>
        ) : isIOS ? (
          <span className="text-xs text-[#E5DAFF]/80">
            No Safari: Compartilhar &rarr; Adicionar à Tela de Início
          </span>
        ) : (
          <span className="text-xs text-[#C4A7FF]/75">
            Disponível pelo menu Instalar do navegador
          </span>
        )}
      </div>
    </section>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 left-3 sm:left-5 z-50 flex items-center gap-2 rounded-xl border border-amber-400/45 bg-amber-950/90 px-3 py-2 text-xs font-medium text-amber-100 backdrop-blur-xl shadow-lg"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
      <span>Modo offline — interface em cache; conecte-se para conversar.</span>
    </div>
  );
}
