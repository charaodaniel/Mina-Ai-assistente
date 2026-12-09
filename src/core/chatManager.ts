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
  ExpressionId,
  InteractionState,
  MemoryFact,
  NavigationSection,
  SavedConversationSession,
  ScreenPerceptionContext,
  VisualSnapshot,
  VoiceName,
  VoiceProviderId,
} from '../types/mina';
import { getClientProvider } from './aiProviderClient';
import { getVoiceMeta } from './voiceCatalog';
import {
  archiveConversationSession,
  clearAllSavedSessions,
  clearStoredConversation,
  deleteSavedSession,
  loadConversation,
  loadSavedSessions,
  saveConversation,
} from './conversationStore';
import { eventBus } from './eventBus';
import { inferExpressionFromText } from './expressionsManager';
import {
  extractExplicitMemoryCandidate,
  sessionMemoryEngine,
} from './memoryEngine';
import {
  buildScreenPerceptionContext,
  captureMinaVisualSnapshot,
  shouldAttachVisualSnapshot,
} from './screenPerception';
import { useVoiceOutput } from './voiceOutput';

const IDLE_SLEEP_TIMEOUT_MS = 90_000;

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
  setListeningState: (isListening: boolean) => void;
  replayVoiceMessage: (message: ChatMessage) => Promise<void>;
  previewVoice: (
    voiceName: VoiceName,
    providerId?: VoiceProviderId,
    forcePlay?: boolean
  ) => Promise<void>;
  stopVoicePlayback: () => void;
  triggerTransitionAnimation: () => void;
}

export interface UseChatManagerOptions {
  appearance?: AppearanceSettings;
  activeSection?: NavigationSection;
  onApplyAppearancePatch?: (patch: AppearancePatch) => void;
  onProviderFailover?: () => void;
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

  const expressionControllerRef = useRef(new ExpressionController());
  const [lastExpressionResolution, setLastExpressionResolution] =
    useState<ExpressionResolution>(() =>
      expressionControllerRef.current.getState()
    );

  const abortControllerRef = useRef<AbortController | null>(null);
  const lastUserTextRef = useRef<string | null>(null);
  const idleTimerRef = useRef<number | null>(null);
  const sleepTimerRef = useRef<number | null>(null);
  const transitionTimerRef = useRef<number | null>(null);
  const lastSnapshotSignatureRef = useRef<string | null>(null);
  const appliedLookThisTurnRef = useRef(false);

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
    };
  }, [resetSleepTimer]);

  const triggerTransitionAnimation = useCallback(() => {
    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
    }
    setActiveAnimation('transition');
    transitionTimerRef.current = window.setTimeout(() => {
      setActiveAnimation((prev) => (prev === 'transition' ? 'idle' : prev));
    }, 450);
  }, []);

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
      setInteractionState((current) => {
        if (current === 'thinking' || current === 'speaking') {
          return current;
        }
        return isListening ? 'listening' : 'idle';
      });
    },
    [resetSleepTimer]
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

      // Extrai lembrança explícita caso a memória persistente esteja autorizada
      let currentFacts = memoryFacts;
      if (settings.memoryEnabled && settings.persistenceEnabled) {
        const candidateFact = extractExplicitMemoryCandidate(trimmed);
        if (candidateFact) {
          currentFacts = sessionMemoryEngine.addFact(candidateFact, 'auto');
          setMemoryFacts(currentFacts);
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

        const provider = getClientProvider(settings.activeProvider);
        let placeholderAdded = false;
        let streamedSentiment: ExpressionId | undefined;
        let notifiedFailover = false;

        const result = await provider.sendMessage(
          {
            message: trimmed,
            history: historySnapshot,
            mode: settings.mode,
            providerId: settings.activeProvider,
            autoFallback: settings.autoFallbackEnabled,
            modelId: settings.modelId,
            stream: settings.streamingEnabled,
            personality: settings.personality,
            memoryFacts: settings.memoryEnabled
              ? currentFacts.map((f) => f.text)
              : [],
            screenContext,
            visualSnapshot,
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
            onDelta: (chunkText) => {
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

        const finalReplyText = result.text.trim();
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

        if (!placeholderAdded) {
          finalizedMsg = {
            id: assistantMessageId,
            role: 'assistant',
            content: finalReplyText,
            timestamp: Date.now(),
            mode: settings.mode,
            expressionHint: resolvedExpression,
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

        setStreamingMessageId(null);
        setInteractionState('speaking');
        setActiveAnimation('talking');

        if (settings.voiceReplyEnabled) {
          void voiceOutput.speakMessage(
            assistantMessageId,
            finalReplyText,
            resolvedExpression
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
      interactionState,
      memoryFacts,
      messages,
      options,
      appearanceSignature,
      autoExpression,
      resetSleepTimer,
      scheduleReturnToIdle,
      settings.activeProvider,
      settings.autoFallbackEnabled,
      settings.memoryEnabled,
      settings.mode,
      settings.modelId,
      settings.persistenceEnabled,
      settings.personality,
      settings.selfVisionEnabled,
      settings.streamingEnabled,
      settings.voiceReplyEnabled,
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
      await voiceOutput.speakMessage(
        message.id,
        message.content,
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
      await voiceOutput.speakMessage(
        previewId,
        samplePhrase,
        'smiling',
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
    clearConversation();
  }, [clearConversation, messages, settings.mode, settings.persistenceEnabled]);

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
  }, []);

  const addMemoryFact = useCallback((text: string) => {
    setMemoryFacts(sessionMemoryEngine.addFact(text, 'manual'));
  }, []);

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
    setListeningState,
    replayVoiceMessage,
    previewVoice,
    stopVoicePlayback: voiceOutput.stopSpeaking,
    triggerTransitionAnimation,
  };
}
