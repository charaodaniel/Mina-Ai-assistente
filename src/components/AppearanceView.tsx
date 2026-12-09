import { Check, Eye, Grid3X3, Sparkles, Wand2 } from 'lucide-react';
import { OUTFIT_CATALOG } from '../core/avatarEngine';
import type {
  AccessoryId,
  AnimationIntensity,
  AppearanceSettings,
  CharacterPosition,
  CharacterScale,
  OutfitId,
  OutfitVariationId,
  SkinId,
} from '../types/mina';
import {
  SKIN_CATALOG,
  wardrobeController,
} from '../wardrobe/WardrobeController';

interface AppearanceViewProps {
  appearance: AppearanceSettings;
  selfVisionEnabled: boolean;
  dailyAutoLook: boolean;
  onUpdateAppearance: (patch: Partial<AppearanceSettings>) => void;
  onToggleSelfVision: (enabled: boolean) => void;
  onToggleDailyAutoLook: (enabled: boolean) => void;
  onAskMinaPickLook: () => void;
  onAskMinaCommentLook: () => void;
}

export function AppearanceView({
  appearance,
  selfVisionEnabled,
  dailyAutoLook,
  onUpdateAppearance,
  onToggleSelfVision,
  onToggleDailyAutoLook,
  onAskMinaPickLook,
  onAskMinaCommentLook,
}: AppearanceViewProps) {
  const outfits = Object.values(OUTFIT_CATALOG).filter(
    (o) => o.id !== 'delicate-concept'
  );
  const compatibleVariations = wardrobeController.getCompatibleVariations(
    appearance.outfitId
  );
  const compatibleAccessories = wardrobeController.getCompatibleAccessories(
    appearance.outfitId
  );

  const handleToggleAccessory = (id: AccessoryId) => {
    const exists = appearance.accessories.includes(id);
    const next = exists
      ? appearance.accessories.filter((a) => a !== id)
      : [...appearance.accessories, id];
    onUpdateAppearance({ accessories: next });
  };

  return (
    <div className="space-y-6 rounded-2xl border border-[#C4A7FF]/22 bg-[#130C28]/82 p-5 sm:p-6 backdrop-blur-xl shadow-[0_18px_48px_rgba(8,5,18,0.6)]">
      <div className="border-b border-[#C4A7FF]/12 pb-4">
        <h2 className="font-display text-2xl font-semibold text-[#F5F0FF]">
          Guarda-roupa e aparências
        </h2>
        <p className="mt-1 text-sm text-[#C4A7FF]/75">
          Personalize aparência oficial, roupa, acessórios compatíveis e skin de ambiente preservando a identidade da Mina.
        </p>
      </div>

      {/* Autopercepção visual e escolha da Mina */}
      <section className="rounded-2xl border border-[#F5A8D5]/28 bg-[#181034]/80 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Eye className="h-4 w-4 text-[#F5A8D5]" aria-hidden="true" />
            <h3 className="font-display text-sm font-semibold text-[#F5F0FF]">
              Visão de tela e escolha própria da Mina
            </h3>
          </div>
          <span className="text-[11px] font-medium text-[#F5A8D5]">
            {selfVisionEnabled ? 'Ela se enxerga na tela' : 'Visão pausada'}
          </span>
        </div>

        <p className="text-xs leading-relaxed text-[#C4A7FF]/80">
          Quando ativa, a Mina vê o que está na tela e o visual que ela está usando para comentar sobre a própria aparência ou trocar de roupa quando você pedir.
        </p>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onAskMinaPickLook}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#8B5CF6] px-3.5 py-2 text-xs font-medium text-[#F5F0FF] whitespace-nowrap transition-colors hover:bg-[#7C3AED]"
          >
            <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Mina, escolha seu visual de hoje</span>
          </button>

          <button
            type="button"
            onClick={onAskMinaCommentLook}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#C4A7FF]/22 bg-[#120D24]/80 px-3.5 py-2 text-xs font-medium text-[#E5DAFF] whitespace-nowrap transition-colors hover:border-[#F5A8D5]/45 hover:text-white"
          >
            <Eye className="h-3.5 w-3.5 text-[#F5A8D5]" aria-hidden="true" />
            <span>Comentar aparência atual</span>
          </button>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 pt-1">
          <button
            type="button"
            role="switch"
            aria-checked={selfVisionEnabled}
            onClick={() => onToggleSelfVision(!selfVisionEnabled)}
            className={`rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors ${
              selfVisionEnabled
                ? 'border-[#F5A8D5]/45 bg-[#8B5CF6]/22 text-[#F5F0FF]'
                : 'border-[#C4A7FF]/14 bg-[#0D091D]/65 text-[#C4A7FF]/75'
            }`}
          >
            {selfVisionEnabled
              ? 'Visão de tela da Mina ativada'
              : 'Visão de tela da Mina desativada'}
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={dailyAutoLook}
            onClick={() => onToggleDailyAutoLook(!dailyAutoLook)}
            className={`rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors ${
              dailyAutoLook
                ? 'border-[#F5A8D5]/45 bg-[#8B5CF6]/22 text-[#F5F0FF]'
                : 'border-[#C4A7FF]/14 bg-[#0D091D]/65 text-[#C4A7FF]/75'
            }`}
          >
            {dailyAutoLook
              ? 'Visual diário automático ativado'
              : 'Trocar visual automaticamente por dia: desligado'}
          </button>
        </div>
      </section>

      {/* 1. Aparência oficial */}
      <section className="space-y-3">
        <h3 className="font-display text-base font-semibold text-[#E5DAFF]">
          01. Aparência oficial
        </h3>
        <div className="grid gap-3.5 sm:grid-cols-2">
          {outfits.map((outfit) => {
            const isSelected = appearance.outfitId === outfit.id;
            return (
              <button
                key={outfit.id}
                type="button"
                onClick={() =>
                  onUpdateAppearance({ outfitId: outfit.id as OutfitId })
                }
                className={`group flex items-start gap-3.5 rounded-2xl border p-3.5 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4A7FF] ${
                  isSelected
                    ? 'border-[#F5A8D5]/55 bg-[#8B5CF6]/22'
                    : 'border-[#C4A7FF]/16 bg-[#160E2E]/70 hover:border-[#C4A7FF]/38'
                }`}
              >
                <div className="flex h-20 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#C4A7FF]/20 bg-[#090c16]">
                  {outfit.kind === 'led-matrix' ? (
                    <div className="flex flex-col items-center gap-1 text-[#C4A7FF]">
                      <Grid3X3
                        className="h-6 w-6 text-[#F5A8D5]"
                        aria-hidden="true"
                      />
                      <span className="font-mono-tabular text-[10px] tracking-wider text-[#C4A7FF]">
                        64×48
                      </span>
                    </div>
                  ) : (
                    <img
                      src={outfit.portraitSrc}
                      alt={outfit.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover object-top"
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm sm:text-base font-semibold text-[#F5F0FF]">
                      {outfit.name}
                    </span>
                    {isSelected && (
                      <Check
                        className="h-4 w-4 shrink-0 text-[#F5A8D5]"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <p className="mt-0.5 text-xs font-medium text-[#C4A7FF]">
                    {outfit.subtitle}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#C4A7FF]/75 line-clamp-2">
                    {outfit.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. Roupa + 3. Acessórios compatíveis */}
      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-[#C4A7FF]/14 bg-[#120D24]/75 p-4 space-y-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-[#F5F0FF]">
              02. Roupa
            </h3>
            <p className="mt-0.5 text-xs text-[#C4A7FF]/70">
              Variações compatíveis com a aparência selecionada.
            </p>
          </div>
          <div className="space-y-2">
            {compatibleVariations.map((variation) => {
              const selected = appearance.outfitVariationId === variation.id;
              return (
                <button
                  key={variation.id}
                  type="button"
                  onClick={() =>
                    onUpdateAppearance({
                      outfitVariationId: variation.id as OutfitVariationId,
                    })
                  }
                  className={`w-full rounded-xl border p-2.5 text-left transition-colors ${
                    selected
                      ? 'border-[#F5A8D5]/50 bg-[#8B5CF6]/24 text-[#F5F0FF]'
                      : 'border-[#C4A7FF]/14 bg-[#0D091D]/65 text-[#C4A7FF]/80 hover:text-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                    <span>{variation.label}</span>
                    {selected && (
                      <Check
                        className="h-3.5 w-3.5 text-[#F5A8D5]"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#C4A7FF]/70">
                    {variation.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-[#C4A7FF]/14 bg-[#120D24]/75 p-4 space-y-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-[#F5F0FF]">
              03. Acessórios
            </h3>
            <p className="mt-0.5 text-xs text-[#C4A7FF]/70">
              Itens delicados habilitados para esta aparência sem misturar peças incompatíveis.
            </p>
          </div>
          <div className="space-y-2">
            {compatibleAccessories.map((acc) => {
              const active = appearance.accessories.includes(acc.id);
              return (
                <button
                  key={acc.id}
                  type="button"
                  role="switch"
                  aria-checked={active}
                  onClick={() => handleToggleAccessory(acc.id)}
                  className={`w-full rounded-xl border p-2.5 text-left transition-colors ${
                    active
                      ? 'border-[#F5A8D5]/50 bg-[#8B5CF6]/24 text-[#F5F0FF]'
                      : 'border-[#C4A7FF]/14 bg-[#0D091D]/65 text-[#C4A7FF]/80 hover:text-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                    <span>{acc.label}</span>
                    <span className="text-[11px] font-medium text-[#F5A8D5]">
                      {active ? 'Ativo' : 'Opcional'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#C4A7FF]/70">
                    {acc.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4. Skin / Tema visual */}
      <section className="space-y-3">
        <div>
          <h3 className="font-display text-base font-semibold text-[#E5DAFF]">
            04. Skin e ambientação
          </h3>
          <p className="text-xs text-[#C4A7FF]/75">
            Temas visuais especiais para o ambiente virtual. Novas skins temáticas futuras serão acopladas nesta categoria sem alterar a personagem.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {SKIN_CATALOG.map((skin) => {
            const selected = appearance.skinId === skin.id;
            return (
              <button
                key={skin.id}
                type="button"
                onClick={() => onUpdateAppearance({ skinId: skin.id as SkinId })}
                className={`rounded-2xl border p-3.5 text-left transition-colors ${
                  selected
                    ? 'border-[#F5A8D5]/55 bg-[#8B5CF6]/24'
                    : 'border-[#C4A7FF]/14 bg-[#120D24]/75 hover:border-[#C4A7FF]/35'
                }`}
              >
                {skin.roomBgSrc && (
                  <div className="mb-2.5 h-16 w-full overflow-hidden rounded-xl border border-[#C4A7FF]/18">
                    <img
                      src={skin.roomBgSrc}
                      alt={skin.label}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-semibold text-[#F5F0FF]">
                    {skin.label}
                  </span>
                  {selected && (
                    <Check
                      className="h-3.5 w-3.5 text-[#F5A8D5]"
                      aria-hidden="true"
                    />
                  )}
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#C4A7FF]/75">
                  {skin.description}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Enquadramento e movimento ambiente */}
      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-[#C4A7FF]/14 bg-[#120D24]/75 p-4">
          <h3 className="font-display text-sm font-semibold text-[#F5F0FF]">
            Enquadramento padrão
          </h3>
          <p className="mt-1 text-xs text-[#C4A7FF]/70">
            Exibe a arte completa da aparência ou aproxima o foco no rosto.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onUpdateAppearance({ framing: 'full' })}
              className={`flex-1 rounded-xl border px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                appearance.framing === 'full'
                  ? 'border-[#C4A7FF]/50 bg-[#8B5CF6]/28 text-[#F5F0FF]'
                  : 'border-[#C4A7FF]/14 bg-[#0D091D]/60 text-[#C4A7FF]/75 hover:text-[#F5F0FF]'
              }`}
            >
              Visão completa
            </button>
            <button
              type="button"
              onClick={() => onUpdateAppearance({ framing: 'portrait' })}
              className={`flex-1 rounded-xl border px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                appearance.framing === 'portrait'
                  ? 'border-[#C4A7FF]/50 bg-[#8B5CF6]/28 text-[#F5F0FF]'
                  : 'border-[#C4A7FF]/14 bg-[#0D091D]/60 text-[#C4A7FF]/75 hover:text-[#F5F0FF]'
              }`}
            >
              Foco no rosto
            </button>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-[#C4A7FF]/14 bg-[#120D24]/75 p-4">
          <div>
            <h3 className="font-display text-sm font-semibold text-[#F5F0FF]">
              Animação de respiração e piscadas
            </h3>
            <p className="mt-1 text-xs text-[#C4A7FF]/70">
              Movimento contínuo suave, partículas leves e piscadas automáticas na Matriz LED.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={appearance.ambientMotion}
            onClick={() =>
              onUpdateAppearance({
                ambientMotion: !appearance.ambientMotion,
              })
            }
            className={`mt-3 inline-flex items-center justify-between rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors ${
              appearance.ambientMotion
                ? 'border-[#F5A8D5]/45 bg-[#8B5CF6]/24 text-[#F5F0FF]'
                : 'border-[#C4A7FF]/14 bg-[#0D091D]/60 text-[#C4A7FF]/70'
            }`}
          >
            <span>
              {appearance.ambientMotion
                ? 'Movimento suave ativado'
                : 'Movimento pausado'}
            </span>
            <Sparkles className="h-3.5 w-3.5 text-[#F5A8D5]" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* 5. Posição, escala e intensidade das animações */}
      <section className="space-y-3 rounded-2xl border border-[#C4A7FF]/14 bg-[#120D24]/75 p-4">
        <div>
          <h3 className="font-display text-sm font-semibold text-[#F5F0FF]">
            05. Posição, escala e intensidade de reação
          </h3>
          <p className="mt-0.5 text-xs text-[#C4A7FF]/70">
            Ajuste onde a Mina fica no palco em telas amplas e o quanto ela reage fisicamente às emoções.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <span className="text-[11px] font-medium text-[#E5DAFF]">
              Posição no palco
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'left', label: 'Esquerda' },
                  { id: 'center', label: 'Centro' },
                  { id: 'right', label: 'Direita' },
                ] as Array<{ id: CharacterPosition; label: string }>
              ).map((pos) => (
                <button
                  key={pos.id}
                  type="button"
                  onClick={() =>
                    onUpdateAppearance({ characterPosition: pos.id })
                  }
                  className={`rounded-xl border px-2 py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                    appearance.characterPosition === pos.id
                      ? 'border-[#F5A8D5]/55 bg-[#8B5CF6]/28 text-[#F5F0FF]'
                      : 'border-[#C4A7FF]/14 bg-[#0D091D]/65 text-[#C4A7FF]/75 hover:text-white'
                  }`}
                >
                  {pos.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-[11px] font-medium text-[#E5DAFF]">
              Tamanho da personagem
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'compact', label: 'Compacto' },
                  { id: 'normal', label: 'Padrão' },
                  { id: 'large', label: 'Ampliado' },
                ] as Array<{ id: CharacterScale; label: string }>
              ).map((scaleOpt) => (
                <button
                  key={scaleOpt.id}
                  type="button"
                  onClick={() =>
                    onUpdateAppearance({ characterScale: scaleOpt.id })
                  }
                  className={`rounded-xl border px-2 py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                    appearance.characterScale === scaleOpt.id
                      ? 'border-[#F5A8D5]/55 bg-[#8B5CF6]/28 text-[#F5F0FF]'
                      : 'border-[#C4A7FF]/14 bg-[#0D091D]/65 text-[#C4A7FF]/75 hover:text-white'
                  }`}
                >
                  {scaleOpt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-[11px] font-medium text-[#E5DAFF]">
              Intensidade expressiva
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'subtle', label: 'Suave' },
                  { id: 'normal', label: 'Normal' },
                  { id: 'expressive', label: 'Intensa' },
                ] as Array<{ id: AnimationIntensity; label: string }>
              ).map((intOpt) => (
                <button
                  key={intOpt.id}
                  type="button"
                  onClick={() =>
                    onUpdateAppearance({ animationIntensity: intOpt.id })
                  }
                  className={`rounded-xl border px-2 py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                    appearance.animationIntensity === intOpt.id
                      ? 'border-[#F5A8D5]/55 bg-[#8B5CF6]/28 text-[#F5F0FF]'
                      : 'border-[#C4A7FF]/14 bg-[#0D091D]/65 text-[#C4A7FF]/75 hover:text-white'
                  }`}
                >
                  {intOpt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
