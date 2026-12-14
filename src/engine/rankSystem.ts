import { DivisionConfig, RankTier } from '../types/game';

export const DIVISIONS: DivisionConfig[] = [
  {
    tier: 'Bronze',
    jpTitle: '見習い',
    minRp: 0,
    maxRp: 299,
    nextThreshold: 300,
    minStep: 2,
    maxStep: 6,
    aiSpeedMs: 3500,
    accentHex: '#CD7F32',
    borderClass: 'tier-border-Bronze border-[#CD7F32]',
    textClass: 'text-[#E59A54]',
    bgTintClass: 'bg-[#CD7F32]/12',
  },
  {
    tier: 'Silver',
    jpTitle: '学習者',
    minRp: 300,
    maxRp: 699,
    nextThreshold: 700,
    minStep: 2,
    maxStep: 8,
    aiSpeedMs: 2800,
    accentHex: '#CBD5E1',
    borderClass: 'tier-border-Silver border-[#CBD5E1]',
    textClass: 'text-slate-200',
    bgTintClass: 'bg-slate-300/12',
  },
  {
    tier: 'Gold',
    jpTitle: '熟練者',
    minRp: 700,
    maxRp: 1199,
    nextThreshold: 1200,
    minStep: 2,
    maxStep: 11,
    aiSpeedMs: 2100,
    accentHex: '#FACC15',
    borderClass: 'tier-border-Gold border-yellow-400',
    textClass: 'text-yellow-300',
    bgTintClass: 'bg-yellow-400/12',
  },
  {
    tier: 'Platinum',
    jpTitle: '達人',
    minRp: 1200,
    maxRp: 1799,
    nextThreshold: 1800,
    minStep: 2,
    maxStep: 13,
    aiSpeedMs: 1600,
    accentHex: '#22D3EE',
    borderClass: 'tier-border-Platinum border-cyan-400',
    textClass: 'text-cyan-300',
    bgTintClass: 'bg-cyan-400/12',
  },
  {
    tier: 'Grandmaster',
    jpTitle: '漢字王',
    minRp: 1800,
    maxRp: 99999,
    nextThreshold: null,
    minStep: 2,
    maxStep: 15,
    aiSpeedMs: 1200,
    accentHex: '#EF4444',
    borderClass: 'tier-border-Grandmaster border-red-500',
    textClass: 'text-amber-300',
    bgTintClass: 'bg-red-500/12',
  },
];

export const TIER_ORDER: RankTier[] = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Grandmaster'];

export function getDivisionByTier(tier: RankTier): DivisionConfig {
  return DIVISIONS.find((d) => d.tier === tier) ?? DIVISIONS[0];
}

export function getDivisionFromRp(rp: number): DivisionConfig {
  if (rp >= 1800) return DIVISIONS[4];
  if (rp >= 1200) return DIVISIONS[3];
  if (rp >= 700) return DIVISIONS[2];
  if (rp >= 300) return DIVISIONS[1];
  return DIVISIONS[0];
}

export function getNextTier(tier: RankTier): RankTier | null {
  const idx = TIER_ORDER.indexOf(tier);
  if (idx === -1 || idx >= TIER_ORDER.length - 1) return null;
  return TIER_ORDER[idx + 1];
}

export function getTierStepLabel(tier: RankTier): string {
  const div = getDivisionByTier(tier);
  return `Step ${div.minStep} – Step ${div.maxStep}`;
}

export function getPromotionProgressPercent(rp: number, tier: RankTier): number {
  const div = getDivisionByTier(tier);
  if (div.nextThreshold === null) return 100;
  const span = div.nextThreshold - div.minRp;
  const progress = Math.max(0, Math.min(span, rp - div.minRp));
  return Math.round((progress / span) * 100);
}

/**
 * Computes RP change after a regular Ranked 1v1 match.
 * If winning pushes RP at or above the next tier's threshold, the player hits
 * the promotion gate and triggers a Best-of-3 Promotion Series.
 */
export function resolveRankedRpOutcome(
  currentRp: number,
  currentTier: RankTier,
  won: boolean,
  maxCombo: number,
  playerScorePercent: number
): {
  newRp: number;
  rpDelta: number;
  triggeredPromotionTo: RankTier | null;
} {
  const div = getDivisionByTier(currentTier);

  if (won) {
    const dominanceBonus = playerScorePercent >= 90 ? 12 : playerScorePercent >= 70 ? 6 : 0;
    const comboBonus = Math.min(15, Math.floor(maxCombo / 2) * 3);
    const gain = 42 + dominanceBonus + comboBonus;
    let newRp = currentRp + gain;

    const nextTier = getNextTier(currentTier);
    if (nextTier && div.nextThreshold !== null && newRp >= div.nextThreshold) {
      // Cap at threshold until BO3 promotion series is won
      newRp = div.nextThreshold;
      return {
        newRp,
        rpDelta: newRp - currentRp,
        triggeredPromotionTo: nextTier,
      };
    }

    return {
      newRp,
      rpDelta: gain,
      triggeredPromotionTo: null,
    };
  }

  // Loss penalty (never drops below current division floor)
  const loss = currentTier === 'Bronze' ? 14 : 20;
  const flooredRp = Math.max(div.minRp, currentRp - loss);
  return {
    newRp: flooredRp,
    rpDelta: flooredRp - currentRp,
    triggeredPromotionTo: null,
  };
}
