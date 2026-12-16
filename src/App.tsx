import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { ChevronLeft, ChevronRight, Compass } from 'lucide-react';
import { CharacterViewport } from './character/CharacterViewport';
import { AppearanceView } from './components/AppearanceView';
import { BottomComposerBar } from './components/BottomComposerBar';
import { hitTestMinaStage } from './components/CharacterSprite';
import { CodeMonitorPanel } from './components/CodeMonitorPanel';
import { FloatingDialogueOverlay } from './components/FloatingDialogueOverlay';
import { classifyInteractiveUiContext } from './core/touchInteractionEngine';
import { HistoryView } from './components/HistoryView';
import {
  buildHudMenuItems,
  DesktopMenuColumn,
  TopHudHeader,
} from './components/HolographicHud';
import { NotificationBanner } from './components/NotificationBanner';
import { SettingsView } from './components/SettingsView';
import { UsagePanel } from './components/UsagePanel';
import { OfflineIndicator } from './components/PWAInstallButton';
import {
  fetchProviderHealth,
  REGISTERED_PROVIDERS,
  resetProviderCooldowns,
} from './core/aiProviderClient';
import { OUTFIT_CATALOG } from './core/avatarEngine';
import { useChatManager } from './core/chatManager';
import {
  loadCodeWorkspaceState,
  saveCodeWorkspaceState,
  type PersistedCodeWorkspaceState,
} from './core/codeProjectArchive';
import {
  extractCodeSnapshotsFromMessages,
  type CodeWorkspaceSnapshot,
} from './core/codeWorkspace';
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
import { formatSettingsChangeSummary } from './core/minaCapabilities';
import {
  markAllNotificationsRead,
  pushMinaNotification,
  useNotificationCenter,
} from './core/notificationManager';
import { useVoiceInput } from './core/voiceInput';
import { useWakeWord } from './core/useWakeWord';
import { ActivitiesPanel } from './dock/ActivitiesPanel';
import { ExpressionsPanel } from './dock/ExpressionsPanel';
import { MemoryPanel } from './dock/MemoryPanel';
import { PersonalityPanel } from './dock/PersonalityPanel';
import { AnimationStudioModal } from './character/engine2d/AnimationStudioModal';
import { exposeMinaGlobalAPI } from './character/engine2d/MinaController';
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
  SettingsCommand,
  TouchImpulse,
} from './types/mina';
import {
  OUTFIT_VARIATIONS,
  resolveTimeLighting,
  wardrobeController,
} from './wardrobe/WardrobeController';

const VALID_SECTIONS: NavigationSection[] = [
  'home',
  'chat',
  'code',
  'appearance',
  'expressions',
  'personality',
  'memory',
  'activities',
  'history',
  'usage',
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
  const [selectedCodeMessageId, setSelectedCodeMessageId] = useState<string | null>(
    null
  );
  const [isCodeClosed, setIsCodeClosed] = useState(false);
  const [codeWorkspaceState, setCodeWorkspaceState] =
    useState<PersistedCodeWorkspaceState>(() => loadCodeWorkspaceState());
  const [isMonitorExpanded, setIsMonitorExpanded] = useState(false);
  const [touchImpulse, setTouchImpulse] = useState<TouchImpulse | null>(null);
  const [isAnimStudioOpen, setIsAnimStudioOpen] = useState(false);
  const [useSkeletal25DStage, setUseSkeletal25DStage] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('mina.skeletal25d.stage.v2') !== 'false';
    } catch {
      return true;
    }
  });

  const handleToggleSkeletal25DStage = (enabled: boolean) => {
    setUseSkeletal25DStage(enabled);
    try {
      window.localStorage.setItem('mina.skeletal25d.stage.v2', String(enabled));
    } catch {
      // Ignore storage error
    }
  };

  useEffect(() => {
    exposeMinaGlobalAPI();
  }, []);
  const [tapRipples, setTapRipples] = useState<
    Array<{ id: number; x: number; y: number; hitCharacter: boolean }>
  >([]);
  const [roomPanX, setRoomPanX] = useState<number>(0.5);
  const [roomOverflowPx, setRoomOverflowPx] = useState<number>(0);
  const [isPanningRoom, setIsPanningRoom] = useState<boolean>(false);
  const roomBgImgRef = useRef<HTMLImageElement | null>(null);
  const panVelocityRef = useRef<number>(0);
  const panInertiaRafRef = useRef<number>(0);
  const pointerDownRef = useRef<{
    id: number;
    x: number;
    y: number;
    lastX: number;
    lastTime: number;
    at: number;
    startPanX: number;
    isDraggingPan: boolean;
  } | null>(null);
  const touchSeqRef = useRef(0);
  const rippleTimersRef = useRef<number[]>([]);
  const { unreadCount } = useNotificationCenter();

  const appearanceRef = useRef(appearance);
  appearanceRef.current = appearance;

  const applyAppearancePatch = (patch: AppearancePatch | Partial<AppearanceSettings>) => {
    const prev = appearanceRef.current;
    const normalized = wardrobeController.normalizeSelection(
      { ...prev, ...patch },
      prev
    );
    setAppearance(normalized);

    if (
      patch.outfitId !== undefined ||
      patch.outfitVariationId !== undefined ||
      patch.skinId !== undefined
    ) {
      chat.triggerTransitionAnimation();
    }

    if (normalized.skinId !== prev.skinId) {
      const nextSkin = wardrobeController.getSkinMeta(normalized.skinId);
      const prevSkin = wardrobeController.getSkinMeta(prev.skinId);
      chat.recordActivity(
        'environment',
        `Foi para o ambiente ${nextSkin.label}`,
        `De ${prevSkin.label} para ${nextSkin.label}`,
        20_000
      );
    }

    if (
      normalized.outfitId !== prev.outfitId ||
      normalized.outfitVariationId !== prev.outfitVariationId
    ) {
      const outfitInfo = OUTFIT_CATALOG[normalized.outfitId] ?? OUTFIT_CATALOG.delicate;
      const varLabel =
        OUTFIT_VARIATIONS.find((v) => v.id === normalized.outfitVariationId)?.label ??
        normalized.outfitVariationId;
      chat.recordActivity(
        'outfit',
        `Trocou para o visual ${outfitInfo.name}`,
        `Variação: ${varLabel}`,
        20_000
      );
    }

    if (normalized.lightingMode !== prev.lightingMode && normalized.lightingMode) {
      chat.recordActivity(
        'environment',
        `Ajustou a iluminação do cenário (${normalized.lightingMode})`,
        undefined,
        20_000
      );
    }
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

  const applySettingsCommandFromMina = (cmd: SettingsCommand) => {
    const appPatch: Partial<AppSettings> = {};
    const personalityPatch: Partial<PersonalityConfig> = {};
    const appearancePatch: Partial<AppearanceSettings> = {};

    if (typeof cmd.voiceReplyEnabled === 'boolean') {
      appPatch.voiceReplyEnabled = cmd.voiceReplyEnabled;
    }
    if (cmd.voiceMode === 'local') {
      appPatch.voiceProvider = 'local';
      if (!settings.voiceName.startsWith('local:')) {
        appPatch.voiceName = 'local:F1';
      }
    } else if (cmd.voiceMode === 'cloud') {
      appPatch.voiceProvider = 'auto';
      if (settings.voiceName.startsWith('local:')) {
        appPatch.voiceName = 'Leda';
      }
    }
    if (cmd.voiceName) {
      appPatch.voiceName = cmd.voiceName;
      if (cmd.voiceName.startsWith('local:')) {
        appPatch.voiceProvider = 'local';
      } else if (settings.voiceProvider === 'local') {
        appPatch.voiceProvider = 'auto';
      }
    }
    if (typeof cmd.voiceVolume === 'number') {
      appPatch.voiceVolume = cmd.voiceVolume;
    }
    if (typeof cmd.localVoiceFallbackEnabled === 'boolean') {
      appPatch.localVoiceFallbackEnabled = cmd.localVoiceFallbackEnabled;
    }
    if (typeof cmd.avoidBrowserNarrator === 'boolean') {
      appPatch.avoidBrowserNarrator = cmd.avoidBrowserNarrator;
    }
    if (typeof cmd.autoSendVoice === 'boolean') {
      appPatch.autoSendVoice = cmd.autoSendVoice;
    }
    if (typeof cmd.wakeWordEnabled === 'boolean') {
      appPatch.wakeWordEnabled = cmd.wakeWordEnabled;
    }
    if (cmd.sttMode) {
      appPatch.sttMode = cmd.sttMode;
    }
    if (typeof cmd.memoryEnabled === 'boolean') {
      appPatch.memoryEnabled = cmd.memoryEnabled;
    }
    if (typeof cmd.persistenceEnabled === 'boolean') {
      appPatch.persistenceEnabled = cmd.persistenceEnabled;
    }
    if (typeof cmd.selfVisionEnabled === 'boolean') {
      appPatch.selfVisionEnabled = cmd.selfVisionEnabled;
    }
    if (typeof cmd.dailyAutoLook === 'boolean') {
      appPatch.dailyAutoLook = cmd.dailyAutoLook;
    }
    if (typeof cmd.webSearchEnabled === 'boolean') {
      appPatch.webSearchEnabled = cmd.webSearchEnabled;
    }
    if (typeof cmd.streamingEnabled === 'boolean') {
      appPatch.streamingEnabled = cmd.streamingEnabled;
    }
    if (typeof cmd.autoFallbackEnabled === 'boolean') {
      appPatch.autoFallbackEnabled = cmd.autoFallbackEnabled;
    }
    if (cmd.activeProvider) {
      appPatch.activeProvider = cmd.activeProvider;
    }
    if (cmd.characterQuality) {
      appPatch.characterQuality = cmd.characterQuality;
    }
    if (typeof cmd.reducedMotion === 'boolean') {
      appPatch.reducedMotion = cmd.reducedMotion;
    }

    if (cmd.temperament) personalityPatch.temperament = cmd.temperament;
    if (cmd.formality) personalityPatch.formality = cmd.formality;
    if (cmd.conciseness) personalityPatch.conciseness = cmd.conciseness;

    if (typeof cmd.ambientMotion === 'boolean') {
      appearancePatch.ambientMotion = cmd.ambientMotion;
    }
    if (typeof cmd.walkAnimationEnabled === 'boolean') {
      appearancePatch.walkAnimationEnabled = cmd.walkAnimationEnabled;
    }
    if (cmd.lightingMode) {
      appearancePatch.lightingMode = cmd.lightingMode;
    }
    if (cmd.poseMode) {
      appearancePatch.poseMode = cmd.poseMode;
    }

    if (
      Object.keys(appPatch).length > 0 ||
      Object.keys(personalityPatch).length > 0
    ) {
      setSettings((prev) => ({
        ...prev,
        ...appPatch,
        ...(Object.keys(personalityPatch).length > 0
          ? { personality: { ...prev.personality, ...personalityPatch } }
          : {}),
      }));
    }

    if (Object.keys(appearancePatch).length > 0) {
      setAppearance((prev) =>
        wardrobeController.normalizeSelection(
          { ...prev, ...appearancePatch },
          prev
        )
      );
    }

    if (cmd.openSection) {
      setActiveSection(cmd.openSection);
    }

    const summaryList = formatSettingsChangeSummary(cmd);
    if (summaryList.length > 0) {
      chat.recordActivity(
        'settings',
        `Configuração ajustada: ${summaryList[0]}`,
        summaryList.length > 1 ? summaryList.slice(1).join(' · ') : undefined,
        15_000
      );
      pushMinaNotification({
        title: 'Mina · Ajuste aplicado',
        body: summaryList.join(' · '),
        category: 'info',
        severity: 'info',
        notifyChat: false,
        tag: 'mina-settings-updated',
      });
    }
  };

  const chat = useChatManager(settings, {
    appearance,
    activeSection,
    onApplyAppearancePatch: applyAppearancePatch,
    onApplySettingsCommand: applySettingsCommandFromMina,
    onProviderFailover: refreshHealth,
    onCodeGenerated: (messageId) => {
      setIsCodeClosed(false);
      setSelectedCodeMessageId(messageId);
      setActiveSection('code');
    },
  });

  useEffect(() => {
    saveCodeWorkspaceState(codeWorkspaceState);
  }, [codeWorkspaceState]);

  const codeSnapshots = useMemo(() => {
    const raw = extractCodeSnapshotsFromMessages(
      chat.messages,
      chat.streamingMessageId
    );
    const deletedSnaps = new Set(codeWorkspaceState.deletedSnapshotIds);
    const deletedFiles = new Set(codeWorkspaceState.deletedFileIds);
    const filtered: CodeWorkspaceSnapshot[] = [];

    for (const snap of raw) {
      if (deletedSnaps.has(snap.id)) continue;
      const remainingFiles = snap.files.filter((f) => !deletedFiles.has(f.id));
      if (remainingFiles.length === 0) continue;
      filtered.push({
        ...snap,
        files: remainingFiles,
        isWebRenderable: remainingFiles.some((f) =>
          ['html', 'css', 'javascript', 'svg'].includes(f.language)
        ),
      });
    }
    return filtered;
  }, [
    chat.messages,
    chat.streamingMessageId,
    codeWorkspaceState.deletedSnapshotIds,
    codeWorkspaceState.deletedFileIds,
  ]);

  const openCodeFromBubble = (messageId: string) => {
    const targetSnapId = `monitor-${messageId}`;
    setCodeWorkspaceState((prev) => {
      const hasSnap = prev.deletedSnapshotIds.includes(targetSnapId);
      const hasFiles = prev.deletedFileIds.some((id) =>
        id.startsWith(`${messageId}-file-`)
      );
      if (!hasSnap && !hasFiles) return prev;
      return {
        ...prev,
        deletedSnapshotIds: prev.deletedSnapshotIds.filter(
          (id) => id !== targetSnapId
        ),
        deletedFileIds: prev.deletedFileIds.filter(
          (id) => !id.startsWith(`${messageId}-file-`)
        ),
      };
    });
    setIsCodeClosed(false);
    setSelectedCodeMessageId(messageId);
    setActiveSection('code');
  };

  const handleDeleteSnapshot = (snapshot: CodeWorkspaceSnapshot) => {
    setCodeWorkspaceState((prev) => {
      const nextOverrides = { ...prev.editedOverrides };
      for (const f of snapshot.files) {
        delete nextOverrides[f.id];
      }
      const deletedSnapshotIds = prev.deletedSnapshotIds.includes(snapshot.id)
        ? prev.deletedSnapshotIds
        : [...prev.deletedSnapshotIds, snapshot.id];
      return {
        ...prev,
        deletedSnapshotIds,
        editedOverrides: nextOverrides,
      };
    });
    if (selectedCodeMessageId === snapshot.messageId) {
      setSelectedCodeMessageId(null);
    }
  };

  const handleDeletePreviousSnapshots = (keepSnapshotId: string) => {
    setCodeWorkspaceState((prev) => {
      const nextOverrides = { ...prev.editedOverrides };
      const toDelete: string[] = [];
      for (const snap of codeSnapshots) {
        if (snap.id === keepSnapshotId) continue;
        toDelete.push(snap.id);
        for (const f of snap.files) {
          delete nextOverrides[f.id];
        }
      }
      if (toDelete.length === 0) return prev;
      const merged = Array.from(
        new Set([...prev.deletedSnapshotIds, ...toDelete])
      );
      return {
        ...prev,
        deletedSnapshotIds: merged,
        editedOverrides: nextOverrides,
      };
    });
  };

  const handleClearAllSnapshots = () => {
    setCodeWorkspaceState((prev) => {
      const nextOverrides = { ...prev.editedOverrides };
      const toDelete = codeSnapshots.map((s) => s.id);
      for (const snap of codeSnapshots) {
        for (const f of snap.files) {
          delete nextOverrides[f.id];
        }
      }
      return {
        ...prev,
        deletedSnapshotIds: Array.from(
          new Set([...prev.deletedSnapshotIds, ...toDelete])
        ),
        editedOverrides: nextOverrides,
      };
    });
    setSelectedCodeMessageId(null);
    setIsCodeClosed(false);
  };

  const handleDeleteCodeFile = (
    snapshot: CodeWorkspaceSnapshot,
    fileId: string
  ) => {
    const remainingCount = snapshot.files.filter((f) => f.id !== fileId).length;
    setCodeWorkspaceState((prev) => {
      const nextOverrides = { ...prev.editedOverrides };
      delete nextOverrides[fileId];
      const deletedFileIds = prev.deletedFileIds.includes(fileId)
        ? prev.deletedFileIds
        : [...prev.deletedFileIds, fileId];
      const deletedSnapshotIds =
        remainingCount === 0 && !prev.deletedSnapshotIds.includes(snapshot.id)
          ? [...prev.deletedSnapshotIds, snapshot.id]
          : prev.deletedSnapshotIds;
      return {
        ...prev,
        deletedFileIds,
        deletedSnapshotIds,
        editedOverrides: nextOverrides,
      };
    });
    if (remainingCount === 0 && selectedCodeMessageId === snapshot.messageId) {
      setSelectedCodeMessageId(null);
    }
  };

  const handleChangeFileCode = (fileId: string, nextCode: string) => {
    setCodeWorkspaceState((prev) => ({
      ...prev,
      editedOverrides: {
        ...prev.editedOverrides,
        [fileId]: nextCode,
      },
    }));
  };

  const handleResetFileCode = (fileId: string) => {
    setCodeWorkspaceState((prev) => {
      if (!(fileId in prev.editedOverrides)) return prev;
      const nextOverrides = { ...prev.editedOverrides };
      delete nextOverrides[fileId];
      return {
        ...prev,
        editedOverrides: nextOverrides,
      };
    });
  };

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
      const prev = appearanceRef.current;
      const normalized = wardrobeController.normalizeSelection(
        { ...prev, ...preset },
        prev
      );
      setAppearance(normalized);
      markDailyLookPickedToday();
      const outfitInfo = OUTFIT_CATALOG[normalized.outfitId] ?? OUTFIT_CATALOG.delicate;
      const skinInfo = wardrobeController.getSkinMeta(normalized.skinId);
      chat.recordActivity(
        'outfit',
        `Escolheu o visual diário automático: ${outfitInfo.name}`,
        `Ambiente: ${skinInfo.label}`,
        60_000
      );
    }
  }, [settings.dailyAutoLook, appearance.outfitId, chat.recordActivity]);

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
    return () => {
      for (const timerId of rippleTimersRef.current) {
        window.clearTimeout(timerId);
      }
      rippleTimersRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (activeSection === 'settings') {
      refreshHealth();
    }
  }, [activeSection]);

  const measureRoomOverflow = useCallback(() => {
    const img = roomBgImgRef.current;
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
    const natW = img?.naturalWidth || 1376;
    const natH = img?.naturalHeight || 768;
    const imgRatio = natW / Math.max(1, natH);
    const renderedWidth = Math.max(vw, vh * imgRatio);
    const overflow = Math.max(0, Math.round(renderedWidth - vw));
    setRoomOverflowPx(overflow);
    return overflow;
  }, []);

  useEffect(() => {
    measureRoomOverflow();
    const onResize = () => {
      measureRoomOverflow();
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
    };
  }, [measureRoomOverflow]);

  useEffect(() => {
    setRoomBgError(false);
    setRoomPanX(0.5);
  }, [appearance.outfitId, appearance.skinId]);

  useEffect(() => {
    return () => {
      if (panInertiaRafRef.current) {
        window.cancelAnimationFrame(panInertiaRafRef.current);
      }
    };
  }, []);

  const activeExpression: ExpressionId =
    appearance.expressionOverride === 'auto'
      ? chat.autoExpression
      : appearance.expressionOverride;

  const expressionMeta = EXPRESSIONS_CATALOG[activeExpression];
  const outfit = OUTFIT_CATALOG[appearance.outfitId] ?? OUTFIT_CATALOG.delicate;
  const skinMeta = wardrobeController.getSkinMeta(appearance.skinId);
  const timeLighting = resolveTimeLighting(appearance.lightingMode);

  const isMinaBusyForMic =
    chat.interactionState === 'thinking' ||
    Boolean(chat.streamingMessageId) ||
    chat.isSynthesizingVoice ||
    chat.isPlayingVoice;

  const pauseWakeWordRef = useRef<() => void>(() => {});

  const voice = useVoiceInput({
    providerId: settings.activeProvider,
    sttMode: settings.sttMode,
    autoFallbackEnabled: settings.autoFallbackEnabled,
    isAssistantBusy: isMinaBusyForMic,
    onBeforeStartVoice: () => {
      pauseWakeWordRef.current();
    },
    onListeningChange: chat.setListeningState,
    onSttStatus: setSttStatusNotice,
    onError: (msg) => setVoiceInputError(msg),
    onTranscriptReady: async (transcript, meta) => {
      setVoiceInputError(null);
      if (meta?.fromHandsFree || settings.autoSendVoice) {
        await chat.sendMessage(transcript);
      } else {
        setDraft((prev) => {
          const cleanPrev = prev.trim();
          const cleanNext = transcript.trim();
          if (!cleanPrev) return cleanNext;
          if (cleanPrev.toLowerCase().endsWith(cleanNext.toLowerCase())) {
            return cleanPrev;
          }
          return `${cleanPrev} ${cleanNext}`;
        });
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

  pauseWakeWordRef.current = wakeWord.pauseNow;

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
      'trabalho',
      'dia-a-dia',
      'noite',
      'dormir',
      'delicate',
      'delicate-full',
      'futuristic',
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

  const isInteractiveUiTarget = (target: EventTarget | null) => {
    if (!(target instanceof Element)) return false;
    return Boolean(
      target.closest(
        'button, a, input, textarea, select, label, [role="button"], [role="menuitem"], [role="switch"], [data-mina-ui="true"]'
      )
    );
  };

  const stopPanInertia = () => {
    if (panInertiaRafRef.current) {
      window.cancelAnimationFrame(panInertiaRafRef.current);
      panInertiaRafRef.current = 0;
    }
    setIsPanningRoom(false);
  };

  const startPanInertia = (initialVelocityPxPerMs: number, overflow: number) => {
    if (panInertiaRafRef.current) {
      window.cancelAnimationFrame(panInertiaRafRef.current);
      panInertiaRafRef.current = 0;
    }
    if (overflow <= 8 || Math.abs(initialVelocityPxPerMs) < 0.08) {
      setIsPanningRoom(false);
      return;
    }

    setIsPanningRoom(true);
    let vel = Math.max(-2.6, Math.min(2.6, initialVelocityPxPerMs));
    let lastTs = performance.now();

    const step = (now: number) => {
      const dt = Math.min(32, Math.max(4, now - lastTs));
      lastTs = now;
      vel *= Math.pow(0.92, dt / 16);

      if (Math.abs(vel) < 0.025) {
        panInertiaRafRef.current = 0;
        setIsPanningRoom(false);
        return;
      }

      let hitEdge = false;
      setRoomPanX((prev) => {
        const next = prev - (vel * dt) / overflow;
        if (next <= 0) {
          vel = 0;
          hitEdge = true;
          return 0;
        }
        if (next >= 1) {
          vel = 0;
          hitEdge = true;
          return 1;
        }
        return next;
      });

      if (!hitEdge && Math.abs(vel) >= 0.025) {
        panInertiaRafRef.current = window.requestAnimationFrame(step);
      } else {
        panInertiaRafRef.current = 0;
        setIsPanningRoom(false);
      }
    };

    panInertiaRafRef.current = window.requestAnimationFrame(step);
  };

  const handleStagePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (isInteractiveUiTarget(e.target)) {
      pointerDownRef.current = null;
      return;
    }
    if (activeSection !== 'home') return;
    stopPanInertia();
    panVelocityRef.current = 0;
    pointerDownRef.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      lastX: e.clientX,
      lastTime: performance.now(),
      at: Date.now(),
      startPanX: roomPanX,
      isDraggingPan: false,
    };
  };

  const handleStagePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const start = pointerDownRef.current;
    if (!start || start.id !== e.pointerId || activeSection !== 'home') return;

    const dxFromStart = e.clientX - start.x;
    const dyFromStart = e.clientY - start.y;

    if (!start.isDraggingPan) {
      if (
        roomOverflowPx > 8 &&
        Math.abs(dxFromStart) > 8 &&
        Math.abs(dxFromStart) >= Math.abs(dyFromStart) * 0.75
      ) {
        start.isDraggingPan = true;
        setIsPanningRoom(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Pointer capture pode falhar em navegadores móveis específicos
        }
      } else {
        return;
      }
    }

    const overflow = Math.max(1, roomOverflowPx);
    const nextPanX = Math.max(0, Math.min(1, start.startPanX - dxFromStart / overflow));
    const now = performance.now();
    const dt = Math.max(4, now - start.lastTime);
    const instantVel = (e.clientX - start.lastX) / dt;
    panVelocityRef.current = panVelocityRef.current * 0.45 + instantVel * 0.55;
    start.lastX = e.clientX;
    start.lastTime = now;
    setRoomPanX(nextPanX);
  };

  const handleStagePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const start = pointerDownRef.current;
    pointerDownRef.current = null;

    if (start?.isDraggingPan) {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {
          // Ignore release error
        }
      }
      if (!settings.reducedMotion) {
        startPanInertia(panVelocityRef.current, roomOverflowPx);
      } else {
        setIsPanningRoom(false);
      }
      return;
    }

    if (isInteractiveUiTarget(e.target)) {
      const targetEl = e.target instanceof Element ? e.target : null;
      const aria = targetEl?.closest('button')?.getAttribute('aria-label') ?? '';
      if (
        aria === 'Fechar reação espontânea' ||
        aria === 'Enviar mensagem' ||
        aria === 'Interromper geração'
      ) {
        return;
      }
      const uiMeta = classifyInteractiveUiContext(e.target);
      if (
        uiMeta &&
        uiMeta.uiContext !== 'mic' &&
        uiMeta.uiContext !== 'chat' &&
        chat.interactionState === 'idle'
      ) {
        touchSeqRef.current += 1;
        const nextId = touchSeqRef.current;
        const vw = Math.max(1, window.innerWidth);
        const vh = Math.max(1, window.innerHeight);
        setTouchImpulse({
          id: nextId,
          region: 'ui',
          u: Math.max(0, Math.min(1, e.clientX / vw)),
          v: Math.max(0, Math.min(1, e.clientY / vh)),
          clientX: e.clientX,
          clientY: e.clientY,
          timestamp: Date.now(),
        });
        chat.triggerTouchReaction('ui', uiMeta);
      }
      return;
    }

    if (!start || start.id !== e.pointerId || activeSection !== 'home') return;

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (dx * dx + dy * dy > 100 || Date.now() - start.at > 650) {
      return;
    }

    const hit = hitTestMinaStage(e.clientX, e.clientY);
    touchSeqRef.current += 1;
    const nextId = touchSeqRef.current;

    setTouchImpulse({
      id: nextId,
      region: hit.region,
      u: hit.u,
      v: hit.v,
      clientX: e.clientX,
      clientY: e.clientY,
      timestamp: Date.now(),
    });

    if (!settings.reducedMotion) {
      setTapRipples((prev) => [
        ...prev.slice(-3),
        {
          id: nextId,
          x: e.clientX,
          y: e.clientY,
          hitCharacter: hit.hitCharacter,
        },
      ]);
      const timerId = window.setTimeout(() => {
        setTapRipples((prev) => prev.filter((item) => item.id !== nextId));
      }, 560);
      rippleTimersRef.current.push(timerId);
    }

    chat.triggerTouchReaction(hit.region);
  };

  const menuItems = buildHudMenuItems({
    activeSection,
    isListeningMic: voice.voiceStatus === 'recording',
    isHandsFreeActive: voice.handsFreeActive,
    onToggleSection: handleToggleSection,
    onTriggerVoiceChat: handleToggleHandsFree,
  });

  const bottomQuickMenuItems = menuItems.filter((item) =>
    ['chat', 'code', 'appearance', 'expressions', 'memory', 'settings'].includes(
      item.id
    )
  );

  const isDrawerSection = activeSection !== 'home';
  const isWideDrawer =
    activeSection === 'code' ||
    activeSection === 'history' ||
    activeSection === 'appearance' ||
    activeSection === 'expressions' ||
    activeSection === 'personality' ||
    activeSection === 'memory' ||
    activeSection === 'activities' ||
    activeSection === 'usage' ||
    activeSection === 'settings';

  const showAmbientParticles =
    appearance.ambientMotion &&
    !settings.reducedMotion &&
    settings.characterQuality !== 'eco';

  const effectiveRoomPanX = activeSection === 'home' ? roomPanX : 0.5;
  const roomPanOffsetPx = (0.5 - effectiveRoomPanX) * roomOverflowPx * 0.88;

  return (
    <div className="fixed inset-0 flex h-full w-full flex-col overflow-hidden bg-[#0B0818] text-[#F5F0FF]">
      {/* Camada 1: Cenário completo do quarto virtual com skin selecionada */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        {!roomBgError && (
          <img
            ref={roomBgImgRef}
            src={skinMeta.roomBgSrc ?? outfit.roomBgSrc}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            onLoad={() => measureRoomOverflow()}
            onError={() => setRoomBgError(true)}
            style={{
              filter: `${skinMeta.roomFilter} ${timeLighting.cssFilter}`,
              objectPosition: `${(effectiveRoomPanX * 100).toFixed(2)}% 50%`,
            }}
            className={`h-full w-full object-cover ${
              isPanningRoom ? '' : 'transition-all duration-300 ease-out'
            }`}
          />
        )}
        <div
          aria-hidden="true"
          className={`absolute inset-0 bg-gradient-to-b ${skinMeta.overlayGradient} transition-colors duration-500`}
        />
        <div
          aria-hidden="true"
          className={`absolute inset-0 bg-gradient-to-b ${timeLighting.tintClass} transition-colors duration-500`}
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 transition-all duration-500"
          style={{
            background: `radial-gradient(circle at ${(50 + (0.5 - effectiveRoomPanX) * 45).toFixed(1)}% 45%, ${expressionMeta.glowColor}, transparent 65%)`,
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
        temperament={settings.personality.temperament}
        reducedMotion={settings.reducedMotion}
        characterQuality={settings.characterQuality}
        isDrawerSection={isDrawerSection}
        isWideDrawer={isWideDrawer}
        isCodeMonitor={activeSection === 'code'}
        isMonitorExpanded={isMonitorExpanded}
        speechAmplitude={chat.speechAmplitude}
        listeningAudioLevel={
          voice.voiceStatus === 'recording' || voice.handsFreeActive
            ? voice.audioLevel
            : 0
        }
        mouthState={chat.mouthState}
        touchImpulse={touchImpulse}
        useSkeletal25DStage={useSkeletal25DStage}
        isAnimStudioOpen={isAnimStudioOpen}
        roomPanOffsetPx={roomPanOffsetPx}
        isPanningRoom={isPanningRoom}
      />

      {/* Ondas visuais transitórias do toque no cenário ou na Mina */}
      {tapRipples.map((ripple) => (
        <span
          key={ripple.id}
          aria-hidden="true"
          style={{ left: ripple.x, top: ripple.y }}
          className={`mina-touch-ripple pointer-events-none fixed z-15 h-12 w-12 rounded-full border ${
            ripple.hitCharacter
              ? 'border-[#F5A8D5]/75 bg-[#F5A8D5]/18 shadow-[0_0_20px_rgba(245,168,213,0.45)]'
              : 'border-[#C4A7FF]/60 bg-[#C4A7FF]/12 shadow-[0_0_16px_rgba(196,167,255,0.3)]'
          }`}
        />
      ))}

      {/* Camada 3: Interface holográfica preservada em 3 faixas sem colisões */}
      <div
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerUp}
        onPointerCancel={() => {
          pointerDownRef.current = null;
          setIsPanningRoom(false);
        }}
        className={`relative z-20 flex h-full w-full flex-col overflow-hidden ${
          activeSection === 'home' && roomOverflowPx > 8
            ? 'touch-pan-y select-none'
            : ''
        }`}
      >
        <TopHudHeader
          appearance={appearance}
          activeExpression={activeExpression}
          interactionState={chat.interactionState}
          voiceReplyEnabled={settings.voiceReplyEnabled}
          unreadNotifications={unreadCount}
          menuItems={menuItems}
          onGoHome={() => setActiveSection('home')}
          onOpenNotifications={() => {
            markAllNotificationsRead();
            setActiveSection('usage');
          }}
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
            {activeSection === 'home' && roomOverflowPx > 24 && (
              <div
                data-mina-ui="true"
                className="mt-1 flex items-center gap-1.5 self-center lg:self-start rounded-xl border border-[#C4A7FF]/22 bg-[#120C24]/68 px-2 py-1 backdrop-blur-md shadow-[0_6px_20px_rgba(8,5,18,0.45)]"
              >
                <button
                  type="button"
                  aria-label="Olhar para a esquerda do cenário"
                  disabled={roomPanX <= 0.01}
                  onClick={() => {
                    stopPanInertia();
                    setRoomPanX((p) => Math.max(0, Number((p - 0.28).toFixed(2))));
                  }}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-lg text-[#E5DAFF] transition-colors hover:bg-[#8B5CF6]/28 disabled:opacity-30"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    stopPanInertia();
                    setRoomPanX(0.5);
                  }}
                  title="Arraste para os lados na tela para explorar o cenário completo"
                  className="flex items-center gap-1.5 rounded-lg px-2 py-0.5 text-[11px] font-medium text-[#E5DAFF]/90 hover:bg-[#8B5CF6]/20"
                >
                  <Compass className="h-3 w-3 text-[#F5A8D5]" aria-hidden="true" />
                  <span className="relative h-1.5 w-14 overflow-hidden rounded-full bg-white/15">
                    <span
                      style={{ left: `${Math.max(8, Math.min(92, roomPanX * 100))}%` }}
                      className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#F5A8D5] shadow-[0_0_6px_rgba(245,168,213,0.9)]"
                    />
                  </span>
                  {Math.abs(roomPanX - 0.5) > 0.06 && (
                    <span className="text-[10px] text-[#F5A8D5]">Centro</span>
                  )}
                </button>

                <button
                  type="button"
                  aria-label="Olhar para a direita do cenário"
                  disabled={roomPanX >= 0.99}
                  onClick={() => {
                    stopPanInertia();
                    setRoomPanX((p) => Math.min(1, Number((p + 0.28).toFixed(2))));
                  }}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-lg text-[#E5DAFF] transition-colors hover:bg-[#8B5CF6]/28 disabled:opacity-30"
                >
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            {activeSection === 'home' && (
              <FloatingDialogueOverlay
                mode="bubble"
                messages={chat.messages}
                interactionState={chat.interactionState}
                streamingMessageId={chat.streamingMessageId}
                spontaneousReaction={chat.spontaneousReaction}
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
                onDismissSpontaneousReaction={chat.dismissSpontaneousReaction}
                onReplayVoiceMessage={chat.replayVoiceMessage}
                onOpenCodeMonitor={openCodeFromBubble}
                onOpenPhoneBridgeSettings={() => setActiveSection('settings')}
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
                onOpenCodeMonitor={openCodeFromBubble}
                onOpenPhoneBridgeSettings={() => setActiveSection('settings')}
                responseConciseness={settings.personality.conciseness}
                onChangeConciseness={(conciseness) =>
                  updatePersonality({ conciseness })
                }
              />
            )}

            {isWideDrawer && (
              <div
                data-mina-ui="true"
                className={`mina-scroll h-full min-h-0 w-full rounded-2xl pr-0.5 ${
                  activeSection === 'code'
                    ? `overflow-hidden ${
                        isMonitorExpanded
                          ? 'lg:max-w-[min(940px,calc(100vw-276px))]'
                          : 'lg:max-w-[660px] xl:max-w-[740px]'
                      }`
                    : 'lg:max-w-[580px] xl:max-w-[640px] overflow-y-auto'
                }`}
              >
                {activeSection === 'code' && (
                  <CodeMonitorPanel
                    snapshots={codeSnapshots}
                    selectedMessageId={selectedCodeMessageId}
                    isCodeClosed={isCodeClosed}
                    onSelectMessageId={(msgId) => {
                      setIsCodeClosed(false);
                      setSelectedCodeMessageId(msgId);
                    }}
                    onCloseCode={() => {
                      setIsCodeClosed(true);
                      setSelectedCodeMessageId(null);
                    }}
                    onDeleteSnapshot={handleDeleteSnapshot}
                    onDeletePreviousSnapshots={handleDeletePreviousSnapshots}
                    onClearAllSnapshots={handleClearAllSnapshots}
                    onDeleteFile={handleDeleteCodeFile}
                    editedOverrides={codeWorkspaceState.editedOverrides}
                    onChangeFileCode={handleChangeFileCode}
                    onResetFileCode={handleResetFileCode}
                    isExpanded={isMonitorExpanded}
                    onToggleExpanded={() => setIsMonitorExpanded((prev) => !prev)}
                    onClose={() => setActiveSection('home')}
                    onOpenChat={() => setActiveSection('chat')}
                    onRequestCodeSample={async (prompt) => {
                      setIsCodeClosed(false);
                      await chat.sendMessage(prompt);
                    }}
                  />
                )}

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
                    onOpenAnimStudio={() => setIsAnimStudioOpen(true)}
                    useSkeletal25DStage={useSkeletal25DStage}
                    onToggleSkeletal25DStage={handleToggleSkeletal25DStage}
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
                    currentEnvironmentId={appearance.skinId}
                    onVisitEnvironment={(skinId, outfitId) =>
                      applyAppearancePatch(
                        outfitId ? { skinId, outfitId } : { skinId }
                      )
                    }
                    onStartConversationPrompt={async (prompt, activityTitle) => {
                      chat.recordActivity(
                        'activity',
                        activityTitle
                          ? `Iniciou atividade "${activityTitle}"`
                          : 'Iniciou interação pelo painel de Atividades',
                        prompt.slice(0, 120),
                        20_000
                      );
                      setActiveSection('chat');
                      await chat.sendMessage(prompt);
                    }}
                    onStartVoice={handleToggleMic}
                    onOpenPhoneBridgeSettings={() => setActiveSection('settings')}
                  />
                )}

                {activeSection === 'usage' && (
                  <UsagePanel
                    activeProviderLabel={
                      health?.providers?.find(
                        (p) => p.id === settings.activeProvider
                      )?.label ??
                      REGISTERED_PROVIDERS.find(
                        (p) => p.id === settings.activeProvider
                      )?.label
                    }
                    onAskMinaAboutUsage={() => {
                      setActiveSection('chat');
                      void chat.sendMessage(
                        'Mina, pode me resumir como está o nosso gasto de tokens e requisições na API entre consultas, voz e transcrição?'
                      );
                    }}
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
                      onOpenUsage={() => setActiveSection('usage')}
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          <DesktopMenuColumn items={menuItems} />
        </main>

        {/* Rodapé em fluxo: barra de mensagem e atalhos */}
        <footer
          data-mina-ui="true"
          className="shrink-0 px-2.5 pt-1.5 pb-[max(0.65rem,env(safe-area-inset-bottom))] sm:px-5 sm:pt-2 sm:pb-[max(1rem,env(safe-area-inset-bottom))]"
        >
          <BottomComposerBar
            voiceStatus={voice.voiceStatus}
            handsFreeActive={voice.handsFreeActive}
            handsFreePhase={voice.handsFreePhase}
            elapsedSeconds={voice.elapsedSeconds}
            audioLevel={voice.audioLevel}
            liveTranscript={voice.liveTranscript}
            sttMode={settings.sttMode}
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
      <NotificationBanner
        onOpenUsage={() => {
          markAllNotificationsRead();
          setActiveSection('usage');
        }}
      />
      <OfflineIndicator />
      <AnimationStudioModal
        isOpen={isAnimStudioOpen}
        onClose={() => setIsAnimStudioOpen(false)}
        useSkeletal25DStage={useSkeletal25DStage}
        onToggleSkeletal25DStage={handleToggleSkeletal25DStage}
        currentOutfitId={appearance.outfitId}
      />
    </div>
  );
}
