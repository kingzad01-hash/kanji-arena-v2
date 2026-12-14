import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  Check,
  Clock,
  Copy,
  Crown,
  Pin,
  PlusCircle,
  RefreshCw,
  Trash2,
  Trophy,
  Upload,
  Users,
  Wifi,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import { LeaderboardEntry, PlayerProfile, SeasonWinnerRecord } from '../types/game';
import { AI_RIVALS } from '../data/aiRivals';
import { PlayerAvatar } from '../data/avatars';
import { getDivisionByTier } from '../engine/rankSystem';
import { getTitleMeta, makeSeasonPodiumTitleId } from '../engine/achievementSystem';
import { WeeklySeasonStatus } from '../engine/seasonSystem';
import { decodeShareCode, encodeShareCode } from '../utils/classSync';
import {
  fetchAllSeasonWinners,
  fetchOnlineLeaderboard,
  isLeaderboardEntryOnline,
} from '../utils/apiClient';
import { TitleBadge } from './TitleBadge';

interface LeaderboardViewProps {
  profile: PlayerProfile;
  classEntries: LeaderboardEntry[];
  adminUids?: string[];
  season: WeeklySeasonStatus;
  onAddClassEntries: (entries: LeaderboardEntry[]) => void;
  onClearClassEntries: () => void;
}

type LeaderboardTab = 'RP' | 'REFLEX' | 'STEP';

const INITIAL_VISIBLE_RANKS = 20;
const SCROLL_BATCH_SIZE = 20;
const ONLINE_FETCH_LIMIT = 100;

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  profile,
  classEntries,
  adminUids = [],
  season,
  onAddClassEntries,
  onClearClassEntries,
}) => {
  const [activeTab, setActiveTab] = useState<LeaderboardTab>('RP');
  const [visibleCount, setVisibleCount] = useState<number>(INITIAL_VISIBLE_RANKS);
  const [copiedCode, setCopiedCode] = useState(false);
  const [showTeacherInput, setShowTeacherInput] = useState(false);
  const [studentCodeInput, setStudentCodeInput] = useState('');
  const [importFeedback, setImportFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  const [onlineEntries, setOnlineEntries] = useState<LeaderboardEntry[]>([]);
  const [loadingOnline, setLoadingOnline] = useState(true);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [pastSeasonWinners, setPastSeasonWinners] = useState<SeasonWinnerRecord | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const myRowRef = useRef<HTMLTableRowElement | null>(null);
  const pendingJumpRef = useRef<boolean>(false);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const loadOnline = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) {
      setLoadingOnline(true);
    }
    try {
      const rows = await fetchOnlineLeaderboard(ONLINE_FETCH_LIMIT);
      setOnlineEntries(rows);
      setOnlineError(null);
      setNowMs(Date.now());
    } catch (err) {
      setOnlineError(
        err instanceof Error ? err.message : 'Gagal memuat peringkat online dari server.'
      );
    } finally {
      if (!opts?.silent) {
        setLoadingOnline(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!profile.uid) return;
    void loadOnline();
    const pollTimer = window.setInterval(() => {
      void loadOnline({ silent: true });
    }, 20_000);
    return () => window.clearInterval(pollTimer);
  }, [loadOnline, profile.uid]);

  useEffect(() => {
    if (!profile.uid) return;
    let active = true;
    fetchAllSeasonWinners(4)
      .then((records) => {
        if (!active) return;
        const latest =
          records.find((r) => r.seasonId !== season.seasonId && r.winners.length > 0) ?? null;
        setPastSeasonWinners(latest);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [profile.uid, season.seasonId]);

  const [aiJitterSeed] = useState(() => Math.floor(Math.random() * 15));
  const shareCode = useMemo(() => encodeShareCode(profile), [profile]);

  const activeOnlineCount = useMemo(() => {
    const othersOnline = onlineEntries.filter(
      (row) => (!profile.uid || row.id !== `online-${profile.uid}`) && isLeaderboardEntryOnline(row, nowMs)
    ).length;
    return othersOnline + 1;
  }, [nowMs, onlineEntries, profile.uid]);

  const combinedEntries = useMemo<LeaderboardEntry[]>(() => {
    const playerAccuracy =
      profile.totalAnswers > 0
        ? Math.round((profile.correctAnswers / profile.totalAnswers) * 100)
        : 0;
    const playerReflex =
      profile.bestReflexMs ??
      (profile.correctAnswers > 0
        ? Math.round(profile.totalReactionMs / profile.correctAnswers)
        : 0);

    const playerRow: LeaderboardEntry = {
      id: 'local-player',
      username: profile.username,
      avatarId: profile.avatarId,
      customAvatarBase64: profile.customAvatarBase64 ?? profile.googlePhotoUrl,
      tier: profile.tier,
      rp: profile.rp,
      bestReflexMs: playerReflex,
      accuracy: playerAccuracy,
      maxStep: profile.maxStepReached,
      source: 'PLAYER',
      isOnline: true,
      lastActiveAtMs: nowMs,
      equippedTitleLabel: profile.equippedTitleLabel,
      equippedTitleRarity: profile.equippedTitleRarity,
    };

    const otherOnlineRows = onlineEntries
      .filter((row) => !profile.uid || row.id !== `online-${profile.uid}`)
      .map((row) => {
        const sameSeason =
          row.seasonId === season.seasonId ||
          (!row.seasonId && season.seasonNumber === 1 && !season.isCooldown);
        if (sameSeason) return row;
        return {
          ...row,
          rp: 0,
          tier: 'Bronze' as const,
        };
      });

    const aiRows: LeaderboardEntry[] = AI_RIVALS.map((rival, idx) => {
      const rpDrift = ((idx + aiJitterSeed) % 5) * 4 - 8;
      return {
        id: rival.id,
        username: rival.username,
        avatarId: rival.avatarId,
        tier: rival.tier,
        rp: Math.max(20, rival.rp + rpDrift),
        bestReflexMs: rival.bestReflexMs,
        accuracy: rival.accuracy,
        maxStep: rival.maxStep,
        source: 'AI',
      };
    });

    const all = [playerRow, ...otherOnlineRows, ...classEntries, ...aiRows];

    return all.sort((a, b) => {
      if (activeTab === 'RP') {
        return b.rp - a.rp || b.accuracy - a.accuracy;
      }
      if (activeTab === 'REFLEX') {
        const aSpeed = a.bestReflexMs > 0 ? a.bestReflexMs : 999999;
        const bSpeed = b.bestReflexMs > 0 ? b.bestReflexMs : 999999;
        return aSpeed - bSpeed || b.rp - a.rp;
      }
      return b.maxStep - a.maxStep || b.accuracy - a.accuracy || b.rp - a.rp;
    });
  }, [activeTab, aiJitterSeed, classEntries, nowMs, onlineEntries, profile, season.isCooldown, season.seasonId, season.seasonNumber]);

  const myRankIndex = useMemo(
    () => combinedEntries.findIndex((entry) => entry.id === 'local-player'),
    [combinedEntries]
  );
  const myEntry = myRankIndex >= 0 ? combinedEntries[myRankIndex] : null;
  const myRankNumber = myRankIndex >= 0 ? myRankIndex + 1 : 0;

  const visibleEntries = useMemo(
    () => combinedEntries.slice(0, visibleCount),
    [combinedEntries, visibleCount]
  );
  const hasMoreRanks = visibleCount < combinedEntries.length;

  // Reset back to Top 20 & top scroll position when changing category tab
  const handleSelectTab = (tab: LeaderboardTab) => {
    setActiveTab(tab);
    setVisibleCount(INITIAL_VISIBLE_RANKS);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  };

  const revealNextBatch = useCallback(() => {
    setVisibleCount((prev) =>
      prev >= combinedEntries.length
        ? prev
        : Math.min(combinedEntries.length, prev + SCROLL_BATCH_SIZE)
    );
  }, [combinedEntries.length]);

  const handleListScroll = useCallback(
    (e: React.UIEvent<HTMLDivElement>) => {
      if (!hasMoreRanks) return;
      const el = e.currentTarget;
      const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
      if (distanceFromBottom <= 96) {
        revealNextBatch();
      }
    },
    [hasMoreRanks, revealNextBatch]
  );

  const handleShortListWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      if (!hasMoreRanks || e.deltaY <= 0) return;
      const el = scrollContainerRef.current;
      if (el && el.scrollHeight <= el.clientHeight + 4) {
        revealNextBatch();
      }
    },
    [hasMoreRanks, revealNextBatch]
  );

  const handleShortListTouch = useCallback(() => {
    if (!hasMoreRanks) return;
    const el = scrollContainerRef.current;
    if (el && el.scrollHeight <= el.clientHeight + 4) {
      revealNextBatch();
    }
  }, [hasMoreRanks, revealNextBatch]);

  const handleJumpToMyRank = () => {
    if (myRankIndex < 0) return;
    if (myRankIndex + 1 > visibleCount) {
      pendingJumpRef.current = true;
      setVisibleCount(Math.min(combinedEntries.length, myRankIndex + 5));
      return;
    }
    myRowRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  useEffect(() => {
    if (pendingJumpRef.current && myRowRef.current) {
      pendingJumpRef.current = false;
      myRowRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [visibleCount]);

  const handleCopyShareCode = async () => {
    try {
      await navigator.clipboard.writeText(shareCode);
    } catch {
      // ignore
    }
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 2500);
  };

  const handleImportStudentCodes = (e: React.FormEvent) => {
    e.preventDefault();
    setImportFeedback(null);
    const tokens = studentCodeInput
      .split(/[\s,\n]+/)
      .map((t) => t.trim())
      .filter(Boolean);

    if (tokens.length === 0) {
      setImportFeedback({ type: 'err', text: 'Tempel minimal satu kode skor berawalan KA-.' });
      return;
    }

    const parsed: LeaderboardEntry[] = [];
    const errors: string[] = [];

    for (const token of tokens) {
      try {
        parsed.push(decodeShareCode(token));
      } catch (err) {
        errors.push(err instanceof Error ? err.message : 'Kode tidak valid');
      }
    }

    if (parsed.length > 0) {
      onAddClassEntries(parsed);
      setStudentCodeInput('');
      setImportFeedback({
        type: 'ok',
        text: `${parsed.length} data siswa ditambahkan${
          errors.length > 0 ? ` (${errors.length} dilewati)` : '!'
        }`,
      });
    } else {
      setImportFeedback({
        type: 'err',
        text: errors[0] || 'Semua kode yang dimasukkan tidak valid.',
      });
    }
  };

  const myDiv = myEntry ? getDivisionByTier(myEntry.tier) : getDivisionByTier(profile.tier);

  return (
    <div className="max-w-6xl mx-auto w-full flex-1 min-h-0 flex flex-col px-3.5 sm:px-6 pt-3 sm:pt-5 pb-3 sm:pb-5 gap-3 sm:gap-4 overflow-hidden">
      {/* Fixed Header & Action Bar */}
      <div className="shrink-0 rounded-2xl bg-[#11182A] border border-white/8 p-3.5 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-medium text-orange-300">
            <Users className="w-4 h-4 shrink-0" />
            <span className="truncate">
              {season.seasonLabel} · {activeOnlineCount} Siswa Online ·{' '}
              {season.isCooldown
                ? `Cooldown → 05:00 WIB (${season.compactCountdown})`
                : `Reset ${season.compactCountdown}`}
            </span>
          </div>
          <h1 className="font-display font-bold text-lg sm:text-2xl text-white mt-0.5 truncate">
            Papan Peringkat {season.seasonLabel}
          </h1>
        </div>

        <div className="flex items-center gap-2 shrink-0 overflow-x-auto no-scrollbar">
          <button
            type="button"
            disabled={loadingOnline}
            onClick={() => void loadOnline()}
            aria-label="Segarkan Peringkat"
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl bg-white/6 hover:bg-white/10 text-slate-200 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loadingOnline ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Segarkan</span>
          </button>

          <button
            type="button"
            onClick={handleCopyShareCode}
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-slate-950 font-display font-bold text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            <span>{copiedCode ? 'Tersalin!' : 'Salin Kode'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowTeacherInput(true)}
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-display font-bold text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Kode Siswa</span>
          </button>
        </div>
      </div>

      {onlineError && (
        <div className="shrink-0 rounded-xl bg-red-500/10 border border-red-500/40 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs text-red-200">
          <span className="truncate">{onlineError}</span>
          <button
            type="button"
            onClick={() => void loadOnline()}
            className="px-2.5 py-1 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-100 font-semibold shrink-0 cursor-pointer"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {season.isCooldown && (
        <div className="shrink-0 rounded-xl bg-amber-500/10 border border-amber-400/35 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs text-amber-200">
          <div className="flex items-center gap-2 min-w-0">
            <Clock className="w-4 h-4 text-amber-300 shrink-0" />
            <span className="truncate">
              Cooldown Reset Mingguan (00:00–05:00 WIB) — Mode Ranked dibuka Senin 05:00 WIB
            </span>
          </div>
          <span className="font-mono-num font-bold text-amber-300 shrink-0">
            {season.countdownText}
          </span>
        </div>
      )}

      {pastSeasonWinners && pastSeasonWinners.winners.length > 0 && (
        <div className="shrink-0 rounded-xl bg-[#11182A] border border-amber-400/30 px-3.5 py-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-display font-bold text-amber-300 shrink-0">
            <Crown className="w-4 h-4 shrink-0" />
            <span>Juara {pastSeasonWinners.seasonId}:</span>
          </div>
          <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar">
            {pastSeasonWinners.winners.map((w) => {
              const titleId = makeSeasonPodiumTitleId(pastSeasonWinners.seasonId, w.rank);
              const meta = getTitleMeta(titleId);
              return (
                <div
                  key={`${pastSeasonWinners.seasonId}-${w.rank}-${w.uid}`}
                  className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#080C16]/80 border border-white/8 shrink-0"
                >
                  <span className="font-display font-bold text-xs text-white truncate max-w-[110px]">
                    #{w.rank} {w.username}
                  </span>
                  {meta && <TitleBadge label={meta.label} rarity={meta.rarity} size="xs" />}
                  <span className="font-mono-num text-[11px] text-slate-400">{w.rp} RP</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Fixed Category Tabs + View Counter */}
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="grid grid-cols-3 sm:inline-flex items-center gap-1.5 p-1 rounded-xl bg-[#11182A] border border-white/8">
          <button
            type="button"
            onClick={() => handleSelectTab('RP')}
            className={`min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'RP'
                ? 'bg-orange-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Trophy className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span>RP Rank</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectTab('REFLEX')}
            className={`min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'REFLEX'
                ? 'bg-cyan-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Zap className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span>Refleks</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectTab('STEP')}
            className={`min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'STEP'
                ? 'bg-yellow-400 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <span>Step</span>
          </button>
        </div>

          <div className="text-xs text-slate-400 px-1 flex items-center justify-between sm:justify-end gap-2">
          <span>
            {loadingOnline && onlineEntries.length === 0 ? (
              'Memuat peringkat server...'
            ) : (
              <>
                Menampilkan{' '}
                <strong className="font-mono-num text-slate-200">
                  Top {visibleEntries.length}
                </strong>{' '}
                dari <span className="font-mono-num text-slate-200">{combinedEntries.length}</span>
              </>
            )}
          </span>
          {hasMoreRanks && (
            <span className="text-cyan-300 sm:hidden">Scroll untuk bawahnya</span>
          )}
        </div>
      </div>

      {/* Viewport-Locked Rank Card: ONLY the list scrolls internally + Bottom Frozen Personal Rank */}
      <div className="flex-1 min-h-0 flex flex-col rounded-2xl bg-[#11182A] border border-white/8 overflow-hidden">
        {/* Scrollable List Region */}
        <div
          ref={scrollContainerRef}
          onScroll={handleListScroll}
          onWheel={handleShortListWheel}
          onTouchMove={handleShortListTouch}
          className="flex-1 min-h-0 overflow-y-auto overflow-x-auto overscroll-contain"
        >
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-[#0B101D] border-b border-white/8">
              <tr className="text-[11px] sm:text-xs text-slate-400">
                <th className="py-3 px-3 sm:px-4 font-medium w-10 sm:w-14">#</th>
                <th className="py-3 px-2 sm:px-4 font-medium">Penantang</th>
                <th className="hidden md:table-cell py-3 px-4 font-medium">Divisi</th>
                <th className="py-3 px-3 sm:px-4 font-medium text-right">
                  {activeTab === 'REFLEX' ? (
                    <span className="sm:hidden">Refleks</span>
                  ) : activeTab === 'STEP' ? (
                    <span className="sm:hidden">Step</span>
                  ) : (
                    <span className="sm:hidden">RP</span>
                  )}
                  <span className="hidden sm:inline">RP</span>
                </th>
                <th className="hidden sm:table-cell py-3 px-4 font-medium text-right">Refleks</th>
                <th className="hidden md:table-cell py-3 px-4 font-medium text-right">Akurasi</th>
                <th className="hidden sm:table-cell py-3 px-4 font-medium text-right">Step</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6 text-xs sm:text-sm">
              {visibleEntries.map((entry, index) => {
                const div = getDivisionByTier(entry.tier);
                const isPlayer = entry.source === 'PLAYER';
                const isOnline = entry.source === 'ONLINE';
                const isClass = entry.source === 'CLASS';
                const peerOnline = isOnline ? isLeaderboardEntryOnline(entry, nowMs) : false;
                const entryUid = isPlayer
                  ? profile.uid
                  : isOnline && entry.id.startsWith('online-')
                    ? entry.id.slice(7)
                    : undefined;
                const isGm = Boolean(entryUid && adminUids.includes(entryUid));

                return (
                  <tr
                    key={entry.id}
                    ref={isPlayer ? myRowRef : undefined}
                    className={
                      isPlayer
                        ? 'bg-orange-500/14'
                        : isOnline && peerOnline
                          ? 'bg-emerald-500/5 hover:bg-emerald-500/10'
                          : isClass
                            ? 'bg-cyan-500/5 hover:bg-cyan-500/10'
                            : 'hover:bg-white/[0.02]'
                    }
                  >
                    <td className="py-3 px-3 sm:px-4 font-mono-num font-bold text-slate-300">
                      {index + 1}
                    </td>
                    <td className="py-3 px-2 sm:px-4">
                      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                        <PlayerAvatar
                          avatarId={entry.avatarId}
                          customAvatarBase64={entry.customAvatarBase64}
                          tier={entry.tier}
                          sizeClass="w-9 h-9 sm:w-10 sm:h-10"
                          username={entry.username}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center flex-wrap gap-1.5 min-w-0">
                            <span className="font-display font-bold text-white truncate max-w-[130px] sm:max-w-none">
                              {entry.username}
                            </span>
                            {isGm && (
                              <span className="text-[10px] font-display font-extrabold text-amber-300 tracking-wider shrink-0">
                                GM
                              </span>
                            )}
                            <TitleBadge
                              label={entry.equippedTitleLabel}
                              rarity={entry.equippedTitleRarity}
                              size="xs"
                            />
                          </div>
                          <div className="text-[11px] text-slate-400 flex items-center gap-1 truncate mt-0.5">
                            <span className={`md:hidden font-medium ${div.textClass}`}>
                              {div.tier} ·
                            </span>
                            {isPlayer ? (
                              <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                                <Wifi className="w-3 h-3 shrink-0" />
                                <span>Anda · Online</span>
                              </span>
                            ) : isOnline ? (
                              peerOnline ? (
                                <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                                  <Wifi className="w-3 h-3 shrink-0" />
                                  <span>Online</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-slate-400">
                                  <WifiOff className="w-3 h-3 text-slate-500 shrink-0" />
                                  <span>Offline</span>
                                </span>
                              )
                            ) : isClass ? (
                              <span>Kelas</span>
                            ) : (
                              <span>AI</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="hidden md:table-cell py-3 px-4">
                      <span className={`font-semibold text-xs ${div.textClass}`}>
                        {div.tier} · {div.jpTitle}
                      </span>
                    </td>
                    <td className="py-3 px-3 sm:px-4 text-right font-mono-num font-bold text-white whitespace-nowrap">
                      <span className="sm:hidden">
                        {activeTab === 'REFLEX'
                          ? entry.bestReflexMs > 0
                            ? `${entry.bestReflexMs}ms`
                            : '-'
                          : activeTab === 'STEP'
                            ? `Step ${entry.maxStep}`
                            : `${entry.rp}`}
                      </span>
                      <span className="hidden sm:inline">{entry.rp}</span>
                    </td>
                    <td className="hidden sm:table-cell py-3 px-4 text-right font-mono-num text-cyan-300 whitespace-nowrap">
                      {entry.bestReflexMs > 0 ? `${entry.bestReflexMs} ms` : '-'}
                    </td>
                    <td className="hidden md:table-cell py-3 px-4 text-right font-mono-num text-emerald-400">
                      {entry.accuracy}%
                    </td>
                    <td className="hidden sm:table-cell py-3 px-4 text-right font-mono-num text-slate-200 whitespace-nowrap">
                      Step {entry.maxStep}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {hasMoreRanks && (
            <div className="border-t border-white/6 px-4 py-3 text-center">
              <button
                type="button"
                onClick={revealNextBatch}
                className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-cyan-300 transition-colors cursor-pointer"
              >
                <ArrowDown className="w-3.5 h-3.5" />
                <span>
                  Gulir ke bawah untuk membuka peringkat {visibleCount + 1}–{combinedEntries.length}
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Bottom-Pinned Freeze View for Player's Own Rank */}
        {myEntry && (
          <button
            type="button"
            onClick={handleJumpToMyRank}
            title="Ketuk untuk melompat ke baris peringkat Anda"
            className="shrink-0 w-full text-left border-t border-orange-400/35 bg-[#162038] hover:bg-[#1B2744] transition-colors px-3 sm:px-4 py-2.5 sm:py-3 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <div className="w-8 sm:w-10 shrink-0 font-mono-num font-extrabold text-sm sm:text-base text-orange-400">
                  #{myRankNumber}
                </div>
                <PlayerAvatar
                  avatarId={myEntry.avatarId}
                  customAvatarBase64={myEntry.customAvatarBase64}
                  tier={myEntry.tier}
                  sizeClass="w-9 h-9 sm:w-10 sm:h-10"
                  username={myEntry.username}
                />
                <div className="min-w-0">
                  <div className="flex items-center flex-wrap gap-1.5 min-w-0">
                    <span className="font-display font-bold text-xs sm:text-sm text-white truncate">
                      {myEntry.username}
                    </span>
                    {profile.uid && adminUids.includes(profile.uid) && (
                      <span className="text-[10px] font-display font-extrabold text-amber-300 tracking-wider shrink-0">
                        GM
                      </span>
                    )}
                    <TitleBadge
                      label={profile.equippedTitleLabel}
                      rarity={profile.equippedTitleRarity}
                      size="xs"
                    />
                    <span className="text-[11px] font-semibold text-orange-300 shrink-0">
                      (Anda)
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-300 flex items-center gap-1.5 truncate">
                    <Pin className="w-3 h-3 text-orange-400 shrink-0" />
                    <span className={myDiv.textClass}>
                      {myDiv.tier} · {myDiv.jpTitle}
                    </span>
                    <span className="text-slate-500">·</span>
                    <span className="text-slate-400">
                      {myRankNumber > visibleCount ? 'Ketuk untuk lihat di daftar' : 'Posisi Anda'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-4 sm:gap-6 shrink-0 font-mono-num text-xs sm:text-sm text-right">
                <div className="sm:hidden font-bold text-white whitespace-nowrap">
                  {activeTab === 'REFLEX'
                    ? myEntry.bestReflexMs > 0
                      ? `${myEntry.bestReflexMs}ms`
                      : '-'
                    : activeTab === 'STEP'
                      ? `Step ${myEntry.maxStep}`
                      : `${myEntry.rp} RP`}
                </div>

                <div className="hidden sm:block">
                  <div className="text-[10px] text-slate-400">RP</div>
                  <div className="font-bold text-white">{myEntry.rp}</div>
                </div>
                <div className="hidden sm:block">
                  <div className="text-[10px] text-slate-400">Refleks</div>
                  <div className="text-cyan-300">
                    {myEntry.bestReflexMs > 0 ? `${myEntry.bestReflexMs} ms` : '-'}
                  </div>
                </div>
                <div className="hidden md:block">
                  <div className="text-[10px] text-slate-400">Akurasi</div>
                  <div className="text-emerald-400">{myEntry.accuracy}%</div>
                </div>
                <div className="hidden sm:block">
                  <div className="text-[10px] text-slate-400">Step</div>
                  <div className="text-slate-200">Step {myEntry.maxStep}</div>
                </div>
              </div>
            </div>
          </button>
        )}
      </div>

      {/* Isolated Modal Pop-up for Student Codes (Never Pushes Page Height) */}
      {showTeacherInput && (
        <div
          className="fixed inset-0 z-50 bg-[#080C16]/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowTeacherInput(false)}
        >
          <form
            onSubmit={handleImportStudentCodes}
            onClick={(e) => e.stopPropagation()}
            className="max-w-lg w-full rounded-2xl bg-[#11182A] border border-cyan-500/40 p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-base sm:text-lg text-white">
                  Input Kode Siswa (KA-)
                </h2>
                <p className="text-xs text-slate-400 mt-0.5 break-all">
                  Kode Anda:{' '}
                  <code className="font-mono-num text-orange-300 select-all">{shareCode}</code>
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup"
                onClick={() => setShowTeacherInput(false)}
                className="min-h-[44px] min-w-[44px] -mt-2 -mr-2 rounded-xl flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/6 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <textarea
              rows={3}
              value={studentCodeInput}
              onChange={(e) => setStudentCodeInput(e.target.value)}
              placeholder="Tempel satu atau beberapa kode KA-..."
              className="w-full rounded-xl bg-[#080C16] border border-white/12 focus:border-cyan-400 focus:outline-none p-3 font-mono-num text-xs text-slate-100"
            />

            {importFeedback && (
              <div
                className={`rounded-xl px-4 py-2.5 text-xs border ${
                  importFeedback.type === 'ok'
                    ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                    : 'bg-red-500/10 border-red-500/40 text-red-300'
                }`}
              >
                {importFeedback.text}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div>
                {classEntries.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearClassEntries}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-300 text-xs font-medium cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus ({classEntries.length})</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => setShowTeacherInput(false)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-white/6 hover:bg-white/10 text-slate-300 text-xs font-medium cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-display font-bold text-xs cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Tambahkan</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
