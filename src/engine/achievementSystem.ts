import { PlayerProfile, TitleRarity } from '../types/game';

export type AchievementCategory = 'MILESTONE' | 'SPEED' | 'PRECISION' | 'RANK';

export interface TitleMeta {
  id: string;
  label: string;
  subtitle: string;
  rarity: TitleRarity;
  seasonRank?: 1 | 2 | 3;
  seasonNumber?: number;
}

export interface AchievementDefinition {
  id: string;
  name: string;
  description: string;
  category: AchievementCategory;
  rarity: TitleRarity;
  titleId: string;
  titleLabel: string;
  target: number;
  unit: string;
  evaluate: (profile: PlayerProfile) => { current: number; unlocked: boolean };
}

export const ACHIEVEMENTS: AchievementDefinition[] = [
  {
    id: 'first-blood',
    name: 'Pejuang Pemula',
    description: 'Raih kemenangan duel pertamamu di Arena atau PvP.',
    category: 'MILESTONE',
    rarity: 'COMMON',
    titleId: 'title-pendekar-baru',
    titleLabel: 'Pendekar Baru',
    target: 1,
    unit: 'Menang',
    evaluate: (p) => {
      const wins = Math.max(p.lifetimeWins ?? 0, p.wins);
      return { current: Math.min(1, wins), unlocked: wins >= 1 };
    },
  },
  {
    id: 'kanji-apprentice',
    name: 'Pengumpul Kosakata',
    description: 'Jawab benar minimal 50 kosakata Kanji.',
    category: 'MILESTONE',
    rarity: 'COMMON',
    titleId: 'title-pelajar-tekun',
    titleLabel: 'Pelajar Tekun',
    target: 50,
    unit: 'Benar',
    evaluate: (p) => ({
      current: Math.min(50, p.correctAnswers),
      unlocked: p.correctAnswers >= 50,
    }),
  },
  {
    id: 'step-explorer',
    name: 'Penjelajah Step 8',
    description: 'Taklukkan soal hingga Step 8 atau lebih tinggi.',
    category: 'RANK',
    rarity: 'COMMON',
    titleId: 'title-penjelajah-kanji',
    titleLabel: 'Penjelajah Kanji',
    target: 8,
    unit: 'Step',
    evaluate: (p) => ({
      current: Math.min(8, p.maxStepReached),
      unlocked: p.maxStepReached >= 8,
    }),
  },
  {
    id: 'combo-10',
    name: 'Rantai Kilat 10x',
    description: 'Cetak streak Combo minimal 10 jawaban benar beruntun.',
    category: 'SPEED',
    rarity: 'RARE',
    titleId: 'title-kilat-10x',
    titleLabel: 'Kilat 10x',
    target: 10,
    unit: 'Combo',
    evaluate: (p) => ({
      current: Math.min(10, p.bestCombo),
      unlocked: p.bestCombo >= 10,
    }),
  },
  {
    id: 'reflex-1000',
    name: 'Refleks Secepat Angin',
    description: 'Catat waktu reaksi tercepat di bawah 1.000 ms.',
    category: 'SPEED',
    rarity: 'RARE',
    titleId: 'title-mata-elang',
    titleLabel: 'Mata Elang',
    target: 1,
    unit: '<1000ms',
    evaluate: (p) => {
      const ok = p.bestReflexMs !== null && p.bestReflexMs > 0 && p.bestReflexMs < 1000;
      return { current: ok ? 1 : 0, unlocked: ok };
    },
  },
  {
    id: 'veteran-10',
    name: 'Petarung Tangguh',
    description: 'Kumpulkan 10 kemenangan karier lintas musim.',
    category: 'MILESTONE',
    rarity: 'RARE',
    titleId: 'title-petarung-arena',
    titleLabel: 'Petarung Arena',
    target: 10,
    unit: 'Menang',
    evaluate: (p) => {
      const wins = Math.max(p.lifetimeWins ?? 0, p.wins);
      return { current: Math.min(10, wins), unlocked: wins >= 10 };
    },
  },
  {
    id: 'combo-20',
    name: 'Badai Combo 20x',
    description: 'Pertahankan fokus untuk mencatat Combo 20x tanpa putus.',
    category: 'SPEED',
    rarity: 'EPIC',
    titleId: 'title-badai-kanji',
    titleLabel: 'Badai Kanji',
    target: 20,
    unit: 'Combo',
    evaluate: (p) => ({
      current: Math.min(20, p.bestCombo),
      unlocked: p.bestCombo >= 20,
    }),
  },
  {
    id: 'step-master-15',
    name: 'Penakluk Step 15',
    description: 'Capai level puncak Kanji Arena di Step 15.',
    category: 'RANK',
    rarity: 'EPIC',
    titleId: 'title-penakluk-s15',
    titleLabel: 'Penakluk Step 15',
    target: 15,
    unit: 'Step',
    evaluate: (p) => ({
      current: Math.min(15, p.maxStepReached),
      unlocked: p.maxStepReached >= 15,
    }),
  },
  {
    id: 'sharpshooter',
    name: 'Akurasi Tajam 90%',
    description: 'Pertahankan akurasi minimal 90% dari setidaknya 80 jawaban.',
    category: 'PRECISION',
    rarity: 'EPIC',
    titleId: 'title-pedang-presisi',
    titleLabel: 'Pedang Presisi',
    target: 90,
    unit: '%',
    evaluate: (p) => {
      const acc = p.totalAnswers > 0 ? Math.round((p.correctAnswers / p.totalAnswers) * 100) : 0;
      const unlocked = p.totalAnswers >= 80 && acc >= 90;
      return { current: p.totalAnswers >= 80 ? Math.min(90, acc) : acc, unlocked };
    },
  },
  {
    id: 'arena-dominator-25',
    name: 'Juara Dojo',
    description: 'Menangkan 25 pertandingan duel karier.',
    category: 'MILESTONE',
    rarity: 'EPIC',
    titleId: 'title-juara-dojo',
    titleLabel: 'Juara Dojo',
    target: 25,
    unit: 'Menang',
    evaluate: (p) => {
      const wins = Math.max(p.lifetimeWins ?? 0, p.wins);
      return { current: Math.min(25, wins), unlocked: wins >= 25 };
    },
  },
  {
    id: 'reflex-god',
    name: 'Kilat Cahaya',
    description: 'Catat refleks bacaan luar biasa di bawah 650 ms.',
    category: 'SPEED',
    rarity: 'LEGENDARY',
    titleId: 'title-kilat-cahaya',
    titleLabel: 'Kilat Cahaya',
    target: 1,
    unit: '<650ms',
    evaluate: (p) => {
      const ok = p.bestReflexMs !== null && p.bestReflexMs > 0 && p.bestReflexMs < 650;
      return { current: ok ? 1 : 0, unlocked: ok };
    },
  },
  {
    id: 'grandmaster-tier',
    name: 'Puncak Grandmaster',
    description: 'Menembus Divisi tertinggi Grandmaster.',
    category: 'RANK',
    rarity: 'LEGENDARY',
    titleId: 'title-grandmaster-dojo',
    titleLabel: 'Grandmaster Dojo',
    target: 1,
    unit: 'GM',
    evaluate: (p) => {
      const ok = p.tier === 'Grandmaster' || p.lastSeasonTier === 'Grandmaster';
      return { current: ok ? 1 : 0, unlocked: ok };
    },
  },
];

export function makeSeasonPodiumTitleId(seasonId: string, rank: 1 | 2 | 3): string {
  const cleanSeason = seasonId.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || 'S1';
  return `TOP_SEASON_${cleanSeason}_${rank}`;
}

export function getTitleMeta(titleId: string): TitleMeta | null {
  if (!titleId) return null;

  const seasonMatch = /^TOP_SEASON_S(\d+)_([123])$/.exec(titleId.trim().toUpperCase());
  if (seasonMatch) {
    const seasonNumber = Number(seasonMatch[1]);
    const rank = Number(seasonMatch[2]) as 1 | 2 | 3;
    const rarity: TitleRarity =
      rank === 1 ? 'SEASON_1' : rank === 2 ? 'SEASON_2' : 'SEASON_3';
    const subtitle =
      rank === 1
        ? `Juara #1 Peringkat Resmi Season ${seasonNumber}`
        : rank === 2
          ? `Runner-Up #2 Peringkat Resmi Season ${seasonNumber}`
          : `Peringkat #3 Resmi Season ${seasonNumber}`;
    return {
      id: titleId,
      label: `Top Season ${seasonNumber} #${rank}`,
      subtitle,
      rarity,
      seasonRank: rank,
      seasonNumber,
    };
  }

  const found = ACHIEVEMENTS.find((a) => a.titleId === titleId);
  if (!found) return null;

  return {
    id: found.titleId,
    label: found.titleLabel,
    subtitle: found.description,
    rarity: found.rarity,
  };
}

export function getRarityLabel(rarity: TitleRarity | '' | undefined): string {
  switch (rarity) {
    case 'SEASON_1':
      return 'Musim #1';
    case 'SEASON_2':
      return 'Musim #2';
    case 'SEASON_3':
      return 'Musim #3';
    case 'LEGENDARY':
      return 'Legenda';
    case 'EPIC':
      return 'Master';
    case 'RARE':
      return 'Ksatria';
    case 'COMMON':
      return 'Perintis';
    default:
      return '';
  }
}

export function evaluateAndUnlockAchievements(
  profile: PlayerProfile,
  extraSeasonTitleIds: string[] = []
): {
  profile: PlayerProfile;
  newlyUnlockedAchievements: string[];
  newlyUnlockedTitles: string[];
} {
  const existingAchievements = new Set(profile.unlockedAchievements ?? []);
  const existingTitles = new Set(profile.unlockedTitles ?? []);

  const newlyUnlockedAchievements: string[] = [];
  const newlyUnlockedTitles: string[] = [];

  for (const ach of ACHIEVEMENTS) {
    const res = ach.evaluate(profile);
    if (res.unlocked || existingAchievements.has(ach.id)) {
      if (!existingAchievements.has(ach.id)) {
        newlyUnlockedAchievements.push(ach.id);
      }
      existingAchievements.add(ach.id);

      if (!existingTitles.has(ach.titleId)) {
        newlyUnlockedTitles.push(ach.titleId);
      }
      existingTitles.add(ach.titleId);
    }
  }

  for (const sTitleId of extraSeasonTitleIds) {
    if (!sTitleId || !getTitleMeta(sTitleId)) continue;
    if (!existingTitles.has(sTitleId)) {
      newlyUnlockedTitles.push(sTitleId);
    }
    existingTitles.add(sTitleId);
  }

  const unlockedAchievementsList = Array.from(existingAchievements).slice(0, 64);
  const unlockedTitlesList = Array.from(existingTitles).slice(0, 64);

  // Verify equipped title is still valid & unlocked
  let equippedTitleId = profile.equippedTitleId || '';
  let equippedTitleLabel = profile.equippedTitleLabel || '';
  let equippedTitleRarity: TitleRarity | '' = profile.equippedTitleRarity || '';

  if (equippedTitleId && !existingTitles.has(equippedTitleId)) {
    equippedTitleId = '';
    equippedTitleLabel = '';
    equippedTitleRarity = '';
  } else if (equippedTitleId) {
    const meta = getTitleMeta(equippedTitleId);
    if (meta) {
      equippedTitleLabel = meta.label;
      equippedTitleRarity = meta.rarity;
    }
  }

  return {
    profile: {
      ...profile,
      lifetimeWins: Math.max(profile.lifetimeWins ?? 0, profile.wins),
      unlockedAchievements: unlockedAchievementsList,
      unlockedTitles: unlockedTitlesList,
      equippedTitleId,
      equippedTitleLabel,
      equippedTitleRarity,
    },
    newlyUnlockedAchievements,
    newlyUnlockedTitles,
  };
}

export function getAllCollectibleTitles(unlockedTitleIds: string[] = []): TitleMeta[] {
  const result: TitleMeta[] = [];
  const seen = new Set<string>();

  // Seasonal podium titles first (highest prestige, sorted newest season first)
  const seasonalIds = unlockedTitleIds
    .filter((id) => /^TOP_SEASON_S\d+_[123]$/.test(id))
    .sort((a, b) => {
      const ma = /^TOP_SEASON_S(\d+)_([123])$/.exec(a);
      const mb = /^TOP_SEASON_S(\d+)_([123])$/.exec(b);
      if (!ma || !mb) return 0;
      const sa = Number(ma[1]);
      const sb = Number(mb[1]);
      if (sa !== sb) return sb - sa;
      return Number(ma[2]) - Number(mb[2]);
    });

  for (const sid of seasonalIds) {
    const meta = getTitleMeta(sid);
    if (meta && !seen.has(meta.id)) {
      seen.add(meta.id);
      result.push(meta);
    }
  }

  // Static achievement titles ordered from highest rarity to common
  const rarityOrder: Record<TitleRarity, number> = {
    SEASON_1: 0,
    SEASON_2: 1,
    SEASON_3: 2,
    LEGENDARY: 3,
    EPIC: 4,
    RARE: 5,
    COMMON: 6,
  };

  const staticTitles = ACHIEVEMENTS.map((a) => getTitleMeta(a.titleId)!)
    .filter(Boolean)
    .sort((a, b) => rarityOrder[a.rarity] - rarityOrder[b.rarity]);

  for (const meta of staticTitles) {
    if (!seen.has(meta.id)) {
      seen.add(meta.id);
      result.push(meta);
    }
  }

  return result;
}
