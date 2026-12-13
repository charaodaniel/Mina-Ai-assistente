import type {
  AssistantMode,
  ChatMessage,
  MemoryFact,
  SavedConversationSession,
} from '../types/mina';
import type { MinaActivityEvent } from './activityMemory';

const MEMORY_FACTS_KEY = 'mina.memory.facts_v1';

const PT_BR_WEEKDAYS = [
  'domingo',
  'segunda-feira',
  'terça-feira',
  'quarta-feira',
  'quinta-feira',
  'sexta-feira',
  'sábado',
];

const PT_BR_STOPWORDS = new Set([
  'a',
  'ao',
  'aos',
  'aqui',
  'as',
  'assim',
  'ate',
  'até',
  'com',
  'comigo',
  'como',
  'da',
  'das',
  'de',
  'dela',
  'dele',
  'depois',
  'disso',
  'do',
  'dos',
  'e',
  'ela',
  'ele',
  'eles',
  'em',
  'entre',
  'era',
  'essa',
  'esse',
  'esta',
  'está',
  'estou',
  'eu',
  'fala',
  'falar',
  'falou',
  'faz',
  'fazer',
  'fez',
  'fizemos',
  'foi',
  'gente',
  'hoje',
  'isso',
  'isto',
  'ja',
  'já',
  'la',
  'lá',
  'lembra',
  'mais',
  'mas',
  'me',
  'meu',
  'meus',
  'mina',
  'minha',
  'minhas',
  'muito',
  'na',
  'nao',
  'não',
  'nas',
  'nem',
  'no',
  'nos',
  'nossa',
  'nosso',
  'nossos',
  'num',
  'numa',
  'o',
  'onde',
  'ontem',
  'os',
  'ou',
  'outro',
  'para',
  'pela',
  'pelo',
  'por',
  'porque',
  'pra',
  'pro',
  'qual',
  'quando',
  'que',
  'quem',
  'se',
  'sem',
  'ser',
  'seu',
  'seus',
  'sobre',
  'só',
  'sua',
  'suas',
  'ta',
  'tá',
  'tambem',
  'também',
  'te',
  'tem',
  'ter',
  'teu',
  'tive',
  'tudo',
  'um',
  'uma',
  'umas',
  'uns',
  'vai',
  'vamos',
  'voce',
  'você',
  'voces',
  'vocês',
  'vou',
]);

export interface MemorySnippet {
  id: string;
  mode: AssistantMode;
  summary: string;
  createdAt: number;
}

export interface MemoryEngine {
  getContextWindow(
    messages: ChatMessage[],
    mode: AssistantMode,
    maxTurns?: number
  ): Array<{ role: 'user' | 'assistant'; content: string }>;
  listFacts(): MemoryFact[];
  addFact(text: string, source?: MemoryFact['source']): MemoryFact[];
  removeFact(id: string): MemoryFact[];
  clearFacts(): MemoryFact[];
  listSnapshots(mode: AssistantMode): Promise<MemorySnippet[]>;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function toLocalDayKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function toShortDate(date: Date): string {
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()}`;
}

function toShortTime(date: Date): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

function getCalendarDayDiff(targetDate: Date, referenceDate: Date): number {
  const targetMidnight = new Date(
    targetDate.getFullYear(),
    targetDate.getMonth(),
    targetDate.getDate()
  ).getTime();
  const refMidnight = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  ).getTime();
  return Math.round((refMidnight - targetMidnight) / 86_400_000);
}

export function formatRelativeDayLabel(timestamp: number, now = Date.now()): string {
  const target = new Date(timestamp);
  const ref = new Date(now);
  const diffDays = getCalendarDayDiff(target, ref);
  const weekday = PT_BR_WEEKDAYS[target.getDay()] ?? '';
  const dateStr = toShortDate(target);

  if (diffDays === 0) return `Hoje (${dateStr} - ${weekday})`;
  if (diffDays === 1) return `Ontem (${dateStr} - ${weekday})`;
  if (diffDays === 2) return `Anteontem (${dateStr} - ${weekday})`;
  if (diffDays > 2 && diffDays <= 7) {
    return `Há ${diffDays} dias (${dateStr} - ${weekday})`;
  }
  return `${dateStr} (${weekday})`;
}

function isGenuineConversationMessage(msg: ChatMessage, mode: AssistantMode): boolean {
  if (!msg || msg.mode !== mode || msg.error) return false;
  if (!msg.content || !msg.content.trim()) return false;
  if (msg.id.startsWith('mina-alert-') || msg.id.startsWith('mina-greeting-')) {
    return false;
  }
  return true;
}

function compactText(text: string, maxLen = 260): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 3).trim()}...`;
}

function normalizeSearchToken(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function extractSearchKeywords(userText: string): string[] {
  const normalized = normalizeSearchToken(userText);
  const rawTokens = normalized.split(/[^a-z0-9]+/).filter(Boolean);
  const unique: string[] = [];
  for (const token of rawTokens) {
    if (token.length < 4) continue;
    if (PT_BR_STOPWORDS.has(token)) continue;
    if (!unique.includes(token)) {
      unique.push(token);
    }
  }
  return unique.slice(0, 8);
}

function detectReferencedWeekdayIndex(normalizedText: string): number | null {
  const checks: Array<{ pattern: RegExp; day: number }> = [
    { pattern: /\bdomingo\b/, day: 0 },
    { pattern: /\bsegunda(?:-feira)?\b/, day: 1 },
    { pattern: /\bterca(?:-feira)?\b/, day: 2 },
    { pattern: /\bquarta(?:-feira)?\b/, day: 3 },
    { pattern: /\bquinta(?:-feira)?\b/, day: 4 },
    { pattern: /\bsexta(?:-feira)?\b/, day: 5 },
    { pattern: /\bsabado\b/, day: 6 },
  ];
  for (const check of checks) {
    if (check.pattern.test(normalizedText)) {
      return check.day;
    }
  }
  return null;
}

interface IndexedTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  dayKey: string;
  diffDays: number;
  timeStr: string;
  source: 'active' | 'archived';
}

interface DayBucket {
  dayKey: string;
  diffDays: number;
  label: string;
  turns: IndexedTurn[];
}

interface IndexedActivity {
  timestamp: number;
  dayKey: string;
  diffDays: number;
  timeStr: string;
  summary: string;
  detail?: string;
}

interface IndexedFact {
  timestamp: number;
  dayKey: string;
  diffDays: number;
  timeStr: string;
  text: string;
}

export interface BuildRecallContextParams {
  activeMessages: ChatMessage[];
  savedSessions: SavedConversationSession[];
  activityEvents?: MinaActivityEvent[];
  memoryFacts?: MemoryFact[];
  mode: AssistantMode;
  userText: string;
  includeCrossSessionHistory: boolean;
  now?: number;
}

function sampleRepresentativeTurns(turns: IndexedTurn[], maxTurns: number): {
  sampled: IndexedTurn[];
  omittedCount: number;
} {
  if (turns.length <= maxTurns) {
    return { sampled: turns, omittedCount: 0 };
  }

  const headCount = Math.min(5, Math.floor(maxTurns * 0.22));
  const tailCount = Math.min(12, Math.floor(maxTurns * 0.5));
  const middleBudget = Math.max(0, maxTurns - headCount - tailCount);

  const head = turns.slice(0, headCount);
  const middlePool = turns.slice(headCount, turns.length - tailCount);
  const tail = turns.slice(turns.length - tailCount);

  const middle: IndexedTurn[] = [];
  if (middleBudget > 0 && middlePool.length > 0) {
    if (middlePool.length <= middleBudget) {
      middle.push(...middlePool);
    } else {
      for (let i = 0; i < middleBudget; i += 1) {
        const idx = Math.min(
          middlePool.length - 1,
          Math.floor(((i + 0.5) * middlePool.length) / middleBudget)
        );
        const picked = middlePool[idx];
        if (picked && !middle.includes(picked)) {
          middle.push(picked);
        }
      }
    }
  }

  const sampled = [...head, ...middle, ...tail];
  return {
    sampled,
    omittedCount: Math.max(0, turns.length - sampled.length),
  };
}

function summarizeBucketTopics(turns: IndexedTurn[]): string[] {
  const freq = new Map<string, number>();
  for (const t of turns) {
    if (t.role !== 'user') continue;
    for (const kw of extractSearchKeywords(t.content)) {
      freq.set(kw, (freq.get(kw) ?? 0) + 1);
    }
  }
  return Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([kw]) => kw);
}

export function buildConversationRecallContext(
  params: BuildRecallContextParams
): string {
  const now = params.now ?? Date.now();
  const nowDate = new Date(now);
  const nowWeekday = PT_BR_WEEKDAYS[nowDate.getDay()] ?? '';
  const nowHeader = `Data e hora local atual: ${nowWeekday}, ${toShortDate(nowDate)} às ${toShortTime(nowDate)} (Hoje).`;

  const collected: IndexedTurn[] = [];
  const seenKeys = new Set<string>();

  const pushMessage = (msg: ChatMessage, source: 'active' | 'archived') => {
    if (!isGenuineConversationMessage(msg, params.mode)) return;
    const ts = Number.isFinite(msg.timestamp) && msg.timestamp > 0 ? msg.timestamp : now;
    const dedupKey = `${msg.role}|${Math.floor(ts / 1000)}|${msg.content.trim().slice(0, 64)}`;
    if (seenKeys.has(dedupKey)) return;
    seenKeys.add(dedupKey);

    const d = new Date(ts);
    collected.push({
      id: msg.id,
      role: msg.role,
      content: msg.content.trim(),
      timestamp: ts,
      dayKey: toLocalDayKey(d),
      diffDays: getCalendarDayDiff(d, nowDate),
      timeStr: toShortTime(d),
      source,
    });
  };

  if (params.includeCrossSessionHistory) {
    for (const session of params.savedSessions) {
      if (!session || session.mode !== params.mode || !Array.isArray(session.messages)) {
        continue;
      }
      for (const msg of session.messages) {
        pushMessage(msg, 'archived');
      }
    }
  }

  for (const msg of params.activeMessages) {
    pushMessage(msg, 'active');
  }

  collected.sort((a, b) => a.timestamp - b.timestamp);

  // Indexar atividades e fatos salvos por dia
  const activitiesByDay = new Map<string, IndexedActivity[]>();
  const allActivities: IndexedActivity[] = [];
  for (const ev of params.activityEvents ?? []) {
    if (!ev || ev.mode !== params.mode || !ev.summary?.trim()) continue;
    const ts = Number.isFinite(ev.timestamp) ? ev.timestamp : now;
    const d = new Date(ts);
    const diffDays = getCalendarDayDiff(d, nowDate);
    if (!params.includeCrossSessionHistory && diffDays > 0) continue;
    const dayKey = toLocalDayKey(d);
    const entry: IndexedActivity = {
      timestamp: ts,
      dayKey,
      diffDays,
      timeStr: toShortTime(d),
      summary: ev.summary.trim(),
      detail: ev.detail?.trim(),
    };
    allActivities.push(entry);
    const arr = activitiesByDay.get(dayKey) ?? [];
    arr.push(entry);
    activitiesByDay.set(dayKey, arr);
  }
  for (const arr of activitiesByDay.values()) {
    arr.sort((a, b) => a.timestamp - b.timestamp);
  }

  const factsByDay = new Map<string, IndexedFact[]>();
  for (const fact of params.memoryFacts ?? []) {
    if (!fact || !fact.text?.trim()) continue;
    const ts = Number.isFinite(fact.createdAt) ? fact.createdAt : now;
    const d = new Date(ts);
    const diffDays = getCalendarDayDiff(d, nowDate);
    if (!params.includeCrossSessionHistory && diffDays > 0) continue;
    const dayKey = toLocalDayKey(d);
    const arr = factsByDay.get(dayKey) ?? [];
    arr.push({
      timestamp: ts,
      dayKey,
      diffDays,
      timeStr: toShortTime(d),
      text: fact.text.trim(),
    });
    factsByDay.set(dayKey, arr);
  }

  const normalizedQuery = normalizeSearchToken(params.userText);
  const asksYesterday =
    /\b(ontem|dia anterior|no dia anterior|de ontem|ontem a noite|ontem de manha|ontem a tarde|ontem cedo)\b/.test(
      normalizedQuery
    );
  const asksDayBefore = /\b(anteontem|antes de ontem|dois dias atras)\b/.test(
    normalizedQuery
  );
  const asksTodayEarlier =
    /\b(hoje cedo|mais cedo|hoje de manha|agora pouco)\b/.test(normalizedQuery);
  const asksRecent =
    /\b(recentemente|ultimos dias|esses dias|ultimamente|essa semana|nesta semana|ontem e hoje)\b/.test(
      normalizedQuery
    );
  const asksPastGeneral =
    /\b(a gente (fez|conversou|falou|disse|combinou|viu|jogou|assistiu|trocou|mudou|visitou)|o que (fizemos|conversamos|falamos|vimos|aconteceu|rolou)|como foi|ultima (conversa|vez)|outro dia|semana passada|dias atras|lembra|voce lembra|se lembra|historico|anteriormente|atividades|acontecimentos|roupa.*ontem|vestiu|ambiente)\b/.test(
      normalizedQuery
    );
  const referencedWeekday = detectReferencedWeekdayIndex(normalizedQuery);
  const keywords = extractSearchKeywords(params.userText);

  // Continuidade: se os últimos turnos da conversa ativa já falavam sobre ontem/passado, mantém contexto de ontem em perguntas de acompanhamento
  const recentActiveWindow = params.activeMessages
    .filter((m) => isGenuineConversationMessage(m, params.mode))
    .slice(-4);
  const continuesYesterdayThread = recentActiveWindow.some((m) =>
    /\b(ontem|dia anterior|anteontem)\b/.test(normalizeSearchToken(m.content))
  );
  const continuesPastThread = recentActiveWindow.some((m) =>
    /\b(ontem|dia anterior|anteontem|semana passada|outro dia|lembra|fizemos|conversamos|aconteceu|atividades)\b/.test(
      normalizeSearchToken(m.content)
    )
  );

  const hasRecallIntent =
    asksYesterday ||
    asksDayBefore ||
    asksTodayEarlier ||
    asksRecent ||
    asksPastGeneral ||
    referencedWeekday !== null ||
    continuesYesterdayThread ||
    continuesPastThread;

  if (collected.length === 0 && allActivities.length === 0 && factsByDay.size === 0) {
    if (asksYesterday || asksDayBefore || asksPastGeneral || asksRecent || referencedWeekday !== null) {
      return `${nowHeader}\n- Ainda não há conversas, atividades ou acontecimentos anteriores salvos neste modo (nem de ontem ou dias anteriores). Se o usuário perguntar o que vocês fizeram ou conversaram antes, diga com naturalidade e sinceridade que ainda não há registros salvos dessa conversa e NÃO invente eventos.`;
    }
    return nowHeader;
  }

  const bucketMap = new Map<string, DayBucket>();
  for (const turn of collected) {
    let bucket = bucketMap.get(turn.dayKey);
    if (!bucket) {
      bucket = {
        dayKey: turn.dayKey,
        diffDays: turn.diffDays,
        label: formatRelativeDayLabel(turn.timestamp, now),
        turns: [],
      };
      bucketMap.set(turn.dayKey, bucket);
    }
    bucket.turns.push(turn);
  }

  // Garantir que dias que tiveram apenas atividades/fatos também tenham bucket
  for (const [dayKey, acts] of activitiesByDay.entries()) {
    if (!bucketMap.has(dayKey) && acts.length > 0) {
      bucketMap.set(dayKey, {
        dayKey,
        diffDays: acts[0].diffDays,
        label: formatRelativeDayLabel(acts[0].timestamp, now),
        turns: [],
      });
    }
  }
  for (const [dayKey, facts] of factsByDay.entries()) {
    if (!bucketMap.has(dayKey) && facts.length > 0) {
      bucketMap.set(dayKey, {
        dayKey,
        diffDays: facts[0].diffDays,
        label: formatRelativeDayLabel(facts[0].timestamp, now),
        turns: [],
      });
    }
  }

  const buckets = Array.from(bucketMap.values()).sort((a, b) =>
    a.dayKey.localeCompare(b.dayKey)
  );

  const lines: string[] = [nowHeader];

  // Se o histórico ativo cruza dias (ex.: mensagens de ontem e hoje no mesmo chat), explicitar a fronteira!
  const activeCollected = collected.filter((t) => t.source === 'active');
  const activeDayKeys = Array.from(new Set(activeCollected.map((t) => t.dayKey)));
  if (activeDayKeys.length > 1) {
    const breakdown = activeDayKeys.map((dayKey) => {
      const b = bucketMap.get(dayKey)!;
      const dayActiveTurns = b.turns.filter((t) => t.source === 'active');
      const first = dayActiveTurns[0]?.timeStr ?? '';
      const last = dayActiveTurns[dayActiveTurns.length - 1]?.timeStr ?? '';
      return `${b.label} (${dayActiveTurns.length} msgs, ${first}–${last})`;
    });
    lines.push(
      `ATENÇÃO — A janela aberta de conversa contém mensagens de dias diferentes: ${breakdown.join('; ')}. Não confunda falas de Ontem com acontecimentos de Hoje.`
    );
  }

  // Índice rápido dos dias com conversa ou atividade salva (até os 6 dias mais recentes)
  const recentDaysSummary = buckets
    .slice(-6)
    .reverse()
    .map((b) => {
      const acts = activitiesByDay.get(b.dayKey) ?? [];
      const userPreview = b.turns.find((t) => t.role === 'user');
      const topicHint = userPreview
        ? ` (ex.: "${compactText(userPreview.content, 65)}")`
        : '';
      const actHint = acts.length > 0 ? ` + ${acts.length} atividade(s)` : '';
      return `${b.label}: ${b.turns.length} msgs${actHint}${topicHint}`;
    });
  lines.push(`Dias com registros reais:\n  * ${recentDaysSummary.join('\n  * ')}`);

  const formatTurnLine = (t: IndexedTurn, includeDate = false): string => {
    const who = t.role === 'user' ? 'Usuário' : 'Mina';
    const stamp = includeDate
      ? `${toShortDate(new Date(t.timestamp))} ${t.timeStr}`
      : t.timeStr;
    return `  [${stamp}] ${who}: ${compactText(t.content, 270)}`;
  };

  const emitDayActivityAndFacts = (bucket: DayBucket, maxEvents = 10) => {
    const acts = (activitiesByDay.get(bucket.dayKey) ?? []).slice(-maxEvents);
    const facts = factsByDay.get(bucket.dayKey) ?? [];
    if (acts.length > 0) {
      lines.push(`  Atividades e acontecimentos reais (${bucket.label}):`);
      for (const act of acts) {
        const extra = act.detail ? ` — ${act.detail}` : '';
        lines.push(`    - [${act.timeStr}] ${act.summary}${extra}`);
      }
    }
    if (facts.length > 0) {
      lines.push(`  Lembranças anotadas nessa data:`);
      for (const f of facts.slice(0, 6)) {
        lines.push(`    - [${f.timeStr}] ${f.text}`);
      }
    }
  };

  const emitBucketTranscript = (heading: string, bucket: DayBucket, maxTurns = 22) => {
    lines.push(`${heading} — ${bucket.label}:`);
    if (bucket.turns.length > 0) {
      const firstTime = bucket.turns[0].timeStr;
      const lastTime = bucket.turns[bucket.turns.length - 1].timeStr;
      const topics = summarizeBucketTopics(bucket.turns);
      const topicLine =
        topics.length > 0 ? ` | Assuntos principais: ${topics.join(', ')}` : '';
      lines.push(
        `  Resumo factual: ${bucket.turns.length} mensagens entre ${firstTime} e ${lastTime}${topicLine}.`
      );
    }
    emitDayActivityAndFacts(bucket, 12);
    if (bucket.turns.length > 0) {
      const { sampled, omittedCount } = sampleRepresentativeTurns(bucket.turns, maxTurns);
      if (omittedCount > 0) {
        lines.push(
          `  (Amostragem cronológica com início, destaques do meio e fim; ${omittedCount} mensagens intermediárias resumidas)`
        );
      }
      for (const t of sampled) {
        lines.push(formatTurnLine(t));
      }
    }
  };

  const yesterdayBucket = buckets.find((b) => b.diffDays === 1);

  // Bloco dedicado para ONTEM (quando perguntado, em continuação ou quando há pedido sobre acontecimentos recentes)
  if (asksYesterday || continuesYesterdayThread || asksRecent) {
    const yesterdayDate = new Date(
      nowDate.getFullYear(),
      nowDate.getMonth(),
      nowDate.getDate() - 1
    );
    if (yesterdayBucket) {
      emitBucketTranscript('REGISTRO REAL DE ONTEM', yesterdayBucket, 24);
    } else if (asksYesterday || continuesYesterdayThread) {
      lines.push(
        `REGISTRO DE ONTEM (${toShortDate(yesterdayDate)} - ${PT_BR_WEEKDAYS[yesterdayDate.getDay()] ?? ''}): NÃO há nenhuma conversa, atividade ou acontecimento salvo entre vocês dois no dia de ontem.`
      );
      const fallbackBucket =
        [...buckets].reverse().find((b) => b.diffDays >= 2) ?? buckets[buckets.length - 1];
      if (fallbackBucket) {
        emitBucketTranscript(
          'Registro real mais próximo encontrado no histórico',
          fallbackBucket,
          12
        );
      }
    }
  }

  // Bloco para ANTEONTEM
  if (asksDayBefore) {
    const anteDate = new Date(
      nowDate.getFullYear(),
      nowDate.getMonth(),
      nowDate.getDate() - 2
    );
    const anteBucket = buckets.find((b) => b.diffDays === 2);
    if (anteBucket) {
      emitBucketTranscript('REGISTRO REAL DE ANTEONTEM', anteBucket, 18);
    } else {
      lines.push(
        `REGISTRO DE ANTEONTEM (${toShortDate(anteDate)} - ${PT_BR_WEEKDAYS[anteDate.getDay()] ?? ''}): NÃO há mensagens ou atividades salvas nessa data.`
      );
    }
  }

  // Dia da semana citado explicitamente (ex.: "na sexta", "no sábado")
  if (referencedWeekday !== null) {
    let targetOffset = (nowDate.getDay() - referencedWeekday + 7) % 7;
    if (targetOffset === 0) targetOffset = 7;
    const weekdayBucket = buckets.find((b) => b.diffDays === targetOffset);
    if (weekdayBucket && weekdayBucket !== yesterdayBucket) {
      emitBucketTranscript(
        `REGISTRO REAL DA ÚLTIMA ${PT_BR_WEEKDAYS[referencedWeekday]?.toUpperCase() ?? 'DATA'}`,
        weekdayBucket,
        16
      );
    }
  }

  // Atividades e registros de hoje mais cedo
  const todayBucket = buckets.find((b) => b.diffDays === 0);
  if (asksTodayEarlier || (asksRecent && todayBucket)) {
    if (todayBucket) {
      emitBucketTranscript('REGISTROS REAIS DE HOJE', todayBucket, 16);
    }
  } else if (todayBucket && (activitiesByDay.get(todayBucket.dayKey)?.length ?? 0) > 0 && hasRecallIntent) {
    emitDayActivityAndFacts(todayBucket, 8);
  }

  // Pergunta geral sobre passado/atividades/acontecimentos recentes
  if ((asksPastGeneral || continuesPastThread) && !asksYesterday && !asksDayBefore) {
    const priorBuckets = buckets.filter((b) => b.diffDays >= 1).slice(-2);
    if (priorBuckets.length > 0) {
      for (const b of priorBuckets) {
        if (b === yesterdayBucket && (asksRecent || continuesYesterdayThread)) continue;
        emitBucketTranscript('Registro real anterior', b, 14);
      }
    } else if (todayBucket && todayBucket.turns.length > 8) {
      emitBucketTranscript('Trechos anteriores da conversa de hoje', todayBucket, 14);
    }
  }

  // Busca por palavras-chave em mensagens e atividades mais antigas
  if (
    keywords.length > 0 &&
    (hasRecallIntent || collected.length > 16 || params.savedSessions.length > 0)
  ) {
    const recentActiveIds = new Set(activeCollected.slice(-10).map((t) => t.id));
    const scoredTurns = collected
      .filter((t) => !recentActiveIds.has(t.id))
      .map((t) => {
        const normContent = normalizeSearchToken(t.content);
        let hits = 0;
        for (const kw of keywords) {
          if (normContent.includes(kw)) hits += 1;
        }
        return { turn: t, hits };
      })
      .filter((item) => item.hits > 0)
      .sort((a, b) => b.hits - a.hits || b.turn.timestamp - a.turn.timestamp)
      .slice(0, 6);

    if (scoredTurns.length > 0) {
      lines.push('Trechos relacionados encontrados no histórico salvo:');
      for (const item of scoredTurns) {
        lines.push(formatTurnLine(item.turn, true));
      }
    }

    const matchedActs = allActivities
      .filter((act) => {
        const norm = normalizeSearchToken(`${act.summary} ${act.detail ?? ''}`);
        return keywords.some((kw) => norm.includes(kw));
      })
      .slice(-5);
    if (matchedActs.length > 0) {
      lines.push('Atividades relacionadas encontradas:');
      for (const act of matchedActs) {
        lines.push(
          `  [${toShortDate(new Date(act.timestamp))} ${act.timeStr}] ${act.summary}${act.detail ? ` — ${act.detail}` : ''}`
        );
      }
    }
  }

  // Ponte automática no início de um novo dia/sessão: se houve conversa/atividade ontem e não foi emitida acima,
  // injeta um resumo compacto de ontem para a Mina manter continuidade natural desde o primeiro "Oi".
  if (
    !asksYesterday &&
    !continuesYesterdayThread &&
    !asksRecent &&
    activeCollected.length <= 8 &&
    params.includeCrossSessionHistory
  ) {
    if (yesterdayBucket && !asksPastGeneral && !continuesPastThread) {
      emitBucketTranscript('Continuidade natural — o que rolou ontem', yesterdayBucket, 8);
    } else if (!yesterdayBucket && !asksPastGeneral && !continuesPastThread) {
      const lastPastBucket = [...buckets].reverse().find((b) => b.diffDays >= 1);
      if (lastPastBucket) {
        emitBucketTranscript('Resumo da última conversa anterior', lastPastBucket, 6);
      }
    }
  }

  const joined = lines.join('\n');
  return joined.length <= 5600 ? joined : `${joined.slice(0, 5580)}...`;
}

export function extractExplicitMemoryCandidate(userText: string): string | null {
  const trimmed = userText.trim();
  if (!trimmed || trimmed.length > 220) return null;

  const rememberMatch = trimmed.match(
    /(?:lembre(?:-se)?\s+(?:que|de)|anota\s+aí\s+que|guarda\s+(?:isso|que))\s+(.+)/i
  );
  if (rememberMatch?.[1]) {
    const cleaned = rememberMatch[1].replace(/[.!?]+$/, '').trim();
    if (cleaned.length >= 4 && cleaned.length <= 160) {
      return cleaned;
    }
  }

  const nameMatch = trimmed.match(/^(?:meu nome é|pode me chamar de)\s+([A-Za-zÀ-ÿ\s]{2,40})/i);
  if (nameMatch?.[1]) {
    return `Prefere ser chamado(a) de ${nameMatch[1].trim()}`;
  }

  return null;
}

export class SessionMemoryEngine implements MemoryEngine {
  getContextWindow(
    messages: ChatMessage[],
    mode: AssistantMode,
    maxTurns = 20
  ): Array<{ role: 'user' | 'assistant'; content: string }> {
    return messages
      .filter(
        (msg) =>
          msg.mode === mode &&
          !msg.error &&
          !msg.id.startsWith('mina-alert-') &&
          msg.content.trim().length > 0
      )
      .slice(-maxTurns)
      .map((msg) => ({
        role: msg.role,
        content: msg.content,
      }));
  }

  listFacts(): MemoryFact[] {
    try {
      const raw = window.localStorage.getItem(MEMORY_FACTS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        (item): item is MemoryFact =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as MemoryFact).id === 'string' &&
          typeof (item as MemoryFact).text === 'string'
      );
    } catch {
      return [];
    }
  }

  private persistFacts(facts: MemoryFact[]): void {
    try {
      window.localStorage.setItem(MEMORY_FACTS_KEY, JSON.stringify(facts));
    } catch {
      // Ignorar falha de quota
    }
  }

  addFact(text: string, source: MemoryFact['source'] = 'manual'): MemoryFact[] {
    const clean = text.trim().slice(0, 220);
    if (!clean) return this.listFacts();

    const current = this.listFacts();
    const duplicate = current.some(
      (f) => f.text.toLowerCase() === clean.toLowerCase()
    );
    if (duplicate) return current;

    const next: MemoryFact[] = [
      {
        id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        text: clean,
        source,
        createdAt: Date.now(),
      },
      ...current,
    ].slice(0, 30);

    this.persistFacts(next);
    return next;
  }

  removeFact(id: string): MemoryFact[] {
    const next = this.listFacts().filter((item) => item.id !== id);
    this.persistFacts(next);
    return next;
  }

  clearFacts(): MemoryFact[] {
    this.persistFacts([]);
    return [];
  }

  async listSnapshots(_mode: AssistantMode): Promise<MemorySnippet[]> {
    return this.listFacts().map((f) => ({
      id: f.id,
      mode: _mode,
      summary: f.text,
      createdAt: f.createdAt,
    }));
  }
}

export const sessionMemoryEngine = new SessionMemoryEngine();
