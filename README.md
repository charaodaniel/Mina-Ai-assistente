# Mina — Assistente Virtual Anime

Aplicação web full-stack e Progressive Web App (PWA) de assistente virtual pessoal com personagem anime interativa em tempo real (**Identidade 2.0**), animações reativas por toque, voz neural local e em nuvem, memória cronológica multi-sessão, pesquisa em tempo real via Google Search no Gemini e **Monitor da Mina** (mini-IDE integrada com preview web e exportação em `.zip`).

---

## Sumário

- [Principais Recursos](#principais-recursos)
- [Stack Tecnológica](#stack-tecnológica)
- [Pré-requisitos](#pré-requisitos)
- [Instalação e Execução](#instalação-e-execução)
- [Variáveis de Ambiente](#variáveis-de-ambiente)
- [Scripts Disponíveis](#scripts-disponíveis)
- [Estrutura do Projeto](#estrutura-do-projeto)
- [Documentação Detalhada](#documentação-detalhada)

---

## Principais Recursos

- **Avatar Anime Vivo e Expressivo**:
  - Renderização com malha respiratória/movimento 2D em WebGL (`LiveMeshSprite`), suporte a seletor de motores (`2d`, `live2d`, `3d`) e modo retrô-futurista **Matriz LED 64×48** (`MinaLedMatrix`).
  - **12 expressões faciais** (`normal`, `happy`, `excited`, `smiling`, `curious`, `surprised`, `shy`, `thoughtful`, `sad`, `angry`, `affectionate`, `sleepy`), **7 posturas corporais de ociosidade** e **6 micro-estados de escuta ativa** (`listeningMicroEngine.ts`) que reagem ao áudio do microfone.
  - **Guarda-roupa completo**: 4 visuais oficiais (`Trabalho`, `Dia a dia`, `Noite`, `Dormir`), visuais clássicos (`Delicada`, `Vestido Longo`, `Futurista`), 3 variações de pose (`default`, `relaxed`, `stage`), acessórios (`x-clips`, `cherry-blossom`, `holo-ribbon`) e 6 ambientes do universo + temas noturnos com iluminação automática por horário.
- **Reações Locais por Toque (Zero Requisições à LLM)**:
  - Motor local (`touchInteractionEngine.ts`) com memória curta de interações, detecção de região (`head`, `hair`, `face`, `shoulders`, `body`, `empty`, `ui`), contagem de sequências (*streaks*) e cooldowns inteligentes — garantindo espontaneidade imediata sem consumir tokens e sem narrar cliques em botões de UI.
- **Conversa Inteligente, Failover e Busca no Google**:
  - Streaming SSE em `/api/chat` com failover automático entre provedores (**Gemini → NVIDIA NIM → Groq → OpenRouter → Free LLM**).
  - **Google Search Grounding** nativo no Gemini para previsão do tempo, cotações de moedas, conversões e fatos recentes, exibindo fontes clicáveis diretamente no diálogo.
  - Controle de profundidade das respostas (**Simples**, **Natural**, **Detalhado**) com detecção dinâmica por turno (*"versão simples"*, *"previsão detalhada"*, etc.).
- **Voz Neural Local, Nuvem e Wake Word**:
  - Síntese de voz (TTS) local em **Supertonic 2 ONNX** via Web Worker (`local:F1`–`F5`, zero requisições externas) e vozes em nuvem (Gemini, NVIDIA Magpie, Groq Orpheus, OpenAI-compatível) com *lip-sync* em tempo real (`LipSyncEngine`).
  - Transcrição (STT) via Web Speech API do navegador, Whisper local em Web Worker (`local-whisper`) ou nuvem (`/api/transcribe`), além de ativação por voz contínua (**"Oi, Mina, você está aí?"**).
- **Monitor da Mina (IDE Integrada)**:
  - Área de trabalho com papéis de parede anime (*Cerejeiras* e *Estrelado*) e relógio tabular ao vivo quando não há código aberto.
  - Editor com realce de sintaxe sincronizado (tags HTML/JSX, classes, IDs, propriedades CSS e pré-visualização/paleta de cores Hex e RGB/RGBA), preview HTML/CSS/JS em *sandbox* com captura de console, gerenciador de arquivos/projetos com exclusão persistente e download de projeto completo em `.zip`.
- **Memória Cronológica e Consumo Transparente**:
  - Fatos salvos manualmente ou extraídos da conversa, registro de atividades diárias e contexto cronológico (*Hoje*, *Ontem*, *Anteontem*, dias da semana) para continuidade entre sessões.
  - Painel de consumo de tokens/requisições com alertas configuráveis.

---

## Stack Tecnológica

| Camada | Tecnologias |
| --- | --- |
| **Frontend** | React 19, TypeScript (~7.0), Vite 8, Tailwind CSS v4, Motion, Lucide React |
| **PWA & Workers** | `vite-plugin-pwa` (Workbox), Web Workers para TTS/STT locais (`localTts.worker.ts`, `localStt.worker.ts`) |
| **Backend (BFF)** | Node.js, Express 4, `tsx`, `dotenv` |
| **IA & Grounding** | `@google/genai` (Gemini + Google Search Grounding) e clientes compatíveis com OpenAI (NVIDIA NIM, Groq, OpenRouter, Free LLM) |

---

## Pré-requisitos

- **Node.js** `20+` (recomendado LTS) e **npm**.
- Pelo menos uma chave de API configurada para conversa inteligente (recomendado: `GEMINI_API_KEY` para suporte completo a streaming, Google Search Grounding, visão da interface, transcrição e TTS). Caso nenhuma chave seja definida, o endpoint gratuito `free-llm` (`FREE_LLM_ENABLED="true"`) atua como contingência para texto.

---

## Instalação e Execução

1. **Instale as dependências**:
   ```bash
   npm install
   ```

2. **Configure as variáveis de ambiente**:
   Copie `.env.example` para `.env` na raiz do projeto e preencha suas chaves:
   ```bash
   cp .env.example .env
   ```

3. **Execute em modo de desenvolvimento** (servidor Express + Vite middleware integrados na porta `3000`):
   ```bash
   npm run dev
   ```
   Acesse `http://localhost:3000`.

4. **Build e execução em produção**:
   ```bash
   npm run build
   npm run start
   ```

---

## Variáveis de Ambiente

Todas as variáveis são lidas exclusivamente no servidor (`server.ts` / `server/providers/*`) e definidas em `.env.example`:

| Variável | Obrigatória | Padrão / Descrição |
| --- | --- | --- |
| `PORT` | Não | Porta HTTP do servidor Express (`3000` por padrão). |
| `GEMINI_API_KEY` | Recomendada | Chave da API Google Gemini (chat, Search Grounding, visão, STT e TTS). |
| `GEMINI_MODEL_ID` | Não | Modelo padrão Gemini (padrão interno: `gemini-3.1-flash-lite`). |
| `GEMINI_TRANSCRIBE_MODEL_ID` | Não | Modelo Gemini para `/api/transcribe` (`gemini-3.1-flash-lite`). |
| `GEMINI_TTS_MODEL_ID` | Não | Modelo Gemini para `/api/speak` (`gemini-3.8-flash-lite-tts`). |
| `NVIDIA_API_KEY` | Não | Chave NVIDIA NIM (`NVIDIA_BASE_URL`, `NVIDIA_MODEL_ID`, `NVIDIA_TTS_*`). |
| `GROQ_API_KEY` | Não | Chave Groq Cloud (`GROQ_MODEL_ID`, `GROQ_TTS_MODEL_ID`). |
| `OPENROUTER_API_KEY` | Não | Chave OpenRouter (`OPENROUTER_MODEL_ID`, `OPENROUTER_TTS_URL`). |
| `FREE_LLM_ENABLED` | Não | `"true"` habilita endpoint OpenAI-compatível gratuito (`FREE_LLM_BASE_URL`, `FREE_LLM_MODEL_ID`, `FREE_LLM_TTS_*`). |
| `APP_URL` | Não | URL pública onde o applet está hospedado. |
| `DISABLE_HMR` | Não | `"true"` desativa HMR/watchers do Vite (útil em ambientes containerizados). |

---

## Scripts Disponíveis

| Comando | Descrição |
| --- | --- |
| `npm run dev` | Inicia o servidor Express com middleware Vite na porta `3000`. |
| `npm run build` | Gera o bundle de produção em `dist/` (incluindo PWA e cópia de `src/assets`). |
| `npm run start` | Inicia o servidor Express (`server.ts`) servindo os arquivos estáticos de `dist/`. |
| `npm run preview` | Pré-visualiza o build Vite localmente. |
| `npm run lint` | Executa checagem estrita de tipos TypeScript (`tsc --noEmit`). |
| `npm run clean` | Remove a pasta `dist/`. |

---

## Estrutura do Projeto

```text
.
├── .env.example                 # Modelo de variáveis de ambiente
├── index.html                   # Entrada HTML da SPA
├── metadata.json                # Metadados e permissões do aplicativo
├── package.json                 # Dependências e scripts npm
├── server.ts                    # Servidor HTTP Express + rotas /api/* + Vite/static
├── vite.config.ts               # Build Vite, Tailwind v4, PWA Workbox e assets
├── public/                      # Ícones PWA e folha de referência visual
├── server/                      # Camada backend de IA
│   ├── config/models.ts         # Catálogo de modelos e mapeamento de vozes
│   ├── prompts/minaPersona.ts   # Identidade 2.0, profundidade de resposta e regras
│   └── providers/               # ProviderManager, GeminiProvider, OpenAICompatible, tagParser
├── src/
│   ├── App.tsx                  # Orquestração principal da interface e estado
│   ├── character/               # Controladores, renderizadores 2D/Live2D/3D, WebGL e micro-estados
│   ├── characters/              # Perfis oficiais, guarda-roupa e ambientes (characterRegistry)
│   ├── components/              # CodeMonitorPanel, FloatingDialogueOverlay, HUD, Settings, etc.
│   ├── core/                    # Motores (toque, memória, voz, capacidades, código, uso)
│   ├── dialogue/                # Renderização de balões de fala e indicador de digitação
│   ├── dock/                    # Painéis laterais (Atividades, Expressões, Memória, Personalidade)
│   ├── lip-sync/                # Sincronização labial orientada a áudio
│   ├── storage/                 # Persistência em localStorage (configurações e personagem)
│   ├── types/mina.ts            # Tipagem TypeScript compartilhada entre cliente e servidor
│   ├── wardrobe/                # Normalização e seleção do guarda-roupa
│   └── workers/                 # Web Workers para TTS/STT locais offline
└── docs/                        # Documentação técnica e guia completo de uso
```

---

## Documentação Detalhada

- [**Arquitetura do Sistema**](./docs/arquitetura.md) — Fluxo cliente/servidor, protocolo de tags silenciosas, motores de personagem e toque local, sistema de voz offline, memória cronológica e armazenamento local.
- [**API, Provedores e Pesquisa Google**](./docs/api-e-provedores.md) — Documentação de todos os endpoints `/api/*`, streaming SSE, failover multi-provedor, Google Search Grounding e catálogo completo de modelos e vozes.
- [**Guia Completo de Uso e Funcionalidades**](./docs/guia-de-uso.md) — Visuais, ambientes, expressões, micro-estados de escuta, comandos de voz, modos de resposta (*Simples / Natural / Detalhado*), clima/cotações e Monitor da Mina.
