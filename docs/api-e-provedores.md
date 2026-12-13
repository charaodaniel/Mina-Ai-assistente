# API, Provedores de IA e Pesquisa Google

Este documento detalha os endpoints HTTP expostos por `server.ts`, a cadeia de failover entre provedores (`ProviderManager`), o funcionamento do **Google Search Grounding** e o catálogo de modelos e vozes.

---

## 1. Endpoints REST e SSE

Todas as rotas estão sob o prefixo `/api/` no servidor Express (porta padrão `3000`).

### `GET /api/health`
Retorna o estado atual de configuração e disponibilidade de todos os provedores de IA.

**Resposta (`200 OK`):**
```json
{
  "ok": true,
  "provider": "gemini",
  "configured": true,
  "defaultModel": "gemini-3.1-flash-lite",
  "availableModels": [
    { "id": "gemini-3.1-flash-lite", "label": "Gemini 3.1 Flash Lite", "description": "..." },
    { "id": "gemini-4-hydrogen", "label": "Gemini 4 Hydrogen", "description": "..." }
  ],
  "providers": [
    {
      "id": "gemini",
      "label": "Google Gemini",
      "configured": true,
      "supportsTts": true,
      "status": "ready",
      "defaultModel": "gemini-3.1-flash-lite",
      "models": [...]
    }
  ]
}
```
Possíveis valores de `status`: `"ready"`, `"unconfigured"` ou `"cooldown"` (acompanhado de `cooldownRemainingMs`).

---

### `POST /api/health/reset`
Limpa manualmente todos os timers de *cooldown* de chat e TTS no `ProviderManager` e retorna o novo `ProviderHealthStatus`.

---

### `POST /api/chat`
Processa uma mensagem do usuário com histórico, personalidade, memória, contexto de tela e busca web opcional.

**Campos do corpo JSON (`ChatRequestPayload`):**
- `message` (`string`, obrigatório, máx. `8.000` caracteres)
- `history` (`Array<{ role: 'user' | 'assistant'; content: string }>`, últimas 24 mensagens)
- `mode` (`'daily' | 'roleplay'`, padrão `'daily'`)
- `providerId` (`'gemini' | 'nvidia' | 'groq' | 'openrouter' | 'free-llm'`, padrão `'gemini'`)
- `autoFallback` (`boolean`, padrão `true`)
- `modelId` (`string`, opcional)
- `stream` (`boolean`, padrão `true` — usa `text/event-stream`)
- `webSearchEnabled` (`boolean`, padrão `true`)
- `localDateTime` (`string`, opcional, até 120 chars)
- `personality` (`PersonalityConfig`, opcional)
- `memoryFacts` (`string[]`, máx. 20 itens)
- `conversationRecallContext` (`string`, opcional, até 6.000 chars)
- `capabilitiesContext` (`string`, opcional, até 7.500 chars)
- `screenContext` (`ScreenPerceptionContext`, opcional)
- `visualSnapshot` (`{ mimeType: 'image/jpeg' | 'image/png'; data: string }`, opcional, máx. 450.000 chars base64)
- `usageSummary` (`string`, opcional, até 650 chars)

**Quando `stream: false` (`200 OK` JSON):**
Retorna `{ text, model, expression, appearancePatch, alertCommand, settingsCommand, groundingSources, searchQueries, provider, providerLabel, fallbackFrom, fallbackNotice, usage }`.

**Quando `stream: true` (`text/event-stream` SSE):**
Cada linha segue o formato `data: <ChatStreamChunk JSON>\n\n`:
- `type: "provider"` — `{ provider, providerLabel, fallbackFrom?, fallbackNotice? }`
- `type: "delta"` — `{ text }` (trecho incremental já filtrado de tags `[[...]]`)
- `type: "sentiment"` — `{ expression }`
- `type: "appearance"` — `{ appearancePatch }`
- `type: "alert"` — `{ alertCommand }`
- `type: "settings"` — `{ settingsCommand }`
- `type: "grounding"` — `{ groundingSources, searchQueries }`
- `type: "done"` — payload final consolidado incluindo `model`, `usage` e metadados
- `type: "error"` — `{ error, code }`

**Erros comuns:**
- `400 EMPTY_MESSAGE` / `400 MESSAGE_TOO_LONG`
- `503 MISSING_API_KEY` / `ALL_PROVIDERS_UNAVAILABLE`

---

### `POST /api/transcribe`
Transcreve áudio capturado para texto via nuvem (com failover entre `groq` e `gemini`).

**Corpo JSON:**
- `audioBase64` (`string`, obrigatório)
- `mimeType` (`string`, deve iniciar com `audio/`, padrão `'audio/webm'`)
- `providerId` (`AIProviderId`, opcional)
- `autoFallback` (`boolean`, padrão `true`)

**Resposta (`200 OK`):** `{ text, model, provider, providerLabel, usage }`  
**Erros:** `400 EMPTY_AUDIO`, `400 INVALID_AUDIO_MIME`, `503 STT_UNAVAILABLE` / `STT_ERROR`.

---

### `POST /api/speak`
Sintetiza fala em áudio na nuvem com entonação adaptada à expressão emocional da Mina.

**Corpo JSON:**
- `text` (`string`, obrigatório)
- `expression` (`ExpressionId`, opcional)
- `voiceName` (`VoiceName`, opcional)
- `providerId` (`AIProviderId`, opcional)
- `autoFallback` (`boolean`, padrão `true`)

**Resposta (`200 OK`):** `{ audioBase64, mimeType, model, provider, providerLabel, fallbackFrom?, fallbackNotice?, usage }`  
**Erros:** `400 EMPTY_TTS_TEXT`, `503 TTS_UNAVAILABLE` / `TTS_ERROR`.

---

## 2. Failover Multi-Provedor e Cooldowns

A classe `ProviderManager` (`server/providers/ProviderManager.ts`) gerencia 5 provedores na seguinte ordem padrão de contingência:

`gemini` → `nvidia` → `groq` → `openrouter` → `free-llm`

- Quando o provedor selecionado falha antes de emitir qualquer chunk de resposta (e `autoFallback` está ativo), ele entra em **cooldown temporário**:
  - `60s` (`DEFAULT_COOLDOWN_MS`) para erros transitórios ou limite de taxa.
  - `180s` (`AUTH_COOLDOWN_MS`) para chave ausente ou inválida (`MISSING_API_KEY` / `API_KEY_INVALID`).
- O próximo provedor configurado e fora de cooldown assume automaticamente, enviando `fallbackNotice` no stream para transparência.
- Para TTS, o `ProviderManager` mapeia automaticamente vozes equivalentes quando há troca de provedor (`resolveVoiceIdForProvider`).

---

## 3. Busca no Google via Gemini (Clima, Cotações e Tempo Real)

Quando `activeProvider === 'gemini'` e `webSearchEnabled !== false`, `GeminiProvider` utiliza a função `shouldQueryGoogleSearch(message, history)` para decidir de forma cirúrgica quando ativar a ferramenta nativa `{ googleSearch: {} }`:

1. **Gatilhos ativados automaticamente**:
   - **Clima e previsão do tempo**: perguntas sobre temperatura, chuva, previsão simples ou detalhada, umidade, índice UV etc. (com filtro negativo para expressões idiomáticas como *"faz tempo"*, *"quanto tempo"*, *"tempo livre"*).
   - **Cotações e conversão de moedas**: dólar (`USD`), euro (`EUR`), real (`BRL`), libra (`GBP`), iene (`JPY`), bitcoin (`BTC`), câmbio e conversões numéricas.
   - **Atualidades**: buscas explícitas (*"busca no google"*), notícias recentes, placares, Ibovespa, taxa Selic, horários/fusos e preços atuais.
   - **Continuidade em follow-ups curtos**: perguntas de acompanhamento como *"e amanhã?"*, *"qual a mínima?"*, *"versão detalhada"* ou *"converte 50"* logo após um turno sobre clima/moeda.
2. **Resiliência interna contra erro `429` (`RESOURCE_EXHAUSTED`)**:
   - Se uma chamada com `{ googleSearch: {} }` sofrer limitação temporária da ferramenta de busca (`429`), o `GeminiProvider` executa automaticamente um fallback interno sem a tool (ou informa limites de dados em tempo real) **sem colocar o provedor Gemini em cooldown global**.
3. **Fontes verificáveis**:
   - Até 5 URLs e 4 consultas retornadas em `groundingMetadata` são enviadas via evento SSE `grounding` e exibidas como links discretos abaixo do balão da Mina.

---

## 4. Catálogo de Modelos e Vozes

### Modelos de Texto por Provedor (`server/config/models.ts`)

| Provedor | Modelos disponíveis | Modelo padrão |
| --- | --- | --- |
| **Google Gemini** | `gemini-3.1-flash-lite`, `gemini-4-hydrogen` | `gemini-3.1-flash-lite` |
| **NVIDIA NIM** | `meta/llama-3.3-70b-instruct`, `nvidia/llama-3.1-nemotron-70b-instruct`, `qwen/qwen2.5-72b-instruct` | `meta/llama-3.3-70b-instruct` |
| **Groq** | `llama-3.3-70b-versatile`, `llama-3.1-8b-instant` | `llama-3.3-70b-versatile` |
| **OpenRouter** | `meta-llama/llama-3.3-70b-instruct:free`, `google/gemma-3-27b-it:free` | `meta-llama/llama-3.3-70b-instruct:free` |
| **Free LLM** | `openai`, `mistral` | `openai` |

### Catálogo de Vozes (`src/core/voiceCatalog.ts`)

- **Local Neural (Supertonic ONNX — 0 req)**: `local:F1` (Jovem), `local:F2` (Doce), `local:F3` (Clara), `local:F4` (Expressiva), `local:F5` (Acolhedora).
- **Google Gemini (`gemini-3.8-flash-lite-tts`)**: `Leda` *(padrão)*, `Laomedeia`, `Aoede`, `Despina`, `Achernar`, `Autonoe`, `Vindemiatrix`, `Sulafat`, `Zephyr`, `Kore`, `Puck`.
- **NVIDIA Magpie-TTS**: `nvidia:aria`, `nvidia:sofia`, `nvidia:louise`.
- **Groq Orpheus (EN)**: `groq:hannah`, `groq:diana`, `groq:autumn`, `groq:troy`.
- **Endpoint Externo (`FREE_LLM_TTS_URL`)**: `free-llm:nova`, `free-llm:shimmer`, `free-llm:alloy`.
