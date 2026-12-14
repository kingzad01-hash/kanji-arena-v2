import React, { useEffect, useState } from 'react';
import { BookOpen, CalendarClock, Clock, Edit3, Flame, Music, Play, Swords, Trophy, Volume2, VolumeX } from 'lucide-react';
import { PlayerProfile } from '../types/game';
import { PlayerAvatar } from '../data/avatars';
import {
  DIVISIONS,
  getDivisionByTier,
  getNextTier,
  getPromotionProgressPercent,
  getTierStepLabel,
} from '../engine/rankSystem';
import { formatWibDateTime, WeeklySeasonStatus } from '../engine/seasonSystem';
import { RenMascot } from './RenMascot';
import { TitleBadge } from './TitleBadge';
import { audioEngine } from '../utils/audioEngine';

interface LobbyViewProps {
  profile: PlayerProfile;
  datasetCount: number;
  isCustomDataset: boolean;
  isPlayerGm?: boolean;
  season: WeeklySeasonStatus;
  onStartRanked: () => void;
  onOpenRoomHub: () => void;
  onStartPractice: (step: number) => void;
  onEditProfile: () => void;
  onOpenLeaderboard: () => void;
}

const LOBBY_QUOTES = [
  'Siap bertarung? Cari lawan PvP otomatis atau latih refleks bacaan Kanjimu!',
  'Jawab di bawah 1,5 detik untuk mendapatkan Speed Bonus dorongan ekstra!',
  'Hati-hati jangan asal menebak—jawaban salah memicu stun 1,5 detik.',
];

export const LobbyView: React.FC<LobbyViewProps> = ({
  profile,
  datasetCount,
  isCustomDataset,
  isPlayerGm = false,
  season,
  onStartRanked,
  onOpenRoomHub,
  onStartPractice,
  onEditProfile,
  onOpenLeaderboard,
}) => {
  const [selectedPracticeStep, setSelectedPracticeStep] = useState<number>(2);
  const [quoteIdx, setQuoteIdx] = useState(0);
  const [muted, setMuted] = useState(() => audioEngine.isMuted());
  const [bgmMuted, setBgmMuted] = useState(() => audioEngine.isBgmMuted());
  const [trackTitle, setTrackTitle] = useState(() => audioEngine.getCurrentTrackMeta().title);

  useEffect(() => {
    return audioEngine.subscribe(() => {
      setMuted(audioEngine.isMuted());
      setBgmMuted(audioEngine.isBgmMuted());
      setTrackTitle(audioEngine.getCurrentTrackMeta().title);
    });
  }, []);

  const currentDiv = getDivisionByTier(profile.tier);
  const nextTier = getNextTier(profile.tier);
  const promoProgress = getPromotionProgressPercent(profile.rp, profile.tier);

  const totalMatches = profile.wins + profile.losses;
  const winRate = totalMatches > 0 ? Math.round((profile.wins / totalMatches) * 100) : 0;
  const avgReaction =
    profile.correctAnswers > 0
      ? Math.round(profile.totalReactionMs / profile.correctAnswers)
      : 0;

  const toggleMute = () => {
    const next = !muted;
    audioEngine.setMuted(next);
    setMuted(next);
  };

  const toggleBgm = () => {
    const next = !audioEngine.isBgmMuted();
    audioEngine.setBgmMuted(next);
  };

  const renMessage = season.isCooldown
    ? `Mode Ranked sedang Cooldown (00:00–05:00 WIB)! Asah refleksmu di Latihan atau main Friendly PvP sebelum ${season.seasonLabel} dibuka jam 05:00 WIB!`
    : profile.pendingPromotionTo
      ? `PROMOTION MATCH siap! Menangkan 2 dari 3 ronde untuk naik ke ${profile.pendingPromotionTo}!`
      : LOBBY_QUOTES[quoteIdx];

  return (
    <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 py-5 sm:py-7 space-y-5 sm:space-y-6">
      {/* Top Row: Compact Ren Banner + OST & Audio Controls */}
      <div className="flex items-stretch gap-2 sm:gap-3">
        <div className="flex-1 min-w-0">
          <RenMascot
            size="sm"
            mood={season.isCooldown ? 'neutral' : profile.pendingPromotionTo ? 'promo' : 'neutral'}
            message={renMessage}
            onPoke={() => setQuoteIdx((prev) => (prev + 1) % LOBBY_QUOTES.length)}
          />
        </div>

        <button
          type="button"
          onClick={toggleBgm}
          aria-label={bgmMuted ? 'Putar Musik OST' : 'Matikan Musik OST'}
          title={bgmMuted ? 'OST Nonaktif' : `OST Aktif: ${trackTitle}`}
          className={`min-w-[48px] px-3 sm:px-3.5 rounded-2xl border inline-flex items-center justify-center gap-2 shrink-0 transition-colors cursor-pointer ${
            bgmMuted
              ? 'bg-[#11182A] border-white/8 text-slate-400 hover:border-white/20'
              : 'bg-[#11182A] border-cyan-400/35 text-cyan-300 hover:border-cyan-400/60'
          }`}
        >
          <Music className="w-5 h-5" />
          <span className="hidden sm:inline text-xs font-medium whitespace-nowrap">
            {bgmMuted ? 'OST Mati' : trackTitle}
          </span>
        </button>

        <button
          type="button"
          onClick={toggleMute}
          aria-label={muted ? 'Aktifkan Efek Suara' : 'Matikan Efek Suara'}
          title={muted ? 'Suara Nonaktif' : 'Suara Aktif'}
          className="min-w-[48px] px-3 sm:px-3.5 rounded-2xl bg-[#11182A] border border-white/8 hover:border-white/20 text-slate-200 inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
        >
          {muted ? (
            <VolumeX className="w-5 h-5 text-slate-400" />
          ) : (
            <Volume2 className="w-5 h-5 text-orange-400" />
          )}
          <span className="hidden sm:inline text-xs font-medium whitespace-nowrap">
            {muted ? 'Bisu' : 'Suara'}
          </span>
        </button>
      </div>

      {/* Weekly Season Schedule & Cooldown Status Strip */}
      <div
        className={`rounded-2xl border px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
          season.isCooldown
            ? 'bg-amber-500/10 border-amber-400/40'
            : 'bg-[#11182A] border-white/8'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              season.isCooldown
                ? 'bg-amber-400/15 text-amber-300'
                : 'bg-orange-500/15 text-orange-300'
            }`}
          >
            {season.isCooldown ? (
              <Clock className="w-4 h-4" />
            ) : (
              <CalendarClock className="w-4 h-4" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-display font-bold text-white">
              <span>{season.seasonLabel} Mingguan</span>
              <span
                className={`text-[11px] font-semibold ${
                  season.isCooldown ? 'text-amber-300' : 'text-emerald-400'
                }`}
              >
                · {season.isCooldown ? 'Cooldown (00:00–05:00 WIB)' : 'Aktif'}
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-400 truncate">
              {season.isCooldown
                ? `Reset selesai Minggu 24:00 WIB · Dibuka kembali ${formatWibDateTime(season.reopensAtMs)}`
                : `Reset tiap Minggu 24:00 WIB (${formatWibDateTime(season.nextResetAtMs)})`}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 pl-12 sm:pl-0">
          <span className="text-[11px] text-slate-400">
            {season.isCooldown ? 'Dibuka dalam' : 'Sisa season'}
          </span>
          <span
            className={`font-mono-num font-bold text-sm sm:text-base ${
              season.isCooldown ? 'text-amber-300' : 'text-cyan-300'
            }`}
          >
            {season.countdownText}
          </span>
        </div>
      </div>

      {/* Main 2-Column Lobby Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: Clean Player Summary Card (Zero Nested Boxes) */}
        <div className="lg:col-span-5 rounded-2xl bg-[#11182A] border border-white/8 p-5 sm:p-6 flex flex-col justify-between space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <PlayerAvatar
                avatarId={profile.avatarId}
                customAvatarBase64={profile.customAvatarBase64}
                googlePhotoUrl={profile.googlePhotoUrl}
                tier={profile.tier}
                sizeClass="w-16 h-16 sm:w-18 sm:h-18"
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
                  <span className={currentDiv.textClass}>
                    {currentDiv.tier} · {currentDiv.jpTitle}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h2 className="font-display font-bold text-xl sm:text-2xl text-white truncate mt-0.5">
                    {profile.username}
                  </h2>
                  <TitleBadge
                    label={profile.equippedTitleLabel}
                    rarity={profile.equippedTitleRarity}
                    size="xs"
                  />
                </div>
                <div className="text-xs text-slate-400 mt-0.5">
                  {getTierStepLabel(profile.tier)}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onEditProfile}
              title="Edit Profil"
              aria-label="Edit Profil"
              className="min-w-[44px] min-h-[44px] rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Edit3 className="w-4 h-4" />
            </button>
          </div>

          {/* RP Progress Bar */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300 font-medium">
                {profile.pendingPromotionTo
                  ? `Promosi ke ${profile.pendingPromotionTo} Siap`
                  : nextTier
                    ? `Menuju ${nextTier}`
                    : 'Divisi Puncak'}
              </span>
              <span className="font-mono-num font-bold text-white">
                {profile.rp}
                {currentDiv.nextThreshold !== null ? ` / ${currentDiv.nextThreshold} RP` : ' RP'}
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-slate-800/90 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${promoProgress}%`,
                  backgroundColor: currentDiv.accentHex,
                }}
              />
            </div>
          </div>

          {/* 4 Essential Player Metrics */}
          <div className="grid grid-cols-4 gap-2 pt-4 border-t border-white/8 text-center sm:text-left">
            <div>
              <div className="text-[11px] text-slate-400">RP</div>
              <div className="font-mono-num font-bold text-base sm:text-lg text-white mt-0.5">
                {profile.rp}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Rekor</div>
              <div className="font-mono-num font-bold text-base sm:text-lg text-white mt-0.5">
                {profile.wins}-{profile.losses}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Win Rate</div>
              <div className="font-mono-num font-bold text-base sm:text-lg text-emerald-400 mt-0.5">
                {winRate}%
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Refleks</div>
              <div className="font-mono-num font-bold text-base sm:text-lg text-cyan-300 mt-0.5">
                {avgReaction > 0 ? `${avgReaction}ms` : '-'}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Primary Battle Card + Quick Practice */}
        <div className="lg:col-span-7 flex flex-col gap-4 sm:gap-5">
          <div
            className={`rounded-2xl border p-5 sm:p-7 flex flex-col justify-between flex-1 ${
              season.isCooldown
                ? 'bg-[#11182A] border-amber-400/35'
                : profile.pendingPromotionTo
                  ? 'bg-gradient-to-br from-red-950/45 via-[#11182A] to-amber-950/25 border-red-500/55'
                  : 'bg-[#11182A] border-white/8'
            }`}
          >
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-orange-400">
                {season.isCooldown ? (
                  <>
                    <Clock className="w-4 h-4 text-amber-300" />
                    <span className="text-amber-300">
                      Cooldown Reset Mingguan · Dibuka Senin 05:00 WIB
                    </span>
                  </>
                ) : profile.pendingPromotionTo ? (
                  <>
                    <Flame className="w-4 h-4 text-red-400" />
                    <span className="text-red-300">
                      Promotion BO3 · Target {profile.pendingPromotionTo}
                    </span>
                  </>
                ) : (
                  <>
                    <Swords className="w-4 h-4" />
                    <span>Arena 60 Detik · {getTierStepLabel(profile.tier)}</span>
                  </>
                )}
              </div>

              <h1 className="font-display font-bold text-2xl sm:text-3xl text-white">
                {season.isCooldown
                  ? `${season.seasonLabel} Cooldown`
                  : profile.pendingPromotionTo
                    ? `Tantang Penjaga ${profile.pendingPromotionTo}`
                    : 'Siap Bertarung?'}
              </h1>

              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-xl">
                {season.isCooldown
                  ? `Peringkat telah direset ke awal ${season.seasonLabel}. Mode Ranked dibuka kembali Senin pukul 05:00 WIB (${season.countdownText}). Friendly PvP & Latihan tetap terbuka!`
                  : profile.pendingPromotionTo
                    ? 'Menangkan 2 dari 3 ronde untuk resmi naik divisi dan membuka Step lebih tinggi.'
                    : 'Tantang pemain lain di Room PvP (1v1, 2v2, 4v4) atau uji kecepatan refleksmu melawan AI Ranked.'}
              </p>
            </div>

            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onOpenRoomHub}
                className="min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-display font-bold text-sm transition-all active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Swords className="w-4 h-4" />
                <span>
                  {season.isCooldown ? 'Room PvP (Friendly)' : 'Room PvP (1v1/2v2/4v4)'}
                </span>
              </button>

              <button
                type="button"
                disabled={season.isCooldown}
                onClick={onStartRanked}
                className={`min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-display font-bold text-sm transition-all active:scale-[0.98] whitespace-nowrap shrink-0 ${
                  season.isCooldown
                    ? 'bg-white/6 border border-white/10 text-slate-400 cursor-not-allowed'
                    : profile.pendingPromotionTo
                      ? 'bg-red-500 hover:bg-red-400 text-white cursor-pointer'
                      : 'bg-orange-500 hover:bg-orange-400 text-slate-950 cursor-pointer'
                }`}
              >
                {season.isCooldown ? (
                  <Clock className="w-4 h-4 text-amber-300" />
                ) : (
                  <Play className="w-4 h-4 fill-current" />
                )}
                <span>
                  {season.isCooldown
                    ? `Dibuka 05:00 (${season.compactCountdown})`
                    : profile.pendingPromotionTo
                      ? 'Promotion Match'
                      : 'Ranked 1v1 AI'}
                </span>
              </button>

              <button
                type="button"
                onClick={onOpenLeaderboard}
                className="sm:col-span-2 lg:col-span-1 min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-slate-100 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Trophy className="w-4 h-4 text-yellow-400" />
                <span>Peringkat</span>
              </button>
            </div>
          </div>

          {/* Quick Practice Launcher */}
          <div className="rounded-2xl bg-[#11182A] border border-white/8 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-cyan-300 font-medium">
                <BookOpen className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  Latihan Step · {datasetCount} Kosakata{isCustomDataset ? ' (Kustom)' : ''}
                </span>
              </div>
              <div className="font-display font-bold text-base sm:text-lg text-white mt-0.5">
                Latihan Fokus Tanpa Pengaruh RP
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <select
                aria-label="Pilih Step Latihan"
                value={selectedPracticeStep}
                onChange={(e) => setSelectedPracticeStep(Number(e.target.value))}
                className="flex-1 sm:flex-initial min-h-[44px] rounded-xl bg-[#080C16] border border-white/12 px-3.5 py-2 text-sm font-medium text-white focus:border-cyan-400 focus:outline-none"
              >
                {Array.from({ length: 14 }, (_, idx) => idx + 2).map((stepNum) => (
                  <option key={stepNum} value={stepNum}>
                    Step {stepNum}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => onStartPractice(selectedPracticeStep)}
                className="min-h-[44px] inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-display font-bold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Latihan
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 5 Division Ladder: Horizontal snap scroll on mobile, 5 columns on desktop */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h3 className="font-display font-bold text-base sm:text-lg text-white">
            Tangga 5 Divisi
          </h3>
          <span className="text-xs text-slate-400">Geser di HP untuk melihat semua</span>
        </div>

        <div className="flex lg:grid lg:grid-cols-5 gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1">
          {DIVISIONS.map((div) => {
            const isCurrent = div.tier === profile.tier;
            return (
              <div
                key={div.tier}
                className={`min-w-[185px] sm:min-w-[200px] lg:min-w-0 snap-start rounded-2xl p-4 border transition-colors ${
                  isCurrent
                    ? `bg-[#11182A] ${div.borderClass}`
                    : 'bg-[#11182A]/55 border-white/8'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`font-display font-bold text-base ${div.textClass}`}>
                    {div.tier}
                  </span>
                  <span className="font-jp text-xs text-slate-300">{div.jpTitle}</span>
                </div>
                <div className="font-mono-num text-xs text-slate-200 mt-2">
                  {div.nextThreshold ? `${div.minRp}–${div.maxRp} RP` : `${div.minRp}+ RP`}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  Step {div.minStep}–{div.maxStep} · AI {(div.aiSpeedMs / 1000).toFixed(1)}s
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
