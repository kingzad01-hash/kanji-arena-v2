import { useEffect, useState } from 'react';
import { PlayerProfile, RankTier } from '../types/game';
import { TIER_ORDER } from './rankSystem';

export type SeasonPhase = 'ACTIVE' | 'COOLDOWN';

export interface WeeklySeasonStatus {
  seasonNumber: number;
  seasonId: string;
  seasonLabel: string;
  phase: SeasonPhase;
  isCooldown: boolean;
  weekStartMs: number;
  seasonActiveStartMs: number;
  nextResetAtMs: number;
  reopensAtMs: number;
  phaseEndsAtMs: number;
  msRemaining: number;
  countdownText: string;
  compactCountdown: string;
}

export interface SeasonResetOutcome {
  updated: PlayerProfile;
  didReset: boolean;
  previousSummary: {
    seasonId: string;
    tier: RankTier;
    rp: number;
  } | null;
}

// WIB (Asia/Jakarta, UTC+7) has no DST.
export const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
export const COOLDOWN_DURATION_MS = 5 * 60 * 60 * 1000; // Monday 00:00 - 05:00 WIB
export const WEEK_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

// Anchor: Monday, 2026-12-14 00:00:00 WIB === 2026-12-13 17:00:00 UTC
export const SEASON_EPOCH_UTC_MS = Date.UTC(2026, 11, 13, 17, 0, 0);

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

export function formatSeasonCountdown(ms: number, includeSeconds = true): string {
  const safeMs = Math.max(0, ms);
  const totalSeconds = Math.floor(safeMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (days > 0) {
    return `${days}h ${pad2(hours)}j ${pad2(minutes)}m`;
  }
  if (includeSeconds) {
    return `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
  }
  return `${pad2(hours)}j ${pad2(minutes)}m`;
}

export function formatWibDateTime(ms: number): string {
  try {
    const formatted = new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
    return `${formatted} WIB`;
  } catch {
    return '';
  }
}

export function getWeeklySeasonStatus(nowMs: number = Date.now()): WeeklySeasonStatus {
  const elapsed = nowMs - SEASON_EPOCH_UTC_MS;
  const weekIndex = Math.floor(elapsed / WEEK_DURATION_MS);
  const weekStartMs = SEASON_EPOCH_UTC_MS + weekIndex * WEEK_DURATION_MS;
  const seasonActiveStartMs = weekStartMs + COOLDOWN_DURATION_MS;
  const nextResetAtMs = weekStartMs + WEEK_DURATION_MS;
  const msIntoWeek = nowMs - weekStartMs;

  const seasonNumber = Math.max(1, weekIndex + 1);
  const seasonId = `S${seasonNumber}`;
  const seasonLabel = `Season ${seasonNumber}`;

  const isCooldown = msIntoWeek < COOLDOWN_DURATION_MS;
  const phase: SeasonPhase = isCooldown ? 'COOLDOWN' : 'ACTIVE';
  const reopensAtMs = isCooldown ? seasonActiveStartMs : nextResetAtMs + COOLDOWN_DURATION_MS;
  const phaseEndsAtMs = isCooldown ? seasonActiveStartMs : nextResetAtMs;
  const msRemaining = Math.max(0, phaseEndsAtMs - nowMs);

  return {
    seasonNumber,
    seasonId,
    seasonLabel,
    phase,
    isCooldown,
    weekStartMs,
    seasonActiveStartMs,
    nextResetAtMs,
    reopensAtMs,
    phaseEndsAtMs,
    msRemaining,
    countdownText: formatSeasonCountdown(msRemaining, true),
    compactCountdown: formatSeasonCountdown(msRemaining, isCooldown),
  };
}

export function useWeeklySeason(): WeeklySeasonStatus {
  const [status, setStatus] = useState<WeeklySeasonStatus>(() => getWeeklySeasonStatus());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setStatus(getWeeklySeasonStatus());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  return status;
}

/**
 * Evaluates whether a player's profile belongs to a prior weekly season and resets
 * seasonal competitive progress (RP, tier, wins, losses, pending promotion) while
 * preserving lifelong skill records (bestReflexMs, bestCombo, maxStepReached, accuracy).
 */
export function applyWeeklySeasonReset(
  profile: PlayerProfile,
  currentSeason: WeeklySeasonStatus
): SeasonResetOutcome {
  const storedSeasonId = (profile.seasonId || '').trim();

  // Seamless migration for legacy profiles created prior to Season 1 launch
  if (!storedSeasonId && currentSeason.seasonId === 'S1' && !currentSeason.isCooldown) {
    return {
      updated: {
        ...profile,
        seasonId: 'S1',
        lastSeasonId: profile.lastSeasonId || '',
        lastSeasonTier: profile.lastSeasonTier ?? null,
        lastSeasonRp: profile.lastSeasonRp ?? 0,
      },
      didReset: false,
      previousSummary: null,
    };
  }

  if (storedSeasonId === currentSeason.seasonId) {
    return {
      updated: profile,
      didReset: false,
      previousSummary: null,
    };
  }

  const prevTier: RankTier = TIER_ORDER.includes(profile.tier) ? profile.tier : 'Bronze';
  const prevRp = Math.max(0, Math.round(profile.rp || 0));
  const hadSeasonalActivity = prevRp > 0 || profile.wins > 0 || profile.losses > 0;
  const previousSeasonLabel = storedSeasonId || 'Pra-Season';

  const updated: PlayerProfile = {
    ...profile,
    lifetimeWins: Math.max(profile.lifetimeWins ?? 0, profile.wins),
    seasonId: currentSeason.seasonId,
    lastSeasonId: hadSeasonalActivity ? previousSeasonLabel : (profile.lastSeasonId || ''),
    lastSeasonTier: hadSeasonalActivity ? prevTier : (profile.lastSeasonTier ?? null),
    lastSeasonRp: hadSeasonalActivity ? prevRp : (profile.lastSeasonRp ?? 0),
    rp: 0,
    tier: 'Bronze',
    wins: 0,
    losses: 0,
    pendingPromotionTo: null,
  };

  return {
    updated,
    didReset: true,
    previousSummary: hadSeasonalActivity
      ? {
          seasonId: previousSeasonLabel,
          tier: prevTier,
          rp: prevRp,
        }
      : null,
  };
}
