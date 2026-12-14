import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ExpressionController,
  type ExpressionResolution,
} from '../character/ExpressionController';
import type { LipSyncMouthState } from '../lip-sync/LipSyncEngine';
import type {
  AIProviderId,
  AppearancePatch,
  AppearanceSettings,
  AppSettings,
  CharacterAnimationState,
  ChatMessage,
  DeviceActionRecord,
  DeviceCommand,
  ExpressionId,
  GroundingSource,
  InteractionState,
  InteractiveUiContext,
  MemoryFact,
  NavigationSection,
  SavedConversationSession,
  ScreenPerceptionContext,
  SettingsCommand,
  SpontaneousReaction,
  TouchRegion,
  VisualSnapshot,
  VoiceName,
  VoiceProviderId,
} from '../types/mina';
import { getClientProvider } from './aiProviderClient';
import {
  detectClientSideDeviceFallback,
  executeDeviceCommand,
} from './deviceBridge';
import {
  touchInteractionEngine,
  type TouchReactionResult,
} from './touchInteractionEngine';
import { getVoiceMeta } from './voiceCatalog';
import {
  archiveConversationSession,
  clearAllSavedSessions,
  clearStoredConversation,
  DEFAULT_APPEARANCE,
  deleteSavedSession,
  loadConversation,
  loadSavedSessions,
  saveConversation,
} from './conversationStore';
import { eventBus } from './eventBus';
import { inferExpressionFromText } from './expressionsManager';
import {
  extractCodeSnapshotsFromMessages,
  messageHasCodeBlocks,
  stripCodeForSpeech,
} from './codeWorkspace';
import {
  clearActivityEvents,
  describeTouchActivity,
  loadActivityEvents,
  recordActivityEvent,
  type MinaActivityEvent,
  type MinaActivityKind,
} from './activityMemory';
import {
  buildConversationRecallContext,
  extractExplicitMemoryCandidate,
  sessionMemoryEngine,
} from './memoryEngine';
import {
  buildCapabilitiesAndSettingsContext,
  detectClientSideSettingsFallback,
  shouldAttachCapabilitiesContext,
} from './minaCapabilities';
import {
  buildScreenPerceptionContext,
  captureMinaVisualSnapshot,
  shouldAttachVisualSnapshot,
} from './screenPerception';
import {
  applyAlertCommandFromMina,
  detectClientSideAlertFallback,
  subscribeChatAlertEvents,
} from './notificationManager';
import { formatUsageSummaryForMina, recordUsageEvent } from './usageTracker';
import { useVoiceOutput } from './voiceOutput';

const IDLE_SLEEP_TIMEOUT_MS = 90_000;

function shouldAttachUsageContext(message: string): boolean {
  return /token|consumo|gasto|gastamo|gastou|requisi[cç]|cota|limite|porcent|alerta|notifica|avisa|\buso\b|api\b/i.test(
    message
  );
}

function formatLocalDateTimeForGrounding(): string {
  try {
    const now = new Date();
    const formatted = new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'full',
      timeStyle: 'short',
    }).format(now);
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz ? `${formatted} (${tz})` : formatted;
  } catch {
    return new Date().toISOString();
  }
}

export interface UseChatManagerResult {
  messages: ChatMessage[];
  savedSessions: SavedConversationSession[];
  memoryFacts: MemoryFact[];
  interactionState: InteractionState;
  autoExpression: ExpressionId;
  activeAnimation: CharacterAnimationState;
  lastExpressionResolution: ExpressionResolution;
  errorMessage: string | null;
  voiceOutputError: string | null;
  activeProviderNotice: string | null;
  streamingMessageId: string | null;
  spontaneousReaction: SpontaneousReaction | null;
  speakingMessageId: string | null;
  isSynthesizingVoice: boolean;
  isPlayingVoice: boolean;
  speechAmplitude: number;
  mouthState: LipSyncMouthState;
  sendMessage: (rawText: string) => Promise<void>;
  cancelGeneration: () => void;
  retryLastMessage: () => Promise<void>;
  clearConversation: () => void;
  startNewConversation: () => void;
  resumeConversationSession: (session: SavedConversationSession) => void;
  removeSavedSession: (id: string) => void;
  clearAllSessions: () => void;
  addMemoryFact: (text: string) => void;
  removeMemoryFact: (id: string) => void;
  clearAllMemoryFacts: () => void;
  dismissError: () => void;
  dismissSpontaneousReaction: () => void;
  setListeningState: (isListening: boolean) => void;
  replayVoiceMessage: (message: ChatMessage) => Promise<void>;
  previewVoice: (
    voiceName: VoiceName,
    providerId?: VoiceProviderId,
    forcePlay?: boolean
  ) => Promise<void>;
  stopVoicePlayback: () => void;
  triggerTransitionAnimation: () => void;
  triggerTouchReaction: (
    region: TouchRegion,
    context?: { uiContext?: InteractiveUiContext; uiLabel?: string }
  ) => TouchReactionResult | null;
  recordActivity: (
    kind: MinaActivityKind,
    summary: string,
    detail?: string,
    dedupeWindowMs?: number
  ) => void;
}

export interface UseChatManagerOptions {
  appearance?: AppearanceSettings;
  activeSection?: NavigationSection;
  onApplyAppearancePatch?: (patch: AppearancePatch) => void;
  onApplySettingsCommand?: (cmd: SettingsCommand) => void;
  onProviderFailover?: () => void;
  onCodeGenerated?: (messageId: string) => void;
}

export function useChatManager(
  settings: AppSettings,
  options?: UseChatManagerOptions
): UseChatManagerResult {
  const [messages, setMessages] = useState<ChatMessage[]>(() =>
    loadConversation(settings.mode, settings.persistenceEnabled)
  );
  const [savedSessions, setSavedSessions] = useState<SavedConversationSession[]>(
    () => loadSavedSessions()
  );
  const [memoryFacts, setMemoryFacts] = useState<MemoryFact[]>(() =>
    sessionMemoryEngine.listFacts()
  );
  const [activityEvents, setActivityEvents] = useState<MinaActivityEvent[]>(
    () => loadActivityEvents(settings.persistenceEnabled)
  );
  const [interactionState, setInteractionState] =
    useState<InteractionState>('idle');
  const [autoExpression, setAutoExpression] =
    useState<ExpressionId>('smiling');
  const [activeAnimation, setActiveAnimation] =
    useState<CharacterAnimationState>('greeting');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [voiceOutputError, setVoiceOutputError] = useState<string | null>(null);
  const [activeProviderNotice, setActiveProviderNotice] = useState<string | null>(
    null
  );
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(
    null
  );
  const [spontaneousReaction, setSpontaneousReaction] =
    useState<SpontaneousReaction | null>(null);

  const expressionControllerRef = useRef(new ExpressionController());
  const [lastExpressionResolution, setLastExpressionResolution] =
    useState<ExpressionResolution>(() =>
      expressionControllerRef.current.getState()
    );

  const abortControllerRef = useRef<AbortController | null>(null);
  const lastUserTextRef = useRef<string | null>(null);
  const interactionStateRef = useRef(interactionState);
  interactionStateRef.current = interactionState;
  const idleTimerRef = useRef<number | null>(null);
  const sleepTimerRef = useRef<number | null>(null);
  const transitionTimerRef = useRef<number | null>(null);
  const touchAnimTimerRef = useRef<number | null>(null);
  const spontaneousTimerRef = useRef<number | null>(null);
  const lastSnapshotSignatureRef = useRef<string | null>(null);
  const appliedLookThisTurnRef = useRef(false);
  const appliedAlertThisTurnRef = useRef(false);
  const appliedSettingsThisTurnRef = useRef(false);
  const appliedDeviceThisTurnRef = useRef(false);
  const notifiedCodeThisTurnRef = useRef(false);

  const appearanceSignature = options?.appearance
    ? `${options.appearance.outfitId}:${options.appearance.outfitVariationId}:${options.appearance.skinId}:${options.appearance.framing}`
    : '';

  useEffect(() => {
    lastSnapshotSignatureRef.current = null;
  }, [appearanceSignature]);

  const updateExpressionResolution = useCallback(
    (resolution: ExpressionResolution) => {
      setAutoExpression(resolution.expression);
      setLastExpressionResolution(resolution);
    },
    []
  );

  const resetSleepTimer = useCallback(() => {
    if (sleepTimerRef.current !== null) {
      window.clearTimeout(sleepTimerRef.current);
    }
    sleepTimerRef.current = window.setTimeout(() => {
      setInteractionState((current) => {
        if (current !== 'idle') return current;
        eventBus.emitSystemEvent('IDLE_TIMEOUT', {
          idleMs: IDLE_SLEEP_TIMEOUT_MS,
        });
        const res = expressionControllerRef.current.handleIdleTimeout();
        updateExpressionResolution(res);
        setActiveAnimation('idle');
        return current;
      });
    }, IDLE_SLEEP_TIMEOUT_MS);
  }, [updateExpressionResolution]);

  const handleVoiceSpeakingChange = useCallback(
    (isSpeakingAudio: boolean) => {
      if (isSpeakingAudio) {
        if (idleTimerRef.current !== null) {
          window.clearTimeout(idleTimerRef.current);
        }
        setInteractionState('speaking');
        setActiveAnimation('talking');
      } else {
        setInteractionState((prev) => (prev === 'speaking' ? 'idle' : prev));
        setActiveAnimation((prev) => (prev === 'talking' ? 'idle' : prev));
        resetSleepTimer();
      }
    },
    [resetSleepTimer]
  );

  const voiceOutput = useVoiceOutput({
    providerId: settings.activeProvider,
    voiceProvider: settings.voiceProvider,
    autoFallbackEnabled: settings.autoFallbackEnabled,
    localVoiceFallbackEnabled: settings.localVoiceFallbackEnabled,
    avoidBrowserNarrator: settings.avoidBrowserNarrator,
    voiceName: settings.voiceName,
    voiceVolume: settings.voiceVolume,
    onSpeakingChange: handleVoiceSpeakingChange,
    onProviderNotice: (notice) => setActiveProviderNotice(notice),
    onError: (msg) => setVoiceOutputError(msg),
  });

  useEffect(() => {
    saveConversation(settings.mode, messages, settings.persistenceEnabled);
  }, [messages, settings.mode, settings.persistenceEnabled]);

  const prevPersistenceRef = useRef(settings.persistenceEnabled);
  useEffect(() => {
    if (prevPersistenceRef.current && !settings.persistenceEnabled) {
      setActivityEvents(clearActivityEvents());
    } else if (!prevPersistenceRef.current && settings.persistenceEnabled) {
      setActivityEvents(loadActivityEvents(true));
    }
    prevPersistenceRef.current = settings.persistenceEnabled;
  }, [settings.persistenceEnabled]);

  useEffect(() => {
    if (!settings.voiceReplyEnabled) {
      voiceOutput.stopSpeaking();
    }
  }, [settings.voiceReplyEnabled, voiceOutput]);

  useEffect(() => {
    const welcomeTimer = window.setTimeout(() => {
      setActiveAnimation((prev) => (prev === 'greeting' ? 'idle' : prev));
    }, 900);
    resetSleepTimer();

    return () => {
      window.clearTimeout(welcomeTimer);
      abortControllerRef.current?.abort();
      if (idleTimerRef.current !== null) window.clearTimeout(idleTimerRef.current);
      if (sleepTimerRef.current !== null) window.clearTimeout(sleepTimerRef.current);
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }
      if (touchAnimTimerRef.current !== null) {
        window.clearTimeout(touchAnimTimerRef.current);
      }
      if (spontaneousTimerRef.current !== null) {
        window.clearTimeout(spontaneousTimerRef.current);
      }
    };
  }, [resetSleepTimer]);

  const settingsModeRef = useRef(settings.mode);
  settingsModeRef.current = settings.mode;
  const voiceReplyRef = useRef(settings.voiceReplyEnabled);
  voiceReplyRef.current = settings.voiceReplyEnabled;
  const voiceOutputRef = useRef(voiceOutput);
  voiceOutputRef.current = voiceOutput;

  useEffect(() => {
    return subscribeChatAlertEvents((notification, speakText) => {
      const alertMsgId = `mina-alert-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 6)}`;
      const expr: ExpressionId =
        notification.severity === 'warning' ? 'surprised' : 'smiling';
      const alertMessage: ChatMessage = {
        id: alertMsgId,
        role: 'assistant',
        content: `${notification.title}\n${notification.body}`,
        timestamp: notification.timestamp,
        mode: settingsModeRef.current,
        expressionHint: expr,
      };
      setMessages((prev) => [...prev, alertMessage]);
      eventBus.emit('dialogue:message', alertMessage);

      if (
        voiceReplyRef.current &&
        speakText &&
        !voiceOutputRef.current.isPlaying &&
        !voiceOutputRef.current.isSynthesizing
      ) {
        window.setTimeout(() => {
          if (
            voiceReplyRef.current &&
            !voiceOutputRef.current.isPlaying &&
            !voiceOutputRef.current.isSynthesizing
          ) {
            void voiceOutputRef.current.speakMessage(
              alertMsgId,
              speakText,
              expr
            );
          }
        }, 1200);
      }
    });
  }, []);

  const recordActivity = useCallback(
    (
      kind: MinaActivityKind,
      summary: string,
      detail?: string,
      dedupeWindowMs?: number
    ) => {
      setActivityEvents(
        recordActivityEvent({
          mode: settings.mode,
          kind,
          summary,
          detail,
          persistenceEnabled: settings.persistenceEnabled,
          dedupeWindowMs,
        })
      );
    },
    [settings.mode, settings.persistenceEnabled]
  );

  const triggerTransitionAnimation = useCallback(() => {
    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
    }
    setActiveAnimation('transition');
    transitionTimerRef.current = window.setTimeout(() => {
      setActiveAnimation((prev) => (prev === 'transition' ? 'idle' : prev));
    }, 450);
  }, []);

  const dismissSpontaneousReaction = useCallback(() => {
    if (spontaneousTimerRef.current !== null) {
      window.clearTimeout(spontaneousTimerRef.current);
      spontaneousTimerRef.current = null;
    }
    setSpontaneousReaction(null);
  }, []);

  const triggerTouchReaction = useCallback(
    (
      region: TouchRegion,
      context?: { uiContext?: InteractiveUiContext; uiLabel?: string }
    ): TouchReactionResult | null => {
      if (interactionState === 'thinking' || streamingMessageId !== null) {
        return null;
      }

      resetSleepTimer();

      const reaction = touchInteractionEngine.triggerReaction({
        region,
        personality: settings.personality,
        currentExpression: autoExpression,
        interactionState,
        outfitId: options?.appearance?.outfitId ?? 'dia-a-dia',
        skinId: options?.appearance?.skinId ?? 'tokyo-night',
        uiContext: context?.uiContext,
        uiLabel: context?.uiLabel,
      });

      const res = expressionControllerRef.current.applyExpression(
        reaction.expression,
        'event'
      );
      updateExpressionResolution(res);

      eventBus.emit('character:touch-reaction', {
        id: reaction.id,
        region: reaction.region,
        expression: reaction.expression,
        animation: reaction.animation,
        visualOnly: reaction.visualOnly,
        streakCount: reaction.streakCount,
        text: reaction.text,
      });

      if (touchAnimTimerRef.current !== null) {
        window.clearTimeout(touchAnimTimerRef.current);
      }

      if (interactionState !== 'speaking') {
        setActiveAnimation(reaction.animation);
        touchAnimTimerRef.current = window.setTimeout(() => {
          setActiveAnimation((prev) =>
            prev === reaction.animation &&
            interactionStateRef.current !== 'speaking'
              ? 'idle'
              : prev
          );
        }, 1450);
      }

      if (!reaction.visualOnly && reaction.text) {
        const nowTs = Date.now();
        setSpontaneousReaction({
          id: reaction.id,
          region: reaction.region,
          expression: reaction.expression,
          animation: reaction.animation,
          text: reaction.text,
          timestamp: nowTs,
          durationMs: reaction.durationMs,
          streakCount: reaction.streakCount,
        });

        if (spontaneousTimerRef.current !== null) {
          window.clearTimeout(spontaneousTimerRef.current);
        }
        spontaneousTimerRef.current = window.setTimeout(() => {
          setSpontaneousReaction((prev) =>
            prev?.id === reaction.id ? null : prev
          );
          spontaneousTimerRef.current = null;
        }, reaction.durationMs);

        if (
          settings.voiceReplyEnabled &&
          !voiceOutput.isPlaying &&
          !voiceOutput.isSynthesizing
        ) {
          void voiceOutput.speakMessage(
            reaction.id,
            reaction.speechText ?? reaction.text,
            reaction.expression
          );
        }
      }

      if (region !== 'ui') {
        recordActivity(
          'touch',
          describeTouchActivity(region),
          reaction.visualOnly
            ? 'Reação silenciosa'
            : reaction.text?.slice(0, 120),
          60_000
        );
      }

      return reaction;
    },
    [
      autoExpression,
      interactionState,
      options?.appearance?.outfitId,
      options?.appearance?.skinId,
      recordActivity,
      resetSleepTimer,
      settings.personality,
      settings.voiceReplyEnabled,
      streamingMessageId,
      updateExpressionResolution,
      voiceOutput,
    ]
  );

  const scheduleReturnToIdle = useCallback(() => {
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
    }
    idleTimerRef.current = window.setTimeout(() => {
      setInteractionState((prev) => (prev === 'speaking' ? 'idle' : prev));
      setActiveAnimation('idle');
      resetSleepTimer();
    }, 2400);
  }, [resetSleepTimer]);

  const setListeningState = useCallback(
    (isListening: boolean) => {
      if (isListening) {
        resetSleepTimer();
      }
      const current = interactionStateRef.current;
      if (current === 'thinking' || current === 'speaking') {
        return;
      }
      if (isListening && current !== 'listening') {
        const res = expressionControllerRef.current.handleListeningStarted();
        if (res) {
          updateExpressionResolution(res);
        }
        setInteractionState('listening');
        return;
      }
      if (!isListening && current === 'listening') {
        const res = expressionControllerRef.current.handleListeningStopped();
        if (res) {
          updateExpressionResolution(res);
        }
        setInteractionState('idle');
      }
    },
    [resetSleepTimer, updateExpressionResolution]
  );

  const cancelGeneration = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setStreamingMessageId(null);
    eventBus.emit('dialogue:typing', { active: false });
    setInteractionState('idle');
    setActiveAnimation('idle');
    const res = expressionControllerRef.current.applyExpression(
      'normal',
      'event'
    );
    updateExpressionResolution(res);
    resetSleepTimer();
  }, [resetSleepTimer, updateExpressionResolution]);

  const sendMessage = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed) {
        setErrorMessage('Escreva uma mensagem antes de enviar para a Mina.');
        return;
      }

      if (interactionState === 'thinking') {
        return;
      }

      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
      }
      resetSleepTimer();

      voiceOutput.stopSpeaking();
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      lastUserTextRef.current = trimmed;
      setErrorMessage(null);
      setVoiceOutputError(null);
      setActiveProviderNotice(null);
      dismissSpontaneousReaction();

      // Extrai lembrança explícita caso a memória persistente esteja autorizada
      let currentFacts = memoryFacts;
      if (settings.memoryEnabled && settings.persistenceEnabled) {
        const candidateFact = extractExplicitMemoryCandidate(trimmed);
        if (candidateFact) {
          currentFacts = sessionMemoryEngine.addFact(candidateFact, 'auto');
          setMemoryFacts(currentFacts);
          recordActivity(
            'memory',
            'Lembrança anotada automaticamente',
            candidateFact
          );
        }
      }

      const userMessage: ChatMessage = {
        id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        role: 'user',
        content: trimmed,
        timestamp: Date.now(),
        mode: settings.mode,
      };

      const historySnapshot = sessionMemoryEngine.getContextWindow(
        messages,
        settings.mode,
        20
      );

      const conversationRecallContext = buildConversationRecallContext({
        activeMessages: messages,
        savedSessions,
        activityEvents,
        memoryFacts: currentFacts,
        mode: settings.mode,
        userText: trimmed,
        includeCrossSessionHistory: settings.memoryEnabled,
      });

      const assistantMessageId = `mina-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 7)}`;

      setMessages((prev) => [...prev, userMessage]);
      eventBus.emitSystemEvent('USER_MESSAGE_RECEIVED', {
        text: trimmed,
        timestamp: userMessage.timestamp,
      });
      eventBus.emit('dialogue:message', userMessage);
      eventBus.emit('dialogue:typing', { active: true });

      setInteractionState('thinking');
      setActiveAnimation('thinking');
      const userContextResolution =
        expressionControllerRef.current.handleUserMessage(trimmed);
      updateExpressionResolution(userContextResolution);

      try {
        appliedLookThisTurnRef.current = false;
        appliedAlertThisTurnRef.current = false;
        appliedSettingsThisTurnRef.current = false;
        appliedDeviceThisTurnRef.current = false;
        notifiedCodeThisTurnRef.current = false;
        let accumulatedStreamText = '';
        let screenContext: ScreenPerceptionContext | undefined;
        let visualSnapshot: VisualSnapshot | undefined;

        if (settings.selfVisionEnabled && options?.appearance) {
          const currentExpr =
            options.appearance.expressionOverride === 'auto'
              ? autoExpression
              : options.appearance.expressionOverride;
          screenContext = buildScreenPerceptionContext({
            activeSection: options.activeSection ?? 'home',
            appearance: options.appearance,
            activeExpression: currentExpr,
          });
          const hasSentForCurrentLook =
            lastSnapshotSignatureRef.current === appearanceSignature;
          if (shouldAttachVisualSnapshot(trimmed, hasSentForCurrentLook)) {
            visualSnapshot = await captureMinaVisualSnapshot(
              options.appearance,
              currentExpr
            );
            if (visualSnapshot) {
              lastSnapshotSignatureRef.current = appearanceSignature;
            }
          }
        }

        const capabilitiesContext = shouldAttachCapabilitiesContext(trimmed)
          ? buildCapabilitiesAndSettingsContext({
              settings,
              appearance: options?.appearance ?? DEFAULT_APPEARANCE,
              includeUpdates: true,
            })
          : undefined;

        const provider = getClientProvider(settings.activeProvider);
        let placeholderAdded = false;
        let streamedSentiment: ExpressionId | undefined;
        let streamedGroundingSources: GroundingSource[] | undefined;
        let streamedSearchQueries: string[] | undefined;
        let streamedDeviceAction: DeviceActionRecord | undefined;
        let pendingDevicePromise: Promise<DeviceActionRecord> | null = null;
        let resolvedSettingsCmdThisTurn: SettingsCommand | undefined;
        let notifiedFailover = false;

        const triggerDeviceForTurn = (cmd: DeviceCommand) => {
          if (appliedDeviceThisTurnRef.current) return;
          appliedDeviceThisTurnRef.current = true;
          pendingDevicePromise = executeDeviceCommand(cmd).then((actionRecord) => {
            streamedDeviceAction = actionRecord;
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === assistantMessageId
                  ? { ...msg, deviceAction: actionRecord }
                  : msg
              )
            );
            recordActivity(
              'activity',
              actionRecord.title,
              actionRecord.subtitle,
              15_000
            );
            return actionRecord;
          });
        };

        const result = await provider.sendMessage(
          {
            message: trimmed,
            history: historySnapshot,
            mode: settings.mode,
            providerId: settings.activeProvider,
            autoFallback: settings.autoFallbackEnabled,
            modelId: settings.modelId,
            stream: settings.streamingEnabled,
            webSearchEnabled: settings.webSearchEnabled,
            localDateTime: formatLocalDateTimeForGrounding(),
            personality: settings.personality,
            memoryFacts: settings.memoryEnabled
              ? currentFacts.map((f) => f.text)
              : [],
            conversationRecallContext,
            capabilitiesContext,
            screenContext,
            visualSnapshot,
            usageSummary: shouldAttachUsageContext(trimmed)
              ? formatUsageSummaryForMina()
              : undefined,
          },
          {
            signal: controller.signal,
            onProviderResolved: (info) => {
              if (info.fallbackNotice) {
                setActiveProviderNotice(info.fallbackNotice);
                if (!notifiedFailover) {
                  notifiedFailover = true;
                  options?.onProviderFailover?.();
                }
              }
            },
            onSentiment: (expression) => {
              streamedSentiment = expression;
              const res =
                expressionControllerRef.current.handleResponseStarted(
                  expression
                );
              updateExpressionResolution(res);
              setMessages((prev) =>
                prev.map((msg) =>
                  msg.id === assistantMessageId
                    ? { ...msg, expressionHint: expression }
                    : msg
                )
              );
            },
            onAppearance: (patch) => {
              if (!appliedLookThisTurnRef.current) {
                appliedLookThisTurnRef.current = true;
                options?.onApplyAppearancePatch?.(patch);
              }
            },
            onAlert: (alertCmd) => {
              if (!appliedAlertThisTurnRef.current) {
                appliedAlertThisTurnRef.current = true;
                applyAlertCommandFromMina(alertCmd);
              }
            },
            onSettings: (settingsCmd) => {
              if (!appliedSettingsThisTurnRef.current) {
                appliedSettingsThisTurnRef.current = true;
                resolvedSettingsCmdThisTurn = settingsCmd;
                options?.onApplySettingsCommand?.(settingsCmd);
              }
            },
            onDevice: (deviceCmd) => {
              triggerDeviceForTurn(deviceCmd);
            },
            onGrounding: (info) => {
              streamedGroundingSources = info.groundingSources;
              streamedSearchQueries = info.searchQueries;
              setMessages((prev) =>
                prev.map((msg) =>
                  msg.id === assistantMessageId
                    ? {
                        ...msg,
                        groundingSources: info.groundingSources,
                        searchQueries: info.searchQueries,
                      }
                    : msg
                )
              );
            },
            onDelta: (chunkText) => {
              accumulatedStreamText += chunkText;
              if (
                !notifiedCodeThisTurnRef.current &&
                messageHasCodeBlocks(accumulatedStreamText, true)
              ) {
                notifiedCodeThisTurnRef.current = true;
                options?.onCodeGenerated?.(assistantMessageId);
              }
              if (!placeholderAdded) {
                placeholderAdded = true;
                eventBus.emitSystemEvent('AI_RESPONSE_STARTED', {
                  messageId: assistantMessageId,
                  streaming: settings.streamingEnabled,
                });
                eventBus.emit('dialogue:typing', { active: false });
                setStreamingMessageId(assistantMessageId);
                setInteractionState('speaking');
                setActiveAnimation('talking');

                const firstReply: ChatMessage = {
                  id: assistantMessageId,
                  role: 'assistant',
                  content: chunkText,
                  timestamp: Date.now(),
                  mode: settings.mode,
                  expressionHint: streamedSentiment,
                  ...(streamedGroundingSources?.length
                    ? { groundingSources: streamedGroundingSources }
                    : {}),
                  ...(streamedSearchQueries?.length
                    ? { searchQueries: streamedSearchQueries }
                    : {}),
                  ...(streamedDeviceAction
                    ? { deviceAction: streamedDeviceAction }
                    : {}),
                };
                setMessages((prev) => [...prev, firstReply]);
              } else {
                setMessages((prev) =>
                  prev.map((msg) =>
                    msg.id === assistantMessageId
                      ? { ...msg, content: msg.content + chunkText }
                      : msg
                  )
                );
              }
            },
          }
        );

        if (result.fallbackNotice) {
          setActiveProviderNotice(result.fallbackNotice);
          if (!notifiedFailover) {
            notifiedFailover = true;
            options?.onProviderFailover?.();
          }
        }

        if (result.appearancePatch && !appliedLookThisTurnRef.current) {
          appliedLookThisTurnRef.current = true;
          options?.onApplyAppearancePatch?.(result.appearancePatch);
        }

        const effectiveAlert =
          result.alertCommand ??
          (!appliedAlertThisTurnRef.current
            ? detectClientSideAlertFallback(trimmed)
            : undefined);
        if (effectiveAlert && !appliedAlertThisTurnRef.current) {
          appliedAlertThisTurnRef.current = true;
          applyAlertCommandFromMina(effectiveAlert);
        }

        const effectiveSettings =
          result.settingsCommand ??
          (!appliedSettingsThisTurnRef.current
            ? detectClientSideSettingsFallback(trimmed)
            : undefined);
        if (effectiveSettings && !appliedSettingsThisTurnRef.current) {
          appliedSettingsThisTurnRef.current = true;
          resolvedSettingsCmdThisTurn = effectiveSettings;
          options?.onApplySettingsCommand?.(effectiveSettings);
        }

        const effectiveDevice =
          result.deviceCommand ??
          (!appliedDeviceThisTurnRef.current
            ? detectClientSideDeviceFallback(trimmed)
            : undefined);
        if (effectiveDevice && !appliedDeviceThisTurnRef.current) {
          triggerDeviceForTurn(effectiveDevice);
        }
        const resolvedDeviceAction = pendingDevicePromise
          ? await pendingDevicePromise
          : streamedDeviceAction;

        const finalReplyText = result.text.trim();
        const usedProviderId = result.provider ?? settings.activeProvider;
        const usedProviderLabel =
          result.providerLabel ??
          getClientProvider(usedProviderId).label;
        const fallbackPromptTokens = Math.max(
          1,
          Math.ceil(
            (trimmed.length +
              historySnapshot.reduce((acc, t) => acc + t.content.length, 0) +
              300) /
              4
          )
        );
        const fallbackCompletionTokens = Math.max(
          1,
          Math.ceil(finalReplyText.length / 4)
        );
        recordUsageEvent({
          category: 'chat',
          provider: usedProviderId,
          providerLabel: usedProviderLabel,
          model: result.model ?? settings.modelId,
          apiRequests: 1,
          usage: result.usage ?? {
            promptTokens: fallbackPromptTokens,
            completionTokens: fallbackCompletionTokens,
            totalTokens: fallbackPromptTokens + fallbackCompletionTokens,
            estimated: true,
          },
          detail: trimmed.slice(0, 60),
        });
        const llmOrStreamed = result.expression ?? streamedSentiment;
        const resolution =
          expressionControllerRef.current.handleResponseReceived(
            finalReplyText,
            llmOrStreamed
          );
        const resolvedExpression =
          resolution.expression ?? inferExpressionFromText(finalReplyText);

        updateExpressionResolution(resolution);

        eventBus.emitSystemEvent('AI_RESPONSE_RECEIVED', {
          messageId: assistantMessageId,
          text: finalReplyText,
          expression: resolvedExpression,
        });

        let finalizedMsg: ChatMessage | undefined;
        const resolvedGroundingSources =
          result.groundingSources?.length
            ? result.groundingSources
            : streamedGroundingSources;
        const resolvedSearchQueries =
          result.searchQueries?.length
            ? result.searchQueries
            : streamedSearchQueries;

        if (!placeholderAdded) {
          finalizedMsg = {
            id: assistantMessageId,
            role: 'assistant',
            content: finalReplyText,
            timestamp: Date.now(),
            mode: settings.mode,
            expressionHint: resolvedExpression,
            ...(resolvedGroundingSources?.length
              ? { groundingSources: resolvedGroundingSources }
              : {}),
            ...(resolvedSearchQueries?.length
              ? { searchQueries: resolvedSearchQueries }
              : {}),
            ...(resolvedDeviceAction
              ? { deviceAction: resolvedDeviceAction }
              : {}),
          };
          setMessages((prev) => [...prev, finalizedMsg!]);
        } else {
          setMessages((prev) =>
            prev.map((msg) => {
              if (msg.id !== assistantMessageId) return msg;
              finalizedMsg = {
                ...msg,
                content: finalReplyText || msg.content,
                expressionHint: resolvedExpression,
                ...(resolvedGroundingSources?.length
                  ? { groundingSources: resolvedGroundingSources }
                  : {}),
                ...(resolvedSearchQueries?.length
                  ? { searchQueries: resolvedSearchQueries }
                  : {}),
                ...(resolvedDeviceAction
                  ? { deviceAction: resolvedDeviceAction }
                  : {}),
              };
              return finalizedMsg;
            })
          );
        }

        if (finalizedMsg) {
          eventBus.emit('dialogue:message', finalizedMsg);
        }
        eventBus.emit('dialogue:typing', { active: false });
        eventBus.emitSystemEvent('AI_RESPONSE_FINISHED', {
          messageId: assistantMessageId,
          expression: resolvedExpression,
        });

        const { spokenText, hadCode } = stripCodeForSpeech(finalReplyText);
        if (hadCode) {
          if (!notifiedCodeThisTurnRef.current) {
            notifiedCodeThisTurnRef.current = true;
            options?.onCodeGenerated?.(assistantMessageId);
          }
          const snap = finalizedMsg
            ? extractCodeSnapshotsFromMessages([finalizedMsg], null)[0]
            : undefined;
          const fileNames = snap
            ? snap.files.map((f) => f.filename).join(', ')
            : undefined;
          recordActivity(
            'code',
            'Escreveu código no monitor da Mina',
            fileNames,
            20_000
          );
        }

        setStreamingMessageId(null);
        setInteractionState('speaking');
        setActiveAnimation('talking');

        const effectiveVoiceReply =
          typeof resolvedSettingsCmdThisTurn?.voiceReplyEnabled === 'boolean'
            ? resolvedSettingsCmdThisTurn.voiceReplyEnabled
            : settings.voiceReplyEnabled;
        const overrideVoiceId =
          resolvedSettingsCmdThisTurn?.voiceName ??
          (resolvedSettingsCmdThisTurn?.voiceMode === 'local' &&
          !settings.voiceName.startsWith('local:')
            ? ('local:F1' as VoiceName)
            : resolvedSettingsCmdThisTurn?.voiceMode === 'cloud' &&
                settings.voiceName.startsWith('local:')
              ? ('Leda' as VoiceName)
              : undefined);
        const overrideVoiceProvider: VoiceProviderId | undefined =
          resolvedSettingsCmdThisTurn?.voiceMode === 'local'
            ? 'local'
            : resolvedSettingsCmdThisTurn?.voiceMode === 'cloud'
              ? settings.activeProvider
              : undefined;

        const textForSpeech = hadCode
          ? spokenText || 'Prontinho, coloquei o código aqui no meu monitor para você ver.'
          : spokenText || finalReplyText;

        if (effectiveVoiceReply && textForSpeech.trim()) {
          void voiceOutput.speakMessage(
            assistantMessageId,
            textForSpeech,
            resolvedExpression,
            overrideVoiceId,
            overrideVoiceProvider
          );
        } else {
          scheduleReturnToIdle();
        }
      } catch (err) {
        if (controller.signal.aborted) {
          return;
        }
        const message =
          err instanceof Error
            ? err.message
            : 'Erro inesperado ao se comunicar com a Mina.';
        setStreamingMessageId(null);
        setErrorMessage(message);
        setInteractionState('error');
        setActiveAnimation('reaction');
        eventBus.emit('dialogue:typing', { active: false });
        eventBus.emitSystemEvent('AI_ERROR', { error: message });
        const errRes = expressionControllerRef.current.handleError();
        updateExpressionResolution(errRes);
        resetSleepTimer();
      }
    },
    [
      activityEvents,
      interactionState,
      memoryFacts,
      messages,
      options,
      appearanceSignature,
      autoExpression,
      recordActivity,
      resetSleepTimer,
      savedSessions,
      scheduleReturnToIdle,
      settings.activeProvider,
      settings.autoFallbackEnabled,
      settings.autoSendVoice,
      settings.avoidBrowserNarrator,
      settings.characterQuality,
      settings.dailyAutoLook,
      settings.localVoiceFallbackEnabled,
      settings.memoryEnabled,
      settings.mode,
      settings.modelId,
      settings.persistenceEnabled,
      settings.personality,
      settings.reducedMotion,
      settings.selfVisionEnabled,
      settings.streamingEnabled,
      settings.sttMode,
      settings.voiceName,
      settings.voiceProvider,
      settings.voiceReplyEnabled,
      settings.voiceVolume,
      settings.wakeWordEnabled,
      settings.webSearchEnabled,
      updateExpressionResolution,
      voiceOutput,
    ]
  );

  const replayVoiceMessage = useCallback(
    async (message: ChatMessage) => {
      setVoiceOutputError(null);
      resetSleepTimer();
      if (voiceOutput.speakingMessageId === message.id && voiceOutput.isPlaying) {
        voiceOutput.stopSpeaking();
        return;
      }
      if (message.expressionHint) {
        const res = expressionControllerRef.current.applyExpression(
          message.expressionHint,
          'event'
        );
        updateExpressionResolution(res);
      }
      const { spokenText, hadCode } = stripCodeForSpeech(message.content);
      const replayText = hadCode
        ? spokenText || 'Esse código está lá no meu monitor para você visualizar e testar.'
        : message.content;
      await voiceOutput.speakMessage(
        message.id,
        replayText,
        message.expressionHint ?? autoExpression
      );
    },
    [autoExpression, resetSleepTimer, updateExpressionResolution, voiceOutput]
  );

  const previewVoice = useCallback(
    async (
      voice: VoiceName,
      overrideProviderId?: VoiceProviderId,
      forcePlay = false
    ) => {
      setVoiceOutputError(null);
      resetSleepTimer();
      const previewId = `voice-preview-${voice}`;
      if (
        !forcePlay &&
        voiceOutput.speakingMessageId === previewId &&
        (voiceOutput.isPlaying || voiceOutput.isSynthesizing)
      ) {
        voiceOutput.stopSpeaking();
        return;
      }
      const samplePhrase =
        getVoiceMeta(voice)?.samplePhrase ??
        'Oii! Eu sou a Mina. O que achou dessa minha voz para conversar com você?';
      const previewExpressionMap: Partial<Record<VoiceName, ExpressionId>> = {
        Leda: 'smiling',
        Aoede: 'curious',
        Laomedeia: 'excited',
        Kore: 'thoughtful',
        Zephyr: 'happy',
        Autonoe: 'happy',
        Despina: 'shy',
        Vindemiatrix: 'thoughtful',
        Achernar: 'affectionate',
        Sulafat: 'affectionate',
        Puck: 'curious',
        'local:F1': 'smiling',
        'local:F2': 'shy',
        'local:F3': 'curious',
        'local:F4': 'excited',
        'local:F5': 'affectionate',
      };
      const previewExpr: ExpressionId =
        previewExpressionMap[voice] ?? 'smiling';
      await voiceOutput.speakMessage(
        previewId,
        samplePhrase,
        previewExpr,
        voice,
        overrideProviderId
      );
    },
    [resetSleepTimer, voiceOutput]
  );

  const retryLastMessage = useCallback(async () => {
    const lastText = lastUserTextRef.current;
    if (!lastText) return;
    await sendMessage(lastText);
  }, [sendMessage]);

  const clearConversation = useCallback(() => {
    voiceOutput.stopSpeaking();
    abortControllerRef.current?.abort();
    setStreamingMessageId(null);
    setErrorMessage(null);
    setVoiceOutputError(null);
    setInteractionState('idle');
    setActiveAnimation('greeting');
    const res = expressionControllerRef.current.applyExpression(
      'smiling',
      'event'
    );
    updateExpressionResolution(res);
    lastUserTextRef.current = null;
    const reset = clearStoredConversation(
      settings.mode,
      settings.persistenceEnabled
    );
    setMessages(reset);
    resetSleepTimer();
  }, [
    resetSleepTimer,
    settings.mode,
    settings.persistenceEnabled,
    updateExpressionResolution,
    voiceOutput,
  ]);

  const startNewConversation = useCallback(() => {
    if (settings.persistenceEnabled) {
      const updated = archiveConversationSession(settings.mode, messages);
      setSavedSessions(updated);
    }
    if (messages.some((m) => m.role === 'user')) {
      recordActivity('session', 'Iniciou uma nova conversa e arquivou a anterior');
    }
    clearConversation();
  }, [clearConversation, messages, recordActivity, settings.mode, settings.persistenceEnabled]);

  const resumeConversationSession = useCallback(
    (session: SavedConversationSession) => {
      voiceOutput.stopSpeaking();
      abortControllerRef.current?.abort();
      setStreamingMessageId(null);
      setErrorMessage(null);
      setVoiceOutputError(null);
      if (settings.persistenceEnabled) {
        const updated = archiveConversationSession(settings.mode, messages);
        setSavedSessions(updated);
      }
      setMessages(session.messages);
      setInteractionState('idle');
      setActiveAnimation('greeting');
      resetSleepTimer();
    },
    [
      messages,
      resetSleepTimer,
      settings.mode,
      settings.persistenceEnabled,
      voiceOutput,
    ]
  );

  const removeSavedSession = useCallback((id: string) => {
    setSavedSessions(deleteSavedSession(id));
  }, []);

  const clearAllSessions = useCallback(() => {
    setSavedSessions(clearAllSavedSessions());
    setActivityEvents(clearActivityEvents());
  }, []);

  const addMemoryFact = useCallback(
    (text: string) => {
      const clean = text.trim().slice(0, 140);
      setMemoryFacts(sessionMemoryEngine.addFact(text, 'manual'));
      if (clean) {
        recordActivity('memory', 'Lembrança manual salva', clean);
      }
    },
    [recordActivity]
  );

  const removeMemoryFact = useCallback((id: string) => {
    setMemoryFacts(sessionMemoryEngine.removeFact(id));
  }, []);

  const clearAllMemoryFacts = useCallback(() => {
    setMemoryFacts(sessionMemoryEngine.clearFacts());
  }, []);

  const dismissError = useCallback(() => {
    setErrorMessage(null);
    setVoiceOutputError(null);
    setActiveProviderNotice(null);
    setInteractionState((prev) => (prev === 'error' ? 'idle' : prev));
    setActiveAnimation('idle');
  }, []);

  return {
    messages,
    savedSessions,
    memoryFacts,
    interactionState,
    autoExpression,
    activeAnimation,
    lastExpressionResolution,
    errorMessage,
    voiceOutputError,
    activeProviderNotice,
    streamingMessageId,
    spontaneousReaction,
    speakingMessageId: voiceOutput.speakingMessageId,
    isSynthesizingVoice: voiceOutput.isSynthesizing,
    isPlayingVoice: voiceOutput.isPlaying,
    speechAmplitude: voiceOutput.speechAmplitude,
    mouthState: voiceOutput.mouthState,
    sendMessage,
    cancelGeneration,
    retryLastMessage,
    clearConversation,
    startNewConversation,
    resumeConversationSession,
    removeSavedSession,
    clearAllSessions,
    addMemoryFact,
    removeMemoryFact,
    clearAllMemoryFacts,
    dismissError,
    dismissSpontaneousReaction,
    setListeningState,
    replayVoiceMessage,
    previewVoice,
    stopVoicePlayback: voiceOutput.stopSpeaking,
    triggerTransitionAnimation,
    triggerTouchReaction,
    recordActivity,
  };
}
