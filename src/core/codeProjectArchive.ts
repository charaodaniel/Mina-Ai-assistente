export interface CodeArchiveEntry {
  name: string;
  content: string;
}

export interface PersistedCodeWorkspaceState {
  deletedSnapshotIds: string[];
  deletedFileIds: string[];
  editedOverrides: Record<string, string>;
}

const CODE_WORKSPACE_STORAGE_KEY = 'mina_code_workspace_state_v1';

export function loadCodeWorkspaceState(): PersistedCodeWorkspaceState {
  try {
    const raw = window.localStorage.getItem(CODE_WORKSPACE_STORAGE_KEY);
    if (!raw) {
      return {
        deletedSnapshotIds: [],
        deletedFileIds: [],
        editedOverrides: {},
      };
    }
    const parsed = JSON.parse(raw) as Partial<PersistedCodeWorkspaceState>;
    return {
      deletedSnapshotIds: Array.isArray(parsed.deletedSnapshotIds)
        ? parsed.deletedSnapshotIds.filter(
            (id): id is string => typeof id === 'string'
          )
        : [],
      deletedFileIds: Array.isArray(parsed.deletedFileIds)
        ? parsed.deletedFileIds.filter(
            (id): id is string => typeof id === 'string'
          )
        : [],
      editedOverrides:
        parsed.editedOverrides && typeof parsed.editedOverrides === 'object'
          ? Object.fromEntries(
              Object.entries(parsed.editedOverrides).filter(
                (entry): entry is [string, string] =>
                  typeof entry[0] === 'string' && typeof entry[1] === 'string'
              )
            )
          : {},
    };
  } catch {
    return {
      deletedSnapshotIds: [],
      deletedFileIds: [],
      editedOverrides: {},
    };
  }
}

export function saveCodeWorkspaceState(
  state: PersistedCodeWorkspaceState
): void {
  try {
    window.localStorage.setItem(
      CODE_WORKSPACE_STORAGE_KEY,
      JSON.stringify({
        deletedSnapshotIds: state.deletedSnapshotIds.slice(-120),
        deletedFileIds: state.deletedFileIds.slice(-240),
        editedOverrides: state.editedOverrides,
      })
    );
  } catch {
    // Ignora falha de armazenamento em modo privado
  }
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function computeCrc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function getDosDateAndTime(date: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, date.getFullYear());
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = Math.floor(date.getSeconds() / 2);

  const dosTime = (hours << 11) | (minutes << 5) | seconds;
  const dosDate = ((year - 1980) << 9) | (month << 5) | day;
  return { dosTime, dosDate };
}

function sanitizeZipFilename(rawName: string, usedNames: Set<string>): string {
  const safe =
    rawName.replace(/[^a-zA-Z0-9_.\-/]/g, '').replace(/^\/+/, '') ||
    'arquivo.txt';
  if (!usedNames.has(safe)) {
    usedNames.add(safe);
    return safe;
  }
  const dot = safe.lastIndexOf('.');
  const stem = dot > 0 ? safe.slice(0, dot) : safe;
  const ext = dot > 0 ? safe.slice(dot) : '';
  let idx = 2;
  while (usedNames.has(`${stem}-${idx}${ext}`)) {
    idx += 1;
  }
  const unique = `${stem}-${idx}${ext}`;
  usedNames.add(unique);
  return unique;
}

/**
 * Gera um arquivo .zip padrão compatível com Windows, macOS, Linux e mobile
 * sem dependências externas.
 */
export function createProjectZipBytes(
  entries: CodeArchiveEntry[],
  now = new Date()
): Uint8Array {
  const encoder = new TextEncoder();
  const usedNames = new Set<string>();
  const { dosTime, dosDate } = getDosDateAndTime(now);

  interface PreparedEntry {
    nameBytes: Uint8Array;
    dataBytes: Uint8Array;
    crc: number;
    offset: number;
  }

  const prepared: PreparedEntry[] = [];
  let localOffset = 0;

  for (const entry of entries) {
    const cleanName = sanitizeZipFilename(entry.name, usedNames);
    const nameBytes = encoder.encode(cleanName);
    const dataBytes = encoder.encode(entry.content);
    const crc = computeCrc32(dataBytes);
    prepared.push({
      nameBytes,
      dataBytes,
      crc,
      offset: localOffset,
    });
    localOffset += 30 + nameBytes.length + dataBytes.length;
  }

  let centralSize = 0;
  for (const item of prepared) {
    centralSize += 46 + item.nameBytes.length;
  }

  const totalSize = localOffset + centralSize + 22;
  const buffer = new Uint8Array(totalSize);
  const view = new DataView(buffer.buffer);
  let cursor = 0;

  // Local file headers + payload
  for (const item of prepared) {
    view.setUint32(cursor, 0x04034b50, true);
    view.setUint16(cursor + 4, 20, true);
    view.setUint16(cursor + 6, 0x0800, true); // UTF-8
    view.setUint16(cursor + 8, 0, true); // Store
    view.setUint16(cursor + 10, dosTime, true);
    view.setUint16(cursor + 12, dosDate, true);
    view.setUint32(cursor + 14, item.crc, true);
    view.setUint32(cursor + 18, item.dataBytes.length, true);
    view.setUint32(cursor + 22, item.dataBytes.length, true);
    view.setUint16(cursor + 26, item.nameBytes.length, true);
    view.setUint16(cursor + 28, 0, true);
    cursor += 30;

    buffer.set(item.nameBytes, cursor);
    cursor += item.nameBytes.length;
    buffer.set(item.dataBytes, cursor);
    cursor += item.dataBytes.length;
  }

  const centralStart = cursor;

  // Central directory headers
  for (const item of prepared) {
    view.setUint32(cursor, 0x02014b50, true);
    view.setUint16(cursor + 4, 20, true);
    view.setUint16(cursor + 6, 20, true);
    view.setUint16(cursor + 8, 0x0800, true);
    view.setUint16(cursor + 10, 0, true);
    view.setUint16(cursor + 12, dosTime, true);
    view.setUint16(cursor + 14, dosDate, true);
    view.setUint32(cursor + 16, item.crc, true);
    view.setUint32(cursor + 20, item.dataBytes.length, true);
    view.setUint32(cursor + 24, item.dataBytes.length, true);
    view.setUint16(cursor + 28, item.nameBytes.length, true);
    view.setUint16(cursor + 30, 0, true);
    view.setUint16(cursor + 32, 0, true);
    view.setUint16(cursor + 34, 0, true);
    view.setUint16(cursor + 36, 0, true);
    view.setUint32(cursor + 38, 0, true);
    view.setUint32(cursor + 42, item.offset, true);
    cursor += 46;

    buffer.set(item.nameBytes, cursor);
    cursor += item.nameBytes.length;
  }

  // End of central directory record
  view.setUint32(cursor, 0x06054b50, true);
  view.setUint16(cursor + 4, 0, true);
  view.setUint16(cursor + 6, 0, true);
  view.setUint16(cursor + 8, prepared.length, true);
  view.setUint16(cursor + 10, prepared.length, true);
  view.setUint32(cursor + 12, centralSize, true);
  view.setUint32(cursor + 16, centralStart, true);
  view.setUint16(cursor + 20, 0, true);

  return buffer;
}

export function createProjectZipBlob(entries: CodeArchiveEntry[]): Blob {
  const bytes = createProjectZipBytes(entries);
  return new Blob([bytes.buffer as ArrayBuffer], { type: 'application/zip' });
}

export function buildProjectSlug(title: string): string {
  const slug = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42);
  return slug || 'projeto-mina';
}
