import { Sparkles, User } from 'lucide-react';
import { ANIMATION_CATALOG } from '../character/AnimationController';
import type { ExpressionResolution } from '../character/ExpressionController';
import { LISTENING_MICRO_STATE_LIST } from '../character/listeningMicroEngine';
import { MINA_CHARACTER_PROFILE } from '../characters/characterRegistry';
import { OUTFIT_CATALOG } from '../core/avatarEngine';
import {
  EXPRESSION_LIST,
  EXPRESSIONS_CATALOG,
  INTERACTION_STATE_LABELS,
} from '../core/expressionsManager';
import type {
  AppearanceSettings,
  CharacterAnimationState,
  ExpressionId,
  InteractionState,
} from '../types/mina';
import { wardrobeController } from '../wardrobe/WardrobeController';

interface ExpressionsPanelProps {
  appearance: AppearanceSettings;
  activeExpression: ExpressionId;
  activeAnimation: CharacterAnimationState;
  interactionState: InteractionState;
  lastResolution: ExpressionResolution;
  onUpdateAppearance: (patch: Partial<AppearanceSettings>) => void;
}

const SOURCE_LABELS: Record<ExpressionResolution['source'], string> = {
  event: 'Evento da conversa',
  llm: 'Contexto da resposta',
  local: 'Interpretação local',
  manual: 'Prévia manual',
  fallback: 'Padrão de segurança',
};

export function ExpressionsPanel({
  appearance,
  activeExpression,
  activeAnimation,
  interactionState,
  lastResolution,
  onUpdateAppearance,
}: ExpressionsPanelProps) {
  const exprMeta = EXPRESSIONS_CATALOG[activeExpression];
  const animMeta = ANIMATION_CATALOG[activeAnimation];
  const stateMeta = INTERACTION_STATE_LABELS[interactionState];
  const outfit = OUTFIT_CATALOG[appearance.outfitId] ?? OUTFIT_CATALOG.delicate;
  const skin = wardrobeController.getSkinMeta(appearance.skinId);

  return (
    <div className="space-y-6 rounded-2xl border border-[#C4A7FF]/22 bg-[#130C28]/82 p-5 sm:p-6 backdrop-blur-xl shadow-[0_18px_48px_rgba(8,5,18,0.6)]">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#C4A7FF]/12 pb-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#F5F0FF]">
            Expressões e estado visual
          </h2>
          <p className="mt-1 text-sm text-[#C4A7FF]/75">
            Acompanhe como a Mina reage automaticamente à conversa e consulte os estados visuais disponíveis.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onUpdateAppearance({ expressionOverride: 'auto' })}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
            appearance.expressionOverride === 'auto'
              ? 'border-[#F5A8D5]/55 bg-[#8B5CF6]/28 text-[#F5F0FF]'
              : 'border-[#C4A7FF]/20 bg-[#181031]/75 text-[#C4A7FF] hover:text-white'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5 text-[#F5A8D5]" aria-hidden="true" />
          <span>
            {appearance.expressionOverride === 'auto'
              ? 'Automático ativo'
              : 'Voltar ao automático'}
          </span>
        </button>
      </div>

      {/* Estado atual e informações do personagem */}
      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-[#C4A7FF]/14 bg-[#120D24]/78 p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#C4A7FF]/75">
              Estado atual em cena
            </span>
            <span className="text-xs font-semibold text-[#F5A8D5]">
              {exprMeta.label}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-[#F5F0FF]/88">
            {exprMeta.description}
          </p>
          <p className="text-[11px] leading-relaxed text-[#C4A7FF]/75">
            Linguagem corporal: {exprMeta.bodyCue}
          </p>
          <div className="pt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#C4A7FF]/75">
            <span>Animação: {animMeta.label}</span>
            <span aria-hidden="true">·</span>
            <span>Fluxo: {stateMeta.label}</span>
            <span aria-hidden="true">·</span>
            <span>
              Origem:{' '}
              {appearance.expressionOverride === 'auto'
                ? SOURCE_LABELS[lastResolution.source]
                : 'Prévia manual'}
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-[#C4A7FF]/14 bg-[#120D24]/78 p-4 space-y-2">
          <div className="flex items-center gap-2">
            <User className="h-4 w-4 text-[#F5A8D5]" aria-hidden="true" />
            <span className="font-display text-sm font-semibold text-[#F5F0FF]">
              Identidade visual da Mina
            </span>
          </div>
          <p className="text-xs leading-relaxed text-[#C4A7FF]/80">
            Cabelos loiro champanhe ondulados, olhos lilás, franja repartida com presilhas em X e flor de cerejeira.
          </p>
          <div className="pt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#E5DAFF]/85">
            <span>Aparência: {outfit.shortLabel}</span>
            <span aria-hidden="true">·</span>
            <span>Skin: {skin.label}</span>
            <span aria-hidden="true">·</span>
            <span>Motor: 2D Híbrido</span>
          </div>
        </div>
      </section>

      {/* Catálogo de expressões */}
      <section className="space-y-3">
        <div>
          <h3 className="font-display text-base font-semibold text-[#E5DAFF]">
            Expressões disponíveis ({EXPRESSION_LIST.length})
          </h3>
          <p className="text-xs text-[#C4A7FF]/75">
            Selecionadas automaticamente durante a conversa. Clique em qualquer item apenas se quiser pré-visualizar.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5">
          {EXPRESSION_LIST.map((expr) => {
            const isActive = activeExpression === expr.id;
            return (
              <button
                key={expr.id}
                type="button"
                onClick={() =>
                  onUpdateAppearance({ expressionOverride: expr.id })
                }
                title={expr.description}
                className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                  isActive
                    ? 'border-[#F5A8D5]/55 bg-[#8B5CF6]/28 text-[#F5F0FF]'
                    : 'border-[#C4A7FF]/14 bg-[#0D091D]/65 text-[#C4A7FF]/80 hover:border-[#C4A7FF]/35 hover:text-[#F5F0FF]'
                }`}
              >
                <div className="text-xs font-semibold whitespace-nowrap">
                  {expr.label}
                </div>
                <div className="mt-0.5 text-[10px] text-[#C4A7FF]/65 truncate">
                  {expr.id}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Estados de animação */}
      <section className="space-y-2.5">
        <h3 className="font-display text-base font-semibold text-[#E5DAFF]">
          Ciclo de animações
        </h3>
        <div className="grid gap-2.5 sm:grid-cols-2 md:grid-cols-3">
          {Object.values(ANIMATION_CATALOG).map((anim) => {
            const isCurrent = anim.id === activeAnimation;
            return (
              <div
                key={anim.id}
                className={`rounded-xl border px-3.5 py-2.5 ${
                  isCurrent
                    ? 'border-[#F5A8D5]/45 bg-[#8B5CF6]/20'
                    : 'border-[#C4A7FF]/12 bg-[#120D24]/68'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#F5F0FF]">
                    {anim.label}
                  </span>
                  {isCurrent && (
                    <span className="text-[11px] font-medium text-[#F5A8D5]">
                      Ativa
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#C4A7FF]/75">
                  {anim.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Micro-expressões de escuta atenta */}
      <section className="space-y-2.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-semibold text-[#E5DAFF]">
              Micro-expressões ao ouvir com atenção ({LISTENING_MICRO_STATE_LIST.length})
            </h3>
            <p className="text-xs text-[#C4A7FF]/75">
              Variações naturais de olhar, aceno e inclinação exibidas automaticamente enquanto você fala ou escreve.
            </p>
          </div>
          {interactionState === 'listening' && (
            <span className="text-xs font-medium text-[#F5A8D5]">
              Escuta ativa agora
            </span>
          )}
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2 md:grid-cols-3">
          {LISTENING_MICRO_STATE_LIST.map((micro) => (
            <div
              key={micro.id}
              className={`rounded-xl border px-3.5 py-2.5 transition-colors ${
                interactionState === 'listening'
                  ? 'border-[#F5A8D5]/32 bg-[#8B5CF6]/14'
                  : 'border-[#C4A7FF]/12 bg-[#120D24]/68'
              }`}
            >
              <div className="text-xs font-semibold text-[#F5F0FF]">
                {micro.label}
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-[#F5F0FF]/82">
                {micro.description}
              </p>
              <p className="mt-1 text-[10px] leading-relaxed text-[#C4A7FF]/70">
                {micro.cueHint}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Guia de expressão facial e linguagem corporal (3D e animações) */}
      <section className="space-y-2.5">
        <div>
          <h3 className="font-display text-base font-semibold text-[#E5DAFF]">
            Referência corporal para animações e avatar 3D
          </h3>
          <p className="text-xs text-[#C4A7FF]/75">
            Mapeamento padrão entre reação emocional, expressão facial e postura da Mina.
          </p>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {MINA_CHARACTER_PROFILE.visualStyleSpec.expressionReferences.map((ref) => (
            <div
              key={ref.expressionId}
              className="rounded-xl border border-[#C4A7FF]/12 bg-[#120D24]/68 px-3.5 py-2.5 space-y-1"
            >
              <div className="text-xs font-semibold text-[#F5A8D5]">
                {ref.label}
              </div>
              <p className="text-[11px] leading-relaxed text-[#F5F0FF]/85">
                {ref.facialCue}
              </p>
              <p className="text-[11px] leading-relaxed text-[#C4A7FF]/72">
                {ref.bodyLanguage}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
