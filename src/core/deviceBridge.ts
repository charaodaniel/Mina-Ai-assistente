import type {
  DeviceActionRecord,
  DeviceAppId,
  DeviceCommand,
  PhoneBridgeConfig,
  PhoneBridgeMode,
} from '../types/mina';

const BRIDGE_STORAGE_KEY = 'mina.device.bridge.v1';

export const DEFAULT_PHONE_BRIDGE_CONFIG: PhoneBridgeConfig = {
  mode: 'none',
  webhookUrl: '',
  webhookMethod: 'GET',
  shortcutName: 'Mina Controle',
  morpheusUriOrPackage: '',
  autoLaunchLinks: true,
};

const DANGEROUS_SCHEME_RE = /^(javascript|data|vbscript|file|about|blob):/i;
const ANDROID_PACKAGE_RE = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/;
const CUSTOM_URI_SCHEME_RE = /^[a-z][a-z0-9+.-]{1,24}:/i;

export function isSafeWebhookUrl(rawUrl: string): boolean {
  const cleaned = rawUrl.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (!cleaned) return false;
  try {
    const parsed = new URL(cleaned);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isSafeExternalUrl(rawUrl: string): boolean {
  const cleaned = rawUrl.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (!cleaned || DANGEROUS_SCHEME_RE.test(cleaned)) {
    return false;
  }
  if (
    cleaned.startsWith('https://') ||
    cleaned.startsWith('http://') ||
    cleaned.startsWith('spotify:') ||
    cleaned.startsWith('shortcuts://') ||
    cleaned.startsWith('intent:')
  ) {
    return true;
  }
  return CUSTOM_URI_SCHEME_RE.test(cleaned);
}

export function loadPhoneBridgeConfig(): PhoneBridgeConfig {
  try {
    const raw = window.localStorage.getItem(BRIDGE_STORAGE_KEY);
    if (!raw) return DEFAULT_PHONE_BRIDGE_CONFIG;
    const parsed = JSON.parse(raw) as Partial<PhoneBridgeConfig>;
    const validModes = new Set<PhoneBridgeMode>([
      'none',
      'macrodroid',
      'tasker',
      'ios-shortcuts',
      'custom-webhook',
    ]);
    return {
      mode: validModes.has(parsed.mode as PhoneBridgeMode)
        ? (parsed.mode as PhoneBridgeMode)
        : 'none',
      webhookUrl:
        typeof parsed.webhookUrl === 'string' ? parsed.webhookUrl.slice(0, 500) : '',
      webhookMethod: parsed.webhookMethod === 'POST' ? 'POST' : 'GET',
      shortcutName:
        typeof parsed.shortcutName === 'string' && parsed.shortcutName.trim()
          ? parsed.shortcutName.slice(0, 80)
          : 'Mina Controle',
      morpheusUriOrPackage:
        typeof parsed.morpheusUriOrPackage === 'string'
          ? parsed.morpheusUriOrPackage.slice(0, 240)
          : '',
      autoLaunchLinks: parsed.autoLaunchLinks !== false,
    };
  } catch {
    return DEFAULT_PHONE_BRIDGE_CONFIG;
  }
}

export function savePhoneBridgeConfig(config: PhoneBridgeConfig): void {
  try {
    window.localStorage.setItem(BRIDGE_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignora falhas de cota do navegador
  }
}

export function isPhoneBridgeConfigured(config: PhoneBridgeConfig): boolean {
  if (config.mode === 'ios-shortcuts') {
    return config.shortcutName.trim().length > 0;
  }
  if (
    config.mode === 'macrodroid' ||
    config.mode === 'tasker' ||
    config.mode === 'custom-webhook'
  ) {
    return isSafeWebhookUrl(config.webhookUrl);
  }
  return false;
}

export function getBridgeModeLabel(mode: PhoneBridgeMode): string {
  switch (mode) {
    case 'macrodroid':
      return 'MacroDroid (Android)';
    case 'tasker':
      return 'Tasker / HTTP (Android)';
    case 'ios-shortcuts':
      return 'Atalhos (iOS)';
    case 'custom-webhook':
      return 'Webhook personalizado';
    default:
      return 'Apenas links diretos';
  }
}

export function launchSafeExternalUrl(rawUrl: string): boolean {
  if (!isSafeExternalUrl(rawUrl)) return false;
  try {
    const anchor = document.createElement('a');
    anchor.href = rawUrl;
    const isHttp =
      rawUrl.startsWith('https://') || rawUrl.startsWith('http://');
    if (isHttp) {
      anchor.target = '_blank';
    }
    anchor.rel = 'noopener noreferrer';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    window.setTimeout(() => {
      anchor.remove();
    }, 100);
    return true;
  } catch {
    return false;
  }
}

function getAppDisplayLabel(cmd: DeviceCommand): string {
  if (cmd.appLabel?.trim()) return cmd.appLabel.trim();
  switch (cmd.app) {
    case 'spotify':
      return 'Spotify';
    case 'ytmusic':
      return 'YouTube Music';
    case 'youtube':
      return 'YouTube';
    case 'morpheus':
      return 'Morpheus YT';
    default:
      return 'Aplicativo';
  }
}

function buildWebhookUrlWithParams(
  baseUrl: string,
  params: Record<string, string>
): string | null {
  if (!isSafeWebhookUrl(baseUrl)) return null;
  let resolved = baseUrl.trim();
  const hasPlaceholders = /\{(action|app|q|query|op|volume)\}/i.test(resolved);

  if (hasPlaceholders) {
    resolved = resolved
      .replace(/\{action\}/gi, encodeURIComponent(params.action ?? ''))
      .replace(/\{app\}/gi, encodeURIComponent(params.app ?? ''))
      .replace(/\{q\}|\{query\}/gi, encodeURIComponent(params.q ?? ''))
      .replace(/\{op\}/gi, encodeURIComponent(params.op ?? ''))
      .replace(/\{volume\}/gi, encodeURIComponent(params.volume ?? ''));
    return isSafeWebhookUrl(resolved) ? resolved : null;
  }

  try {
    const url = new URL(resolved);
    for (const [key, val] of Object.entries(params)) {
      if (val !== '') {
        url.searchParams.set(key, val);
      }
    }
    return url.toString();
  } catch {
    return null;
  }
}

async function dispatchWebhookBridge(
  config: PhoneBridgeConfig,
  params: Record<string, string>
): Promise<boolean> {
  if (!isSafeWebhookUrl(config.webhookUrl)) return false;

  if (config.webhookMethod === 'POST') {
    const target = buildWebhookUrlWithParams(config.webhookUrl, params);
    if (!target) return false;
    try {
      await fetch(target, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify(params),
      });
      return true;
    } catch {
      return false;
    }
  }

  const target = buildWebhookUrlWithParams(config.webhookUrl, params);
  if (!target) return false;
  try {
    await fetch(target, {
      method: 'GET',
      mode: 'no-cors',
    });
    return true;
  } catch {
    return false;
  }
}

function buildIosShortcutUrl(
  shortcutName: string,
  payloadText: string
): string | null {
  const cleanName = shortcutName.trim();
  if (!cleanName) return null;
  const candidate = `shortcuts://run-shortcut?name=${encodeURIComponent(
    cleanName
  )}&input=text&text=${encodeURIComponent(payloadText)}`;
  return isSafeExternalUrl(candidate) ? candidate : null;
}

function buildMorpheusCustomUrl(
  morpheusUriOrPackage: string,
  query?: string
): string | null {
  const raw = morpheusUriOrPackage.trim();
  if (!raw) return null;

  if (ANDROID_PACKAGE_RE.test(raw)) {
    const q = query?.trim();
    if (q) {
      const fallback = `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
      const candidate = `intent://results?search_query=${encodeURIComponent(
        q
      )}#Intent;package=${raw};scheme=https;S.browser_fallback_url=${encodeURIComponent(
        fallback
      )};end`;
      return isSafeExternalUrl(candidate) ? candidate : null;
    }
    const launchCandidate = `intent:#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=${raw};end`;
    return isSafeExternalUrl(launchCandidate) ? launchCandidate : null;
  }

  const qEncoded = encodeURIComponent(query?.trim() ?? '');
  const resolved = raw.includes('{q}') || raw.includes('{query}')
    ? raw.replace(/\{q\}|\{query\}/gi, qEncoded)
    : query?.trim()
      ? `${raw}${raw.includes('?') ? '&' : '?'}q=${qEncoded}`
      : raw;

  return isSafeExternalUrl(resolved) ? resolved : null;
}

export async function executeDeviceCommand(
  cmd: DeviceCommand,
  config: PhoneBridgeConfig = loadPhoneBridgeConfig(),
  options?: { forceLaunch?: boolean }
): Promise<DeviceActionRecord> {
  const now = Date.now();
  const shouldAutoLaunch = options?.forceLaunch ?? config.autoLaunchLinks;
  const bridgeActive = isPhoneBridgeConfigured(config);

  // 1. Volume físico / sistema do aparelho
  if (cmd.action === 'system_volume') {
    const opLabelMap: Record<string, string> = {
      up: 'Aumentar volume do celular',
      down: 'Diminuir volume do celular',
      mute: 'Silenciar mídia do celular',
      unmute: 'Reativar som do celular',
      set:
        typeof cmd.volumePercent === 'number'
          ? `Ajustar volume do celular para ${cmd.volumePercent}%`
          : 'Ajustar volume do celular',
    };
    const title = opLabelMap[cmd.volumeOp ?? 'up'] ?? 'Volume do celular';
    const params: Record<string, string> = {
      action: 'system_volume',
      app: 'system',
      op: cmd.volumeOp ?? 'up',
      volume:
        typeof cmd.volumePercent === 'number' ? String(cmd.volumePercent) : '',
    };

    if (
      config.mode === 'macrodroid' ||
      config.mode === 'tasker' ||
      config.mode === 'custom-webhook'
    ) {
      if (isSafeWebhookUrl(config.webhookUrl)) {
        const sent = await dispatchWebhookBridge(config, params);
        return {
          command: cmd,
          status: sent ? 'webhook_sent' : 'error',
          title,
          subtitle: sent
            ? `Sinal enviado via ${getBridgeModeLabel(config.mode)}.`
            : 'Não foi possível alcançar o webhook configurado no aparelho.',
          bridgeUsed: config.mode,
          executedAt: now,
        };
      }
    }

    if (config.mode === 'ios-shortcuts') {
      const payload = `volume:${cmd.volumeOp ?? 'up'}${
        typeof cmd.volumePercent === 'number' ? `:${cmd.volumePercent}` : ''
      }`;
      const shortcutUrl = buildIosShortcutUrl(config.shortcutName, payload);
      if (shortcutUrl) {
        const launched = shouldAutoLaunch
          ? launchSafeExternalUrl(shortcutUrl)
          : false;
        return {
          command: cmd,
          status: launched ? 'launched' : 'ready_to_tap',
          title,
          subtitle: `Atalho iOS "${config.shortcutName}" pronto para executar.`,
          primaryUrl: shortcutUrl,
          primaryLabel: 'Executar no Atalhos',
          bridgeUsed: 'ios-shortcuts',
          executedAt: now,
        };
      }
    }

    return {
      command: cmd,
      status: 'needs_bridge',
      title,
      subtitle:
        'Para controlar o volume físico do celular pelo PWA, conecte o MacroDroid, Tasker ou Atalhos nas Configurações.',
      bridgeUsed: 'none',
      executedAt: now,
    };
  }

  // 2. Automação customizada direta
  if (cmd.action === 'run_automation') {
    const title = cmd.automationName
      ? `Automação: ${cmd.automationName}`
      : 'Executar automação do celular';

    if (
      (config.mode === 'macrodroid' ||
        config.mode === 'tasker' ||
        config.mode === 'custom-webhook') &&
      isSafeWebhookUrl(config.webhookUrl)
    ) {
      const sent = await dispatchWebhookBridge(config, {
        action: 'run_automation',
        app: 'automation',
        q: cmd.automationName ?? cmd.query ?? '',
      });
      return {
        command: cmd,
        status: sent ? 'webhook_sent' : 'error',
        title,
        subtitle: sent
          ? `Comando enviado para ${getBridgeModeLabel(config.mode)}.`
          : 'Falha ao enviar o comando para o webhook.',
        bridgeUsed: config.mode,
        executedAt: now,
      };
    }

    if (config.mode === 'ios-shortcuts') {
      const shortcutUrl = buildIosShortcutUrl(
        cmd.automationName || config.shortcutName,
        cmd.query ?? ''
      );
      if (shortcutUrl) {
        const launched = shouldAutoLaunch
          ? launchSafeExternalUrl(shortcutUrl)
          : false;
        return {
          command: cmd,
          status: launched ? 'launched' : 'ready_to_tap',
          title,
          subtitle: 'Pronto para executar no app Atalhos.',
          primaryUrl: shortcutUrl,
          primaryLabel: 'Executar atalho',
          bridgeUsed: 'ios-shortcuts',
          executedAt: now,
        };
      }
    }

    return {
      command: cmd,
      status: 'needs_bridge',
      title,
      subtitle: 'Configure a ponte de automação nas Configurações para disparar rotinas no aparelho.',
      bridgeUsed: 'none',
      executedAt: now,
    };
  }

  // 3. Spotify, YouTube Music, YouTube
  const appId: DeviceAppId = cmd.app ?? 'spotify';
  const appLabel = getAppDisplayLabel(cmd);
  const query = cmd.query?.trim();

  if (appId === 'spotify' || appId === 'ytmusic' || appId === 'youtube') {
    let primaryUrl = '';
    let fallbackUrl: string | undefined;
    let fallbackLabel: string | undefined;

    if (appId === 'spotify') {
      primaryUrl = query
        ? `https://open.spotify.com/search/${encodeURIComponent(query)}`
        : 'https://open.spotify.com/';
      fallbackUrl = query
        ? `spotify:search:${encodeURIComponent(query)}`
        : 'spotify:';
      fallbackLabel = 'Abrir app Spotify (URI)';
    } else if (appId === 'ytmusic') {
      primaryUrl = query
        ? `https://music.youtube.com/search?q=${encodeURIComponent(query)}`
        : 'https://music.youtube.com/';
    } else {
      primaryUrl = query
        ? `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`
        : 'https://www.youtube.com/';
    }

    let webhookSent = false;
    if (
      bridgeActive &&
      (config.mode === 'macrodroid' ||
        config.mode === 'tasker' ||
        config.mode === 'custom-webhook')
    ) {
      webhookSent = await dispatchWebhookBridge(config, {
        action: cmd.action,
        app: appId,
        q: query ?? '',
      });
    }

    const launched = shouldAutoLaunch
      ? launchSafeExternalUrl(primaryUrl)
      : false;

    const title = query
      ? `${appLabel} · "${query}"`
      : `Abrir ${appLabel}`;
    const primaryLabel = query ? `Buscar no ${appLabel}` : `Abrir ${appLabel}`;

    return {
      command: cmd,
      status: webhookSent
        ? 'webhook_sent'
        : launched
          ? 'launched'
          : 'ready_to_tap',
      title,
      subtitle: webhookSent
        ? `Enviado para a ponte ${getBridgeModeLabel(config.mode)} e pronto para abrir.`
        : launched
          ? 'Link direto acionado — toque abaixo se o navegador pedir confirmação.'
          : 'Toque no botão abaixo para abrir direto no aplicativo.',
      primaryUrl,
      primaryLabel,
      fallbackUrl,
      fallbackLabel,
      bridgeUsed: webhookSent ? config.mode : undefined,
      executedAt: now,
    };
  }

  // 4. Morpheus / Morpheus YT ou aplicativo customizado
  const title = query ? `${appLabel} · "${query}"` : `Abrir ${appLabel}`;
  const customUrl = buildMorpheusCustomUrl(
    config.morpheusUriOrPackage,
    query
  );

  if (
    bridgeActive &&
    (config.mode === 'macrodroid' ||
      config.mode === 'tasker' ||
      config.mode === 'custom-webhook')
  ) {
    const sent = await dispatchWebhookBridge(config, {
      action: cmd.action,
      app: appId,
      q: query ?? '',
    });
    return {
      command: cmd,
      status: sent ? 'webhook_sent' : 'error',
      title,
      subtitle: sent
        ? `Sinal enviado para ${getBridgeModeLabel(config.mode)} abrir e buscar no ${appLabel}.`
        : 'Falha ao acionar o webhook do celular.',
      ...(customUrl
        ? {
            primaryUrl: customUrl,
            primaryLabel: `Abrir ${appLabel}`,
          }
        : {}),
      bridgeUsed: config.mode,
      executedAt: now,
    };
  }

  if (config.mode === 'ios-shortcuts') {
    const shortcutUrl = buildIosShortcutUrl(
      config.shortcutName,
      JSON.stringify({ action: cmd.action, app: appId, query: query ?? '' })
    );
    if (shortcutUrl) {
      const launched = shouldAutoLaunch
        ? launchSafeExternalUrl(shortcutUrl)
        : false;
      return {
        command: cmd,
        status: launched ? 'launched' : 'ready_to_tap',
        title,
        subtitle: `Atalho iOS "${config.shortcutName}" pronto para abrir o ${appLabel}.`,
        primaryUrl: shortcutUrl,
        primaryLabel: 'Executar no Atalhos',
        bridgeUsed: 'ios-shortcuts',
        executedAt: now,
      };
    }
  }

  if (customUrl) {
    const launched = shouldAutoLaunch
      ? launchSafeExternalUrl(customUrl)
      : false;
    return {
      command: cmd,
      status: launched ? 'launched' : 'ready_to_tap',
      title,
      subtitle: `Usando o pacote/URI configurado para abrir ${appLabel}.`,
      primaryUrl: customUrl,
      primaryLabel: `Abrir ${appLabel}`,
      executedAt: now,
    };
  }

  return {
    command: cmd,
    status: 'needs_bridge',
    title,
    subtitle: `Como o ${appLabel} não expõe um link web padrão como Spotify ou YouTube, configure o MacroDroid/Tasker ou o pacote/URI dele nas Configurações.`,
    bridgeUsed: 'none',
    executedAt: now,
  };
}

function cleanExtractedQuery(raw: string): string | undefined {
  const cleaned = raw
    .replace(/^[\s:,\-–—]+/, '')
    .replace(/^(a musica|o video|a faixa|o clipe|por|sobre)\s+/i, '')
    .replace(/\s+(pra mim|para mim|por favor|pfv|agora|no app|por gentileza)$/i, '')
    .replace(/^["'“”]|["'“”]$/g, '')
    .trim();
  return cleaned.length >= 2 ? cleaned.slice(0, 140) : undefined;
}

/**
 * Fallback determinístico para comandos claros de controle do celular ou mídia
 * caso provedores alternativos omitam a tag [[device:...]].
 */
export function detectClientSideDeviceFallback(
  userMessage: string
): DeviceCommand | undefined {
  const rawTrimmed = userMessage.trim();
  if (!rawTrimmed) return undefined;

  const norm = rawTrimmed
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

  // Ignora perguntas conceituais/explicativas sem pedido direto
  const isConceptualQuestion =
    /^(?:e\s+)?(?:tem como|teria como|da pra|seria possivel|como funciona|como faço|o que e|voce consegue|vc consegue|precisa de)\b/.test(
      norm
    );
  if (isConceptualQuestion) return undefined;

  // 1. Volume do celular/sistema (distinto da voz da Mina)
  const mentionsPhoneTarget =
    /\b(celular|telefone|aparelho|sistema|dispositivo|midia|som do celular|som do telefone)\b/.test(
      norm
    );
  const mentionsMinaVoice = /\b(sua voz|voz da mina|da sua voz|narracao)\b/.test(
    norm
  );

  if (mentionsPhoneTarget && !mentionsMinaVoice) {
    const pctMatch = norm.match(/\bvolume\b.*?\b(\d{1,3})\s*%?/);
    if (pctMatch?.[1]) {
      const pct = Math.max(0, Math.min(100, Number(pctMatch[1])));
      return {
        action: 'system_volume',
        volumeOp: 'set',
        volumePercent: pct,
      };
    }
    if (/\b(muta|mutar|silencia|silenciar|tira o som|mudo)\b/.test(norm)) {
      return { action: 'system_volume', volumeOp: 'mute' };
    }
    if (/\b(desmuta|desmutar|volta o som|reativa o som)\b/.test(norm)) {
      return { action: 'system_volume', volumeOp: 'unmute' };
    }
    if (/\b(aumenta|aumentar|sobe|subir|mais alto|ergue)\b/.test(norm)) {
      return { action: 'system_volume', volumeOp: 'up' };
    }
    if (/\b(diminui|diminuir|abaixa|abaixar|baixa|baixar|menos volume|mais baixo)\b/.test(norm)) {
      return { action: 'system_volume', volumeOp: 'down' };
    }
  }

  // 2. Aplicativos de mídia + busca
  const hasAppActionVerb =
    /\b(abre|abrir|abra|toca|tocar|toque|coloca|colocar|coloque|poe|por|bota|procura|procurar|procure|busca|buscar|busque|pesquisa|pesquisar|pesquise|inicia|iniciar)\b/.test(
      norm
    );
  if (!hasAppActionVerb) return undefined;

  let targetApp: DeviceAppId | undefined;
  let targetLabel: string | undefined;
  let appTokenRegex: RegExp | undefined;

  if (/\byoutube\s+music\b|\byt\s+music\b|\bytmusic\b/.test(norm)) {
    targetApp = 'ytmusic';
    targetLabel = 'YouTube Music';
    appTokenRegex = /\b(?:youtube\s+music|yt\s+music|ytmusic)\b/i;
  } else if (/\bmorpheus\s*yt\b|\bmorpheus\b/.test(norm)) {
    targetApp = 'morpheus';
    targetLabel = /\bmorpheus\s*yt\b/.test(norm) ? 'Morpheus YT' : 'Morpheus';
    appTokenRegex = /\bmorpheus(?:\s*yt)?\b/i;
  } else if (/\bspotify\b/.test(norm)) {
    targetApp = 'spotify';
    targetLabel = 'Spotify';
    appTokenRegex = /\bspotify\b/i;
  } else if (/\byoutube\b/.test(norm)) {
    targetApp = 'youtube';
    targetLabel = 'YouTube';
    appTokenRegex = /\byoutube\b/i;
  }

  if (!targetApp || !appTokenRegex) return undefined;

  // Tenta extrair o termo buscado:
  // Padrão A: "abre o Spotify e procura/toca/busca X"
  const afterSearchVerb = rawTrimmed.match(
    /(?:procur[ae]r?|busc[ae]r?|pesquis[ae]r?|toc[ae]r?|coloc[ae]r?|p[oõ]e|bot[ae]r?)(?:\s+(?:no|na|pelo|pela)\s+(?:spotify|youtube\s+music|yt\s+music|morpheus(?:\s*yt)?|youtube))?\s+(.+)$/i
  );

  let query: string | undefined;
  if (afterSearchVerb?.[1]) {
    const candidate = afterSearchVerb[1].replace(
      /\s+(?:no|na|pelo|pela)\s+(?:spotify|youtube\s+music|yt\s+music|morpheus(?:\s*yt)?|youtube).*$/i,
      ''
    );
    query = cleanExtractedQuery(candidate);
  }

  if (!query) {
    // Padrão B: "toca X no Spotify"
    const beforeApp = rawTrimmed.match(
      /(?:toc[ae]r?|procur[ae]r?|busc[ae]r?|pesquis[ae]r?|coloc[ae]r?)\s+(.+?)\s+(?:no|na|pelo|pela)\s+(?:spotify|youtube\s+music|yt\s+music|morpheus(?:\s*yt)?|youtube)/i
    );
    if (beforeApp?.[1]) {
      query = cleanExtractedQuery(beforeApp[1]);
    }
  }

  if (query && !appTokenRegex.test(query)) {
    return {
      action: 'open_media',
      app: targetApp,
      appLabel: targetLabel,
      query,
    };
  }

  return {
    action: 'open_app',
    app: targetApp,
    appLabel: targetLabel,
  };
}
