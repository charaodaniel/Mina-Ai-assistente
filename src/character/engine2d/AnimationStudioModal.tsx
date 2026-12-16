import { useEffect, useRef, useState } from 'react';
import {
  Download,
  Eye,
  EyeOff,
  Layers,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { EXPRESSIONS_CATALOG } from '../../core/expressionsManager';
import type { ExpressionId, OutfitId } from '../../types/mina';
import { BODY_PART_CATALOG, type BodyPartSlot } from './AssetManager';
import { exposeMinaGlobalAPI, sharedMinaController } from './MinaController';
import { MINA_OUTFIT_RIG_PRESETS, resolveOutfitRigPreset } from './OutfitRigPresets';
import type { BoneDefinition } from './Skeleton';
import type { AnimationClip } from './Timeline';

interface AnimationStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectAnimation?: (animName: string) => void;
  useSkeletal25DStage?: boolean;
  onToggleSkeletal25DStage?: (enabled: boolean) => void;
  currentOutfitId?: OutfitId;
}

type InspectorTab = 'bones' | 'layers' | 'api';

const STUDIO_EXPRESSIONS: ExpressionId[] = [
  'smiling',
  'happy',
  'normal',
  'curious',
  'shy',
  'surprised',
  'thoughtful',
  'sleepy',
  'affectionate',
];

export function AnimationStudioModal({
  isOpen,
  onClose,
  onSelectAnimation,
  useSkeletal25DStage = false,
  onToggleSkeletal25DStage,
  currentOutfitId,
}: AnimationStudioModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const draggingBoneRef = useRef<string | null>(null);

  const [clips, setClips] = useState<AnimationClip[]>(() =>
    sharedMinaController.animator.getClips()
  );
  const [activeClipId, setActiveClipId] = useState<string>('idle');
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [loopEnabled, setLoopEnabled] = useState<boolean>(true);
  const [speed, setSpeed] = useState<number>(1.0);
  const [playhead, setPlayhead] = useState<number>(0);
  const [duration, setDuration] = useState<number>(2.6);

  const [showSkeleton, setShowSkeleton] = useState<boolean>(true);
  const [naturalLife, setNaturalLife] = useState<boolean>(true);
  const [expression, setExpression] = useState<ExpressionId>('smiling');
  const [manualHeadYaw, setManualHeadYaw] = useState<number | null>(null);
  const [manualHeadPitch, setManualHeadPitch] = useState<number | null>(null);

  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('bones');
  const [bones, setBones] = useState<BoneDefinition[]>(() =>
    sharedMinaController.skeleton.getAllBones()
  );
  const [selectedBoneId, setSelectedBoneId] = useState<string>('head');
  const [modelPreset, setModelPreset] = useState<'delicate-png' | 'vector-25d'>(() =>
    sharedMinaController.getActivePreset()
  );
  const [activeOutfitId, setActiveOutfitId] = useState<Exclude<OutfitId, 'led-matrix'>>(() =>
    sharedMinaController.getActiveOutfitId()
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [, setRenderTick] = useState(0);

  const syncFromEngine = () => {
    setBones([...sharedMinaController.skeleton.getAllBones()]);
    setClips([...sharedMinaController.animator.getClips()]);
    setModelPreset(sharedMinaController.getActivePreset());
    setActiveOutfitId(sharedMinaController.getActiveOutfitId());
    setRenderTick((v) => v + 1);
  };

  useEffect(() => {
    exposeMinaGlobalAPI(sharedMinaController);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    sharedMinaController.attachCanvas(canvas, {
      transparentStage: false,
      showSkeleton,
    });
    sharedMinaController.playAnimation(activeClipId, 0.15);
    sharedMinaController.setExpression(expression);

    const targetOutfit = currentOutfitId
      ? resolveOutfitRigPreset(currentOutfitId).id
      : sharedMinaController.getActiveOutfitId();
    if (
      modelPreset === 'delicate-png' &&
      (sharedMinaController.getActiveOutfitId() !== targetOutfit ||
        !sharedMinaController.assets.hasAnyCustomImage())
    ) {
      void sharedMinaController.loadOutfitPreset(targetOutfit).then(() => {
        syncFromEngine();
      });
    }

    const renderer = sharedMinaController.getRenderer();
    renderer?.setShowSkeleton(showSkeleton);
    renderer?.setSelectedBoneId(selectedBoneId);

    sharedMinaController.startLoop((snap) => {
      setPlayhead(snap.time);
      setDuration(snap.duration);
      setIsPlaying(snap.isPlaying);
    });

    return () => {
      sharedMinaController.detachCanvas();
    };
  }, [isOpen]);

  useEffect(() => {
    const renderer = sharedMinaController.getRenderer();
    renderer?.setShowSkeleton(showSkeleton);
    renderer?.setSelectedBoneId(selectedBoneId);
  }, [showSkeleton, selectedBoneId]);

  if (!isOpen) return null;

  const activeClip =
    clips.find((c) => c.id === activeClipId) ??
    sharedMinaController.animator.getActiveClip();
  const selectedBone =
    bones.find((b) => b.id === selectedBoneId) ?? bones[0];
  const bindings = sharedMinaController.rigging.getAllBindings();
  const assetsInfo = sharedMinaController.assets.getAllAssets();

  const flashStatus = (msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => {
      setStatusMessage((curr) => (curr === msg ? null : curr));
    }, 3200);
  };

  const getCanvasCssCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const renderer = sharedMinaController.getRenderer();
    if (!renderer) return;
    const { x, y } = getCanvasCssCoords(e);
    const hit = renderer.hitTestJoint(x, y, 20);
    if (hit) {
      draggingBoneRef.current = hit.boneId;
      setSelectedBoneId(hit.boneId);
      renderer.setSelectedBoneId(hit.boneId);
      sharedMinaController.animator.pause();
      setIsPlaying(false);
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const boneId = draggingBoneRef.current;
    if (!boneId) return;
    const renderer = sharedMinaController.getRenderer();
    if (!renderer) return;
    const { x, y } = getCanvasCssCoords(e);
    const newAngle = renderer.solveBoneAngleFromCursor(
      sharedMinaController.animator,
      boneId,
      x,
      y
    );
    if (newAngle !== null) {
      sharedMinaController.animator.setBoneAngleManual(boneId, newAngle);
      setBones([...sharedMinaController.skeleton.getAllBones()]);
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (draggingBoneRef.current) {
      draggingBoneRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const handleSelectClip = (clipId: string) => {
    setActiveClipId(clipId);
    sharedMinaController.playAnimation(clipId, 0.25);
    setIsPlaying(true);
    onSelectAnimation?.(clipId);
  };

  const handleTogglePlay = () => {
    if (isPlaying) {
      sharedMinaController.animator.pause();
      setIsPlaying(false);
    } else {
      sharedMinaController.animator.resume();
      setIsPlaying(true);
    }
  };

  const handleToggleLoop = () => {
    const next = !loopEnabled;
    setLoopEnabled(next);
    sharedMinaController.animator.setLoop(next);
  };

  const handleChangeSpeed = (nextSpeed: number) => {
    setSpeed(nextSpeed);
    sharedMinaController.setSpeed(nextSpeed);
  };

  const handleScrub = (time: number) => {
    sharedMinaController.animator.pause();
    sharedMinaController.animator.seek(time);
    setPlayhead(time);
    setIsPlaying(false);
    setBones([...sharedMinaController.skeleton.getAllBones()]);
  };

  const handleBoneAngleSlider = (angle: number) => {
    if (!selectedBone) return;
    sharedMinaController.animator.pause();
    sharedMinaController.animator.setBoneAngleManual(selectedBone.id, angle);
    setIsPlaying(false);
    setBones([...sharedMinaController.skeleton.getAllBones()]);
  };

  const handleBoneLengthSlider = (length: number) => {
    if (!selectedBone) return;
    sharedMinaController.skeleton.setBoneProps(selectedBone.id, { length });
    setBones([...sharedMinaController.skeleton.getAllBones()]);
  };

  const handleBoneZOrder = (delta: number) => {
    if (!selectedBone) return;
    sharedMinaController.skeleton.setBoneProps(selectedBone.id, {
      zOrder: selectedBone.zOrder + delta,
    });
    setBones([...sharedMinaController.skeleton.getAllBones()]);
  };

  const handleAddChildBone = () => {
    const parent = selectedBone ?? bones[0];
    const newId = `extra_${Date.now().toString(36)}`;
    sharedMinaController.skeleton.addBone({
      id: newId,
      name: `Osso (${parent.name})`,
      parentId: parent.id,
      offsetX: 0,
      offsetY: 0,
      baseDir: parent.baseDir,
      length: 28,
      angle: 0.2,
      restAngle: 0.2,
      minAngle: -2.8,
      maxAngle: 2.8,
      zOrder: parent.zOrder + 1,
    });
    setSelectedBoneId(newId);
    syncFromEngine();
    flashStatus(`Osso "${newId}" conectado a ${parent.name}.`);
  };

  const handleRemoveBone = () => {
    if (!selectedBone || selectedBone.id === 'hips') return;
    const removedName = selectedBone.name;
    const ok = sharedMinaController.skeleton.removeBone(selectedBone.id);
    if (ok) {
      setSelectedBoneId('head');
      syncFromEngine();
      flashStatus(`Osso "${removedName}" removido.`);
    }
  };

  const handleCaptureKeyframe = () => {
    sharedMinaController.animator.captureKeyframeAtCurrentTime();
    syncFromEngine();
    flashStatus(`Keyframe gravado em ${playhead.toFixed(2)}s.`);
  };

  const handleDeleteKeyframe = () => {
    sharedMinaController.animator.deleteKeyframeAtCurrentTime();
    syncFromEngine();
    flashStatus(`Keyframe próximo a ${playhead.toFixed(2)}s removido.`);
  };

  const handleImportSlotPng = async (slot: BodyPartSlot, file: File) => {
    try {
      await sharedMinaController.importPartImage(slot, file);
      syncFromEngine();
      flashStatus(`Imagem PNG aplicada na parte "${slot}".`);
    } catch (err) {
      flashStatus(err instanceof Error ? err.message : 'Erro ao importar PNG.');
    }
  };

  const handleExportJson = () => {
    const json = sharedMinaController.exportJSON(true);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mina_rig_25d.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    flashStatus('Rig, esqueleto e animações exportados em JSON.');
  };

  const handleImportJsonFile = async (file: File) => {
    try {
      const text = await file.text();
      sharedMinaController.importJSON(text);
      syncFromEngine();
      flashStatus('Projeto JSON importado com sucesso.');
    } catch {
      flashStatus('JSON inválido ou incompatível.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#070411]/88 p-2 sm:p-4 backdrop-blur-md">
      <div className="relative flex h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-[#C4A7FF]/28 bg-[#100B20] shadow-[0_24px_90px_rgba(6,3,16,0.95)]">
        {/* Barra Superior */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#C4A7FF]/16 bg-[#160F2D]/95 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#F5A8D5]/30 bg-[#8B5CF6]/20 text-[#F5A8D5]">
              <Wand2 className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-sm sm:text-base font-bold text-[#F5F0FF]">
                Estúdio 2.5D da Mina · Esqueleto, Rigging e Timeline
              </h2>
              <p className="text-[11px] text-[#C4A7FF]/75">
                Arraste qualquer articulação no palco, teste o giro facial 2.5D, importe PNGs por camada e exporte JSON.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {statusMessage && (
              <span className="rounded-lg border border-[#F5A8D5]/40 bg-[#F5A8D5]/15 px-2.5 py-1 text-[11px] font-medium text-[#FCE7F3]">
                {statusMessage}
              </span>
            )}

            {onToggleSkeletal25DStage && (
              <button
                type="button"
                onClick={() => {
                  onToggleSkeletal25DStage(!useSkeletal25DStage);
                  if (!useSkeletal25DStage) {
                    onClose();
                  }
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  useSkeletal25DStage
                    ? 'border-emerald-400/55 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30'
                    : 'border-[#F5A8D5]/60 bg-[#F5A8D5]/22 text-white hover:bg-[#F5A8D5]/35'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5 text-[#F5A8D5]" />
                <span>
                  {useSkeletal25DStage ? 'No Palco Principal (Ativo)' : 'Aplicar no Palco Principal'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (modelPreset === 'delicate-png') {
                  sharedMinaController.loadVectorDefaultPreset();
                  syncFromEngine();
                  flashStatus('Modelo vetorial 2.5D ativado.');
                } else {
                  void sharedMinaController.loadDelicateCutoutPreset().then(() => {
                    syncFromEngine();
                    flashStatus('Modelo oficial Mina (23 PNGs cortados) carregado!');
                  });
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                modelPreset === 'delicate-png'
                  ? 'border-[#F5A8D5]/55 bg-[#F5A8D5]/20 text-[#FCE7F3]'
                  : 'border-[#C4A7FF]/25 bg-[#1B1336] text-[#E5DAFF]'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 text-[#F5A8D5]" />
              <span>{modelPreset === 'delicate-png' ? 'Mina PNG Cortada (23)' : 'Modelo Vetorial 2.5D'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSkeleton((s) => !s)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                showSkeleton
                  ? 'border-[#38BDF8]/55 bg-[#0EA5E9]/20 text-[#E0F2FE]'
                  : 'border-[#C4A7FF]/20 bg-[#1B1336] text-[#C4A7FF]/75 hover:text-white'
              }`}
            >
              {showSkeleton ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              <span>{showSkeleton ? 'Esqueleto Visível' : 'Esqueleto Oculto'}</span>
            </button>

            <button
              type="button"
              onClick={() => jsonInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#C4A7FF]/25 bg-[#1B1336] px-3 py-1.5 text-xs font-medium text-[#E5DAFF] hover:border-[#F5A8D5]/50 hover:text-white transition-colors"
            >
              <Upload className="h-3.5 w-3.5 text-[#C4A7FF]" />
              <span>Importar JSON</span>
            </button>
            <input
              ref={jsonInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleImportJsonFile(file);
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#F5A8D5]/45 bg-[#8B5CF6]/25 px-3 py-1.5 text-xs font-medium text-white hover:bg-[#8B5CF6]/40 transition-colors"
            >
              <Download className="h-3.5 w-3.5 text-[#F5A8D5]" />
              <span>Exportar JSON</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar estúdio de animação"
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#C4A7FF]/20 bg-[#1B1336] text-[#C4A7FF] hover:border-[#F5A8D5]/50 hover:text-white transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Barra de seleção rápida de modelos (todas as roupas PNG cortadas + Vetorial) */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-[#C4A7FF]/12 bg-[#120B25] px-3 py-2 sm:px-6">
          <span className="text-[11px] font-semibold text-[#C4A7FF]/75 mr-1 shrink-0">
            Modelo:
          </span>
          {(
            [
              'delicate',
              'trabalho',
              'dia-a-dia',
              'noite',
              'dormir',
              'delicate-full',
              'futuristic',
            ] as Exclude<OutfitId, 'led-matrix'>[]
          ).map((presetId) => {
            const preset = MINA_OUTFIT_RIG_PRESETS[presetId];
            const active = modelPreset === 'delicate-png' && activeOutfitId === presetId;
            return (
              <button
                key={presetId}
                type="button"
                onClick={() => {
                  void sharedMinaController.loadOutfitPreset(presetId).then(() => {
                    syncFromEngine();
                    flashStatus(`Modelo "${preset.label}" (23 PNGs) carregado!`);
                  });
                }}
                className={`whitespace-nowrap rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  active
                    ? 'border-[#F5A8D5]/65 bg-[#F5A8D5]/22 text-white'
                    : 'border-[#C4A7FF]/18 bg-[#1A1233] text-[#C4A7FF]/80 hover:text-white'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              sharedMinaController.loadVectorDefaultPreset();
              syncFromEngine();
              flashStatus('Modelo vetorial 2.5D ativado.');
            }}
            className={`whitespace-nowrap rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
              modelPreset === 'vector-25d'
                ? 'border-[#38BDF8]/60 bg-[#0EA5E9]/22 text-white'
                : 'border-[#C4A7FF]/18 bg-[#1A1233] text-[#C4A7FF]/80 hover:text-white'
            }`}
          >
            Vetorial 2.5D
          </button>
        </div>

        {/* Área Principal: Palco Central + Inspetor Lateral */}
        <div className="flex flex-1 min-h-0 flex-col overflow-y-auto lg:overflow-hidden lg:flex-row">
          {/* Coluna Esquerda/Central: Palco Canvas 2.5D + Controles Rápidos */}
          <div className="flex flex-col bg-[#0C071B] lg:flex-1 lg:min-h-0">
            {/* Barra rápida de expressões & giro 2.5D */}
            <div className="flex items-center justify-between gap-2 overflow-x-auto border-b border-[#C4A7FF]/12 bg-[#130C27]/85 px-3 py-2 sm:px-4">
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[11px] font-semibold text-[#C4A7FF]/75 mr-1">
                  Expressão:
                </span>
                {STUDIO_EXPRESSIONS.map((expr) => {
                  const meta = EXPRESSIONS_CATALOG[expr];
                  const active = expression === expr;
                  return (
                    <button
                      key={expr}
                      type="button"
                      onClick={() => {
                        setExpression(expr);
                        sharedMinaController.setExpression(expr);
                      }}
                      className={`whitespace-nowrap rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
                        active
                          ? 'border-[#F5A8D5]/60 bg-[#F5A8D5]/20 text-[#FCE7F3]'
                          : 'border-[#C4A7FF]/15 bg-[#1B1235] text-[#C4A7FF]/80 hover:text-white'
                      }`}
                    >
                      {meta?.label ?? expr}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  const next = !naturalLife;
                  setNaturalLife(next);
                  sharedMinaController.animator.setNaturalLifeEnabled(next);
                }}
                className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  naturalLife
                    ? 'border-[#C4A7FF]/40 bg-[#8B5CF6]/20 text-[#E9D5FF]'
                    : 'border-[#C4A7FF]/15 bg-[#1B1235] text-[#C4A7FF]/65'
                }`}
              >
                <Sparkles className="h-3 w-3 text-[#F5A8D5]" />
                <span>{naturalLife ? 'Vida: ON' : 'Vida: OFF'}</span>
              </button>
            </div>

            {/* Canvas 2.5D */}
            <div className="relative h-[330px] sm:h-[400px] lg:h-auto lg:flex-1 lg:min-h-[280px] shrink-0">
              <canvas
                ref={canvasRef}
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={handleCanvasPointerUp}
                onPointerCancel={handleCanvasPointerUp}
                className="h-full w-full cursor-grab active:cursor-grabbing touch-none"
              />

              {/* Controle discreto de Perspectiva 2.5D da cabeça (embaixo no celular, flutuante no desktop) */}
              <div className="hidden lg:block lg:absolute lg:bottom-3 lg:left-3 lg:w-80 rounded-2xl border border-[#C4A7FF]/22 bg-[#120C26]/88 p-3 backdrop-blur-md">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-semibold text-[#F5F0FF]">
                    Profundidade Facial 2.5D (Giro / Perspectiva)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setManualHeadYaw(null);
                      setManualHeadPitch(null);
                      sharedMinaController.setHeadLook(null, null);
                    }}
                    className="text-[10px] font-medium text-[#F5A8D5] hover:underline"
                  >
                    Seguir animação
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="flex justify-between text-[10px] text-[#C4A7FF]/80">
                      <span>Giro Lateral (Yaw)</span>
                      <span>{(manualHeadYaw ?? 0).toFixed(2)}</span>
                    </span>
                    <input
                      type="range"
                      min={-0.85}
                      max={0.85}
                      step={0.02}
                      value={manualHeadYaw ?? 0}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setManualHeadYaw(val);
                        sharedMinaController.setHeadLook(val, manualHeadPitch);
                      }}
                      className="w-full accent-[#F5A8D5]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="flex justify-between text-[10px] text-[#C4A7FF]/80">
                      <span>Inclinação (Pitch)</span>
                      <span>{(manualHeadPitch ?? 0).toFixed(2)}</span>
                    </span>
                    <input
                      type="range"
                      min={-0.5}
                      max={0.5}
                      step={0.02}
                      value={manualHeadPitch ?? 0}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setManualHeadPitch(val);
                        sharedMinaController.setHeadLook(manualHeadYaw, val);
                      }}
                      className="w-full accent-[#C4A7FF]"
                    />
                  </label>
                </div>
              </div>
            </div>

            {/* Barra de Profundidade Facial 2.5D dedicada para telas de celular */}
            <div className="lg:hidden border-t border-[#C4A7FF]/14 bg-[#120C26] px-3 py-2.5">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-semibold text-[#F5F0FF]">
                  Profundidade Facial 2.5D (Giro / Inclinação)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setManualHeadYaw(null);
                    setManualHeadPitch(null);
                    sharedMinaController.setHeadLook(null, null);
                  }}
                  className="text-[10px] font-medium text-[#F5A8D5] hover:underline"
                >
                  Auto
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-0.5">
                  <span className="flex justify-between text-[10px] text-[#C4A7FF]/80">
                    <span>Yaw</span>
                    <span>{(manualHeadYaw ?? 0).toFixed(2)}</span>
                  </span>
                  <input
                    type="range"
                    min={-0.85}
                    max={0.85}
                    step={0.02}
                    value={manualHeadYaw ?? 0}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setManualHeadYaw(val);
                      sharedMinaController.setHeadLook(val, manualHeadPitch);
                    }}
                    className="w-full accent-[#F5A8D5]"
                  />
                </label>
                <label className="block space-y-0.5">
                  <span className="flex justify-between text-[10px] text-[#C4A7FF]/80">
                    <span>Pitch</span>
                    <span>{(manualHeadPitch ?? 0).toFixed(2)}</span>
                  </span>
                  <input
                    type="range"
                    min={-0.5}
                    max={0.5}
                    step={0.02}
                    value={manualHeadPitch ?? 0}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setManualHeadPitch(val);
                      sharedMinaController.setHeadLook(manualHeadYaw, val);
                    }}
                    className="w-full accent-[#C4A7FF]"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Coluna Direita: Inspetor (Ossos, Camadas/PNG, API Mina) */}
          <aside className="flex w-full lg:w-[360px] shrink-0 flex-col border-t lg:border-t-0 lg:border-l border-[#C4A7FF]/16 bg-[#140E29] lg:min-h-0">
            <div className="grid grid-cols-3 border-b border-[#C4A7FF]/14 bg-[#181132]">
              <button
                type="button"
                onClick={() => setInspectorTab('bones')}
                className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold transition-colors ${
                  inspectorTab === 'bones'
                    ? 'border-b-2 border-[#F5A8D5] text-[#F5F0FF] bg-[#8B5CF6]/15'
                    : 'text-[#C4A7FF]/70 hover:text-white'
                }`}
              >
                <Sliders className="h-3.5 w-3.5" />
                <span>Ossos</span>
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab('layers')}
                className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold transition-colors ${
                  inspectorTab === 'layers'
                    ? 'border-b-2 border-[#F5A8D5] text-[#F5F0FF] bg-[#8B5CF6]/15'
                    : 'text-[#C4A7FF]/70 hover:text-white'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>Camadas & PNG</span>
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab('api')}
                className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold transition-colors ${
                  inspectorTab === 'api'
                    ? 'border-b-2 border-[#F5A8D5] text-[#F5F0FF] bg-[#8B5CF6]/15'
                    : 'text-[#C4A7FF]/70 hover:text-white'
                }`}
              >
                <Wand2 className="h-3.5 w-3.5" />
                <span>API Mina</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {inspectorTab === 'bones' && (
                <>
                  {/* Seletor rápido de ossos */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#C4A7FF]/70">
                        Hierarquia ({bones.length} ossos)
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleAddChildBone}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#C4A7FF]/25 bg-[#1D143B] px-2 py-1 text-[10px] font-medium text-[#E5DAFF] hover:border-[#F5A8D5]/50"
                        >
                          <Plus className="h-3 w-3" />
                          <span>Osso</span>
                        </button>
                        {selectedBone && selectedBone.id !== 'hips' && (
                          <button
                            type="button"
                            onClick={handleRemoveBone}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-400/25 bg-rose-500/10 px-2 py-1 text-[10px] font-medium text-rose-200 hover:bg-rose-500/25"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 max-h-40 overflow-y-auto pr-1">
                      {bones.map((bone) => (
                        <button
                          key={bone.id}
                          type="button"
                          onClick={() => setSelectedBoneId(bone.id)}
                          className={`truncate rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-medium transition-colors ${
                            selectedBoneId === bone.id
                              ? 'border-[#F5A8D5]/60 bg-[#F5A8D5]/18 text-[#F5F0FF]'
                              : 'border-[#C4A7FF]/12 bg-[#1A1235] text-[#C4A7FF]/78 hover:text-white'
                          }`}
                        >
                          {bone.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Propriedades do osso selecionado */}
                  {selectedBone && (
                    <div className="space-y-3 rounded-2xl border border-[#C4A7FF]/18 bg-[#1A1233] p-3.5">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-xs font-bold text-[#F5F0FF]">
                            {selectedBone.name}
                          </p>
                          <p className="text-[10px] text-[#C4A7FF]/70">
                            ID: {selectedBone.id} · Pai: {selectedBone.parentId ?? 'Raiz'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            sharedMinaController.animator.clearManualOverrides();
                            sharedMinaController.skeleton.resetToRest();
                            setBones([...sharedMinaController.skeleton.getAllBones()]);
                          }}
                          title="Voltar à pose neutra"
                          className="inline-flex items-center gap-1 rounded-lg border border-[#C4A7FF]/20 bg-[#120C24] px-2 py-1 text-[10px] font-medium text-[#C4A7FF] hover:text-white"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>Reset</span>
                        </button>
                      </div>

                      <label className="block space-y-1">
                        <span className="flex justify-between text-[11px] text-[#E5DAFF]">
                          <span>Ângulo (rad)</span>
                          <span className="font-mono text-[#F5A8D5]">
                            {selectedBone.angle.toFixed(2)}
                          </span>
                        </span>
                        <input
                          type="range"
                          min={selectedBone.minAngle}
                          max={selectedBone.maxAngle}
                          step={0.02}
                          value={selectedBone.angle}
                          onChange={(e) => handleBoneAngleSlider(Number(e.target.value))}
                          className="w-full accent-[#F5A8D5]"
                        />
                      </label>

                      <label className="block space-y-1">
                        <span className="flex justify-between text-[11px] text-[#E5DAFF]">
                          <span>Comprimento</span>
                          <span className="font-mono text-[#C4A7FF]">
                            {Math.round(selectedBone.length)} px
                          </span>
                        </span>
                        <input
                          type="range"
                          min={8}
                          max={120}
                          step={1}
                          value={selectedBone.length}
                          onChange={(e) => handleBoneLengthSlider(Number(e.target.value))}
                          className="w-full accent-[#C4A7FF]"
                        />
                      </label>

                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[11px] text-[#E5DAFF]">
                          Profundidade Z (Camada): <strong>{selectedBone.zOrder}</strong>
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleBoneZOrder(-1)}
                            className="rounded-md border border-[#C4A7FF]/20 bg-[#120C24] px-2 py-0.5 text-xs text-[#E5DAFF] hover:bg-[#8B5CF6]/30"
                          >
                            -
                          </button>
                          <button
                            type="button"
                            onClick={() => handleBoneZOrder(1)}
                            className="rounded-md border border-[#C4A7FF]/20 bg-[#120C24] px-2 py-0.5 text-xs text-[#E5DAFF] hover:bg-[#8B5CF6]/30"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}

              {inspectorTab === 'layers' && (
                <div className="space-y-2.5">
                  <div className="rounded-xl border border-[#F5A8D5]/25 bg-[#1D1338] p-2.5 space-y-2">
                    <p className="text-[11px] leading-relaxed text-[#E5DAFF]">
                      As <strong>23 partes cortadas em PNG transparente</strong> da Mina (incluindo olhos, boca, franja e tórax que sobe/desce na respiração) já estão carregadas no palco! Você pode baixar qualquer recorte no celular ou trocar por outra imagem.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        void sharedMinaController.loadOutfitPreset(activeOutfitId).then(() => {
                          syncFromEngine();
                          flashStatus('Todas as 23 partes PNG deste visual foram recarregadas.');
                        });
                      }}
                      className="w-full rounded-lg border border-[#F5A8D5]/45 bg-[#8B5CF6]/25 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#8B5CF6]/40 transition-colors"
                    >
                      Recarregar as 23 partes PNG deste modelo
                    </button>
                  </div>

                  {BODY_PART_CATALOG.map((part) => {
                    const binding = bindings.find((b) => b.slot === part.slot);
                    const asset = assetsInfo.find((a) => a.slot === part.slot);
                    return (
                      <div
                        key={part.slot}
                        className="rounded-xl border border-[#C4A7FF]/14 bg-[#191131] p-2.5 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[#F5F0FF]">
                              {part.label}
                            </p>
                            <p className="text-[10px] text-[#C4A7FF]/70">
                              Osso: {binding?.boneId ?? '-'} · Z: {binding?.zIndex ?? 0}
                              {asset?.loaded ? ' · PNG Carregado' : ' · Padrão Vetorial'}
                            </p>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {asset?.src && (
                              <a
                                href={asset.src}
                                download={`mina_${part.slot}.png`}
                                title={`Baixar PNG de ${part.label}`}
                                className="rounded-lg border border-[#C4A7FF]/22 bg-[#110B22] p-1.5 text-[#C4A7FF] hover:border-[#F5A8D5]/50 hover:text-white"
                              >
                                <Download className="h-3.5 w-3.5" />
                              </a>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                if (!binding) return;
                                sharedMinaController.rigging.updateBinding(part.slot, {
                                  visible: !binding.visible,
                                });
                                syncFromEngine();
                              }}
                              title="Mostrar/ocultar camada"
                              className="rounded-lg border border-[#C4A7FF]/20 bg-[#110B22] p-1.5 text-[#C4A7FF] hover:text-white"
                            >
                              {binding?.visible !== false ? (
                                <Eye className="h-3.5 w-3.5" />
                              ) : (
                                <EyeOff className="h-3.5 w-3.5 opacity-50" />
                              )}
                            </button>

                            <label className="cursor-pointer rounded-lg border border-[#F5A8D5]/35 bg-[#8B5CF6]/20 px-2 py-1 text-[10px] font-medium text-[#FCE7F3] hover:bg-[#8B5CF6]/35">
                              <span>PNG</span>
                              <input
                                type="file"
                                accept="image/png,image/webp"
                                className="hidden"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  if (file) void handleImportSlotPng(part.slot, file);
                                  e.target.value = '';
                                }}
                              />
                            </label>

                            {asset?.loaded && (
                              <button
                                type="button"
                                onClick={() => {
                                  sharedMinaController.assets.clearSlot(part.slot);
                                  syncFromEngine();
                                }}
                                title="Remover PNG desta parte"
                                className="rounded-lg border border-rose-400/30 bg-rose-500/15 px-1.5 py-1 text-[10px] text-rose-200"
                              >
                                ×
                              </button>
                            )}
                          </div>
                        </div>

                        {binding && (
                          <div className="flex items-center justify-between gap-2 text-[10px] text-[#C4A7FF]/75">
                            <select
                              value={binding.boneId}
                              onChange={(e) => {
                                sharedMinaController.rigging.bindSlotToBone(
                                  part.slot,
                                  e.target.value
                                );
                                syncFromEngine();
                              }}
                              className="rounded-md border border-[#C4A7FF]/20 bg-[#110B22] px-1.5 py-1 text-[10px] text-[#E5DAFF]"
                            >
                              {bones.map((b) => (
                                <option key={b.id} value={b.id}>
                                  Osso: {b.name}
                                </option>
                              ))}
                            </select>

                            <div className="flex items-center gap-1">
                              <span>Z:</span>
                              <button
                                type="button"
                                onClick={() => {
                                  sharedMinaController.rigging.updateBinding(part.slot, {
                                    zIndex: binding.zIndex - 1,
                                  });
                                  syncFromEngine();
                                }}
                                className="rounded border border-[#C4A7FF]/20 px-1.5 py-0.5 hover:bg-[#8B5CF6]/30"
                              >
                                -
                              </button>
                              <span className="w-5 text-center font-mono">{binding.zIndex}</span>
                              <button
                                type="button"
                                onClick={() => {
                                  sharedMinaController.rigging.updateBinding(part.slot, {
                                    zIndex: binding.zIndex + 1,
                                  });
                                  syncFromEngine();
                                }}
                                className="rounded border border-[#C4A7FF]/20 px-1.5 py-0.5 hover:bg-[#8B5CF6]/30"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {inspectorTab === 'api' && (
                <div className="space-y-3">
                  <p className="text-xs leading-relaxed text-[#C4A7FF]/80">
                    O controlador <code className="text-[#F5A8D5]">window.mina</code> desacopla o motor visual 2.5D da inteligência artificial. Teste os comandos diretos abaixo:
                  </p>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        sharedMinaController.playAnimation('wave');
                        sharedMinaController.setExpression('happy');
                        setActiveClipId('wave');
                        setExpression('happy');
                      }}
                      className="rounded-xl border border-[#F5A8D5]/35 bg-[#8B5CF6]/20 p-2.5 text-left text-[11px] font-medium text-[#F5F0FF] hover:bg-[#8B5CF6]/35"
                    >
                      mina.playAnimation(&quot;wave&quot;)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        sharedMinaController.playAnimation('idle');
                        sharedMinaController.setExpression('smiling');
                        setActiveClipId('idle');
                        setExpression('smiling');
                      }}
                      className="rounded-xl border border-[#C4A7FF]/20 bg-[#1B1235] p-2.5 text-left text-[11px] font-medium text-[#E5DAFF] hover:border-[#F5A8D5]/40"
                    >
                      mina.playAnimation(&quot;idle&quot;)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        sharedMinaController.setPose('sitting');
                        setActiveClipId('sitting');
                      }}
                      className="rounded-xl border border-[#C4A7FF]/20 bg-[#1B1235] p-2.5 text-left text-[11px] font-medium text-[#E5DAFF] hover:border-[#F5A8D5]/40"
                    >
                      mina.setPose(&quot;sitting&quot;)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        sharedMinaController.setExpression('happy');
                        setExpression('happy');
                      }}
                      className="rounded-xl border border-[#C4A7FF]/20 bg-[#1B1235] p-2.5 text-left text-[11px] font-medium text-[#E5DAFF] hover:border-[#F5A8D5]/40"
                    >
                      mina.setExpression(&quot;happy&quot;)
                    </button>
                  </div>

                  <div className="rounded-xl border border-[#C4A7FF]/14 bg-[#0D081C] p-3 font-mono text-[11px] leading-relaxed text-[#C4A7FF]/90">
                    <div>mina.playAnimation(&quot;wave&quot;)</div>
                    <div>mina.playAnimation(&quot;walk&quot;)</div>
                    <div>mina.setExpression(&quot;curious&quot;)</div>
                    <div>mina.setPose(&quot;sitting&quot;)</div>
                    <div>mina.setHeadLook(0.35, -0.1)</div>
                  </div>
                </div>
              )}
            </div>
          </aside>
        </div>

        {/* Barra Inferior: Timeline, Keyframes e Animações */}
        <footer className="border-t border-[#C4A7FF]/18 bg-[#160F2D] px-4 py-3 sm:px-6 space-y-2.5">
          {/* Seleção de Animação + Transporte */}
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:flex-wrap lg:pb-0">
              {clips.map((clip) => (
                <button
                  key={clip.id}
                  type="button"
                  onClick={() => handleSelectClip(clip.id)}
                  className={`shrink-0 whitespace-nowrap rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    activeClipId === clip.id
                      ? 'border-[#F5A8D5]/65 bg-[#8B5CF6]/30 text-white'
                      : 'border-[#C4A7FF]/18 bg-[#1E153D] text-[#C4A7FF]/80 hover:text-white'
                  }`}
                >
                  {clip.name}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleTogglePlay}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#F5A8D5]/45 bg-[#F5A8D5]/18 px-3.5 py-1.5 text-xs font-semibold text-[#FCE7F3] hover:bg-[#F5A8D5]/30"
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span>{isPlaying ? 'Pausar' : 'Reproduzir'}</span>
              </button>

              <button
                type="button"
                onClick={handleToggleLoop}
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  loopEnabled
                    ? 'border-[#C4A7FF]/45 bg-[#8B5CF6]/22 text-[#F5F0FF]'
                    : 'border-[#C4A7FF]/16 bg-[#1B1336] text-[#C4A7FF]/65'
                }`}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Loop</span>
              </button>

              <select
                value={speed}
                onChange={(e) => handleChangeSpeed(Number(e.target.value))}
                aria-label="Velocidade da animação"
                className="rounded-xl border border-[#C4A7FF]/22 bg-[#1B1336] px-2.5 py-1.5 text-xs font-medium text-[#E5DAFF]"
              >
                <option value={0.5}>0.5x</option>
                <option value={0.75}>0.75x</option>
                <option value={1}>1.0x</option>
                <option value={1.5}>1.5x</option>
                <option value={2}>2.0x</option>
              </select>

              <button
                type="button"
                onClick={handleCaptureKeyframe}
                className="inline-flex items-center gap-1 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/28"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Gravar Keyframe</span>
              </button>

              <button
                type="button"
                onClick={handleDeleteKeyframe}
                className="inline-flex items-center gap-1 rounded-xl border border-rose-400/25 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/25"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Linha do Tempo (Scrubber + Marcadores de Keyframe) */}
          <div className="flex items-center gap-3">
            <span className="w-16 shrink-0 font-mono text-[11px] text-[#E5DAFF]">
              {playhead.toFixed(2)}s
            </span>
            <div className="relative flex-1 flex items-center">
              <input
                type="range"
                min={0}
                max={Math.max(0.1, duration)}
                step={0.01}
                value={Math.min(duration, playhead)}
                onChange={(e) => handleScrub(Number(e.target.value))}
                className="w-full accent-[#F5A8D5]"
              />
              {/* Marcadores visuais dos keyframes */}
              <div className="pointer-events-none absolute inset-x-1 top-1/2 -translate-y-1/2">
                {activeClip?.keyframes.map((kf, idx) => {
                  const pct = duration > 0 ? (kf.time / duration) * 100 : 0;
                  return (
                    <span
                      key={`${kf.time}-${idx}`}
                      style={{ left: `${Math.min(100, Math.max(0, pct))}%` }}
                      className="absolute -top-3.5 h-2.5 w-2.5 -translate-x-1/2 rotate-45 border border-white/70 bg-[#F5A8D5]"
                    />
                  );
                })}
              </div>
            </div>
            <span className="w-16 shrink-0 text-right font-mono text-[11px] text-[#C4A7FF]/75">
              {duration.toFixed(2)}s
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}
