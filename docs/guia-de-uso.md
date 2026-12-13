# Guia Completo de Uso e Funcionalidades

Este guia apresenta todas as funcionalidades interativas da **Mina** do ponto de vista de quem usa o aplicativo no dia a dia.

---

## 1. Identidade, Guarda-Roupa e Ambientes

Na barra de navegação/dock, abra **Aparência** para personalizar a Mina visualmente ou simplesmente peça por texto/voz no chat (ex.: *"coloca a roupa de trabalho e vai para o escritório"*).

### Guarda-roupa oficial e clássicos
| Visual | ID | Descrição e ocasião |
| --- | --- | --- |
| **01 · Trabalho** | `trabalho` | Blazer branco, blusa e calça social escuras, óculos finos e crachá "Mina". Pose concentrada automática ao pensar. |
| **02 · Dia a dia** | `dia-a-dia` | Moletom preto com faixa lilás e emblema de cerejeira, shorts confortáveis. Pose divertida com piscadela em reações alegres. |
| **03 · Noite** | `noite` | Vestido preto/roxo ombro a ombro com mangas translúcidas e choker de cerejeira. |
| **04 · Dormir** | `dormir` | Camisola lilás/rosa pastel. Abraça o gatinho de pelúcia em momentos carinhosos, tímidos ou sonolentos. |
| **Delicada** | `delicate` | Vestido branco e rosa com laços de cerejeira (alterna em pé e sentada). |
| **Vestido Longo** | `delicate-full` | Vestido floral longo de gala com postura clássica. |
| **Futurista** | `futuristic` | Conjunto gamer preto e roxo com botas plataforma. |
| **Matriz LED** | `led-matrix` | Visor retrô-futurista `64×48` com olhos LED que acompanham o ponteiro e reagem ao humor. |

Você também pode alternar:
- **Variações de pose (`poseMode`)**: Automática (`auto`), Padrão (`standard`) ou Momento (`moment`), além de enquadramento (`full` / `portrait`), escala e posição na tela.
- **6 Ambientes do Universo**: `quarto` (Quarto pessoal), `escritorio` (Escritório), `sala` (Sala de estar), `cozinha` (Cozinha e jantar), `varanda` (Varanda com cerejeiras) e `cidade` (Cidade digital), além dos cenários clássicos (`tokyo-night`, `sakura-night`, `cyber-violet`, `base`).
- **Iluminação por horário**: Automática conforme o relógio do dispositivo ou fixa (`morning`, `afternoon`, `night`, `late-night`).

---

## 2. Expressões, Micro-Estados de Escuta e Toque Local

### 12 Expressões Faciais
Controladas automaticamente pela conversa (`[[mood:...]]`), por toques na tela ou fixadas no painel **Expressões**:
`normal`, `happy`, `excited`, `smiling`, `curious`, `surprised`, `shy`, `thoughtful`, `sad`, `angry`, `affectionate`, `sleepy`.

### 6 Micro-Estados de Escuta Atenta
Quando você ativa o microfone ou a palavra de ativação, a Mina entra no modo **Ouvindo** e alterna suavemente entre micro-expressões naturais (inclinação curiosa, aceno compreensivo, aproximação empática, pausa reflexiva, olhar focado e escuta acolhedora) acompanhando o volume da sua voz.

### Sistema de Toques Espontâneos (Sem IA)
- **Tocar na cabeça (`head`)**: reações de cafuné e carinho (e brincadeiras diferentes após 2 ou 3 toques seguidos).
- **Tocar no cabelo (`hair`)**: comentários sobre a franja e a presilha de cerejeira.
- **Tocar no rosto (`face`)**: surpresa leve, timidez com rubor e até biquinho divertido se insistir 3 vezes.
- **Tocar nos ombros ou corpo (`shoulders`, `body`)**: atenção imediata ou comentários sobre a roupa atual.
- **Tocar no cenário vazio (`empty`)**: comentários sobre chamar atenção ou sobre o ambiente (ex.: varanda, cozinha, cidade).
- **Clicar em botões da interface (`ui`)**: gera apenas micro-reação visual sutil sem interromper nem narrar o que você clicou.

---

## 3. Voz, Microfone e Palavra de Ativação

- **Botão Conversar / Microfone**: clique para gravar e enviar sua fala (com envio automático opcional após terminar de falar).
- **Frase de ativação (Wake Word)**: com a opção ligada em **Configurações**, basta dizer **"Oi, Mina, você está aí?"** (ou variações como *"Olá Mina"*, *"E aí Mina"*, *"Acorda Mina"*) para ela despertar e começar a ouvir.
- **Motor de voz (TTS)**:
  - Para **economia total (0 requisições)** e uso offline após o primeiro download, selecione uma voz **Local Neural (`local:F1` a `local:F5`)**.
  - Para máxima naturalidade emocional em nuvem, utilize as vozes do **Google Gemini** (`Leda` como padrão) ou **NVIDIA Magpie**.

---

## 4. Profundidade de Resposta (Simples vs. Detalhado)

A Mina adapta o tamanho e o nível de detalhe das respostas de duas formas combinadas:

1. **Padrão configurável**: no painel **Personalidade**, ou pelo seletor rápido acima da barra de mensagem e no painel **Atividades**, escolha entre:
   - **Simples (`short`)**: 1 a 2 frases diretas, ideais para leitura rápida e voz.
   - **Natural (`natural`)**: resposta equilibrada para conversa cotidiana.
   - **Detalhado (`detailed`)**: explicação estruturada, contexto completo e exemplos.
2. **Controle dinâmico por mensagem**: independente da configuração salva, você pode pedir no próprio pedido:
   - *"Me dá o clima de Manaus"* → resposta enxuta com temperatura, condição e previsão resumida.
   - *"Poderia me dar a previsão detalhada?"* ou *"explica detalhado"* → ela expande automaticamente com mínima/máxima, chuva, umidade, vento e períodos do dia.
   - *"Versão simples"*, *"resume"* ou *"bem curto"* → ela simplifica qualquer assunto na hora.

---

## 5. Clima, Cotações e Busca Google em Tempo Real

Quando o provedor **Gemini** e a opção **Busca no Google** estão ativos, não é necessária nenhuma API meteorológica ou financeira externa:

- **Previsão do tempo**: *"Como está o tempo em Manaus?"*, *"Vai chover hoje em São Paulo?"*, *"Previsão detalhada de Curitiba"*.
- **Cotações e conversões**: *"Quanto está o dólar hoje?"*, *"Converte 150 dólares em reais"*, *"Cotação do euro e bitcoin"*.
- **Atalhos prontos**: no painel **Atividades**, use os botões rápidos de **Clima** e **Câmbio** escolhendo entre formato **Simples** ou **Detalhada**.
- Quando uma busca é executada, as fontes consultadas aparecem discretamente abaixo da resposta da Mina.

---

## 6. Monitor da Mina (Editor, Preview e Gerenciador de Projetos)

Abra o **Monitor da Mina** pelo ícone de código/monitor na interface ou peça à Mina para criar qualquer página HTML, CSS, JavaScript, SVG, React/TSX ou script.

### Recursos do Monitor
- **Área de trabalho em repouso**: quando nenhum código está ativo, exibe um papel de parede anime em tela cheia (seletor entre **Cerejeiras** e **Estrelado**) com relógio ao vivo e atalho para abrir o histórico recente de códigos.
- **Editor com cores reais (`codeSyntaxHighlighter.tsx`)**:
  - Destaca **tags** HTML/JSX, nomes de **classes** (`.classe` e `class="..."`), **IDs** (`#id` e `id="..."`), propriedades CSS, palavras-chave JS/TS, strings, números e comentários.
  - Exibe **quadradinhos coloridos inline** ao lado de valores Hex (`#C4A7FF`), `rgb(...)` e `rgba(...)` diretamente no código e em uma faixa de paleta resumida no rodapé.
- **Preview ao vivo**: renderiza projetos Web (`HTML`, `CSS`, `JavaScript`, `SVG`) em *iframe sandbox* com captura de `console.log`/`warn`/`error`.
- **Fechar sem fechar o monitor & Gerenciar arquivos**:
  - **Fechar código**: limpa a visualização atual e volta ao wallpaper sem fechar a janela do Monitor.
  - **Gerenciador de arquivos e projetos**: abra a barra lateral para navegar entre projetos anteriores da conversa, alternar entre arquivos (`index.html`, `style.css`, `script.js`, etc.), **excluir um arquivo específico** ou **excluir um projeto inteiro** (exclusões são salvas em `localStorage`).
  - **Baixar Projeto (`.zip`)**: exporta todos os arquivos ativos do projeto selecionado em um pacote `.zip` pronto para abrir em qualquer editor local.

---

## 7. Memória, Histórico e Controle de Consumo

- **Memória**: no painel **Memória**, adicione fatos manualmente ou diga *"Mina, lembre que..."* no chat. Você também pode perguntar *"O que conversamos ontem?"* ou *"Qual roupa você usou mais cedo?"* e ela consultará a linha do tempo real de conversas e atividades.
- **Histórico**: archive conversas atuais, retome sessões anteriores ou limpe registros em **Histórico**.
- **Consumo e Alertas**: acompanhe requisições, tokens de entrada/saída e provedores usados no painel **Consumo**, podendo configurar limites de alerta ou pedir por voz (*"Mina, me avisa quando eu usar 80% do limite"*).
- **Comandos por voz para ajustes**: peça naturalmente *"Mina, deixa a voz mais baixa"*, *"Muda para o modo detalhado"* ou *"Desativa a busca na web"* — ela aplica a alteração via `SettingsCommand` automaticamente.
