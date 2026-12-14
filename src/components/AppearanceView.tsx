import { useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  Footprints,
  Grid3X3,
  MapPin,
  Palette,
  Sparkles,
  Sun,
  Wand2,
} from 'lucide-react';
import { requestMinaWalk } from '../character/walkEngine';
import { MINA_CHARACTER_PROFILE } from '../characters/characterRegistry';
import { OUTFIT_CATALOG } from '../core/avatarEngine';
import type {
  AccessoryId,
  AnimationIntensity,
  AppearanceSettings,
  CharacterPosition,
  CharacterScale,
  OutfitId,
  OutfitVariationId,
  PoseMode,
  SkinId,
  TimeLightingMode,
} from '../types/mina';
import {
  resolveTimeLighting,
  SKIN_CATALOG,
  TIME_LIGHTING_CATALOG,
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
  onOpenAnimStudio?: () => void;
  useSkeletal25DStage?: boolean;
  onToggleSkeletal25DStage?: (enabled: boolean) => void;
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
  onOpenAnimStudio,
  useSkeletal25DStage = false,
  onToggleSkeletal25DStage,
}: AppearanceViewProps) {
  const [copiedSpec, setCopiedSpec] = useState(false);
  const [showFullSheet, setShowFullSheet] = useState(false);

  const outfits = Object.values(OUTFIT_CATALOG).filter(
    (o) => o.id !== 'delicate-concept'
  );
  const compatibleVariations = wardrobeController.getCompatibleVariations(
    appearance.outfitId
  );
  const compatibleAccessories = wardrobeController.getCompatibleAccessories(
    appearance.outfitId
  );
  const visualSpec = MINA_CHARACTER_PROFILE.visualStyleSpec;
  const universeEnvs = MINA_CHARACTER_PROFILE.universeEnvironments;
  const lightingMode = appearance.lightingMode ?? 'auto';
  const activeTimeLighting = resolveTimeLighting(lightingMode);
  const poseMode = appearance.poseMode ?? 'auto';
  const activeOutfit = OUTFIT_CATALOG[appearance.outfitId] ?? OUTFIT_CATALOG['dia-a-dia'];

  const handleToggleAccessory = (id: AccessoryId) => {
    const exists = appearance.accessories.includes(id);
    const next = exists
      ? appearance.accessories.filter((a) => a !== id)
      : [...appearance.accessories, id];
    onUpdateAppearance({ accessories: next });
  };

  const handleCopyPromptSpec = async () => {
    try {
      await navigator.clipboard.writeText(visualSpec.masterPromptReference);
      setCopiedSpec(true);
      window.setTimeout(() => setCopiedSpec(false), 2400);
    } catch {
      setCopiedSpec(false);
    }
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

      {/* Enquadramento, movimento ambiente e caminhada pelo quarto */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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

        <div className="flex flex-col justify-between rounded-2xl border border-[#C4A7FF]/14 bg-[#120D24]/75 p-4 sm:col-span-2 lg:col-span-1">
          <div>
            <h3 className="font-display text-sm font-semibold text-[#F5F0FF]">
              Caminhar pela tela (Passeio vivo)
            </h3>
            <p className="mt-1 text-xs text-[#C4A7FF]/70">
              Mina passeia pelo cenário, move braços, flexiona joelhos, eleva os pés e balança a cabeça como viva.
            </p>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              role="switch"
              aria-checked={appearance.walkAnimationEnabled !== false}
              onClick={() =>
                onUpdateAppearance({
                  walkAnimationEnabled: !(appearance.walkAnimationEnabled ?? true),
                })
              }
              className={`flex-1 inline-flex items-center justify-between rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors ${
                appearance.walkAnimationEnabled !== false
                  ? 'border-[#F5A8D5]/45 bg-[#8B5CF6]/24 text-[#F5F0FF]'
                  : 'border-[#C4A7FF]/14 bg-[#0D091D]/60 text-[#C4A7FF]/70'
              }`}
            >
              <span>
                {appearance.walkAnimationEnabled !== false
                  ? 'Passeio ativo'
                  : 'Mina parada'}
              </span>
              <Footprints className="h-3.5 w-3.5 text-[#F5A8D5]" aria-hidden="true" />
            </button>
            <button
              type="button"
              title="Pedir para a Mina dar um passeio agora"
              onClick={() => {
                if (appearance.walkAnimationEnabled === false) {
                  onUpdateAppearance({ walkAnimationEnabled: true });
                }
                requestMinaWalk();
              }}
              className="rounded-xl border border-[#C4A7FF]/25 bg-[#8B5CF6]/20 px-3 py-2 text-xs font-medium text-[#F5F0FF] hover:border-[#F5A8D5]/50 hover:bg-[#8B5CF6]/35 transition-colors whitespace-nowrap"
            >
              Passear agora
            </button>
          </div>
        </div>

        {onOpenAnimStudio && (
          <div className="flex flex-col justify-between rounded-2xl border border-[#F5A8D5]/30 bg-gradient-to-br from-[#1C123B]/90 to-[#140D2A]/90 p-4 sm:col-span-2">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-sm font-semibold text-[#F5F0FF] flex items-center gap-2">
                  <Wand2 className="h-4 w-4 text-[#F5A8D5]" aria-hidden="true" />
                  <span>Estúdio 2.5D · 23 Partes PNG Cortadas + Animações</span>
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#C4A7FF]/80">
                  Mina recortada em 23 PNGs transparentes (cabeça, olhos com piscada, boca, franja, cabelo, tórax com respiração natural e membros articulados) com 8 animações prontas para testar no celular.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {onToggleSkeletal25DStage && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={useSkeletal25DStage}
                    onClick={() => onToggleSkeletal25DStage(!useSkeletal25DStage)}
                    className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                      useSkeletal25DStage
                        ? 'border-emerald-400/60 bg-emerald-500/22 text-emerald-100 hover:bg-emerald-500/32'
                        : 'border-[#F5A8D5]/45 bg-[#120D24]/90 text-[#FCE7F3] hover:bg-[#8B5CF6]/30'
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#F5A8D5]" aria-hidden="true" />
                    <span>
                      {useSkeletal25DStage ? 'Mina 2.5D no Palco (ON)' : 'Aplicar Mina 2.5D no Palco'}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenAnimStudio}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#F5A8D5]/55 bg-[#8B5CF6]/30 px-4 py-2 text-xs font-semibold text-white hover:bg-[#8B5CF6]/45 transition-colors whitespace-nowrap"
                >
                  <Wand2 className="h-3.5 w-3.5 text-[#F5A8D5]" aria-hidden="true" />
                  <span>Abrir Estúdio 2.5D</span>
                </button>
              </div>
            </div>
          </div>
        )}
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

        <div className="rounded-xl border border-[#C4A7FF]/12 bg-[#0D091D]/70 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[#E5DAFF]">
              Comportamento das poses
            </span>
            {activeOutfit.momentPose && (
              <span className="text-[11px] text-[#F5A8D5]">
                Pose especial: {activeOutfit.momentPose.label}
              </span>
            )}
          </div>
          <div className="grid gap-1.5 sm:grid-cols-3">
            {(
              [
                {
                  id: 'auto',
                  label: 'Automática (momento)',
                  hint: 'Usa a pose padrão em pé e alterna conforme a emoção',
                },
                {
                  id: 'standard',
                  label: 'Sempre pose padrão',
                  hint: 'Mantém a postura padrão em pé em todos os modelos',
                },
                {
                  id: 'moment',
                  label: 'Pose do momento',
                  hint: 'Destaca a pose clássica especial do modelo atual',
                },
              ] as Array<{ id: PoseMode; label: string; hint: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                title={opt.hint}
                onClick={() => onUpdateAppearance({ poseMode: opt.id })}
                className={`rounded-xl border px-2.5 py-2 text-left transition-colors ${
                  poseMode === opt.id
                    ? 'border-[#F5A8D5]/55 bg-[#8B5CF6]/28 text-[#F5F0FF]'
                    : 'border-[#C4A7FF]/14 bg-[#120D24]/70 text-[#C4A7FF]/80 hover:text-white'
                }`}
              >
                <div className="text-[11px] font-semibold whitespace-nowrap">
                  {opt.label}
                </div>
                <div className="mt-0.5 text-[10px] leading-snug text-[#C4A7FF]/68">
                  {opt.hint}
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Guia visual oficial (Referência para imagens, 3D e animações) */}
      <section className="space-y-4 rounded-2xl border border-[#F5A8D5]/22 bg-[#120D24]/85 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#C4A7FF]/12 pb-3.5">
          <div>
            <div className="flex items-center gap-2">
              <Palette className="h-4 w-4 text-[#F5A8D5]" aria-hidden="true" />
              <h3 className="font-display text-base font-semibold text-[#F5F0FF]">
                06. Referência visual oficial · {visualSpec.artisticDirection}
              </h3>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#C4A7FF]/75">
              {visualSpec.humanFirstPrinciple}
            </p>
          </div>

          <button
            type="button"
            onClick={handleCopyPromptSpec}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#C4A7FF]/22 bg-[#1A1233]/85 px-3 py-2 text-xs font-medium text-[#E5DAFF] whitespace-nowrap transition-colors hover:border-[#F5A8D5]/50 hover:text-white"
          >
            {copiedSpec ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#F5A8D5]" aria-hidden="true" />
                <span>Guia copiado</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-[#C4A7FF]" aria-hidden="true" />
                <span>Copiar guia para imagem e 3D</span>
              </>
            )}
          </button>
        </div>

        {/* Prancha visual oficial das 4 variações + traços fixos */}
        <div className="grid gap-4 lg:grid-cols-5">
          <div className="lg:col-span-2 space-y-2">
            <button
              type="button"
              onClick={() => setShowFullSheet((prev) => !prev)}
              className="group relative block w-full overflow-hidden rounded-xl border border-[#C4A7FF]/20 bg-[#0D091D] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4A7FF]"
            >
              <img
                src={visualSpec.referenceSheetSrc}
                alt="Prancha oficial da Mina com as 4 variações: Trabalho, Dia a dia, Noite e Dormir"
                className="w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
              />
              <span className="block border-t border-[#C4A7FF]/12 px-3 py-1.5 text-[11px] font-medium text-[#C4A7FF]/85">
                {showFullSheet
                  ? 'Clique para recolher visualização ampliada'
                  : 'Prancha oficial (Trabalho · Dia a dia · Noite · Dormir) — clique para ampliar'}
              </span>
            </button>

            <div className="rounded-xl border border-[#C4A7FF]/14 bg-[#0D091D]/70 p-3 space-y-2">
              <p className="text-[11px] font-semibold text-[#E5DAFF]">
                Paleta predominante
              </p>
              <div className="grid grid-cols-3 gap-2">
                {visualSpec.palette.map((swatch) => (
                  <div key={swatch.name} className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-4 w-4 shrink-0 rounded-md border border-white/15"
                      style={{ backgroundColor: swatch.hex }}
                      aria-hidden="true"
                    />
                    <span className="truncate text-[11px] text-[#C4A7FF]/85">
                      {swatch.name}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-3 space-y-3">
            <div className="grid gap-2 sm:grid-cols-2">
              {visualSpec.physicalTraits.map((trait) => (
                <div
                  key={trait.label}
                  className="rounded-xl border border-[#C4A7FF]/12 bg-[#0D091D]/65 p-2.5"
                >
                  <p className="text-[11px] font-semibold text-[#F5A8D5]">
                    {trait.label}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#C4A7FF]/80">
                    {trait.detail}
                  </p>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-[#C4A7FF]/12 bg-[#0D091D]/65 p-3">
              <p className="text-[11px] font-semibold text-[#E5DAFF]">
                Invariantes de identidade (imagens, avatar 3D e animações)
              </p>
              <ul className="mt-1.5 space-y-1 text-xs text-[#C4A7FF]/78">
                {visualSpec.invariants.map((rule) => (
                  <li key={rule} className="flex items-start gap-1.5">
                    <span aria-hidden="true" className="text-[#F5A8D5]">
                      ·
                    </span>
                    <span>{rule}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {showFullSheet && (
          <div className="overflow-hidden rounded-xl border border-[#F5A8D5]/30 bg-[#090614] p-2">
            <img
              src={visualSpec.referenceSheetSrc}
              alt="Visualização ampliada da prancha oficial da Mina"
              className="mx-auto max-h-[540px] w-auto rounded-lg object-contain"
            />
          </div>
        )}

        {/* As 4 variações oficiais de guarda-roupa */}
        <div className="space-y-2.5 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-display text-sm font-semibold text-[#E5DAFF]">
              As 4 variações oficiais de guarda-roupa
            </h4>
            <span className="text-[11px] text-[#C4A7FF]/70">
              {visualSpec.wardrobePillars.join(' · ')}
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {visualSpec.wardrobeArchetypes.map((arch) => {
              const isActive = appearance.outfitId === arch.recommendedLook.outfitId;
              return (
                <div
                  key={arch.id}
                  className={`flex flex-col justify-between rounded-xl border p-3.5 space-y-2.5 transition-colors ${
                    isActive
                      ? 'border-[#F5A8D5]/55 bg-[#8B5CF6]/18'
                      : 'border-[#C4A7FF]/16 bg-[#0D091D]/72'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="h-20 w-16 shrink-0 overflow-hidden rounded-lg border border-[#C4A7FF]/22 bg-[#1A264A]">
                      <img
                        src={arch.previewSrc}
                        alt={`Mina — ${arch.title}`}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover object-top"
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-display text-sm font-semibold text-[#F5F0FF]">
                          {arch.number}. {arch.title}
                        </span>
                        <span className="text-[11px] font-medium text-[#F5A8D5]">
                          {arch.subtitle}
                        </span>
                      </div>
                      <p className="text-[11px] italic text-[#C4A7FF]/70">
                        “{arch.tagline}”
                      </p>
                      <ul className="space-y-0.5 pt-0.5 text-[11px] text-[#C4A7FF]/82">
                        {arch.pieces.map((piece) => (
                          <li key={piece} className="flex items-start gap-1.5">
                            <span aria-hidden="true" className="text-[#F5A8D5]">
                              ·
                            </span>
                            <span>{piece}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-[#C4A7FF]/10 pt-2.5">
                    <span className="text-[11px] text-[#C4A7FF]/65 line-clamp-1">
                      {arch.occasion}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateAppearance(arch.recommendedLook)}
                      className="shrink-0 rounded-lg border border-[#C4A7FF]/22 bg-[#1A1233]/85 px-2.5 py-1 text-[11px] font-medium text-[#E5DAFF] whitespace-nowrap transition-colors hover:border-[#F5A8D5]/50 hover:text-white"
                    >
                      {isActive ? 'Visual ativo' : 'Aplicar visual e cenário'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 7. Universo da Mina: Casa, Cidade Digital e Iluminação por horário */}
      <section className="space-y-4 rounded-2xl border border-[#C4A7FF]/20 bg-[#120D24]/85 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#C4A7FF]/12 pb-3.5">
          <div>
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-[#F5A8D5]" aria-hidden="true" />
              <h3 className="font-display text-base font-semibold text-[#F5F0FF]">
                07. Universo da Mina · Casa e Cidade Digital
              </h3>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#C4A7FF]/75">
              Apartamento tecnológico japonês contemporâneo como cenário permanente e a cidade digital como expansão para passeios e rotina.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#F5A8D5]">
            <Sun className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {lightingMode === 'auto'
                ? `Luz automática (${activeTimeLighting.label})`
                : activeTimeLighting.label}
            </span>
          </span>
        </div>

        {/* Iluminação por horário */}
        <div className="rounded-xl border border-[#C4A7FF]/14 bg-[#0D091D]/72 p-3 space-y-2">
          <p className="text-[11px] font-semibold text-[#E5DAFF]">
            Iluminação ambiental pelo horário
          </p>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => onUpdateAppearance({ lightingMode: 'auto' })}
              className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                lightingMode === 'auto'
                  ? 'border-[#F5A8D5]/55 bg-[#8B5CF6]/28 text-[#F5F0FF]'
                  : 'border-[#C4A7FF]/16 bg-[#130D26]/70 text-[#C4A7FF]/78 hover:text-white'
              }`}
            >
              Automática (horário atual)
            </button>
            {(Object.values(TIME_LIGHTING_CATALOG) as Array<
              (typeof TIME_LIGHTING_CATALOG)[keyof typeof TIME_LIGHTING_CATALOG]
            >).map((light) => {
              const selected = lightingMode === light.id;
              return (
                <button
                  key={light.id}
                  type="button"
                  onClick={() =>
                    onUpdateAppearance({
                      lightingMode: light.id as TimeLightingMode,
                    })
                  }
                  className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                    selected
                      ? 'border-[#F5A8D5]/55 bg-[#8B5CF6]/28 text-[#F5F0FF]'
                      : 'border-[#C4A7FF]/16 bg-[#130D26]/70 text-[#C4A7FF]/78 hover:text-white'
                  }`}
                >
                  {light.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 6 Ambientes Independentes */}
        <div className="grid gap-3 sm:grid-cols-2">
          {universeEnvs.map((env) => {
            const isCurrentRoom = appearance.skinId === env.id;
            const pairedOutfit = OUTFIT_CATALOG[env.pairedOutfitId];
            return (
              <div
                key={env.id}
                className={`flex flex-col justify-between overflow-hidden rounded-xl border transition-colors ${
                  isCurrentRoom
                    ? 'border-[#F5A8D5]/55 bg-[#8B5CF6]/18'
                    : 'border-[#C4A7FF]/16 bg-[#0D091D]/74'
                }`}
              >
                <div className="relative h-28 w-full overflow-hidden border-b border-[#C4A7FF]/12 bg-[#090614]">
                  <img
                    src={env.bgSrc}
                    alt={`${env.name} — ${env.role}`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>

                <div className="flex flex-1 flex-col justify-between p-3.5 space-y-2.5">
                  <div className="space-y-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-display text-sm font-semibold text-[#F5F0FF]">
                        {env.number}. {env.name}
                      </span>
                      <span className="text-[11px] text-[#F5A8D5]">
                        {env.category === 'casa' ? 'Casa' : 'Exterior'}
                      </span>
                    </div>
                    <p className="text-[11px] font-medium text-[#C4A7FF]">
                      {env.role}
                    </p>
                    <p className="text-xs leading-relaxed text-[#C4A7FF]/78">
                      {env.description}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#C4A7FF]/10 pt-2.5">
                    <button
                      type="button"
                      onClick={() => onUpdateAppearance({ skinId: env.id })}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                        isCurrentRoom
                          ? 'border-[#F5A8D5]/55 bg-[#8B5CF6]/30 text-[#F5F0FF]'
                          : 'border-[#C4A7FF]/22 bg-[#1A1233]/85 text-[#E5DAFF] hover:border-[#F5A8D5]/45 hover:text-white'
                      }`}
                    >
                      {isCurrentRoom ? 'Ambiente atual' : 'Ir para ambiente'}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onUpdateAppearance({
                          skinId: env.id,
                          outfitId: env.pairedOutfitId,
                          outfitVariationId:
                            env.pairedOutfitId === 'dormir' ? 'relaxed' : 'default',
                        })
                      }
                      className="rounded-lg border border-[#C4A7FF]/18 bg-[#120C24]/85 px-2.5 py-1 text-[11px] font-medium text-[#C4A7FF] whitespace-nowrap transition-colors hover:border-[#F5A8D5]/45 hover:text-white"
                    >
                      Ir + {pairedOutfit?.shortLabel ?? 'Look'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
