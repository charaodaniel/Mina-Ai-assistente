export type BodyPartSlot =
  | 'hairBack'
  | 'torso'
  | 'chest'
  | 'hips'
  | 'neck'
  | 'head'
  | 'face'
  | 'eyes'
  | 'mouth'
  | 'hairFront'
  | 'hairStrandL'
  | 'hairStrandR'
  | 'upperArmL'
  | 'forearmL'
  | 'handL'
  | 'upperArmR'
  | 'forearmR'
  | 'handR'
  | 'thighL'
  | 'shinL'
  | 'footL'
  | 'thighR'
  | 'shinR'
  | 'footR'
  | 'baseChest'
  | 'baseTorso'
  | 'baseHips'
  | 'baseUpperArmL'
  | 'baseUpperArmR'
  | 'baseForearmL'
  | 'baseForearmR'
  | 'baseThighL'
  | 'baseThighR'
  | 'baseShinL'
  | 'baseShinR';

export interface BodyPartAsset {
  slot: BodyPartSlot;
  label: string;
  src: string | null;
  naturalWidth: number;
  naturalHeight: number;
  loaded: boolean;
}

export const BODY_PART_CATALOG: Array<{ slot: BodyPartSlot; label: string }> = [
  { slot: 'head', label: 'Cabeça (Base)' },
  { slot: 'eyes', label: 'Olhos (Piscar & 2.5D)' },
  { slot: 'mouth', label: 'Boca (Fala & Expressão)' },
  { slot: 'hairFront', label: 'Franja & Presilhas' },
  { slot: 'hairBack', label: 'Cabelo (Fundo)' },
  { slot: 'hairStrandL', label: 'Mecha Esquerda' },
  { slot: 'hairStrandR', label: 'Mecha Direita' },
  { slot: 'neck', label: 'Pescoço & Gargantilha' },
  { slot: 'chest', label: 'Tórax / Busto (Respiração)' },
  { slot: 'torso', label: 'Tronco / Vestido' },
  { slot: 'hips', label: 'Quadril / Saia' },
  { slot: 'face', label: 'Rosto Combinado (Opcional)' },
  { slot: 'upperArmL', label: 'Braço Esquerdo' },
  { slot: 'forearmL', label: 'Antebraço Esquerdo' },
  { slot: 'handL', label: 'Mão Esquerda' },
  { slot: 'upperArmR', label: 'Braço Direito' },
  { slot: 'forearmR', label: 'Antebraço Direito' },
  { slot: 'handR', label: 'Mão Direita' },
  { slot: 'thighL', label: 'Coxa Esquerda' },
  { slot: 'shinL', label: 'Perna Esquerda' },
  { slot: 'footL', label: 'Pé Esquerdo' },
  { slot: 'thighR', label: 'Coxa Direita' },
  { slot: 'shinR', label: 'Perna Direita' },
  { slot: 'footR', label: 'Pé Direito' },
  // Camada base anatômica / Lingerie por baixo das roupas
  { slot: 'baseChest', label: 'Base / Lingerie Busto' },
  { slot: 'baseTorso', label: 'Base / Lingerie Tronco' },
  { slot: 'baseHips', label: 'Base / Lingerie Quadril' },
  { slot: 'baseThighL', label: 'Base Coxa Esquerda' },
  { slot: 'baseThighR', label: 'Base Coxa Direita' },
  { slot: 'baseShinL', label: 'Base Perna Esquerda' },
  { slot: 'baseShinR', label: 'Base Perna Direita' },
  { slot: 'baseUpperArmL', label: 'Base Braço Esquerdo' },
  { slot: 'baseUpperArmR', label: 'Base Braço Direito' },
  { slot: 'baseForearmL', label: 'Base Antebraço Esquerdo' },
  { slot: 'baseForearmR', label: 'Base Antebraço Direito' },
];

/**
 * Gerenciador de assets de partes independentes (PNG com alpha transparente).
 * Permite importar imagens por parte do corpo sem depender de imagens únicas esticadas.
 */
export class AssetManager {
  private assets: Map<BodyPartSlot, BodyPartAsset> = new Map();
  private images: Map<BodyPartSlot, HTMLImageElement> = new Map();

  constructor(initialSources?: Partial<Record<BodyPartSlot, string>>) {
    for (const entry of BODY_PART_CATALOG) {
      this.assets.set(entry.slot, {
        slot: entry.slot,
        label: entry.label,
        src: null,
        naturalWidth: 0,
        naturalHeight: 0,
        loaded: false,
      });
    }
    if (initialSources) {
      this.importSources(initialSources);
    }
  }

  async setSlotSource(slot: BodyPartSlot, src: string | null): Promise<void> {
    const meta = this.assets.get(slot);
    if (!meta) return;

    if (!src) {
      this.images.delete(slot);
      this.assets.set(slot, {
        ...meta,
        src: null,
        naturalWidth: 0,
        naturalHeight: 0,
        loaded: false,
      });
      return;
    }

    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        this.images.set(slot, img);
        this.assets.set(slot, {
          ...meta,
          src,
          naturalWidth: img.naturalWidth,
          naturalHeight: img.naturalHeight,
          loaded: true,
        });
        resolve();
      };
      img.onerror = () => {
        reject(new Error(`Falha ao carregar imagem da parte "${slot}".`));
      };
      img.src = src;
    });
  }

  async importFileForSlot(slot: BodyPartSlot, file: File): Promise<string> {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result);
        } else {
          reject(new Error('Arquivo inválido.'));
        }
      };
      reader.onerror = () => reject(new Error('Erro ao ler o arquivo PNG.'));
      reader.readAsDataURL(file);
    });

    await this.setSlotSource(slot, dataUrl);
    return dataUrl;
  }

  getImage(slot: BodyPartSlot): HTMLImageElement | null {
    const meta = this.assets.get(slot);
    if (!meta?.loaded) return null;
    return this.images.get(slot) ?? null;
  }

  getAssetInfo(slot: BodyPartSlot): BodyPartAsset | undefined {
    return this.assets.get(slot);
  }

  getAllAssets(): BodyPartAsset[] {
    return BODY_PART_CATALOG.map((entry) => this.assets.get(entry.slot)!);
  }

  hasAnyCustomImage(): boolean {
    for (const asset of this.assets.values()) {
      if (asset.loaded && asset.src) return true;
    }
    return false;
  }

  clearSlot(slot: BodyPartSlot): void {
    void this.setSlotSource(slot, null);
  }

  clearAll(): void {
    for (const entry of BODY_PART_CATALOG) {
      this.images.delete(entry.slot);
      this.assets.set(entry.slot, {
        slot: entry.slot,
        label: entry.label,
        src: null,
        naturalWidth: 0,
        naturalHeight: 0,
        loaded: false,
      });
    }
  }

  async importSources(sources: Partial<Record<BodyPartSlot, string>>): Promise<void> {
    const tasks: Array<Promise<void>> = [];
    for (const [slot, src] of Object.entries(sources)) {
      if (src) {
        tasks.push(this.setSlotSource(slot as BodyPartSlot, src));
      }
    }
    await Promise.allSettled(tasks);
  }

  toJSON(): Partial<Record<BodyPartSlot, string>> {
    const out: Partial<Record<BodyPartSlot, string>> = {};
    for (const [slot, asset] of this.assets.entries()) {
      if (asset.src) {
        out[slot] = asset.src;
      }
    }
    return out;
  }
}
