# Arquitetura do Sistema

Este documento descreve a arquitetura técnica da **Mina — Assistente Virtual Anime**, detalhando a comunicação entre frontend e backend, os motores locais de reação e animação, o pipeline de voz e o modelo de persistência.

---

## 1. Visão Geral (SPA + Express BFF)

O aplicativo opera em arquitetura híbrida **Backend-for-Frontend (BFF)** sobre a porta `3000`:

1. **Cliente React/Vite (`src/`)**:
   - Gerencia todo o estado interativo, renderização do avatar, memória local, histórico de sessões, reações imediatas de toque e o Monitor da Mina.
   - Comunica-se com o servidor exclusivamente via rotas `/api/*`, garantindo que nenhuma chave de API seja exposta no navegador.
2. **Servidor Express (`server.ts`)**:
   - Em desenvolvimento (`NODE_ENV !== 'production'`), monta `vite.middlewares` diretamente no mesmo servidor HTTP.
   - Em produção, serve o build estático gerado em `dist/` com fallback SPA para `index.html`.
   - Expõe endpoints de saúde, chat (JSON e SSE streaming), síntese de voz (TTS) e transcrição (STT).

---

## 2. Protocolo de Tags Silenciosas & Streaming SSE

Durante a geração de texto em `POST /api/chat` (`stream: true`), o modelo pode emitir diretivas estruturadas embutidas no texto. O módulo `server/providers/tagParser.ts` implementa `StreamingTagFilter` (para chunks incrementais) e `extractAndStripTags` (para respostas completas), removendo as tags antes que cheguem ao balão de fala e disparando eventos SSE específicos:

| Tag emitida pelo modelo | Evento SSE emitido | Efeito no cliente |
| --- | --- | --- |
| `[[mood:<expressão>]]` | `sentiment` | Atualiza a expressão facial/corporal da Mina (`12` expressões suportadas). |
| `[[look:outfit=...;skin=...;variation=...;framing=...]]` | `appearance` | Altera roupa, cenário, variação de pose ou enquadramento em tempo real. |
| `[[alert:notify=...;title=...;message=...;...]]` | `alert` | Dispara notificações internas ou configura limites de alerta de uso (`UsageBudgetConfig`). |
| `[[settings:chave=valor;...]]` | `settings` | Aplica alterações nas configurações (voz, volume, busca web, memória, profundidade de resposta, abrir seção etc.). |

Além disso, o stream emite `provider` (provedor escolhido e aviso de failover, se houver), `delta` (texto limpo), `grounding` (fontes e consultas do Google Search) e `done` (resumo final e contagem de tokens).

---

## 3. Motor de Personagem e Micro-Expressões

A representação visual da Mina é coordenada pelos módulos em `src/character/` e `src/components/`:

- **`CharacterViewport.tsx` e `CharacterController.ts`**: Controlam enquadramento (`full` / `portrait`), escala (`compact` / `normal` / `large`), posição (`left` / `center` / `right`), transições suaves e troca de poses contextuais (`momentPose`).
- **`LiveMeshSprite.tsx`**: Renderizador WebGL 2D que aplica deformação suave de respiração, balanço natural e acompanhamento sutil do ponteiro sobre os sprites de alta definição com recorte de fundo.
- **`idleBodyEngine.ts`**: Alterna entre 7 estados corporais em ociosidade (`relaxed-stance`, `look-around`, `weight-shift-step`, `deep-stretch`, `curious-lean`, `playful-tap`, `calm-rest`).
- **`listeningMicroEngine.ts`**: Quando a Mina entra no estado `listening` (microfone ativo ou wake word), alterna dinamicamente entre **6 micro-estados de escuta atenta** ponderados pelo nível de áudio (`audioLevel`), expressão atual e temperamento configurado:
  - `attentive-focus` (*Olhar focado*)
  - `curious-head-tilt` (*Inclinação curiosa*)
  - `soft-nod` (*Aceno compreensivo*)
  - `empathetic-lean` (*Aproximação empática*)
  - `thoughtful-pause` (*Assimilando em pausa*)
  - `warm-reassure` (*Escuta acolhedora*)
- **`MinaLedMatrix.tsx`**: Quando `outfitId === 'led-matrix'`, renderiza um visor retrô-futurista de matriz de LEDs `64×48` com pupilas interativas e animações sincronizadas ao estado emocional.
- **`LipSyncEngine.ts`**: Analisa o envelope de amplitude do áudio reproduzido (local ou nuvem) para animar a abertura vocal sincronizada.

---

## 4. Separação entre Toques Locais e Conversas com IA

Um princípio central da arquitetura é **nunca enviar requisições à LLM apenas para reagir a toques na tela**:

```text
Toque / Clique do Usuário
   │
   ├─► Área de Controle da UI (botões/abas/menus)
   │      └─► classifyInteractiveUiContext() -> Reação visual sutil (visualOnly: true)
   │          (sem narrar ou comentar cada botão clicado)
   │
   └─► Avatar ou Cenário ('head' | 'hair' | 'face' | 'shoulders' | 'body' | 'other' | 'empty')
          └─► touchInteractionEngine.triggerReaction() [100% local]
                 ├─ Verifica memória curta (recentIds, recentLines, rapidStreak)
                 ├─ Verifica cooldown de fala e estado ocupado (thinking / speaking)
                 ├─ Considera roupa atual, cenário, temperamento e estado (ex.: sleepy)
                 └─ Dispara reação sincronizada: expressão + animação + fala opcional
```

Dessa forma, o **Gemini e demais provedores** ficam reservados para perguntas reais, geração de código, raciocínio e consultas via busca web.

---

## 5. Sistema de Voz (TTS / STT) e Wake Word

- **Síntese de Voz (TTS — `src/core/voiceOutput.ts` & `localVoiceEngine.ts`)**:
  - **Local Neural (`local:F1` a `local:F5`)**: Executa em `src/workers/localTts.worker.ts` com modelo **Supertonic 2 ONNX**, ajustando automaticamente o ritmo conforme a expressão emocional da Mina (`resolveLocalVoiceParams`) com **0 requisições de API**.
  - **Nuvem (`/api/speak`)**: Suporta vozes Gemini, NVIDIA Magpie, Groq Orpheus e endpoints OpenAI-compatíveis, com fallback local automático caso configurado (`localVoiceFallbackEnabled`).
- **Reconhecimento de Fala (STT — `src/core/voiceInput.ts`)**:
  - Suporta 3 modos em `AppSettings.sttMode`: `browser` (Web Speech API nativa), `local-whisper` (Whisper rodando offline via `src/workers/localStt.worker.ts` com normalização 16 kHz mono em `decodeAudioBlobTo16kMono`) e `cloud` (`POST /api/transcribe`).
- **Wake Word (`src/core/useWakeWord.ts`)**:
  - Escuta contínua em `pt-BR` reconhecendo padrões naturais como *"Oi, Mina"*, *"Olá Mina"*, *"E aí Mina"*, *"Mina, você tá aí?"* e *"Acorda Mina"*, respeitando cooldowns e pausando automaticamente durante gravação ou fala da assistente.

---

## 6. Memória, Recall Cronológico e Percepção de Tela

- **`SessionMemoryEngine` (`src/core/memoryEngine.ts`)**:
  - Mantém janela recente de turnos (`getContextWindow`) e até `30` fatos persistentes (`MemoryFact`, adicionados manualmente ou detectados automaticamente por `extractExplicitMemoryCandidate`, ex.: *"lembre que..."*, *"meu nome é..."*).
  - **`buildConversationRecallContext`**: Indexa mensagens ativas, sessões arquivadas (`SavedConversationSession`), fatos e eventos de atividade por dia calendário (*Hoje*, *Ontem*, *Anteontem*, dias da semana), gerando contexto factual com fronteiras de data explícitas e busca por palavras-chave em perguntas sobre o passado.
- **`activityMemory.ts`**: Registra até `140` eventos de atividade dos últimos `14` dias (trocas de roupa, ambiente, interações por toque, gerações no Monitor, ajustes) com deduplicação por janela de tempo.
- **`screenPerception.ts`**: Informa à IA o contexto atual da tela (`ScreenPerceptionContext`: aba aberta, visual, cenário, expressão e horário local) e suporta snapshot visual opcional (`selfVisionEnabled`).

---

## 7. Persistência Local (`localStorage`) e PWA

Todos os dados de usuário permanecem no navegador (sem banco de dados externo obrigatório):

| Chave `localStorage` | Conteúdo armazenado |
| --- | --- |
| `mina_conv_daily_v1` / `mina_conv_roleplay_v1` | Histórico ativo de mensagens da conversa |
| `mina.history.sessions_v1` | Até 20 sessões arquivadas (`SavedConversationSession`) |
| `mina.memory.facts_v1` | Fatos de memória longa (`MemoryFact[]`) |
| `mina.activity.events_v1` | Linha do tempo de atividades recentes (`MinaActivityEvent[]`) |
| `mina_code_workspace_state_v1` | Projetos/arquivos ocultados ou excluídos no Monitor da Mina |
| `mina_monitor_wallpaper_v1` | Papel de parede escolhido no Monitor da Mina |
| `mina.usage.v1` / `mina.usage.budget.v1` / `mina.usage.alert_state.v1` | Registro de consumo de tokens/requisições e alertas |
| `mina.notifications.v1` | Central de notificações da Mina |
| `mina.personality.v1` / `mina.interface.*` / `mina.settings.*` / `mina_settings_v1` | Preferências de personalidade, voz, busca e interface |
| `mina.character.*` / `mina_appearance_v1` | Guarda-roupa, cenário, renderizador, escala, posição e pose |

### Comportamento PWA (`vite.config.ts`)
- Configurado com `vite-plugin-pwa` (`registerType: 'autoUpdate'`) e manifest em português (`pt-BR`).
- Rotas `/api/*` usam estratégia `NetworkOnly` (nunca cacheadas offline).
- Assets visuais em `/src/assets/images/` utilizam `StaleWhileRevalidate`, enquanto fontes externas utilizam `CacheFirst`.
- O plugin customizado `copy-unbundled-src-assets` copia `src/assets` para `dist/src/assets` no build de produção para preservar URLs diretas de imagens e wallpapers.
