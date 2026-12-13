import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Bell,
  Brain,
  ChevronDown,
  Clock,
  Compass,
  Ear,
  Home,
  Loader2,
  MessageCircle,
  MessageSquare,
  Mic,
  Monitor,
  Palette,
  Settings,
  Shirt,
  Smile,
  Sparkles,
  UserCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { OUTFIT_CATALOG } from '../core/avatarEngine';
import { PWAInstallButton } from './PWAInstallButton';
import {
  EXPRESSIONS_CATALOG,
  INTERACTION_STATE_LABELS,
} from '../core/expressionsManager';
import { wardrobeController } from '../wardrobe/WardrobeController';
import type {
  AppearanceSettings,
  ExpressionId,
  InteractionState,
  NavigationSection,
} from '../types/mina';

export interface HudMenuItem {
  id: string;
  label: string;
  mobileLabel: string;
  subtitle: string;
  icon: typeof Home;
  active: boolean;
  onClick: () => void;
}

export function buildHudMenuItems(params: {
  activeSection: NavigationSection;
  isListeningMic: boolean;
  isHandsFreeActive?: boolean;
  onToggleSection: (section: NavigationSection) => void;
  onTriggerVoiceChat: () => void;
}): HudMenuItem[] {
  const {
    activeSection,
    isListeningMic,
    isHandsFreeActive = false,
    onToggleSection,
    onTriggerVoiceChat,
  } = params;

  const voiceActive = isHandsFreeActive || isListeningMic;

  return [
    {
      id: 'home',
      label: 'Início',
      mobileLabel: 'Início',
      subtitle: 'Ambiente da Mina',
      icon: Home,
      active: activeSection === 'home',
      onClick: () => onToggleSection('home'),
    },
    {
      id: 'chat',
      label: 'Chat',
      mobileLabel: 'Chat',
      subtitle: 'Conversar em balões',
      icon: MessageSquare,
      active: activeSection === 'chat',
      onClick: () => onToggleSection('chat'),
    },
    {
      id: 'code',
      label: 'Monitor',
      mobileLabel: 'Monitor',
      subtitle: 'Código e preview web',
      icon: Monitor,
      active: activeSection === 'code',
      onClick: () => onToggleSection('code'),
    },
    {
      id: 'voice',
      label: isHandsFreeActive
        ? 'Em chamada'
        : isListeningMic
          ? 'Ouvindo...'
          : 'Falar',
      mobileLabel: isHandsFreeActive
        ? 'Chamada'
        : isListeningMic
          ? 'Ouvindo'
          : 'Falar',
      subtitle: isHandsFreeActive ? 'Conversa contínua' : 'Conversa por voz',
      icon: Mic,
      active: voiceActive,
      onClick: onTriggerVoiceChat,
    },
    {
      id: 'appearance',
      label: 'Aparência',
      mobileLabel: 'Visual',
      subtitle: 'Guarda-roupa e skins',
      icon: Palette,
      active: activeSection === 'appearance',
      onClick: () => onToggleSection('appearance'),
    },
    {
      id: 'expressions',
      label: 'Expressões',
      mobileLabel: 'Humor',
      subtitle: 'Estado visual atual',
      icon: Smile,
      active: activeSection === 'expressions',
      onClick: () => onToggleSection('expressions'),
    },
    {
      id: 'personality',
      label: 'Personalidade',
      mobileLabel: 'Perfil',
      subtitle: 'Tom e comportamento',
      icon: UserCheck,
      active: activeSection === 'personality',
      onClick: () => onToggleSection('personality'),
    },
    {
      id: 'memory',
      label: 'Memória',
      mobileLabel: 'Memória',
      subtitle: 'Lembranças e dados',
      icon: Brain,
      active: activeSection === 'memory',
      onClick: () => onToggleSection('memory'),
    },
    {
      id: 'activities',
      label: 'Atividades',
      mobileLabel: 'Ações',
      subtitle: 'Interações e extras',
      icon: Compass,
      active: activeSection === 'activities',
      onClick: () => onToggleSection('activities'),
    },
    {
      id: 'history',
      label: 'Histórico',
      mobileLabel: 'Histórico',
      subtitle: 'Conversa atual',
      icon: Clock,
      active: activeSection === 'history',
      onClick: () => onToggleSection('history'),
    },
    {
      id: 'usage',
      label: 'Consumo',
      mobileLabel: 'Consumo',
      subtitle: 'Tokens e requisições API',
      icon: BarChart3,
      active: activeSection === 'usage',
      onClick: () => onToggleSection('usage'),
    },
    {
      id: 'settings',
      label: 'Configurações',
      mobileLabel: 'Ajustes',
      subtitle: 'Personalizar sua Mina',
      icon: Settings,
      active: activeSection === 'settings',
      onClick: () => onToggleSection('settings'),
    },
  ];
}

function SakuraEmblem() {
  return (
    <svg
      viewBox="0 0 32 32"
      className="h-5 w-5 sm:h-6 sm:w-6 text-[#F5A8D5] drop-shadow-[0_0_8px_rgba(245,168,213,0.75)]"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M16 3.5c1.8 2.4 2.5 5 1.8 7.5 2.4-.7 5.1 0 7.4 1.8-1.5 2.6-3.7 4.2-6.3 4.6 1.9 1.9 2.7 4.5 2.1 7.3-2.8-.2-5.1-1.5-6.7-3.7-1.6 2.2-3.9 3.5-6.7 3.7-.6-2.8.2-5.4 2.1-7.3-2.6-.4-4.8-2-6.3-4.6 2.3-1.8 5-2.5 7.4-1.8-.7-2.5 0-5.1 1.8-7.5L16 6l1.4-2.5z" />
      <circle cx="16" cy="15.5" r="2.1" className="fill-[#F5F0FF]" />
    </svg>
  );
}

function StateIndicatorIcon({ state }: { state: InteractionState }) {
  switch (state) {
    case 'thinking':
      return (
        <Loader2
          className="h-3.5 w-3.5 animate-spin text-[#C4A7FF]"
          aria-hidden="true"
        />
      );
    case 'speaking':
      return (
        <MessageCircle
          className="h-3.5 w-3.5 text-[#F5A8D5]"
          aria-hidden="true"
        />
      );
    case 'listening':
      return (
        <Ear className="h-3.5 w-3.5 text-[#F5A8D5]" aria-hidden="true" />
      );
    case 'error':
      return (
        <AlertCircle className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />
      );
    default:
      return (
        <Sparkles className="h-3.5 w-3.5 text-[#C4A7FF]" aria-hidden="true" />
      );
  }
}

interface TopHudHeaderProps {
  appearance: AppearanceSettings;
  activeExpression: ExpressionId;
  interactionState: InteractionState;
  voiceReplyEnabled: boolean;
  unreadNotifications?: number;
  menuItems: HudMenuItem[];
  onGoHome: () => void;
  onOpenNotifications?: () => void;
  onToggleOutfit: () => void;
  onToggleVoiceReply: () => void;
  onResetAutoExpression: () => void;
}

export function TopHudHeader({
  appearance,
  activeExpression,
  interactionState,
  voiceReplyEnabled,
  unreadNotifications = 0,
  menuItems,
  onGoHome,
  onOpenNotifications,
  onToggleOutfit,
  onToggleVoiceReply,
  onResetAutoExpression,
}: TopHudHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  const outfit = OUTFIT_CATALOG[appearance.outfitId] ?? OUTFIT_CATALOG.delicate;
  const skinMeta = wardrobeController.getSkinMeta(appearance.skinId);
  const expressionMeta = EXPRESSIONS_CATALOG[activeExpression];
  const stateMeta = INTERACTION_STATE_LABELS[interactionState];
  const isManualExpression = appearance.expressionOverride !== 'auto';

  useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    };

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  return (
    <header
      data-mina-ui="true"
      className="relative z-30 shrink-0 flex items-center justify-between gap-2 sm:gap-4 px-2.5 pt-[max(0.65rem,env(safe-area-inset-top))] pb-1.5 sm:px-5 sm:pt-[max(0.9rem,env(safe-area-inset-top))] sm:pb-3"
    >
      {/* Card de identidade superior esquerdo com menu rápido ao clicar no nome */}
      <div ref={menuContainerRef} className="relative min-w-0">
        <div className="min-w-0 flex items-center gap-2.5 sm:gap-3.5 rounded-2xl border border-[#C4A7FF]/28 bg-[#150E2D]/72 px-2.5 py-2 sm:px-3.5 sm:py-2.5 backdrop-blur-xl shadow-[0_0_24px_rgba(139,92,246,0.2)]">
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onGoHome();
            }}
            className="flex h-9 w-9 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl border border-[#F5A8D5]/30 bg-[#8B5CF6]/20 transition-colors hover:bg-[#8B5CF6]/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A8D5]"
            aria-label="Voltar para o início da Mina"
          >
            <SakuraEmblem />
          </button>

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            aria-label="Abrir menu rápido da Mina"
            title="Clique para abrir as funcionalidades da Mina"
            className="group min-w-0 rounded-xl px-1.5 py-0.5 -my-0.5 text-left transition-colors hover:bg-[#8B5CF6]/16 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A8D5]"
          >
            <div className="flex items-center gap-1.5 sm:gap-2">
              <span className="font-display text-base sm:text-xl font-semibold leading-none text-[#F5F0FF] shrink-0">
                Mina
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 shrink-0 text-[#C4A7FF] transition-transform duration-150 ${
                  menuOpen ? 'rotate-180 text-[#F5A8D5]' : 'group-hover:text-white'
                }`}
                aria-hidden="true"
              />
              <span aria-hidden="true" className="text-[#C4A7FF]/45">
                ·
              </span>
              <span className="text-[11px] sm:text-xs font-medium text-[#F5A8D5] truncate">
                {expressionMeta.label}
              </span>
            </div>
            <p className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs text-[#E5DAFF]/80 truncate">
              {outfit.shortLabel} · {skinMeta.label.replace(/^\d+\s*·\s*/, '')}
            </p>
          </button>

          {isManualExpression && (
            <button
              type="button"
              onClick={onResetAutoExpression}
              className="hidden sm:inline text-[11px] text-[#C4A7FF] underline decoration-[#C4A7FF]/45 underline-offset-2 hover:text-white shrink-0"
            >
              auto
            </button>
          )}
        </div>

        {menuOpen && (
          <div
            role="menu"
            aria-label="Funcionalidades da Mina"
            className="absolute left-0 top-full mt-2 z-50 w-[290px] sm:w-[320px] max-w-[calc(100vw-1.5rem)] rounded-2xl border border-[#C4A7FF]/32 bg-[#140D28]/95 p-2 backdrop-blur-xl shadow-[0_20px_52px_rgba(6,4,14,0.85)]"
          >
            <div className="grid grid-cols-2 gap-1.5">
              {menuItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      item.onClick();
                    }}
                    className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A8D5] ${
                      item.active
                        ? 'border-[#F5A8D5]/55 bg-[#8B5CF6]/30 text-[#F5F0FF]'
                        : 'border-[#C4A7FF]/14 bg-[#1D143A]/70 text-[#E5DAFF] hover:border-[#C4A7FF]/40 hover:bg-[#271B4D]/85 hover:text-white'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        item.active ? 'text-[#F5A8D5]' : 'text-[#C4A7FF]'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 truncate text-xs font-medium whitespace-nowrap">
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Status + controles rápidos no canto superior direito */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <div className="hidden md:flex items-center gap-2 rounded-xl border border-[#C4A7FF]/25 bg-[#150E2D]/72 px-3 py-2 text-xs font-medium text-[#F5F0FF] backdrop-blur-xl">
          <StateIndicatorIcon state={interactionState} />
          <span className="whitespace-nowrap">{stateMeta.label}</span>
        </div>

        <button
          type="button"
          onClick={onToggleVoiceReply}
          aria-pressed={voiceReplyEnabled}
          title={
            voiceReplyEnabled
              ? 'Silenciar voz da Mina'
              : 'Ativar voz da Mina'
          }
          className={`inline-flex h-9 sm:h-10 items-center gap-1.5 rounded-xl border px-2.5 sm:px-3 text-xs font-medium whitespace-nowrap backdrop-blur-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A8D5] ${
            voiceReplyEnabled
              ? 'border-[#F5A8D5]/38 bg-[#150E2D]/74 text-[#F5F0FF] hover:bg-[#8B5CF6]/28'
              : 'border-[#C4A7FF]/22 bg-[#150E2D]/70 text-[#C4A7FF]/75 hover:text-[#F5F0FF]'
          }`}
        >
          {voiceReplyEnabled ? (
            <Volume2 className="h-4 w-4 text-[#F5A8D5]" aria-hidden="true" />
          ) : (
            <VolumeX className="h-4 w-4" aria-hidden="true" />
          )}
          <span className="hidden md:inline">
            {voiceReplyEnabled ? 'Voz' : 'Muda'}
          </span>
        </button>

        {onOpenNotifications && (
          <button
            type="button"
            onClick={onOpenNotifications}
            title="Alertas e consumo de API"
            aria-label="Abrir alertas e consumo de API"
            className="relative inline-flex h-9 sm:h-10 items-center gap-1.5 rounded-xl border border-[#C4A7FF]/25 bg-[#150E2D]/74 px-2.5 text-xs font-medium text-[#E5DAFF] backdrop-blur-xl transition-colors hover:border-[#F5A8D5]/45 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A8D5]"
          >
            <Bell className="h-4 w-4 text-[#C4A7FF]" aria-hidden="true" />
            {unreadNotifications > 0 && (
              <span className="font-mono-tabular text-[11px] font-semibold text-[#F5A8D5]">
                {unreadNotifications > 9 ? '9+' : unreadNotifications}
              </span>
            )}
          </button>
        )}

        <PWAInstallButton />

        <button
          type="button"
          onClick={onToggleOutfit}
          title="Alternar aparência da Mina"
          className="inline-flex h-9 sm:h-10 items-center gap-1.5 sm:gap-2 rounded-xl border border-[#C4A7FF]/30 bg-[#150E2D]/74 px-2.5 sm:px-3.5 text-xs font-medium text-[#F5F0FF] whitespace-nowrap backdrop-blur-xl transition-colors hover:border-[#F5A8D5]/50 hover:bg-[#8B5CF6]/28 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4A7FF]"
        >
          <Shirt className="h-4 w-4 text-[#F5A8D5]" aria-hidden="true" />
          <span className="hidden sm:inline">{outfit.shortLabel}</span>
        </button>
      </div>
    </header>
  );
}

export function DesktopMenuColumn({ items }: { items: HudMenuItem[] }) {
  return (
    <nav
      data-mina-ui="true"
      aria-label="Dock de funcionalidades da Mina"
      className="hidden lg:flex shrink-0 w-[212px] xl:w-[228px] flex-col overflow-y-auto mina-scroll py-1"
    >
      <div className="my-auto flex flex-col gap-1.5">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              aria-current={item.active ? 'page' : undefined}
              className={`group flex items-center gap-3 rounded-2xl border px-3 py-2 text-left backdrop-blur-xl transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A8D5] ${
                item.active
                  ? 'border-[#F5A8D5]/55 bg-[#8B5CF6]/32 shadow-[0_0_22px_rgba(139,92,246,0.28)]'
                  : 'border-[#C4A7FF]/24 bg-[#171030]/68 hover:border-[#C4A7FF]/50 hover:bg-[#221746]/78'
              }`}
            >
              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                  item.active
                    ? 'border-[#F5A8D5]/45 bg-[#F5A8D5]/20 text-[#F5F0FF]'
                    : 'border-[#C4A7FF]/22 bg-[#231942]/75 text-[#E5DAFF] group-hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold leading-tight text-[#F5F0FF] whitespace-nowrap">
                  {item.label}
                </div>
                <div className="mt-0.5 text-[11px] leading-tight text-[#C4A7FF]/80 truncate">
                  {item.subtitle}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

export function MobileNavBar({ items }: { items: HudMenuItem[] }) {
  return (
    <nav
      aria-label="Dock de navegação rápida"
      className="lg:hidden flex items-center gap-1 overflow-x-auto mina-scroll rounded-2xl border border-[#C4A7FF]/22 bg-[#140D2A]/86 p-1 backdrop-blur-xl"
    >
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <button
            key={item.id}
            type="button"
            onClick={item.onClick}
            aria-current={item.active ? 'page' : undefined}
            className={`flex min-h-[42px] min-w-[60px] flex-1 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1 text-[10px] font-medium whitespace-nowrap transition-colors ${
              item.active
                ? 'bg-[#8B5CF6]/32 text-[#F5F0FF]'
                : 'text-[#C4A7FF]/75 hover:text-white'
            }`}
          >
            <Icon
              className={`h-3.5 w-3.5 shrink-0 ${
                item.active ? 'text-[#F5A8D5]' : 'text-current'
              }`}
              aria-hidden="true"
            />
            <span>{item.mobileLabel}</span>
          </button>
        );
      })}
    </nav>
  );
}
