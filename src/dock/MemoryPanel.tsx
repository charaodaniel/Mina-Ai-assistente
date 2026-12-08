import { useState, type FormEvent } from 'react';
import { Brain, Plus, Shield, Trash2 } from 'lucide-react';
import type { MemoryFact } from '../types/mina';

interface MemoryPanelProps {
  memoryFacts: MemoryFact[];
  memoryEnabled: boolean;
  persistenceEnabled: boolean;
  onToggleMemory: (enabled: boolean) => void;
  onTogglePersistence: (enabled: boolean) => void;
  onAddFact: (text: string) => void;
  onRemoveFact: (id: string) => void;
  onClearAllFacts: () => void;
}

function formatFactDate(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(timestamp));
  } catch {
    return '';
  }
}

export function MemoryPanel({
  memoryFacts,
  memoryEnabled,
  persistenceEnabled,
  onToggleMemory,
  onTogglePersistence,
  onAddFact,
  onRemoveFact,
  onClearAllFacts,
}: MemoryPanelProps) {
  const [newFact, setNewFact] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = newFact.trim();
    if (!trimmed) return;
    onAddFact(trimmed);
    setNewFact('');
  };

  return (
    <div className="space-y-6 rounded-2xl border border-[#C4A7FF]/22 bg-[#130C28]/82 p-5 sm:p-6 backdrop-blur-xl shadow-[0_18px_48px_rgba(8,5,18,0.6)]">
      <div className="border-b border-[#C4A7FF]/12 pb-4">
        <div className="flex items-center gap-2.5">
          <Brain className="h-5 w-5 text-[#F5A8D5]" aria-hidden="true" />
          <h2 className="font-display text-2xl font-semibold text-[#F5F0FF]">
            Memória e privacidade
          </h2>
        </div>
        <p className="mt-1 text-sm text-[#C4A7FF]/75">
          Gerencie fatos autorizados que a Mina pode lembrar entre conversas e controle a persistência local neste navegador.
        </p>
      </div>

      {/* Controles de privacidade */}
      <section className="grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          role="switch"
          aria-checked={memoryEnabled}
          onClick={() => onToggleMemory(!memoryEnabled)}
          className={`rounded-2xl border p-4 text-left transition-colors ${
            memoryEnabled
              ? 'border-[#F5A8D5]/50 bg-[#8B5CF6]/22 text-[#F5F0FF]'
              : 'border-[#C4A7FF]/14 bg-[#120D24]/70 text-[#C4A7FF]/75'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-sm font-semibold">
              Memória contextual
            </span>
            <span className="text-xs font-medium text-[#F5A8D5]">
              {memoryEnabled ? 'Ativa' : 'Pausada'}
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[#C4A7FF]/75">
            Inclui as lembranças listadas abaixo no contexto das respostas da Mina.
          </p>
        </button>

        <button
          type="button"
          role="switch"
          aria-checked={persistenceEnabled}
          onClick={() => onTogglePersistence(!persistenceEnabled)}
          className={`rounded-2xl border p-4 text-left transition-colors ${
            persistenceEnabled
              ? 'border-[#F5A8D5]/50 bg-[#8B5CF6]/22 text-[#F5F0FF]'
              : 'border-[#C4A7FF]/14 bg-[#120D24]/70 text-[#C4A7FF]/75'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-sm font-semibold">
              Persistência local
            </span>
            <span className="text-xs font-medium text-[#F5A8D5]">
              {persistenceEnabled ? 'Ativa' : 'Somente sessão'}
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[#C4A7FF]/75">
            Salva conversas e captura lembranças explícitas (&ldquo;lembra que...&rdquo;) neste navegador.
          </p>
        </button>
      </section>

      {/* Adicionar lembrança manualmente */}
      <section className="space-y-3">
        <div>
          <h3 className="font-display text-base font-semibold text-[#E5DAFF]">
            Lembranças salvas ({memoryFacts.length})
          </h3>
          <p className="text-xs text-[#C4A7FF]/75">
            Adicione preferências, nomes ou detalhes importantes, ou diga &ldquo;lembra que...&rdquo; no chat.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-wrap gap-2 sm:flex-nowrap">
          <input
            type="text"
            value={newFact}
            onChange={(e) => setNewFact(e.target.value)}
            maxLength={180}
            placeholder="Ex.: Prefiro café sem açúcar pela manhã"
            aria-label="Nova lembrança para a Mina"
            className="min-w-0 flex-1 rounded-xl border border-[#C4A7FF]/20 bg-[#0F0A1F]/85 px-3.5 py-2.5 text-sm text-[#F5F0FF] placeholder:text-[#C4A7FF]/45 focus:border-[#C4A7FF]/55 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!newFact.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#8B5CF6] px-4 py-2.5 text-xs sm:text-sm font-medium text-[#F5F0FF] whitespace-nowrap shrink-0 transition-colors hover:bg-[#7C3AED] disabled:opacity-45"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Salvar lembrança</span>
          </button>
        </form>

        <div className="rounded-2xl border border-[#C4A7FF]/14 bg-[#120D24]/78 divide-y divide-[#C4A7FF]/10">
          {memoryFacts.length === 0 ? (
            <div className="p-6 text-center text-xs sm:text-sm text-[#C4A7FF]/70">
              Nenhuma lembrança salva ainda. O histórico recente da conversa atual (até 20 mensagens) continua ativo em sessão.
            </div>
          ) : (
            memoryFacts.map((fact) => (
              <div
                key={fact.id}
                className="flex items-start justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-[#F5F0FF]/95 break-words">
                    {fact.text}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#C4A7FF]/65">
                    <span>
                      {fact.source === 'auto' ? 'Capturada no chat' : 'Adicionada manualmente'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">
                      {formatFactDate(fact.createdAt)}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveFact(fact.id)}
                  aria-label={`Remover lembrança: ${fact.text}`}
                  className="shrink-0 rounded-lg border border-transparent p-1.5 text-[#C4A7FF]/65 transition-colors hover:border-rose-400/30 hover:bg-rose-950/35 hover:text-rose-200"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ))
          )}
        </div>

        {memoryFacts.length > 0 && (
          <div className="flex justify-end">
            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#C4A7FF]/18 bg-[#16102D]/80 px-3.5 py-2 text-xs font-medium text-[#C4A7FF] whitespace-nowrap hover:border-rose-400/35 hover:text-rose-200"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Apagar todas as lembranças</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="rounded-xl border border-[#C4A7FF]/20 px-3 py-1.5 text-xs text-[#C4A7FF] hover:text-white"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClearAllFacts();
                    setConfirmClear(false);
                  }}
                  className="rounded-xl bg-rose-500/85 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-rose-500"
                >
                  Confirmar exclusão
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      <div className="flex items-start gap-2.5 rounded-2xl border border-[#C4A7FF]/12 bg-[#140E29]/60 px-4 py-3.5 text-xs text-[#C4A7FF]/75">
        <Shield className="mt-0.5 h-4 w-4 shrink-0 text-[#C4A7FF]" aria-hidden="true" />
        <p className="leading-relaxed">
          Os dados ficam armazenados localmente neste navegador. Quando a memória contextual está ativada, apenas os fatos visíveis aqui são enviados como contexto para o servidor gerar respostas mais pessoais.
        </p>
      </div>
    </div>
  );
}
