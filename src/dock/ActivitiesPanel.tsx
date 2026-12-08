import { Compass, Gamepad2, MessageSquare, Mic, Music2, Sparkles } from 'lucide-react';

interface ActivitiesPanelProps {
  onStartConversationPrompt: (prompt: string) => Promise<void>;
  onStartVoice: () => void;
}

const ACTIVE_INTERACTIONS = [
  {
    title: 'Conversa guiada do dia',
    description:
      'Pedir para a Mina organizar três prioridades ou ideias rápidas com você.',
    prompt: 'Mina, vamos organizar juntas três prioridades leves para hoje?',
  },
  {
    title: 'Check-in emocional',
    description:
      'Conversar sobre como foi seu dia e observar as reações dela em tempo real.',
    prompt: 'Oi Mina, quero te contar como está sendo meu dia até agora.',
  },
];

const UPCOMING_ACTIVITIES = [
  {
    icon: Gamepad2,
    title: 'Mini-jogos interativos',
    description:
      'Espaço reservado para jogos leves e desafios cooperativos com a Mina em versões futuras.',
  },
  {
    icon: Music2,
    title: 'Sessão musical compartilhada',
    description:
      'Espaço reservado para ambiente sonoro e reações musicais sincronizadas no quarto virtual.',
  },
  {
    icon: Sparkles,
    title: 'Roleplay Mode isolado',
    description:
      'Modo narrativo separado com memória e contexto próprios, sem misturar com o Daily Mode.',
  },
];

export function ActivitiesPanel({
  onStartConversationPrompt,
  onStartVoice,
}: ActivitiesPanelProps) {
  return (
    <div className="space-y-6 rounded-2xl border border-[#C4A7FF]/22 bg-[#130C28]/82 p-5 sm:p-6 backdrop-blur-xl shadow-[0_18px_48px_rgba(8,5,18,0.6)]">
      <div className="border-b border-[#C4A7FF]/12 pb-4">
        <h2 className="font-display text-2xl font-semibold text-[#F5F0FF]">
          Atividades e interações
        </h2>
        <p className="mt-1 text-sm text-[#C4A7FF]/75">
          Atalhos ativos para interagir agora e espaços reservados para as próximas expansões da Mina.
        </p>
      </div>

      {/* Ações reais disponíveis */}
      <section className="space-y-3">
        <h3 className="font-display text-base font-semibold text-[#E5DAFF]">
          Disponíveis agora
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
          {ACTIVE_INTERACTIONS.map((item) => (
            <button
              key={item.title}
              type="button"
              onClick={() => void onStartConversationPrompt(item.prompt)}
              className="flex flex-col justify-between rounded-2xl border border-[#C4A7FF]/18 bg-[#160E2E]/78 p-4 text-left transition-colors hover:border-[#F5A8D5]/45 hover:bg-[#8B5CF6]/22 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A8D5]"
            >
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-[#F5F0FF]">
                  <MessageSquare
                    className="h-4 w-4 shrink-0 text-[#F5A8D5]"
                    aria-hidden="true"
                  />
                  <span>{item.title}</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#C4A7FF]/80">
                  {item.description}
                </p>
              </div>
              <span className="mt-3 text-xs font-medium text-[#F5A8D5]">
                Iniciar no chat
              </span>
            </button>
          ))}

          <button
            type="button"
            onClick={onStartVoice}
            className="flex flex-col justify-between rounded-2xl border border-[#C4A7FF]/18 bg-[#160E2E]/78 p-4 text-left transition-colors hover:border-[#F5A8D5]/45 hover:bg-[#8B5CF6]/22 sm:col-span-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A8D5]"
          >
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[#F5F0FF]">
                <Mic
                  className="h-4 w-4 shrink-0 text-[#F5A8D5]"
                  aria-hidden="true"
                />
                <span>Conversa rápida por voz</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#C4A7FF]/80">
                Ativa o microfone imediatamente para falar com a Mina e ouvir a resposta em áudio.
              </p>
            </div>
            <span className="mt-3 text-xs font-medium text-[#F5A8D5]">
              Ativar ouvido da Mina
            </span>
          </button>
        </div>
      </section>

      {/* Espaço reservado honesto para funcionalidades futuras (não clicáveis) */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Compass className="h-4 w-4 text-[#C4A7FF]" aria-hidden="true" />
          <h3 className="font-display text-base font-semibold text-[#E5DAFF]">
            Funcionalidades futuras planejadas
          </h3>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {UPCOMING_ACTIVITIES.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-2xl border border-[#C4A7FF]/12 bg-[#100B20]/65 p-4 opacity-80"
              >
                <div className="flex items-center justify-between gap-2">
                  <Icon
                    className="h-4 w-4 shrink-0 text-[#C4A7FF]/80"
                    aria-hidden="true"
                  />
                  <span className="text-[11px] text-[#C4A7FF]/65">
                    Em planejamento
                  </span>
                </div>
                <div className="mt-2.5 text-sm font-semibold text-[#F5F0FF]">
                  {item.title}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#C4A7FF]/70">
                  {item.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
