import React, { useEffect, useState } from 'react';
import { Flame, Swords } from 'lucide-react';
import { AiRival, BattleMode, PlayerProfile, RankTier } from '../types/game';
import { PlayerAvatar } from '../data/avatars';
import { getDivisionByTier, getTierStepLabel } from '../engine/rankSystem';
import { RenMascot } from './RenMascot';
import { TitleBadge } from './TitleBadge';
import { audioEngine } from '../utils/audioEngine';

interface MatchmakingViewProps {
  profile: PlayerProfile;
  rival: AiRival;
  mode: BattleMode;
  targetTier: RankTier;
  isPlayerGm?: boolean;
  onReady: () => void;
  onCancel: () => void;
}

export const MatchmakingView: React.FC<MatchmakingViewProps> = ({
  profile,
  rival,
  mode,
  targetTier,
  isPlayerGm = false,
  onReady,
  onCancel,
}) => {
  const [countdown, setCountdown] = useState(2);
  const activeTier = mode === 'PROMOTION' ? targetTier : profile.tier;
  const div = getDivisionByTier(activeTier);
  const playerDiv = getDivisionByTier(profile.tier);
  const rivalDiv = getDivisionByTier(rival.tier);

  useEffect(() => {
    if (mode === 'PROMOTION') {
      audioEngine.playPromotionTrigger();
    } else {
      audioEngine.playRenTalk();
    }
  }, [mode]);

  useEffect(() => {
    if (countdown <= 0) {
      audioEngine.playMatchStart();
      onReady();
      return;
    }
    const timer = window.setTimeout(() => {
      setCountdown((c) => c - 1);
    }, 850);
    return () => window.clearTimeout(timer);
  }, [countdown, onReady]);

  return (
    <div className="max-w-4xl mx-auto w-full px-4 sm:px-6 py-6 sm:py-10 space-y-5 sm:space-y-7 flex-1 flex flex-col justify-center">
      <RenMascot
        size="sm"
        mood={mode === 'PROMOTION' ? 'promo' : 'hype'}
        animatedBattle
        message={
          mode === 'PROMOTION'
            ? `PROMOTION MATCH! Menangkan 2 dari 3 ronde untuk naik ke ${targetTier}!`
            : `Lawan siap! Duel ${getTierStepLabel(activeTier)} dimulai sebentar lagi!`
        }
      />

      <div
        className={`rounded-2xl border p-5 sm:p-8 space-y-6 ${
          mode === 'PROMOTION'
            ? 'bg-gradient-to-br from-red-950/50 via-[#11182A] to-amber-950/30 border-red-500/60'
            : 'bg-[#11182A] border-white/8'
        }`}
      >
        <div className="text-center space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-orange-300">
            {mode === 'PROMOTION' ? (
              <>
                <Flame className="w-4 h-4 text-red-400" />
                <span className="text-red-300">PROMOTION SERIES · BO3</span>
              </>
            ) : (
              <>
                <Swords className="w-4 h-4" />
                <span>RANKED 1v1 · 60 DETIK</span>
              </>
            )}
          </div>
          <h2 className="font-display font-extrabold text-xl sm:text-3xl text-white">
            {div.tier} ({div.jpTitle}) · {getTierStepLabel(activeTier)}
          </h2>
        </div>

        {/* VS Face-off (Compact 2-player confrontation on both mobile & desktop) */}
        <div className="grid grid-cols-1 sm:grid-cols-11 gap-3 sm:gap-4 items-center py-2 border-y border-white/8">
          <div className="sm:col-span-5 flex items-center gap-3.5 py-2">
            <PlayerAvatar
              avatarId={profile.avatarId}
              customAvatarBase64={profile.customAvatarBase64}
              googlePhotoUrl={profile.googlePhotoUrl}
              tier={profile.tier}
              sizeClass="w-14 h-14 sm:w-16 sm:h-16"
              username={profile.username}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                {isPlayerGm && (
                  <>
                    <span className="font-display font-extrabold text-amber-300 tracking-wider">
                      GM
                    </span>
                    <span className="text-slate-600">·</span>
                  </>
                )}
                <span className={playerDiv.textClass}>
                  {playerDiv.tier} · {playerDiv.jpTitle}
                </span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-display font-bold text-base sm:text-lg text-white truncate">
                  {profile.username}
                </span>
                <TitleBadge
                  label={profile.equippedTitleLabel}
                  rarity={profile.equippedTitleRarity}
                  size="xs"
                />
              </div>
              <div className="font-mono-num text-xs text-slate-400">{profile.rp} RP</div>
            </div>
          </div>

          <div className="sm:col-span-1 flex items-center justify-center">
            <span className="font-display font-extrabold text-xl sm:text-2xl text-orange-400">
              VS
            </span>
          </div>

          <div className="sm:col-span-5 flex items-center justify-between sm:justify-end gap-3.5 py-2">
            <div className="min-w-0 sm:text-right order-2 sm:order-1">
              <div className="text-xs font-semibold">
                <span className="text-cyan-300">AI</span>
                <span className="text-slate-600"> · </span>
                <span className={rivalDiv.textClass}>
                  {rivalDiv.tier} · {rivalDiv.jpTitle}
                </span>
              </div>
              <div className="font-display font-bold text-base sm:text-lg text-white truncate">
                {rival.username}
              </div>
              <div className="font-mono-num text-xs text-slate-400">
                {rival.rp} RP · {(div.aiSpeedMs / 1000).toFixed(1)}s
              </div>
            </div>
            <div className="order-1 sm:order-2">
              <PlayerAvatar
                avatarId={rival.avatarId}
                tier={rival.tier}
                sizeClass="w-14 h-14 sm:w-16 sm:h-16"
                username={rival.username}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[46px] px-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-sm font-medium cursor-pointer"
          >
            Batal
          </button>

          <div className="flex items-center justify-between sm:justify-end gap-4">
            <span className="text-xs sm:text-sm text-slate-300">
              Mulai dalam{' '}
              <span className="font-mono-num font-bold text-orange-400 text-lg">
                {Math.max(1, countdown)}
              </span>
            </span>
            <button
              type="button"
              onClick={() => {
                audioEngine.playMatchStart();
                onReady();
              }}
              className="min-h-[46px] px-6 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-slate-950 font-display font-bold text-sm transition-all active:scale-[0.98] whitespace-nowrap cursor-pointer"
            >
              Masuk Sekarang
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
