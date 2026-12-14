import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  CalendarClock,
  Check,
  Crown,
  Database,
  Download,
  Edit3,
  FileSpreadsheet,
  History,
  Lock,
  LogOut,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Swords,
  Upload,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import {
  AdminRole,
  GlobalQuestionBankMeta,
  KanjiEntry,
  LeaderboardEntry,
  MatchRecord,
  PlayerProfile,
} from '../types/game';
import { PlayerAvatar } from '../data/avatars';
import { getDivisionByTier, getTierStepLabel } from '../engine/rankSystem';
import {
  ACHIEVEMENTS,
  getAllCollectibleTitles,
  getRarityLabel,
  getTitleMeta,
} from '../engine/achievementSystem';
import { formatWibDateTime, WeeklySeasonStatus } from '../engine/seasonSystem';
import {
  downloadKanjiTemplateCsv,
  downloadKanjiTemplateXlsx,
  IMPORT_COLUMN_GUIDE,
  parseKanjiSpreadsheet,
} from '../utils/excelImport';
import {
  fetchOnlineLeaderboard,
  fetchPlayerMatchHistory,
  grantGameMasterRole,
  revokeGameMasterRole,
} from '../utils/apiClient';
import { ProfileSetupView } from './ProfileSetupView';
import { TitleBadge } from './TitleBadge';

interface ProfileManagerViewProps {
  profile: PlayerProfile;
  uid: string;
  dataset: KanjiEntry[];
  isCustomDataset: boolean;
  globalBankMeta: GlobalQuestionBankMeta | null;
  isGameMaster: boolean;
  isSuperGm: boolean;
  adminRoles: AdminRole[];
  season: WeeklySeasonStatus;
  onUpdateProfile: (
    username: string,
    avatarId: string,
    customAvatarBase64: string | null
  ) => Promise<void> | void;
  onEquipTitle: (titleId: string) => void;
  onImportDataset: (entries: KanjiEntry[], sourceName: string) => Promise<void>;
  onResetDataset: () => Promise<void>;
  onRefreshAdminState: () => Promise<void>;
  onSignOut: () => void;
}

function formatDateTime(ts: number): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

export const ProfileManagerView: React.FC<ProfileManagerViewProps> = ({
  profile,
  uid,
  dataset,
  isCustomDataset,
  globalBankMeta,
  isGameMaster,
  isSuperGm,
  adminRoles,
  season,
  onUpdateProfile,
  onEquipTitle,
  onImportDataset,
  onResetDataset,
  onRefreshAdminState,
  onSignOut,
}) => {
  const [editing, setEditing] = useState(false);
  const [importStatus, setImportStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [isDownloadingXlsx, setIsDownloadingXlsx] = useState(false);
  const [matchHistory, setMatchHistory] = useState<MatchRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [historyError, setHistoryError] = useState<string | null>(null);

  // Game Master Console states
  const [registeredPlayers, setRegisteredPlayers] = useState<LeaderboardEntry[]>([]);
  const [loadingPlayers, setLoadingPlayers] = useState(false);
  const [playersError, setPlayersError] = useState<string | null>(null);
  const [playerSearch, setPlayerSearch] = useState('');
  const [gmActionStatus, setGmActionStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [gmBusyUid, setGmBusyUid] = useState<string | null>(null);

  const fileRef = useRef<HTMLInputElement | null>(null);

  const loadMatchHistory = useCallback(async () => {
    setLoadingHistory(true);
    setHistoryError(null);
    try {
      const rows = await fetchPlayerMatchHistory(uid, 5);
      setMatchHistory(rows);
    } catch (err) {
      setHistoryError(
        err instanceof Error ? err.message : 'Gagal memuat riwayat duel dari server.'
      );
    } finally {
      setLoadingHistory(false);
    }
  }, [uid]);

  useEffect(() => {
    void loadMatchHistory();
  }, [loadMatchHistory]);

  const loadRegisteredPlayers = useCallback(async () => {
    if (!isGameMaster) return;
    setLoadingPlayers(true);
    setPlayersError(null);
    try {
      const rows = await fetchOnlineLeaderboard(100);
      setRegisteredPlayers(rows);
    } catch (err) {
      setPlayersError(
        err instanceof Error ? err.message : 'Gagal memuat daftar pemain terdaftar.'
      );
    } finally {
      setLoadingPlayers(false);
    }
  }, [isGameMaster]);

  useEffect(() => {
    if (isGameMaster) {
      void loadRegisteredPlayers();
    }
  }, [isGameMaster, loadRegisteredPlayers]);

  const div = getDivisionByTier(profile.tier);
  const totalMatches = profile.wins + profile.losses;
  const winRate = totalMatches > 0 ? Math.round((profile.wins / totalMatches) * 100) : 0;
  const avgReaction =
    profile.correctAnswers > 0
      ? Math.round(profile.totalReactionMs / profile.correctAnswers)
      : 0;
  const accuracy =
    profile.totalAnswers > 0
      ? Math.round((profile.correctAnswers / profile.totalAnswers) * 100)
      : 0;

  const stepCounts = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => {
        const step = i + 2;
        return {
          step,
          count: dataset.filter((d) => d.step === step).length,
        };
      }),
    [dataset]
  );

  const adminUidSet = useMemo(() => new Set(adminRoles.map((r) => r.uid)), [adminRoles]);

  const unlockedTitleSet = useMemo(
    () => new Set(profile.unlockedTitles ?? []),
    [profile.unlockedTitles]
  );
  const unlockedAchievementSet = useMemo(
    () => new Set(profile.unlockedAchievements ?? []),
    [profile.unlockedAchievements]
  );
  const collectibleTitles = useMemo(
    () => getAllCollectibleTitles(profile.unlockedTitles),
    [profile.unlockedTitles]
  );
  const unlockedAchievementCount = useMemo(
    () =>
      ACHIEVEMENTS.filter(
        (ach) => unlockedAchievementSet.has(ach.id) || ach.evaluate(profile).unlocked
      ).length,
    [profile, unlockedAchievementSet]
  );
  const equippedTitleMeta = useMemo(
    () => (profile.equippedTitleId ? getTitleMeta(profile.equippedTitleId) : null),
    [profile.equippedTitleId]
  );

  const filteredRegisteredPlayers = useMemo(() => {
    const q = playerSearch.trim().toLowerCase();
    return registeredPlayers.filter((entry) => {
      if (!q) return true;
      return entry.username.toLowerCase().includes(q) || entry.tier.toLowerCase().includes(q);
    });
  }, [playerSearch, registeredPlayers]);

  const handleSpreadsheetUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !isGameMaster) return;
    setImportStatus(null);
    setIsImporting(true);
    try {
      const entries = await parseKanjiSpreadsheet(file);
      await onImportDataset(entries, file.name);
      setImportStatus({
        type: 'ok',
        text: `Berhasil mempublikasikan ${entries.length} entri kosakata ke server global untuk semua pemain!`,
      });
    } catch (err) {
      setImportStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal membaca atau menyimpan file Excel/CSV.',
      });
    } finally {
      setIsImporting(false);
      e.target.value = '';
    }
  };

  const handleResetBank = async () => {
    if (!isGameMaster) return;
    setImportStatus(null);
    setIsImporting(true);
    try {
      await onResetDataset();
      setImportStatus({
        type: 'ok',
        text: 'Bank soal global dikembalikan ke dataset bawaan (247 entri).',
      });
    } catch (err) {
      setImportStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mereset bank soal global.',
      });
    } finally {
      setIsImporting(false);
    }
  };

  const handleDownloadXlsxTemplate = async () => {
    setIsDownloadingXlsx(true);
    try {
      await downloadKanjiTemplateXlsx();
    } finally {
      setIsDownloadingXlsx(false);
    }
  };

  const handleGrantGm = async (targetUid: string, targetUsername: string) => {
    if (!isGameMaster || !targetUid) return;
    setGmActionStatus(null);
    setGmBusyUid(targetUid);
    try {
      await grantGameMasterRole(targetUid, targetUsername, uid);
      await onRefreshAdminState();
      setGmActionStatus({
        type: 'ok',
        text: `${targetUsername} berhasil diangkat menjadi Game Master.`,
      });
    } catch (err) {
      setGmActionStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengangkat Game Master.',
      });
    } finally {
      setGmBusyUid(null);
    }
  };

  const handleRevokeGm = async (role: AdminRole) => {
    if (!isGameMaster) return;
    setGmActionStatus(null);
    setGmBusyUid(role.uid);
    try {
      await revokeGameMasterRole(role.uid, uid);
      await onRefreshAdminState();
      setGmActionStatus({
        type: 'ok',
        text: `Akses Game Master untuk ${role.username} telah dicabut.`,
      });
    } catch (err) {
      setGmActionStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mencabut akses Game Master.',
      });
    } finally {
      setGmBusyUid(null);
    }
  };

  if (editing) {
    return (
      <ProfileSetupView
        initialUsername={profile.username}
        initialAvatarId={profile.avatarId}
        initialCustomAvatar={profile.customAvatarBase64}
        googlePhotoUrl={profile.googlePhotoUrl}
        currentTier={profile.tier}
        isEditing
        onSave={async (u, a, c) => {
          await onUpdateProfile(u, a, c);
          setEditing(false);
        }}
        onCancel={() => setEditing(false)}
      />
    );
  }

  return (
    <div className="max-w-5xl mx-auto w-full px-4 sm:px-6 py-5 sm:py-7 space-y-5">
      {/* Player Profile Card */}
      <div className="rounded-2xl bg-[#11182A] border border-white/8 p-5 sm:p-7">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 border-b border-white/8 pb-5">
          <div className="flex items-center gap-4">
            <PlayerAvatar
              avatarId={profile.avatarId}
              customAvatarBase64={profile.customAvatarBase64}
              googlePhotoUrl={profile.googlePhotoUrl}
              tier={profile.tier}
              sizeClass="w-18 h-18 sm:w-22 sm:h-22"
              username={profile.username}
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm font-semibold">
                {isGameMaster && (
                  <>
                    <span className="inline-flex items-center gap-1 font-display font-extrabold text-amber-300 tracking-wider">
                      <Crown className="w-3.5 h-3.5" />
                      <span>{isSuperGm ? 'SUPER GM' : 'GAME MASTER'}</span>
                    </span>
                    <span className="text-slate-600">·</span>
                  </>
                )}
                <span className={div.textClass}>
                  {div.tier} ({div.jpTitle}) · {getTierStepLabel(profile.tier)}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-0.5">
                <h1 className="font-display font-bold text-2xl sm:text-3xl text-white truncate">
                  {profile.username}
                </h1>
                <TitleBadge
                  label={profile.equippedTitleLabel}
                  rarity={profile.equippedTitleRarity}
                  size="sm"
                />
              </div>
              <div className="text-xs text-slate-400 mt-1">
                Akurasi <span className="font-mono-num text-slate-200">{accuracy}%</span> · Terbaik{' '}
                <span className="font-mono-num text-cyan-300">
                  {profile.bestReflexMs ? `${profile.bestReflexMs} ms` : '-'}
                </span>
                {typeof profile.lifetimeWins === 'number' && profile.lifetimeWins > 0 && (
                  <>
                    {' '}
                    · Menang Karier{' '}
                    <span className="font-mono-num text-emerald-300">{profile.lifetimeWins}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-slate-950 font-display font-bold text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Edit3 className="w-4 h-4" />
              <span>Edit Profil</span>
            </button>

            <button
              type="button"
              onClick={onSignOut}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/6 hover:bg-red-500/15 border border-white/8 hover:border-red-400/40 text-slate-200 hover:text-red-300 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4 text-red-400" />
              <span>Log Out</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-6 gap-4 pt-5">
          <div>
            <div className="text-[11px] sm:text-xs text-slate-400">Total RP</div>
            <div className="font-mono-num font-bold text-lg sm:text-2xl text-white mt-0.5">
              {profile.rp}
            </div>
          </div>
          <div>
            <div className="text-[11px] sm:text-xs text-slate-400">Rekor</div>
            <div className="font-mono-num font-bold text-lg sm:text-2xl text-white mt-0.5">
              {profile.wins}-{profile.losses}
            </div>
          </div>
          <div>
            <div className="text-[11px] sm:text-xs text-slate-400">Win Rate</div>
            <div className="font-mono-num font-bold text-lg sm:text-2xl text-emerald-400 mt-0.5">
              {winRate}%
            </div>
          </div>
          <div>
            <div className="text-[11px] sm:text-xs text-slate-400">Reaksi</div>
            <div className="font-mono-num font-bold text-lg sm:text-2xl text-cyan-300 mt-0.5">
              {avgReaction > 0 ? `${avgReaction}ms` : '-'}
            </div>
          </div>
          <div>
            <div className="text-[11px] sm:text-xs text-slate-400">Combo</div>
            <div className="font-mono-num font-bold text-lg sm:text-2xl text-orange-400 mt-0.5">
              {profile.bestCombo}x
            </div>
          </div>
          <div>
            <div className="text-[11px] sm:text-xs text-slate-400">Step Maks</div>
            <div className="font-mono-num font-bold text-lg sm:text-2xl text-white mt-0.5">
              Step {profile.maxStepReached}
            </div>
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-white/8 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-slate-300">
            <CalendarClock className="w-4 h-4 text-orange-400 shrink-0" />
            <span>
              <strong className="text-white">{season.seasonLabel}</strong> ·{' '}
              {season.isCooldown
                ? `Cooldown (00:00–05:00 WIB) · Dibuka ${season.countdownText}`
                : `Reset Minggu 24:00 WIB (${formatWibDateTime(season.nextResetAtMs)})`}
            </span>
          </div>
          {profile.lastSeasonId && profile.lastSeasonTier && (
            <div className="text-slate-400">
              Rekor {profile.lastSeasonId}:{' '}
              <span className={`font-semibold ${getDivisionByTier(profile.lastSeasonTier).textClass}`}>
                {profile.lastSeasonTier}
              </span>{' '}
              · <span className="font-mono-num text-slate-200">{profile.lastSeasonRp ?? 0} RP</span>
            </div>
          )}
        </div>
      </div>

      {/* Collectible Titles & Achievement Dojo */}
      <div className="rounded-2xl bg-[#11182A] border border-white/8 p-5 sm:p-6 space-y-6">
        {/* Title Selection Panel */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/8 pb-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>
                  Title Duel Aktif · {unlockedTitleSet.size} Title Terkoleksi
                </span>
              </div>
              <h2 className="font-display font-bold text-lg sm:text-xl text-white mt-0.5">
                Koleksi Title Eksklusif
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Pilih 1 Title utama untuk ditampilkan di Peringkat, Room PvP, dan saat duel.
              </p>
            </div>

            {profile.equippedTitleId && (
              <div className="flex items-center gap-2.5 shrink-0">
                {equippedTitleMeta && (
                  <TitleBadge
                    label={equippedTitleMeta.label}
                    rarity={equippedTitleMeta.rarity}
                    size="sm"
                  />
                )}
                <button
                  type="button"
                  onClick={() => onEquipTitle('')}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white/6 hover:bg-white/12 text-slate-300 text-xs font-medium whitespace-nowrap cursor-pointer"
                >
                  Lepas Title
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {collectibleTitles.map((title) => {
              const isUnlocked = unlockedTitleSet.has(title.id);
              const isEquipped = isUnlocked && profile.equippedTitleId === title.id;
              const rarityName = getRarityLabel(title.rarity);
              const isSeasonal =
                title.rarity === 'SEASON_1' ||
                title.rarity === 'SEASON_2' ||
                title.rarity === 'SEASON_3';

              return (
                <button
                  key={title.id}
                  type="button"
                  disabled={!isUnlocked}
                  onClick={() => onEquipTitle(isEquipped ? '' : title.id)}
                  className={`text-left rounded-xl p-3 border transition-all flex flex-col justify-between gap-2 ${
                    isEquipped
                      ? 'bg-orange-500/12 border-orange-400/60 cursor-pointer'
                      : isUnlocked
                        ? isSeasonal
                          ? 'bg-amber-500/6 border-amber-400/35 hover:border-amber-300/70 cursor-pointer'
                          : 'bg-[#080C16]/75 border-white/10 hover:border-cyan-400/50 cursor-pointer'
                        : 'bg-[#080C16]/45 border-white/6 opacity-55 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <TitleBadge label={title.label} rarity={title.rarity} size="xs" />
                    <span className="text-[10px] font-semibold text-slate-400 shrink-0">
                      {rarityName}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-300 leading-snug">{title.subtitle}</div>
                  <div className="flex items-center justify-between text-[11px] font-semibold pt-1 border-t border-white/6">
                    {isEquipped ? (
                      <span className="inline-flex items-center gap-1 text-orange-300">
                        <Check className="w-3.5 h-3.5" />
                        <span>Dipasang di Duel</span>
                      </span>
                    ) : isUnlocked ? (
                      <span className="text-cyan-300">Klik untuk Pasang</span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-slate-500">
                        <Lock className="w-3 h-3" />
                        <span>Terkunci</span>
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Achievement Dojo Grid */}
        <div className="space-y-3 pt-4 border-t border-white/8">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
              <Award className="w-4 h-4 shrink-0" />
              <span>Achievement Dojo</span>
            </div>
            <span className="font-mono-num text-xs text-slate-300">
              {unlockedAchievementCount}/{ACHIEVEMENTS.length} Terbuka
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {ACHIEVEMENTS.map((ach) => {
              const evalRes = ach.evaluate(profile);
              const unlocked = unlockedAchievementSet.has(ach.id) || evalRes.unlocked;
              const pct = Math.max(
                0,
                Math.min(100, Math.round((evalRes.current / Math.max(1, ach.target)) * 100))
              );

              return (
                <div
                  key={ach.id}
                  className={`rounded-xl p-3.5 border space-y-2.5 ${
                    unlocked
                      ? 'bg-[#0D1528] border-emerald-500/35'
                      : 'bg-[#080C16]/70 border-white/8'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-display font-bold text-sm text-white truncate">
                          {ach.name}
                        </span>
                        {unlocked && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                        {ach.description}
                      </p>
                    </div>
                    <TitleBadge label={ach.titleLabel} rarity={ach.rarity} size="xs" />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className={unlocked ? 'text-emerald-300 font-semibold' : 'text-slate-400'}>
                        {unlocked ? 'Selesai' : `${getRarityLabel(ach.rarity)}`}
                      </span>
                      <span className="font-mono-num text-slate-300">
                        {evalRes.current}/{ach.target} {ach.unit}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/8 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          unlocked ? 'bg-emerald-400' : 'bg-orange-400'
                        }`}
                        style={{ width: `${unlocked ? 100 : pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Automatic Firebase Match History (Last 5 Matches) */}
      <div className="rounded-2xl bg-[#11182A] border border-white/8 overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-white/8 flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-orange-300">
              <History className="w-4 h-4" />
              <span>Tersimpan Otomatis</span>
            </div>
            <h2 className="font-display font-bold text-lg sm:text-xl text-white mt-0.5">
              Riwayat Duel ({matchHistory.length})
            </h2>
          </div>
          <span className="text-xs text-slate-400">5 terakhir</span>
        </div>

        {loadingHistory ? (
          <div className="px-5 py-7 text-center text-sm text-slate-400">
            Memuat riwayat pertandingan...
          </div>
        ) : historyError ? (
          <div className="px-5 py-6 text-center space-y-2.5">
            <div className="text-xs sm:text-sm text-red-300">{historyError}</div>
            <button
              type="button"
              onClick={() => void loadMatchHistory()}
              className="px-4 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-100 text-xs font-semibold cursor-pointer"
            >
              Muat Ulang Riwayat
            </button>
          </div>
        ) : matchHistory.length === 0 ? (
          <div className="px-5 py-7 text-center text-xs sm:text-sm text-slate-400">
            Belum ada catatan duel. Selesaikan duel PvP Online atau Ranked untuk menyimpan riwayat otomatis.
          </div>
        ) : (
          <div className="divide-y divide-white/8">
            {matchHistory.map((m) => {
              const oppDiv = getDivisionByTier(m.opponentTier);
              const resultColor =
                m.result === 'WIN'
                  ? 'text-emerald-400'
                  : m.result === 'LOSS'
                    ? 'text-red-400'
                    : 'text-cyan-300';
              const resultLabel =
                m.result === 'WIN' ? 'MENANG' : m.result === 'LOSS' ? 'KALAH' : 'SERI';
              const modeLabel =
                m.mode === 'PVP_ONLINE'
                  ? `PvP ${m.partyFormat ? m.partyFormat.toLowerCase() : '1v1'} · ${
                      m.stakes === 'RANKED' ? 'Ranked' : 'Friendly'
                    }`
                  : m.mode === 'PROMOTION'
                    ? 'Promotion'
                    : 'Ranked AI';
              const totalAns = m.correctCount + m.wrongCount;

              return (
                <div
                  key={m.matchId}
                  className="px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 hover:bg-white/[0.02]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <PlayerAvatar
                      avatarId={m.opponentAvatarId}
                      tier={m.opponentTier}
                      sizeClass="w-10 h-10 sm:w-11 sm:h-11"
                      username={m.opponentName}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`font-display font-extrabold text-xs ${resultColor}`}>
                          {resultLabel}
                        </span>
                        <span className="text-slate-600">·</span>
                        <span className="font-display font-bold text-sm text-white truncate">
                          vs {m.opponentName}
                        </span>
                        <span className={`hidden sm:inline text-xs font-medium ${oppDiv.textClass}`}>
                          {m.opponentTier} · {oppDiv.jpTitle}
                        </span>
                      </div>
                      <div className="text-[11px] sm:text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-1.5">
                        <span className="inline-flex items-center gap-1 text-slate-300">
                          <Swords className="w-3 h-3 text-cyan-400" />
                          {modeLabel}
                        </span>
                        <span>·</span>
                        <span>Step {m.minStep}–{m.maxStep}</span>
                        <span className="hidden sm:inline">·</span>
                        <span className="hidden sm:inline">{formatDateTime(m.createdAtMs)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 sm:gap-6 shrink-0 font-mono-num text-xs text-right">
                    <div className="hidden sm:block">
                      <div className="text-slate-400">Skor</div>
                      <div className="text-slate-100 font-bold mt-0.5">
                        {m.playerPercent}% · {m.correctCount}/{totalAns}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-400">RP</div>
                      <div
                        className={`font-bold text-sm mt-0.5 ${
                          m.rpDelta > 0
                            ? 'text-emerald-400'
                            : m.rpDelta < 0
                              ? 'text-red-400'
                              : 'text-slate-400'
                        }`}
                      >
                        {m.rpDelta > 0 ? `+${m.rpDelta}` : m.rpDelta}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Game Master Console (Exclusive to Game Masters) */}
      {isGameMaster ? (
        <div className="space-y-5">
          {/* GM Global Question Importer + Format Guide + Template Downloads */}
          <div className="rounded-2xl bg-[#11182A] border border-amber-400/35 p-5 sm:p-7 space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/8 pb-5">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                  <Crown className="w-4 h-4" />
                  <span>
                    Konsol Game Master ·{' '}
                    {isCustomDataset && globalBankMeta
                      ? `Bank Global: ${globalBankMeta.sourceName} (${dataset.length} entri · oleh ${globalBankMeta.updatedByName})`
                      : `Bank Bawaan (${dataset.length} entri)`}
                  </span>
                </div>
                <h2 className="font-display font-bold text-lg sm:text-2xl text-white mt-0.5">
                  Impor Soal Global (Semua Pemain)
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 mt-1">
                  Soal yang diimpor Game Master otomatis tersinkronisasi ke server untuk seluruh pemain di Arena & Latihan.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <input
                  ref={fileRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleSpreadsheetUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={isImporting}
                  onClick={() => fileRef.current?.click()}
                  className="min-h-[44px] inline-flex items-center gap-2 px-4 sm:px-5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 font-display font-bold text-xs sm:text-sm transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>{isImporting ? 'Mengunggah...' : 'Impor Excel / CSV'}</span>
                </button>

                {isCustomDataset && (
                  <button
                    type="button"
                    disabled={isImporting}
                    onClick={handleResetBank}
                    className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/8 hover:bg-white/12 disabled:opacity-60 text-slate-200 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Reset Bawaan</span>
                  </button>
                )}
              </div>
            </div>

            {importStatus && (
              <div
                className={`rounded-xl px-4 py-3 text-xs sm:text-sm border ${
                  importStatus.type === 'ok'
                    ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                    : 'bg-red-500/10 border-red-500/40 text-red-300'
                }`}
              >
                {importStatus.text}
              </div>
            )}

            {/* Format Panduan Kolom + Download Template */}
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-display font-bold text-sm sm:text-base text-white">
                    Panduan Format Kolom Impor Soal
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Minimal 4 baris dan maksimal 1.500 kosakata. Gunakan template agar header langsung sesuai.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isDownloadingXlsx}
                    onClick={handleDownloadXlsxTemplate}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-60 text-slate-950 font-display font-bold text-xs whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{isDownloadingXlsx ? 'Menyiapkan...' : 'Unduh Template Excel (.xlsx)'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={downloadKanjiTemplateCsv}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/8 hover:bg-white/14 text-slate-100 font-semibold text-xs whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-cyan-300" />
                    <span>Unduh Template CSV (.csv)</span>
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-white/8 bg-[#080C16]/75 overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="border-b border-white/8 text-slate-400 bg-[#0B101D]">
                    <tr>
                      <th className="py-2.5 px-3 font-medium">Kolom Header</th>
                      <th className="py-2.5 px-3 font-medium">Status</th>
                      <th className="py-2.5 px-3 font-medium">Keterangan</th>
                      <th className="py-2.5 px-3 font-medium">Contoh</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/6">
                    {IMPORT_COLUMN_GUIDE.map((col) => (
                      <tr key={col.header} className="hover:bg-white/[0.02]">
                        <td className="py-2.5 px-3 align-top whitespace-nowrap">
                          <div className="font-mono-num font-bold text-cyan-300">{col.header}</div>
                          <div className="text-[11px] text-slate-500">{col.aliases}</div>
                        </td>
                        <td className="py-2.5 px-3 align-top whitespace-nowrap">
                          <span
                            className={`font-semibold ${
                              col.required ? 'text-orange-300' : 'text-slate-400'
                            }`}
                          >
                            {col.required ? 'Wajib' : 'Opsional'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 align-top text-slate-300">{col.description}</td>
                        <td className="py-2.5 px-3 align-top font-jp font-semibold text-white whitespace-nowrap">
                          {col.example}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Step Distribution */}
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-400 mb-3">
                <FileSpreadsheet className="w-4 h-4 text-slate-400" />
                <span>Distribusi Kosakata Aktif (Step 2 – Step 15)</span>
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                {stepCounts.map((item) => (
                  <div
                    key={item.step}
                    className="rounded-xl bg-[#080C16]/75 border border-white/8 px-2.5 py-2 flex items-center justify-between text-xs"
                  >
                    <span className="text-slate-300 font-medium">S{item.step}</span>
                    <span className="font-mono-num font-bold text-orange-300">{item.count}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* GM Role Management & Player Monitoring */}
          <div className="rounded-2xl bg-[#11182A] border border-white/8 p-5 sm:p-7 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/8 pb-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
                  <ShieldCheck className="w-4 h-4" />
                  <span>
                    {adminRoles.length} Game Master Aktif · {registeredPlayers.length} Pemain Terdaftar
                  </span>
                </div>
                <h2 className="font-display font-bold text-lg sm:text-xl text-white mt-0.5">
                  Kelola Game Master & Pantau Pemain
                </h2>
              </div>

              <button
                type="button"
                disabled={loadingPlayers}
                onClick={loadRegisteredPlayers}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-white/6 hover:bg-white/10 text-slate-200 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${loadingPlayers ? 'animate-spin' : ''}`} />
                <span>Segarkan Daftar</span>
              </button>
            </div>

            {playersError && (
              <div className="rounded-xl px-4 py-3 text-xs sm:text-sm border bg-red-500/10 border-red-500/40 text-red-300">
                {playersError}
              </div>
            )}

            {gmActionStatus && (
              <div
                className={`rounded-xl px-4 py-3 text-xs sm:text-sm border ${
                  gmActionStatus.type === 'ok'
                    ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                    : 'bg-red-500/10 border-red-500/40 text-red-300'
                }`}
              >
                {gmActionStatus.text}
              </div>
            )}

            {/* Active Game Masters Roster */}
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-amber-300">
                Daftar Game Master Saat Ini
              </div>
              {adminRoles.length === 0 ? (
                <div className="text-xs text-slate-400">
                  Menyelaraskan status Super Game Master...
                </div>
              ) : (
                <div className="divide-y divide-white/6 rounded-xl border border-white/8 bg-[#080C16]/60">
                  {adminRoles.map((role) => {
                    const isRootSuperGm = role.grantedByUid === role.uid;
                    const isSelf = role.uid === uid;
                    return (
                      <div
                        key={role.uid}
                        className="px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-display font-bold text-white truncate">
                              {role.username}
                            </span>
                            <span className="text-[10px] font-display font-extrabold text-amber-300 tracking-wider shrink-0">
                              {isRootSuperGm ? 'SUPER GM' : 'GM'}
                            </span>
                            {isSelf && (
                              <span className="text-[11px] text-orange-300 shrink-0">(Anda)</span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono-num">
                            Aktif sejak {formatDateTime(role.grantedAtMs) || 'Baru saja'}
                          </div>
                        </div>

                        {!isRootSuperGm && !isSelf && (
                          <button
                            type="button"
                            disabled={gmBusyUid === role.uid}
                            onClick={() => handleRevokeGm(role)}
                            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 disabled:opacity-50 text-red-300 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <UserMinus className="w-3.5 h-3.5" />
                            <span>{gmBusyUid === role.uid ? 'Memproses...' : 'Cabut GM'}</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Searchable Online Players to Promote */}
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="text-xs font-semibold text-slate-300">
                  Angkat Pemain Menjadi Game Master
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={playerSearch}
                    onChange={(e) => setPlayerSearch(e.target.value)}
                    placeholder="Cari nama pemain..."
                    className="w-full min-h-[40px] rounded-xl bg-[#080C16] border border-white/12 focus:border-cyan-400 focus:outline-none pl-9 pr-3 py-1.5 text-xs text-white"
                  />
                </div>
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-white/6 rounded-xl border border-white/8 bg-[#080C16]/60">
                {filteredRegisteredPlayers.length === 0 ? (
                  <div className="px-4 py-6 text-center text-xs text-slate-400">
                    {loadingPlayers
                      ? 'Memuat daftar pemain...'
                      : 'Tidak ada pemain yang cocok dengan pencarian.'}
                  </div>
                ) : (
                  filteredRegisteredPlayers.map((entry) => {
                    const targetUid = entry.id.startsWith('online-') ? entry.id.slice(7) : '';
                    const entryDiv = getDivisionByTier(entry.tier);
                    const alreadyGm = Boolean(targetUid && adminUidSet.has(targetUid));
                    return (
                      <div
                        key={entry.id}
                        className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <PlayerAvatar
                            avatarId={entry.avatarId}
                            customAvatarBase64={entry.customAvatarBase64}
                            tier={entry.tier}
                            sizeClass="w-8 h-8"
                            username={entry.username}
                          />
                          <div className="min-w-0">
                            <div className="font-display font-bold text-white truncate">
                              {entry.username}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              <span className={entryDiv.textClass}>
                                {entryDiv.tier} · {entryDiv.jpTitle}
                              </span>{' '}
                              · <span className="font-mono-num">{entry.rp} RP</span> · Step{' '}
                              {entry.maxStep}
                            </div>
                          </div>
                        </div>

                        {alreadyGm ? (
                          <span className="text-[11px] font-display font-bold text-amber-300 shrink-0">
                            Sudah GM
                          </span>
                        ) : targetUid ? (
                          <button
                            type="button"
                            disabled={gmBusyUid === targetUid}
                            onClick={() => handleGrantGm(targetUid, entry.username)}
                            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-display font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>{gmBusyUid === targetUid ? 'Menyimpan...' : 'Jadikan GM'}</span>
                          </button>
                        ) : null}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Non-GM Read-Only Active Question Bank View */
        <div className="rounded-2xl bg-[#11182A] border border-white/8 p-5 sm:p-7 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-medium text-cyan-300">
                <Database className="w-4 h-4" />
                <span>
                  {isCustomDataset && globalBankMeta
                    ? `Bank Soal Global (${globalBankMeta.sourceName})`
                    : 'Dataset Bawaan'}{' '}
                  · {dataset.length} Kosakata
                </span>
              </div>
              <h2 className="font-display font-bold text-lg sm:text-xl text-white mt-0.5">
                Status Bank Soal Arena
              </h2>
            </div>

            <div className="inline-flex items-center gap-2 text-xs text-slate-400">
              <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>Impor soal khusus Game Master</span>
            </div>
          </div>

          <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
            {stepCounts.map((item) => (
              <div
                key={item.step}
                className="rounded-xl bg-[#080C16]/75 border border-white/8 px-2.5 py-2 flex items-center justify-between text-xs"
              >
                <span className="text-slate-300 font-medium">S{item.step}</span>
                <span className="font-mono-num font-bold text-orange-300">{item.count}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
