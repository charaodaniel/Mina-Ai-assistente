import { RotateCcw, Sparkles, UserCheck } from 'lucide-react';
import { getCharacterProfile } from '../characters/characterRegistry';
import type {
  AppSettings,
  PersonalityConciseness,
  PersonalityConfig,
  PersonalityFormality,
  PersonalityTemperament,
} from '../types/mina';

interface PersonalityPanelProps {
  settings: AppSettings;
  onUpdatePersonality: (patch: Partial<PersonalityConfig>) => void;
  onResetPersonality: () => void;
}

const TEMPERAMENT_OPTIONS: Array<{
  id: PersonalityTemperament;
  label: string;
  description: string;
}> = [
  {
    id: 'warm',
    label: 'Acolhedora',
    description: 'Afetuosa, gentil e próxima.',
  },
  {
    id: 'playful',
    label: 'Brincalhona',
    description: 'Leve, espirituosa e bem-humorada.',
  },
  {
    id: 'calm',
    label: 'Serena',
    description: 'Tranquila, paciente e reflexiva.',
  },
  {
    id: 'direct',
    label: 'Objetiva',
    description: 'Prática e clara sem perder a doçura.',
  },
];

const FORMALITY_OPTIONS: Array<{
  id: PersonalityFormality;
  label: string;
}> = [
  { id: 'casual', label: 'Informal' },
  { id: 'balanced', label: 'Equilibrada' },
  { id: 'formal', label: 'Mais formal' },
];

const CONCISENESS_OPTIONS: Array<{
  id: PersonalityConciseness;
  label: string;
}> = [
  { id: 'short', label: 'Simples' },
  { id: 'natural', label: 'Proporcional' },
  { id: 'detailed', label: 'Detalhada' },
];

export function PersonalityPanel({
  settings,
  onUpdatePersonality,
  onResetPersonality,
}: PersonalityPanelProps) {
  const profile = getCharacterProfile(settings.activeCharacterId);
  const { personality } = settings;

  return (
    <div className="space-y-6 rounded-2xl border border-[#C4A7FF]/22 bg-[#130C28]/82 p-5 sm:p-6 backdrop-blur-xl shadow-[0_18px_48px_rgba(8,5,18,0.6)]">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#C4A7FF]/12 pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <UserCheck className="h-5 w-5 text-[#F5A8D5]" aria-hidden="true" />
            <h2 className="font-display text-2xl font-semibold text-[#F5F0FF]">
              Personalidade e comportamento
            </h2>
          </div>
          <p className="mt-1 text-sm text-[#C4A7FF]/75">
            Consulte a ficha da personagem e ajuste o estilo de conversa da Mina em tempo real.
          </p>
        </div>

        <button
          type="button"
          onClick={onResetPersonality}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#C4A7FF]/20 bg-[#181031]/75 px-3 py-2 text-xs font-medium text-[#C4A7FF] whitespace-nowrap hover:text-white"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Restaurar padrão</span>
        </button>
      </div>

      {/* Ficha estruturada da personagem 2.0 */}
      <section className="rounded-2xl border border-[#C4A7FF]/16 bg-[#120D24]/80 p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="font-display text-base font-semibold text-[#F5F0FF]">
              {profile.name}
            </span>
            <span className="ml-2 text-xs text-[#F5A8D5]">
              {profile.roleTitle}
            </span>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#C4A7FF]">
            <Sparkles className="h-3.5 w-3.5 text-[#F5A8D5]" aria-hidden="true" />
            {profile.version}
          </span>
        </div>

        <p className="text-xs leading-relaxed text-[#E5DAFF]/90">
          {profile.personalitySummary}
        </p>

        <div className="space-y-1.5 text-xs leading-relaxed text-[#C4A7FF]/78">
          <p>{profile.backstory}</p>
          <p>{profile.worldSummary}</p>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-3 pt-1 border-t border-[#C4A7FF]/10">
          {profile.personalityPillars.map((pillar) => (
            <div key={pillar.title} className="space-y-1">
              <p className="text-[11px] font-semibold text-[#E5DAFF]">
                {pillar.title}
              </p>
              <ul className="space-y-0.5 text-[11px] text-[#C4A7FF]/75">
                {pillar.traits.map((trait) => (
                  <li key={trait} className="flex items-start gap-1.5">
                    <span aria-hidden="true" className="text-[#F5A8D5]">
                      ·
                    </span>
                    <span>{trait}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 border-t border-[#C4A7FF]/10 pt-2.5">
          <div>
            <p className="text-[11px] font-medium text-[#E5DAFF]/90">
              Cotidiano e projetos
            </p>
            <ul className="mt-1 space-y-1 text-xs text-[#C4A7FF]/75">
              {profile.dailyRoutine.map((item) => (
                <li key={item} className="flex items-start gap-1.5">
                  <span aria-hidden="true" className="text-[#F5A8D5]">
                    ·
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-2">
            <div>
              <p className="text-[11px] font-medium text-[#E5DAFF]/90">
                Gostos principais
              </p>
              <ul className="mt-1 space-y-1 text-xs text-[#C4A7FF]/75">
                {profile.preferences.map((pref) => (
                  <li key={pref} className="flex items-start gap-1.5">
                    <span aria-hidden="true" className="text-[#F5A8D5]">
                      ·
                    </span>
                    <span>{pref}</span>
                  </li>
                ))}
              </ul>
            </div>

            <p className="text-[11px] leading-relaxed text-[#C4A7FF]/65">
              <span className="font-medium text-[#E5DAFF]/80">Em aberto:</span>{' '}
              {profile.originNote}
            </p>
          </div>
        </div>
      </section>

      {/* Temperamento */}
      <section className="space-y-3">
        <h3 className="font-display text-base font-semibold text-[#E5DAFF]">
          Temperamento nas respostas
        </h3>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {TEMPERAMENT_OPTIONS.map((opt) => {
            const selected = personality.temperament === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdatePersonality({ temperament: opt.id })}
                className={`rounded-2xl border p-3.5 text-left transition-colors ${
                  selected
                    ? 'border-[#F5A8D5]/55 bg-[#8B5CF6]/24 text-[#F5F0FF]'
                    : 'border-[#C4A7FF]/14 bg-[#120D24]/75 text-[#C4A7FF]/80 hover:border-[#C4A7FF]/35 hover:text-white'
                }`}
              >
                <div className="text-xs sm:text-sm font-semibold">
                  {opt.label}
                </div>
                <p className="mt-1 text-xs text-[#C4A7FF]/75">
                  {opt.description}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Formalidade e extensão */}
      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-[#C4A7FF]/14 bg-[#120D24]/75 p-4 space-y-2.5">
          <h3 className="font-display text-sm font-semibold text-[#F5F0FF]">
            Nível de proximidade
          </h3>
          <div className="grid grid-cols-3 gap-2">
            {FORMALITY_OPTIONS.map((opt) => {
              const selected = personality.formality === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdatePersonality({ formality: opt.id })}
                  className={`rounded-xl border px-2 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                    selected
                      ? 'border-[#F5A8D5]/55 bg-[#8B5CF6]/28 text-[#F5F0FF]'
                      : 'border-[#C4A7FF]/14 bg-[#0D091D]/65 text-[#C4A7FF]/75 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-[#C4A7FF]/14 bg-[#120D24]/75 p-4 space-y-2.5">
          <h3 className="font-display text-sm font-semibold text-[#F5F0FF]">
            Extensão das falas
          </h3>
          <div className="grid grid-cols-3 gap-2">
            {CONCISENESS_OPTIONS.map((opt) => {
              const selected = personality.conciseness === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdatePersonality({ conciseness: opt.id })}
                  className={`rounded-xl border px-2 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                    selected
                      ? 'border-[#F5A8D5]/55 bg-[#8B5CF6]/28 text-[#F5F0FF]'
                      : 'border-[#C4A7FF]/14 bg-[#0D091D]/65 text-[#C4A7FF]/75 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Identificação e instruções livres */}
      <section className="space-y-3 rounded-2xl border border-[#C4A7FF]/14 bg-[#120D24]/75 p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="mina-user-name"
              className="block text-xs font-medium text-[#E5DAFF]"
            >
              Como a Mina deve chamar você
            </label>
            <input
              id="mina-user-name"
              type="text"
              maxLength={40}
              value={personality.userName}
              onChange={(e) =>
                onUpdatePersonality({ userName: e.target.value })
              }
              placeholder="Opcional (ex.: seu nome ou apelido)"
              className="mt-1.5 w-full rounded-xl border border-[#C4A7FF]/18 bg-[#0D091D]/85 px-3 py-2 text-sm text-[#F5F0FF] placeholder:text-[#C4A7FF]/40 focus:border-[#C4A7FF]/55 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="mina-relationship"
              className="block text-xs font-medium text-[#E5DAFF]"
            >
              Vínculo / papel da conversa
            </label>
            <input
              id="mina-relationship"
              type="text"
              maxLength={60}
              value={personality.relationship}
              onChange={(e) =>
                onUpdatePersonality({ relationship: e.target.value })
              }
              placeholder="Ex.: Companheira virtual pessoal"
              className="mt-1.5 w-full rounded-xl border border-[#C4A7FF]/18 bg-[#0D091D]/85 px-3 py-2 text-sm text-[#F5F0FF] placeholder:text-[#C4A7FF]/40 focus:border-[#C4A7FF]/55 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="mina-custom-instructions"
            className="block text-xs font-medium text-[#E5DAFF]"
          >
            Instruções adicionais de comportamento
          </label>
          <textarea
            id="mina-custom-instructions"
            rows={3}
            maxLength={360}
            value={personality.customInstructions}
            onChange={(e) =>
              onUpdatePersonality({ customInstructions: e.target.value })
            }
            placeholder="Ex.: Me lembre de fazer pausas quando eu falar que estou trabalhando há muito tempo."
            className="mt-1.5 w-full resize-none rounded-xl border border-[#C4A7FF]/18 bg-[#0D091D]/85 px-3 py-2 text-sm text-[#F5F0FF] placeholder:text-[#C4A7FF]/40 focus:border-[#C4A7FF]/55 focus:outline-none"
          />
        </div>
      </section>
    </div>
  );
}
