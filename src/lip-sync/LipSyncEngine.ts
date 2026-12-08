export type LipSyncMouthState = 'closed' | 'small' | 'medium' | 'open';

export interface LipSyncSnapshot {
  active: boolean;
  amplitude: number;
  mouthState: LipSyncMouthState;
  viseme?: string;
}

export function mapAmplitudeToMouthState(amplitude: number): LipSyncMouthState {
  if (amplitude < 0.06) return 'closed';
  if (amplitude < 0.24) return 'small';
  if (amplitude < 0.52) return 'medium';
  return 'open';
}

export interface LipSyncAdapter {
  readonly mode: 'amplitude' | 'viseme';
  analyze(amplitude: number): LipSyncSnapshot;
}

export class AudioAmplitudeLipSync implements LipSyncAdapter {
  readonly mode = 'amplitude' as const;

  analyze(amplitude: number): LipSyncSnapshot {
    const clamped = Math.max(0, Math.min(1, amplitude));
    return {
      active: clamped > 0.04,
      amplitude: clamped,
      mouthState: mapAmplitudeToMouthState(clamped),
    };
  }
}

export const defaultLipSyncEngine = new AudioAmplitudeLipSync();
