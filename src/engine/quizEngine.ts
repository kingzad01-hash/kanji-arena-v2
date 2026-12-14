import { KanjiEntry, QuizQuestion } from '../types/game';

function shuffleArray<T>(items: T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Deterministic PRNG (Mulberry32) so two PvP clients share identical questions */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function filterEntriesByStepRange(
  dataset: KanjiEntry[],
  minStep: number,
  maxStep: number
): KanjiEntry[] {
  const filtered = dataset.filter((item) => item.step >= minStep && item.step <= maxStep);
  return filtered.length >= 4 ? filtered : dataset;
}

function buildQuestionFromTarget(
  target: KanjiEntry,
  pool: KanjiEntry[],
  fullDataset: KanjiEntry[],
  rng: () => number
): QuizQuestion {
  const correctReading = target.wordReading.trim();
  const hasPrefixTilde = correctReading.startsWith('～');
  const hasParen = correctReading.includes('（');

  const sameStepOthers = pool.filter(
    (item) => item.wordReading.trim() !== correctReading && item.word !== target.word
  );
  const widerOthers = fullDataset.filter(
    (item) => item.wordReading.trim() !== correctReading && item.word !== target.word
  );

  const prioritizedPool = shuffleArray(sameStepOthers, rng).sort((a, b) => {
    const aMatch =
      (a.wordReading.startsWith('～') === hasPrefixTilde ? 2 : 0) +
      (a.wordReading.includes('（') === hasParen ? 1 : 0) +
      (Math.abs(a.wordReading.length - correctReading.length) <= 2 ? 1 : 0);
    const bMatch =
      (b.wordReading.startsWith('～') === hasPrefixTilde ? 2 : 0) +
      (b.wordReading.includes('（') === hasParen ? 1 : 0) +
      (Math.abs(b.wordReading.length - correctReading.length) <= 2 ? 1 : 0);
    return bMatch - aMatch;
  });

  const distractors: string[] = [];
  const usedReadings = new Set<string>([correctReading]);

  for (const item of prioritizedPool) {
    const r = item.wordReading.trim();
    if (!usedReadings.has(r)) {
      usedReadings.add(r);
      distractors.push(r);
      if (distractors.length === 3) break;
    }
  }

  if (distractors.length < 3) {
    for (const item of shuffleArray(widerOthers, rng)) {
      const r = item.wordReading.trim();
      if (!usedReadings.has(r)) {
        usedReadings.add(r);
        distractors.push(r);
        if (distractors.length === 3) break;
      }
    }
  }

  const options = shuffleArray([correctReading, ...distractors], rng);
  const correctIndex = options.indexOf(correctReading);

  return {
    entry: target,
    options,
    correctIndex,
  };
}

/**
 * Generates a 4-option multiple-choice word reading question.
 */
export function generateWordReadingQuestion(
  pool: KanjiEntry[],
  fullDataset: KanjiEntry[],
  excludeIds: Set<number> = new Set()
): QuizQuestion {
  const available = pool.filter((item) => !excludeIds.has(item.id));
  const candidates = available.length > 0 ? available : pool;
  const target = candidates[Math.floor(Math.random() * candidates.length)];
  return buildQuestionFromTarget(target, pool, fullDataset, Math.random);
}

/**
 * Generates a deterministic PvP question for a given room seed & index
 * so Host and Guest see the exact same Kanji & options in sync.
 */
export function generateSeededQuestion(
  pool: KanjiEntry[],
  fullDataset: KanjiEntry[],
  roomSeed: number,
  questionIndex: number
): QuizQuestion {
  const deckRng = createSeededRng(roomSeed);
  const orderedPool = shuffleArray(pool, deckRng);
  const target = orderedPool[questionIndex % orderedPool.length];
  const optionRng = createSeededRng(roomSeed + questionIndex * 7919 + 17);
  return buildQuestionFromTarget(target, pool, fullDataset, optionRng);
}
