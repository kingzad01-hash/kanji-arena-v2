import { KanjiEntry, LeaderboardEntry, PlayerProfile } from '../types/game';
import { DEFAULT_KANJI_DATASET } from '../data/kanjiData';
import { getWeeklySeasonStatus } from '../engine/seasonSystem';

const PROFILE_KEY = 'ka_player_profile_v1';
const CUSTOM_DATASET_KEY = 'ka_custom_kanji_dataset_v1';
const CLASS_LEADERBOARD_KEY = 'ka_class_leaderboard_v1';

export function createDefaultProfile(
  username: string = 'Kanji_Challenger',
  avatarId: string = 'kendo-student',
  customAvatarBase64: string | null = null
): PlayerProfile {
  return {
    username: username.trim().slice(0, 16) || 'Kanji_Challenger',
    avatarId,
    customAvatarBase64,
    rp: 0,
    tier: 'Bronze',
    wins: 0,
    losses: 0,
    lifetimeWins: 0,
    totalAnswers: 0,
    correctAnswers: 0,
    totalReactionMs: 0,
    bestReflexMs: null,
    bestCombo: 0,
    maxStepReached: 6,
    pendingPromotionTo: null,
    seasonId: getWeeklySeasonStatus().seasonId,
    lastSeasonId: '',
    lastSeasonTier: null,
    lastSeasonRp: 0,
    isOnline: true,
    lastActiveAtMs: Date.now(),
    equippedTitleId: '',
    equippedTitleLabel: '',
    equippedTitleRarity: '',
    unlockedAchievements: [],
    unlockedTitles: [],
  };
}

export function loadPlayerProfile(): PlayerProfile | null {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PlayerProfile;
    if (!parsed || !parsed.username) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function savePlayerProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // fallback if quota exceeded due to large image
  }
}

export function loadActiveKanjiDataset(): { entries: KanjiEntry[]; isCustom: boolean } {
  try {
    const raw = localStorage.getItem(CUSTOM_DATASET_KEY);
    if (!raw) return { entries: DEFAULT_KANJI_DATASET, isCustom: false };
    const parsed = JSON.parse(raw) as KanjiEntry[];
    if (Array.isArray(parsed) && parsed.length >= 4) {
      return { entries: parsed, isCustom: true };
    }
    return { entries: DEFAULT_KANJI_DATASET, isCustom: false };
  } catch {
    return { entries: DEFAULT_KANJI_DATASET, isCustom: false };
  }
}

export function saveCustomKanjiDataset(entries: KanjiEntry[]): void {
  localStorage.setItem(CUSTOM_DATASET_KEY, JSON.stringify(entries));
}

export function clearCustomKanjiDataset(): void {
  localStorage.removeItem(CUSTOM_DATASET_KEY);
}

export function loadClassLeaderboard(): LeaderboardEntry[] {
  try {
    const raw = localStorage.getItem(CLASS_LEADERBOARD_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LeaderboardEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveClassLeaderboard(entries: LeaderboardEntry[]): void {
  localStorage.setItem(CLASS_LEADERBOARD_KEY, JSON.stringify(entries));
}

/**
 * Resizes and center-crops uploaded user avatar photo to 160x160 JPEG Base64
 * to ensure crisp rendering and lightweight localStorage usage.
 */
export function resizeImageToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak didukung.'));
      img.onload = () => {
        const size = 160;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas tidak tersedia.'));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
