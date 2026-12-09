import { useEffect, useState } from 'react';
import { CharacterViewport } from './character/CharacterViewport';
import { AppearanceView } from './components/AppearanceView';
import { BottomComposerBar } from './components/BottomComposerBar';
import { FloatingDialogueOverlay } from './components/FloatingDialogueOverlay';
import { HistoryView } from './components/HistoryView';
import {
  buildHudMenuItems,
  DesktopMenuColumn,
  TopHudHeader,
} from './components/HolographicHud';
import { SettingsView } from './components/SettingsView';
import { OfflineIndicator } from './components/PWAInstallButton';
import {
  fetchProviderHealth,
  resetProviderCooldowns,
} from './core/aiProviderClient';
import { OUTFIT_CATALOG } from './core/avatarEngine';
import { useChatManager } from './core/chatManager';
import {
  loadAppearanceSettings,
  loadAppSettings,
  saveAppearanceSettings,
  saveAppSettings,
} from './core/conversationStore';
import { EXPRESSIONS_CATALOG } from './core/expressionsManager';
import {
  hasPickedDailyLookToday,
  markDailyLookPickedToday,
  pickDailyLookPreset,
} from './core/screenPerception';
import { useVoiceInput } from './core/voiceInput';
import { useWakeWord } from './core/useWakeWord';
import { ActivitiesPanel } from './dock/ActivitiesPanel';
import { ExpressionsPanel } from './dock/ExpressionsPanel';
import { MemoryPanel } from './dock/MemoryPanel';
import { PersonalityPanel } from './dock/PersonalityPanel';
import {
  DEFAULT_PERSONALITY,
  loadDockState,
  loadHomeChatMinimized,
  saveDockState,
  saveHomeChatMinimized,
  saveInterfaceAnimationsEnabled,
} from './storage/SettingsStorage';
import type {
  AppearancePatch,
  AppearanceSettings,
  AppSettings,
  ExpressionId,
  NavigationSection,
  OutfitId,
  PersonalityConfig,
  ProviderHealthStatus,
} from './types/mina';
import { wardrobeController } from './wardrobe/WardrobeController';

const VALID_SECTIONS: NavigationSection[] = [
  'home',
  'chat',
  'appearance',
  'expressions',
  'personality',
  'memory',
  'activities',
  'history',
  'settings',
];

export default function App() {
  const [activeSection, setActiveSection] = useState<NavigationSection>(() => {
    const saved = loadDockState();
    return VALID_SECTIONS.includes(saved as NavigationSection)
      ? (saved as NavigationSection)
      : 'home';
  });
  const [appearance, setAppearance] = useState<AppearanceSettings>(() =>
    loadAppearanceSettings()
  );
  const [settings, setSettings] = useState<AppSettings>(() =>
    loadAppSettings()
  );
  const [health, setHealth] = useState<ProviderHealthStatus | null>(null);
  const [draft, setDraft] = useState('');
  const [voiceInputError, setVoiceInputError] = useState<string | null>(null);
  const [sttStatusNotice, setSttStatusNotice] = useState<string | null>(null);
  const [roomBgError, setRoomBgError] = useState(false);
  const [homeChatMinimized, setHomeChatMinimized] = useState<boolean>(() =>
    loadHomeChatMinimized()
  );

  const applyAppearancePatch = (patch: AppearancePatch | Partial<AppearanceSettings>) => {
    setAppearance((prev) => {
      const normalized = wardrobeController.normalizeSelection(
        { ...prev, ...patch },
        prev
      );
      if (
        patch.outfitId !== undefined ||
        patch.outfitVariationId !== undefined ||
        patch.skinId !== undefined
      ) {
        chat.triggerTransitionAnimation();
      }
      return normalized;
    });
  };

  const refreshHealth = () => {
    fetchProviderHealth()
      .then((status) => setHealth(status))
      .catch(() => {
        // Tratado em Configurações
      });
  };

  const handleResetCooldowns = () => {
    resetProviderCooldowns()
      .then((status) => setHealth(status))
      .catch(() => {
        refreshHealth();
      });
  };

  const chat = useChatManager(settings, {
    appearance,
    activeSection,
    onApplyAppearancePatch: applyAppearancePatch,
    onProviderFailover: refreshHealth,
  });

  useEffect(() => {
    saveAppearanceSettings(appearance);
    saveInterfaceAnimationsEnabled(appearance.ambientMotion);
  }, [appearance]);

  useEffect(() => {
    saveAppSettings(settings);
  }, [settings]);

  useEffect(() => {
    if (settings.dailyAutoLook && !hasPickedDailyLookToday()) {
      const preset = pickDailyLookPreset(appearance.outfitId);
      setAppearance((prev) =>
        wardrobeController.normalizeSelection({ ...prev, ...preset }, prev)
      );
      markDailyLookPickedToday();
    }
  }, [settings.dailyAutoLook, appearance.outfitId]);

  useEffect(() => {
    saveDockState(activeSection);
  }, [activeSection]);

  useEffect(() => {
    saveHomeChatMinimized(homeChatMinimized);
  }, [homeChatMinimized]);

  useEffect(() => {
    let mounted = true;
    fetchProviderHealth()
      .then((status) => {
        if (mounted) {
          setHealth(status);
        }
      })
      .catch(() => {
        // Tratado em Configurações
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (activeSection === 'settings') {
      refreshHealth();
    }
  }, [activeSection]);

  useEffect(() => {
    setRoomBgError(false);
  }, [appearance.outfitId, appearance.skinId]);

  const activeExpression: ExpressionId =
    appearance.expressionOverride === 'auto'
      ? chat.autoExpression
      : appearance.expressionOverride;

  const expressionMeta = EXPRESSIONS_CATALOG[activeExpression];
  const outfit = OUTFIT_CATALOG[appearance.outfitId] ?? OUTFIT_CATALOG.delicate;
  const skinMeta = wardrobeController.getSkinMeta(appearance.skinId);

  const isMinaBusyForMic =
    chat.interactionState === 'thinking' ||
    Boolean(chat.streamingMessageId) ||
    chat.isSynthesizingVoice ||
    chat.isPlayingVoice;

  const voice = useVoiceInput({
    providerId: settings.activeProvider,
    sttMode: settings.sttMode,
    autoFallbackEnabled: settings.autoFallbackEnabled,
    isAssistantBusy: isMinaBusyForMic,
    onListeningChange: chat.setListeningState,
    onSttStatus: setSttStatusNotice,
    onError: (msg) => setVoiceInputError(msg),
    onTranscriptReady: async (transcript, meta) => {
      setVoiceInputError(null);
      if (meta?.fromHandsFree || settings.autoSendVoice) {
        await chat.sendMessage(transcript);
      } else {
        setDraft((prev) =>
          prev.trim() ? `${prev.trim()} ${transcript}` : transcript
        );
      }
    },
  });

  const wakeWord = useWakeWord({
    enabled: settings.wakeWordEnabled,
    paused:
      isMinaBusyForMic ||
      voice.handsFreeActive ||
      voice.voiceStatus !== 'idle',
    onError: (msg) => setVoiceInputError(msg),
    onWakeDetected: async (spokenText) => {
      setVoiceInputError(null);
      chat.triggerTransitionAnimation();
      await chat.sendMessage(spokenText);
    },
  });

  const handleToggleWakeWord = () => {
    setVoiceInputError(null);
    if (wakeWord.wakeStatus === 'needs_permission') {
      updateSettings({ wakeWordEnabled: true });
      void wakeWord.activateWithUserGesture(true);
      return;
    }
    const nextEnabled = !settings.wakeWordEnabled;
    updateSettings({ wakeWordEnabled: nextEnabled });
    if (nextEnabled) {
      void wakeWord.activateWithUserGesture(true);
    }
  };

  const updateAppearance = applyAppearancePatch;

  const updateSettings = (patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const updatePersonality = (patch: Partial<PersonalityConfig>) => {
    setSettings((prev) => ({
      ...prev,
      personality: { ...prev.personality, ...patch },
    }));
  };

  const handleToggleOutfit = () => {
    const order: OutfitId[] = [
      'delicate',
      'delicate-full',
      'futuristic',
      'futuristic-combat',
      'led-matrix',
    ];
    const currentIndex = order.indexOf(appearance.outfitId);
    const nextOutfit = order[(currentIndex + 1) % order.length];
    updateAppearance({ outfitId: nextOutfit });
  };

  const handleToggleSection = (section: NavigationSection) => {
    setActiveSection((prev) =>
      section !== 'home' && prev === section ? 'home' : section
    );
  };

  const handleSendFromBottomBar = async (text: string) => {
    setVoiceInputError(null);
    await chat.sendMessage(text);
  };

  const handleToggleMic = () => {
    setVoiceInputError(null);
    if (voice.voiceStatus === 'recording') {
      voice.stopAndTranscribe();
    } else if (
      chat.interactionState !== 'thinking' &&
      voice.voiceStatus !== 'transcribing'
    ) {
      void voice.startListening();
    }
  };

  const handleToggleHandsFree = () => {
    setVoiceInputError(null);
    void voice.toggleHandsFree();
  };

  const menuItems = buildHudMenuItems({
    activeSection,
    isListeningMic: voice.voiceStatus === 'recording',
    isHandsFreeActive: voice.handsFreeActive,
    onToggleSection: handleToggleSection,
    onTriggerVoiceChat: handleToggleHandsFree,
  });

  const bottomQuickMenuItems = menuItems.filter((item) =>
    ['chat', 'appearance', 'expressions', 'memory', 'settings'].includes(
      item.id
    )
  );

  const isDrawerSection = activeSection !== 'home';
  const isWideDrawer =
    activeSection === 'history' ||
    activeSection === 'appearance' ||
    activeSection === 'expressions' ||
    activeSection === 'personality' ||
    activeSection === 'memory' ||
    activeSection === 'activities' ||
    activeSection === 'settings';

  const showAmbientParticles =
    appearance.ambientMotion &&
    !settings.reducedMotion &&
    settings.characterQuality !== 'eco';

  return (
    <div className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-[#0B0818] text-[#F5F0FF]">
      {/* Camada 1: Cenário completo do quarto virtual com skin selecionada */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        {!roomBgError && (
          <img
            src={skinMeta.roomBgSrc ?? outfit.roomBgSrc}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            onError={() => setRoomBgError(true)}
            style={{ filter: skinMeta.roomFilter }}
            className="h-full w-full object-cover transition-all duration-500"
          />
        )}
        <div
          aria-hidden="true"
          className={`absolute inset-0 bg-gradient-to-b ${skinMeta.overlayGradient} transition-colors duration-500`}
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 transition-all duration-500"
          style={{
            background: `radial-gradient(circle at 50% 45%, ${expressionMeta.glowColor}, transparent 65%)`,
          }}
        />
        {showAmbientParticles && (
          <div aria-hidden="true" className="absolute inset-0 overflow-hidden">
            <span
              className="sakura-mote absolute left-[18%] top-[24%] h-1.5 w-1.5 rounded-full bg-[#F5A8D5]/75 blur-[0.5px]"
              style={{ animationDelay: '0s' }}
            />
            <span
              className="sakura-mote absolute right-[24%] top-[20%] h-2 w-2 rounded-full bg-[#C4A7FF]/65 blur-[1px]"
              style={{ animationDelay: '2.2s' }}
            />
            <span
              className="sakura-mote absolute left-[62%] top-[48%] h-1.5 w-1.5 rounded-full bg-[#F5A8D5]/55 blur-[0.5px]"
              style={{ animationDelay: '4.4s' }}
            />
          </div>
        )}
      </div>

      {/* Camada 2: Personagem Mina isolada via camada híbrida de renderização */}
      <CharacterViewport
        appearance={appearance}
        activeExpression={activeExpression}
        activeAnimation={chat.activeAnimation}
        interactionState={chat.interactionState}
        reducedMotion={settings.reducedMotion}
        characterQuality={settings.characterQuality}
        isDrawerSection={isDrawerSection}
        isWideDrawer={isWideDrawer}
        speechAmplitude={chat.speechAmplitude}
        mouthState={chat.mouthState}
      />

      {/* Camada 3: Interface holográfica preservada em 3 faixas sem colisões */}
      <div className="relative z-20 flex h-full w-full flex-col overflow-hidden">
        <TopHudHeader
          appearance={appearance}
          activeExpression={activeExpression}
          interactionState={chat.interactionState}
          voiceReplyEnabled={settings.voiceReplyEnabled}
          menuItems={menuItems}
          onGoHome={() => setActiveSection('home')}
          onToggleOutfit={handleToggleOutfit}
          onToggleVoiceReply={() =>
            updateSettings({ voiceReplyEnabled: !settings.voiceReplyEnabled })
          }
          onResetAutoExpression={() =>
            updateAppearance({ expressionOverride: 'auto' })
          }
        />

        {/* Área central: diálogos/painéis à esquerda + dock de funcionalidades à direita */}
        <main className="min-h-0 flex-1 flex items-stretch justify-between gap-4 px-3 sm:px-5 overflow-hidden">
          <div className="min-w-0 min-h-0 flex-1 flex flex-col overflow-hidden">
            {activeSection === 'home' && (
              <FloatingDialogueOverlay
                mode="bubble"
                messages={chat.messages}
                interactionState={chat.interactionState}
                streamingMessageId={chat.streamingMessageId}
                errorMessage={voiceInputError || chat.errorMessage}
                voiceOutputError={chat.voiceOutputError}
                infoNotice={sttStatusNotice || chat.activeProviderNotice}
                speakingMessageId={chat.speakingMessageId}
                isSynthesizingVoice={chat.isSynthesizingVoice}
                isPlayingVoice={chat.isPlayingVoice}
                isMinimized={homeChatMinimized}
                onToggleMinimize={() =>
                  setHomeChatMinimized((prev) => !prev)
                }
                onOpenChat={() => setActiveSection('chat')}
                onSendSuggestion={handleSendFromBottomBar}
                onRetry={chat.retryLastMessage}
                onClearConversation={chat.clearConversation}
                onDismissError={() => {
                  setVoiceInputError(null);
                  chat.dismissError();
                }}
                onReplayVoiceMessage={chat.replayVoiceMessage}
              />
            )}

            {activeSection === 'chat' && (
              <FloatingDialogueOverlay
                mode="drawer"
                messages={chat.messages}
                interactionState={chat.interactionState}
                streamingMessageId={chat.streamingMessageId}
                errorMessage={voiceInputError || chat.errorMessage}
                voiceOutputError={chat.voiceOutputError}
                infoNotice={sttStatusNotice || chat.activeProviderNotice}
                speakingMessageId={chat.speakingMessageId}
                isSynthesizingVoice={chat.isSynthesizingVoice}
                isPlayingVoice={chat.isPlayingVoice}
                onOpenChat={() => setActiveSection('chat')}
                onCollapseChat={() => setActiveSection('home')}
                onSendSuggestion={handleSendFromBottomBar}
                onRetry={chat.retryLastMessage}
                onClearConversation={chat.clearConversation}
                onDismissError={() => {
                  setVoiceInputError(null);
                  chat.dismissError();
                }}
                onReplayVoiceMessage={chat.replayVoiceMessage}
              />
            )}

            {isWideDrawer && (
              <div className="mina-scroll h-full min-h-0 w-full lg:max-w-[580px] xl:max-w-[640px] overflow-y-auto rounded-2xl pr-0.5">
                {activeSection === 'history' && (
                  <div className="rounded-2xl border border-[#C4A7FF]/22 bg-[#130C28]/82 p-4 sm:p-5 backdrop-blur-xl shadow-[0_18px_48px_rgba(8,5,18,0.65)]">
                    <HistoryView
                      messages={chat.messages}
                      savedSessions={chat.savedSessions}
                      persistenceEnabled={settings.persistenceEnabled}
                      onGoToChat={() => setActiveSection('chat')}
                      onClearConversation={chat.clearConversation}
                      onStartNewConversation={chat.startNewConversation}
                      onResumeSession={chat.resumeConversationSession}
                      onDeleteSession={chat.removeSavedSession}
                      onClearAllSessions={chat.clearAllSessions}
                    />
                  </div>
                )}

                {activeSection === 'appearance' && (
                  <AppearanceView
                    appearance={appearance}
                    selfVisionEnabled={settings.selfVisionEnabled}
                    dailyAutoLook={settings.dailyAutoLook}
                    onUpdateAppearance={updateAppearance}
                    onToggleSelfVision={(enabled) =>
                      updateSettings({ selfVisionEnabled: enabled })
                    }
                    onToggleDailyAutoLook={(enabled) =>
                      updateSettings({ dailyAutoLook: enabled })
                    }
                    onAskMinaPickLook={() => {
                      setActiveSection('chat');
                      void chat.sendMessage(
                        'Mina, olhe como você está agora e escolha o visual e a iluminação que você mais gosta para usar hoje!'
                      );
                    }}
                    onAskMinaCommentLook={() => {
                      setActiveSection('chat');
                      void chat.sendMessage(
                        'Mina, o que você está vendo na tela agora e o que acha da aparência que está usando?'
                      );
                    }}
                  />
                )}

                {activeSection === 'expressions' && (
                  <ExpressionsPanel
                    appearance={appearance}
                    activeExpression={activeExpression}
                    activeAnimation={chat.activeAnimation}
                    interactionState={chat.interactionState}
                    lastResolution={chat.lastExpressionResolution}
                    onUpdateAppearance={updateAppearance}
                  />
                )}

                {activeSection === 'personality' && (
                  <PersonalityPanel
                    settings={settings}
                    onUpdatePersonality={updatePersonality}
                    onResetPersonality={() =>
                      updateSettings({ personality: DEFAULT_PERSONALITY })
                    }
                  />
                )}

                {activeSection === 'memory' && (
                  <MemoryPanel
                    memoryFacts={chat.memoryFacts}
                    memoryEnabled={settings.memoryEnabled}
                    persistenceEnabled={settings.persistenceEnabled}
                    onToggleMemory={(enabled) =>
                      updateSettings({ memoryEnabled: enabled })
                    }
                    onTogglePersistence={(enabled) =>
                      updateSettings({ persistenceEnabled: enabled })
                    }
                    onAddFact={chat.addMemoryFact}
                    onRemoveFact={chat.removeMemoryFact}
                    onClearAllFacts={chat.clearAllMemoryFacts}
                  />
                )}

                {activeSection === 'activities' && (
                  <ActivitiesPanel
                    onStartConversationPrompt={async (prompt) => {
                      setActiveSection('chat');
                      await chat.sendMessage(prompt);
                    }}
                    onStartVoice={handleToggleMic}
                  />
                )}

                {activeSection === 'settings' && (
                  <div className="rounded-2xl border border-[#C4A7FF]/22 bg-[#130C28]/82 p-4 sm:p-5 backdrop-blur-xl shadow-[0_18px_48px_rgba(8,5,18,0.65)]">
                    <SettingsView
                      settings={settings}
                      appearance={appearance}
                      health={health}
                      wakeWordStatus={wakeWord.wakeStatus}
                      speakingMessageId={chat.speakingMessageId}
                      isSynthesizingVoice={chat.isSynthesizingVoice}
                      isPlayingVoice={chat.isPlayingVoice}
                      onPreviewVoice={chat.previewVoice}
                      onToggleWakeWord={handleToggleWakeWord}
                      onRefreshHealth={refreshHealth}
                      onResetCooldowns={handleResetCooldowns}
                      onUpdateSettings={updateSettings}
                      onUpdateAppearance={updateAppearance}
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          <DesktopMenuColumn items={menuItems} />
        </main>

        {/* Rodapé em fluxo: barra de mensagem e atalhos */}
        <footer className="shrink-0 px-3 pt-2 pb-3 sm:px-5 sm:pb-4">
          <BottomComposerBar
            voiceStatus={voice.voiceStatus}
            handsFreeActive={voice.handsFreeActive}
            handsFreePhase={voice.handsFreePhase}
            elapsedSeconds={voice.elapsedSeconds}
            audioLevel={voice.audioLevel}
            isMicSupported={voice.isSupported}
            isBusy={
              chat.interactionState === 'thinking' ||
              Boolean(chat.streamingMessageId)
            }
            wakeWordStatus={wakeWord.wakeStatus}
            onToggleWakeWord={handleToggleWakeWord}
            quickMenuItems={bottomQuickMenuItems}
            onSendMessage={handleSendFromBottomBar}
            onCancelGeneration={chat.cancelGeneration}
            onListeningChange={chat.setListeningState}
            onToggleMic={handleToggleMic}
            onCancelMic={voice.cancelListening}
            onStopAndSendMic={voice.stopAndTranscribe}
            onToggleHandsFree={handleToggleHandsFree}
            onStopHandsFree={voice.stopHandsFree}
            draft={draft}
            onDraftChange={setDraft}
          />
        </footer>
      </div>
      <OfflineIndicator />
    </div>
  );
}
