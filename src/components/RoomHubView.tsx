import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Check,
  Clock,
  Copy,
  DoorOpen,
  Flame,
  Globe,
  Lock,
  Play,
  Plus,
  Search,
  Swords,
  Trash2,
  Users,
  WifiOff,
  Zap,
} from 'lucide-react';
import {
  BattleRoom,
  PartyFormat,
  PlayerProfile,
  RoomParticipant,
  RoomStakes,
  RoomTeam,
  RoomVisibility,
} from '../types/game';
import { PlayerAvatar } from '../data/avatars';
import { getDivisionByTier } from '../engine/rankSystem';
import { WeeklySeasonStatus } from '../engine/seasonSystem';
import { RenMascot } from './RenMascot';
import { TitleBadge } from './TitleBadge';
import { audioEngine } from '../utils/audioEngine';
import {
  cleanupOrphanedHostRooms,
  createPartyRoom,
  dissolvePartyRoom,
  evictStaleLobbyParticipant,
  fetchPublicRooms,
  fetchRoomState,
  getPartyConfig,
  HEARTBEAT_INTERVAL_MS,
  joinPartyRoom,
  leavePartyRoom,
  sendRoomHeartbeat,
  STALE_PARTICIPANT_MS,
  startPartyMatch,
  switchParticipantTeam,
} from '../utils/partyRoomService';

interface RoomHubViewProps {
  profile: PlayerProfile;
  uid: string;
  activeRoomCode: string | null;
  adminUids?: string[];
  season: WeeklySeasonStatus;
  onRoomJoined: (roomCode: string) => void;
  onRoomLeft: () => void;
  onMatchStarted: (room: BattleRoom) => void;
  onBackToLobby: () => void;
}

const FORMAT_OPTIONS: { value: PartyFormat; label: string; desc: string }[] = [
  { value: '1V1', label: '1v1', desc: '2 Pemain' },
  { value: '2V2', label: '2v2', desc: '4 Pemain' },
  { value: '4V4', label: '4v4', desc: '8 Pemain' },
];

export const RoomHubView: React.FC<RoomHubViewProps> = ({
  profile,
  uid,
  activeRoomCode,
  adminUids = [],
  season,
  onRoomJoined,
  onRoomLeft,
  onMatchStarted,
  onBackToLobby,
}) => {
  const playerDiv = getDivisionByTier(profile.tier);

  const [createMode, setCreateMode] = useState<PartyFormat>('2V2');
  const [minStep, setMinStep] = useState<number>(playerDiv.minStep);
  const [maxStep, setMaxStep] = useState<number>(playerDiv.maxStep);
  const [stakes, setStakes] = useState<RoomStakes>(() => (season.isCooldown ? 'FRIENDLY' : 'RANKED'));
  const [visibility, setVisibility] = useState<RoomVisibility>('PUBLIC');

  const [quickMode, setQuickMode] = useState<PartyFormat>('1V1');
  const [quickStakes, setQuickStakes] = useState<RoomStakes>(() => (season.isCooldown ? 'FRIENDLY' : 'RANKED'));
  const [mobilePanel, setMobilePanel] = useState<'CREATE' | 'JOIN'>('CREATE');

  useEffect(() => {
    if (season.isCooldown) {
      setStakes('FRIENDLY');
      setQuickStakes('FRIENDLY');
    }
  }, [season.isCooldown]);

  const [joinCodeInput, setJoinCodeInput] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [quickMatching, setQuickMatching] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [offlineNotice, setOfflineNotice] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const [room, setRoom] = useState<BattleRoom | null>(null);
  const [participants, setParticipants] = useState<RoomParticipant[]>([]);
  const [participantsLoaded, setParticipantsLoaded] = useState(false);
  const [publicRooms, setPublicRooms] = useState<BattleRoom[]>([]);
  const [loadingPublicRooms, setLoadingPublicRooms] = useState(true);

  const transitioningToBattleRef = useRef(false);
  const heartbeatTickRef = useRef(0);
  const roomRefLatest = useRef<BattleRoom | null>(null);
  const participantsRefLatest = useRef<RoomParticipant[]>([]);

  useEffect(() => {
    roomRefLatest.current = room;
  }, [room]);

  useEffect(() => {
    participantsRefLatest.current = participants;
  }, [participants]);

  // Poll active room & participants from Turso /api/rooms
  useEffect(() => {
    if (!activeRoomCode) {
      setRoom(null);
      setParticipants([]);
      setParticipantsLoaded(false);
      transitioningToBattleRef.current = false;
      return;
    }

    let cancelled = false;

    const syncRoom = async () => {
      try {
        const state = await fetchRoomState(activeRoomCode);
        if (cancelled) return;
        if (!state.room) {
          setRoom(null);
          setParticipants([]);
          onRoomLeft();
          setErrorMsg('Room telah dibubarkan atau seluruh peserta telah keluar.');
          return;
        }
        setRoom(state.room);
        setParticipants(state.participants);
        setParticipantsLoaded(true);

        if (state.room.status === 'playing' && !transitioningToBattleRef.current) {
          transitioningToBattleRef.current = true;
          audioEngine.playMatchStart();
          onMatchStarted(state.room);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error ? err.message : 'Gagal menyinkronkan room dengan server.'
          );
        }
      }
    };

    void syncRoom();
    const timer = window.setInterval(() => {
      void syncRoom();
    }, 1500);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeRoomCode, onMatchStarted, onRoomLeft]);

  // Auto-exit waiting room if removed (e.g., evicted after going offline)
  useEffect(() => {
    if (!activeRoomCode || !participantsLoaded || !room) return;
    if (room.status === 'playing' || transitioningToBattleRef.current) return;
    const amInRoom = participants.some((p) => p.uid === uid);
    if (!amInRoom) {
      setRoom(null);
      setParticipants([]);
      onRoomLeft();
      setOfflineNotice('Anda keluar otomatis dari room karena terputus atau tidak aktif.');
    }
  }, [activeRoomCode, onRoomLeft, participants, participantsLoaded, room, uid]);

  // Heartbeat + Offline/Tab-close Auto-Exit + Stale Participant Sweeper
  useEffect(() => {
    if (!activeRoomCode) return;

    const handleDeviceOffline = () => {
      setOfflineNotice(
        'Koneksi internet terputus — Anda otomatis dikeluarkan dari room.'
      );
      if (!transitioningToBattleRef.current) {
        void leavePartyRoom(activeRoomCode, uid);
        onRoomLeft();
      }
    };

    const handlePageExit = () => {
      if (!transitioningToBattleRef.current) {
        void leavePartyRoom(activeRoomCode, uid, true);
      }
    };

    window.addEventListener('offline', handleDeviceOffline);
    window.addEventListener('pagehide', handlePageExit);
    window.addEventListener('beforeunload', handlePageExit);

    // Send initial heartbeat immediately
    void sendRoomHeartbeat(
      activeRoomCode,
      uid,
      roomRefLatest.current?.hostUid === uid,
      false
    );

    const heartbeatTimer = window.setInterval(() => {
      if (transitioningToBattleRef.current) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        handleDeviceOffline();
        return;
      }

      heartbeatTickRef.current += 1;
      const currentRoom = roomRefLatest.current;
      const isHostNow = currentRoom?.hostUid === uid;
      void sendRoomHeartbeat(
        activeRoomCode,
        uid,
        Boolean(isHostNow),
        heartbeatTickRef.current % 2 === 0
      );

      // Evict stale (>17s) offline peers from waiting/ready room
      const currentParts = participantsRefLatest.current;
      if (currentRoom && (currentRoom.status === 'waiting' || currentRoom.status === 'ready')) {
        const now = Date.now();
        const activeOnline = currentParts.filter(
          (p) => now - p.lastSeenAtMs <= STALE_PARTICIPANT_MS
        );
        const staleList = currentParts.filter(
          (p) => p.uid !== uid && now - p.lastSeenAtMs > STALE_PARTICIPANT_MS
        );

        if (staleList.length > 0 && activeOnline[0]?.uid === uid) {
          void evictStaleLobbyParticipant(currentRoom, currentParts, staleList[0], uid);
        }
      }
    }, HEARTBEAT_INTERVAL_MS);

    return () => {
      window.removeEventListener('offline', handleDeviceOffline);
      window.removeEventListener('pagehide', handlePageExit);
      window.removeEventListener('beforeunload', handlePageExit);
      window.clearInterval(heartbeatTimer);
    };
  }, [activeRoomCode, onRoomLeft, uid]);

  // Poll open PUBLIC rooms & clean orphaned host rooms when not inside a room
  useEffect(() => {
    if (activeRoomCode) return;

    let cancelled = false;
    setLoadingPublicRooms(true);

    const refreshDirectory = async (runCleanup: boolean) => {
      try {
        if (runCleanup) {
          await cleanupOrphanedHostRooms(uid);
        }
        const list = await fetchPublicRooms();
        if (cancelled) return;
        const activeOpen = list
          .filter((r) => r.status === 'waiting' && r.playerCount < r.maxPlayers && r.hostUid !== uid)
          .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        setPublicRooms(activeOpen);
      } catch (err) {
        if (!cancelled && runCleanup) {
          setErrorMsg(
            err instanceof Error ? err.message : 'Gagal memuat daftar room publik.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingPublicRooms(false);
        }
      }
    };

    void refreshDirectory(true);
    const pollTimer = window.setInterval(() => {
      void refreshDirectory(false);
    }, 3000);

    return () => {
      cancelled = true;
      window.clearInterval(pollTimer);
    };
  }, [activeRoomCode, uid]);

  const handleMinStepChange = (val: number) => {
    setMinStep(val);
    if (maxStep < val) setMaxStep(val);
  };

  const handleCreateRoom = async () => {
    setErrorMsg(null);
    setOfflineNotice(null);
    const effectiveStakes: RoomStakes = season.isCooldown ? 'FRIENDLY' : stakes;
    setBusy(true);
    try {
      const code = await createPartyRoom({
        uid,
        profile,
        mode: createMode,
        minStep,
        maxStep,
        stakes: effectiveStakes,
        visibility,
      });
      audioEngine.playRenTalk();
      onRoomJoined(code);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membuat room.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinByCode = async (rawCode: string) => {
    setErrorMsg(null);
    setOfflineNotice(null);
    setBusy(true);
    try {
      const joinedRoom = await joinPartyRoom({
        roomCode: rawCode,
        uid,
        profile,
      });
      audioEngine.playRenTalk();
      onRoomJoined(joinedRoom.roomCode);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal bergabung ke room.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await handleJoinByCode(joinCodeInput);
  };

  const handleQuickMatch = async () => {
    setErrorMsg(null);
    setOfflineNotice(null);
    const effectiveQuickStakes: RoomStakes = season.isCooldown ? 'FRIENDLY' : quickStakes;
    setQuickMatching(true);
    setBusy(true);
    try {
      const allPublic = await fetchPublicRooms();

      const candidates = allPublic
        .filter((r) => {
          if (r.status !== 'waiting' || r.playerCount >= r.maxPlayers) return false;
          if (r.hostUid === uid) return false;
          if (r.mode !== quickMode || r.stakes !== effectiveQuickStakes) return false;
          return true;
        })
        // Prioritize almost-full party lobbies first
        .sort((a, b) => b.playerCount - a.playerCount || b.updatedAtMs - a.updatedAtMs);

      let joinedCode: string | null = null;
      for (const candidate of candidates) {
        try {
          const joinedRoom = await joinPartyRoom({
            roomCode: candidate.roomCode,
            uid,
            profile,
          });
          joinedCode = joinedRoom.roomCode;
          break;
        } catch {
          // Try next open room
        }
      }

      if (joinedCode) {
        audioEngine.playRenTalk();
        onRoomJoined(joinedCode);
      } else {
        const createdCode = await createPartyRoom({
          uid,
          profile,
          mode: quickMode,
          minStep: playerDiv.minStep,
          maxStep: playerDiv.maxStep,
          stakes: effectiveQuickStakes,
          visibility: 'PUBLIC',
        });
        audioEngine.playRenTalk();
        onRoomJoined(createdCode);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menjalankan matchmaking online.');
    } finally {
      setQuickMatching(false);
      setBusy(false);
    }
  };

  const teamA = useMemo(() => participants.filter((p) => p.team === 'A'), [participants]);
  const teamB = useMemo(() => participants.filter((p) => p.team === 'B'), [participants]);
  const myParticipant = useMemo(
    () => participants.find((p) => p.uid === uid) ?? null,
    [participants, uid]
  );

  const handleSwitchTeam = async (targetTeam: RoomTeam) => {
    if (!room || !myParticipant || myParticipant.team === targetTeam) return;
    const targetCount = targetTeam === 'A' ? teamA.length : teamB.length;
    if (targetCount >= room.teamSize) {
      setErrorMsg(`Tim ${targetTeam === 'A' ? 'Api' : 'Es'} sudah penuh.`);
      return;
    }
    setErrorMsg(null);
    setBusy(true);
    try {
      await switchParticipantTeam(room.roomCode, uid, targetTeam);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal pindah tim.');
    } finally {
      setBusy(false);
    }
  };

  const canHostStartMatch = useMemo(() => {
    if (!room) return false;
    if (room.status === 'ready') return true;
    if (room.stakes === 'FRIENDLY' && teamA.length >= 1 && teamA.length === teamB.length) {
      return true;
    }
    return false;
  }, [room, teamA.length, teamB.length]);

  const handleStartMatch = async () => {
    if (!room || room.hostUid !== uid || !canHostStartMatch) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      await startPartyMatch(room.roomCode, uid);
      const latest = await fetchRoomState(room.roomCode);
      if (latest.room && latest.room.status === 'playing' && !transitioningToBattleRef.current) {
        transitioningToBattleRef.current = true;
        audioEngine.playMatchStart();
        onMatchStarted(latest.room);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memulai duel.');
    } finally {
      setBusy(false);
    }
  };

  const handleLeaveOrDissolve = useCallback(async () => {
    if (!room) {
      onRoomLeft();
      return;
    }
    setBusy(true);
    try {
      await leavePartyRoom(room.roomCode, uid);
    } finally {
      setBusy(false);
      onRoomLeft();
    }
  }, [onRoomLeft, room, uid]);

  const handleDissolveRoom = async () => {
    if (!room || room.hostUid !== uid) return;
    setBusy(true);
    try {
      await dissolvePartyRoom(room.roomCode, uid);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membubarkan room.');
    } finally {
      setBusy(false);
      onRoomLeft();
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      // ignore clipboard restriction
    }
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 2000);
  };

  // Waiting Room View (1v1, 2v2, 4v4 Team Roster)
  if (room) {
    const isHost = room.hostUid === uid;
    const cfg = getPartyConfig(room.mode);
    const myTeam = myParticipant?.team ?? 'A';
    const otherTeam: RoomTeam = myTeam === 'A' ? 'B' : 'A';
    const otherTeamCount = otherTeam === 'A' ? teamA.length : teamB.length;
    const canSwitchTeam = room.status !== 'playing' && otherTeamCount < room.teamSize;

    const renWaitingMsg = canHostStartMatch
      ? isHost
        ? `Tim lengkap (${teamA.length}v${teamB.length})! Tekan "Mulai Duel" untuk bertarung!`
        : `Tim lengkap (${teamA.length}v${teamB.length})! Menunggu Host memulai duel...`
      : `Mode ${cfg.label} · ${participants.length}/${room.maxPlayers} pemain terhubung. Pemain yang offline otomatis keluar.`;

    const renderTeamRoster = (
      title: string,
      accentClass: string,
      teamMembers: RoomParticipant[],
      teamKey: RoomTeam
    ) => {
      const emptySlots = Math.max(0, room.teamSize - teamMembers.length);
      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/8">
            <div className="flex items-center gap-2">
              <span className={`font-display font-bold text-base ${accentClass}`}>{title}</span>
              <span className="font-mono-num text-xs text-slate-400">
                {teamMembers.length}/{room.teamSize}
              </span>
            </div>

            {myParticipant && myTeam !== teamKey && canSwitchTeam && (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleSwitchTeam(teamKey)}
                className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/8 hover:bg-white/14 text-xs font-semibold text-slate-100 whitespace-nowrap cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>Pindah ke sini</span>
              </button>
            )}
          </div>

          <div className="divide-y divide-white/6">
            {teamMembers.map((member) => {
              const memberDiv = getDivisionByTier(member.tier);
              const isMe = member.uid === uid;
              const isRoomHost = member.uid === room.hostUid;
              const isGm = adminUids.includes(member.uid);
              return (
                <div key={member.uid} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <PlayerAvatar
                      avatarId={member.avatarId}
                      googlePhotoUrl={member.photoUrl}
                      tier={member.tier}
                      sizeClass="w-10 h-10"
                      username={member.username}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-display font-bold text-sm text-white truncate">
                          {member.username}
                        </span>
                        <TitleBadge
                          label={member.titleLabel}
                          rarity={member.titleRarity}
                          size="xs"
                        />
                        {isGm && (
                          <span className="text-[10px] font-display font-extrabold text-amber-300 tracking-wider shrink-0">
                            GM
                          </span>
                        )}
                        {isMe && (
                          <span className="text-[11px] font-semibold text-orange-300">(Anda)</span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400 truncate">
                        <span className={memberDiv.textClass}>
                          {memberDiv.tier} · {memberDiv.jpTitle}
                        </span>
                        {isRoomHost ? ' · Host' : ''}
                      </div>
                    </div>
                  </div>
                  <div className="font-mono-num text-xs text-slate-300 shrink-0">
                    {member.rp} RP
                  </div>
                </div>
              );
            })}

            {Array.from({ length: emptySlots }).map((_, idx) => (
              <div
                key={`empty-${teamKey}-${idx}`}
                className="py-3 text-xs text-slate-500 flex items-center justify-between"
              >
                <span>Menunggu pemain bergabung...</span>
                <span className="font-mono-num text-slate-600">Kosong</span>
              </div>
            ))}
          </div>
        </div>
      );
    };

    return (
      <div className="max-w-5xl mx-auto w-full px-4 sm:px-6 py-5 sm:py-8 space-y-5">
        <RenMascot
          size="sm"
          mood={canHostStartMatch ? 'hype' : 'neutral'}
          message={renWaitingMsg}
        />

        {errorMsg && (
          <div className="rounded-xl bg-red-500/10 border border-red-500/40 px-4 py-3 text-sm text-red-300">
            {errorMsg}
          </div>
        )}

        <div className="rounded-2xl bg-[#11182A] border border-white/8 p-5 sm:p-7 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/8 pb-5">
            <div>
              <div className="text-xs font-medium text-cyan-300">
                {cfg.label} · {room.visibility === 'PUBLIC' ? 'Publik' : 'Privat'} · Step{' '}
                {room.minStep}–{room.maxStep} · {room.stakes === 'RANKED' ? 'Ranked' : 'Friendly'}
              </div>
              <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-white mt-1">
                Kode:{' '}
                <span className="font-mono-num text-orange-400 tracking-widest">
                  {room.roomCode}
                </span>
              </h1>
            </div>

            <button
              type="button"
              onClick={() => handleCopyCode(room.roomCode)}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white/8 hover:bg-white/12 text-slate-100 text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedCode ? (
                <Check className="w-4 h-4 text-emerald-400" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
              <span>{copiedCode ? 'Tersalin!' : 'Salin Kode'}</span>
            </button>
          </div>

          {/* Team A vs Team B Roster */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8">
            {renderTeamRoster('Tim Api', 'text-orange-400', teamA, 'A')}
            {renderTeamRoster('Tim Es', 'text-cyan-400', teamB, 'B')}
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-white/8">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={handleLeaveOrDissolve}
                className="min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer"
              >
                <DoorOpen className="w-4 h-4" />
                <span>Keluar Room</span>
              </button>

              {isHost && participants.length > 1 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleDissolveRoom}
                  className="min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-300 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Bubarkan</span>
                </button>
              )}
            </div>

            {isHost ? (
              <div className="flex flex-col sm:items-end gap-1.5">
                <button
                  type="button"
                  disabled={!canHostStartMatch || busy}
                  onClick={handleStartMatch}
                  className="min-h-[48px] inline-flex items-center justify-center gap-2 px-7 py-3 rounded-xl bg-orange-500 hover:bg-orange-400 disabled:opacity-50 text-slate-950 font-display font-bold text-base whitespace-nowrap shrink-0 transition-all active:scale-[0.98] cursor-pointer"
                >
                  <Play className="w-5 h-5 fill-current" />
                  <span>
                    {canHostStartMatch
                      ? `Mulai Duel (${teamA.length}v${teamB.length})`
                      : `Menunggu (${participants.length}/${room.maxPlayers})`}
                  </span>
                </button>
                {!canHostStartMatch && room.stakes === 'FRIENDLY' && (
                  <span className="text-[11px] text-slate-400">
                    Friendly bisa dimulai jika jumlah Tim Api & Tim Es sama.
                  </span>
                )}
              </div>
            ) : (
              <div className="text-sm font-medium text-cyan-300 text-center sm:text-right">
                {canHostStartMatch
                  ? 'Tim siap · Menunggu Host memulai...'
                  : `Menunggu pemain lain (${participants.length}/${room.maxPlayers})...`}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Room Hub Main Screen
  return (
    <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 py-5 sm:py-7 space-y-5">
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBackToLobby}
          className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#11182A] border border-white/8 hover:border-white/20 text-sm text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Lobi</span>
        </button>
      </div>

      <RenMascot
        size="sm"
        mood="hype"
        message="Pilih duel 1v1, Party 2v2, atau 4v4! Pemain yang terputus akan keluar otomatis agar room tetap aktif."
      />

      {season.isCooldown && (
        <div className="rounded-xl bg-amber-500/10 border border-amber-400/40 px-4 py-3 text-xs sm:text-sm text-amber-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Clock className="w-4 h-4 text-amber-300 shrink-0" />
            <span>
              Mode <strong>Ranked</strong> dikunci selama Cooldown Mingguan (00:00–05:00 WIB). Mode{' '}
              <strong>Friendly PvP</strong> tetap terbuka!
            </span>
          </div>
          <span className="font-mono-num font-bold text-amber-300 shrink-0">
            {season.countdownText}
          </span>
        </div>
      )}

      {offlineNotice && (
        <div className="rounded-xl bg-amber-500/10 border border-amber-500/40 px-4 py-3 text-sm text-amber-200 flex items-center gap-2.5">
          <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
          <span>{offlineNotice}</span>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl bg-red-500/10 border border-red-500/40 px-4 py-3 text-sm text-red-300">
          {errorMsg}
        </div>
      )}

      {/* Quick Match Card (1v1, 2v2, 4v4 + Ranked/Friendly) */}
      <div className="rounded-2xl bg-[#11182A] border border-orange-500/35 p-5 sm:p-6 flex flex-col xl:flex-row xl:items-center justify-between gap-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-orange-400">
            <Zap className="w-4 h-4 shrink-0" />
            <span>
              Quick Match · Divisi {profile.tier} (Step {playerDiv.minStep}–{playerDiv.maxStep})
            </span>
          </div>
          <h1 className="font-display font-extrabold text-xl sm:text-2xl text-white">
            Cari Lawan PvP & Party Otomatis
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 max-w-xl">
            Gabung ke room publik terbuka atau bentuk lobi Party baru bersama pemain lain.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap xl:flex-nowrap items-stretch sm:items-center gap-2.5 shrink-0">
          {/* Format Selector: 1v1 / 2v2 / 4v4 */}
          <div className="grid grid-cols-3 rounded-xl bg-[#080C16] border border-white/10 p-1">
            {FORMAT_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setQuickMode(opt.value)}
                className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${
                  quickMode === opt.value
                    ? 'bg-white/15 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Stakes Selector */}
          <div className="grid grid-cols-2 rounded-xl bg-[#080C16] border border-white/10 p-1">
            <button
              type="button"
              disabled={season.isCooldown}
              onClick={() => setQuickStakes('RANKED')}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap ${
                season.isCooldown
                  ? 'text-slate-600 cursor-not-allowed'
                  : quickStakes === 'RANKED'
                    ? 'bg-orange-500 text-slate-950 cursor-pointer'
                    : 'text-slate-400 hover:text-slate-200 cursor-pointer'
              }`}
            >
              {season.isCooldown ? 'Ranked (Kunci)' : 'Ranked'}
            </button>
            <button
              type="button"
              onClick={() => setQuickStakes('FRIENDLY')}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${
                quickStakes === 'FRIENDLY' || season.isCooldown
                  ? 'bg-cyan-500 text-slate-950'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Friendly
            </button>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={handleQuickMatch}
            className="min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-orange-500 hover:bg-orange-400 disabled:opacity-50 text-slate-950 font-display font-bold text-sm whitespace-nowrap shrink-0 transition-all active:scale-[0.98] cursor-pointer"
          >
            <Search className="w-4 h-4" />
            <span>{quickMatching ? 'Mencari...' : `Cari ${quickMode.toLowerCase()}`}</span>
          </button>
        </div>
      </div>

      {/* Live Open Public Room Directory */}
      <div className="rounded-2xl bg-[#11182A] border border-white/8 overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-white/8 flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
              <Globe className="w-4 h-4" />
              <span>Daftar Room Terbuka · Live Sync</span>
            </div>
            <h2 className="font-display font-bold text-lg sm:text-xl text-white mt-0.5">
              Room Menunggu Pemain ({publicRooms.length})
            </h2>
          </div>
        </div>

        {loadingPublicRooms && publicRooms.length === 0 ? (
          <div className="px-5 py-7 text-center text-xs sm:text-sm text-slate-400">
            Memuat daftar room publik dari server...
          </div>
        ) : publicRooms.length === 0 ? (
          <div className="px-5 py-7 text-center text-xs sm:text-sm text-slate-400">
            Belum ada room publik aktif. Pilih <strong className="text-orange-300">Cari Lawan</strong> atau buat room Party baru!
          </div>
        ) : (
          <div className="divide-y divide-white/8">
            {publicRooms.map((item) => {
              const hostDiv = getDivisionByTier(item.hostTier);
              const cfg = getPartyConfig(item.mode);
              return (
                <div
                  key={item.roomCode}
                  className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-white/[0.02]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <PlayerAvatar
                      avatarId={item.hostAvatarId}
                      googlePhotoUrl={item.hostPhotoUrl}
                      tier={item.hostTier}
                      sizeClass="w-11 h-11"
                      username={item.hostName}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-display font-bold text-sm sm:text-base text-white truncate">
                          {item.hostName}
                        </span>
                        <TitleBadge
                          label={item.hostTitleLabel}
                          rarity={item.hostTitleRarity}
                          size="xs"
                        />
                        {adminUids.includes(item.hostUid) && (
                          <span className="text-[10px] font-display font-extrabold text-amber-300 tracking-wider shrink-0">
                            GM
                          </span>
                        )}
                        <span className={`text-xs font-semibold shrink-0 ${hostDiv.textClass}`}>
                          {hostDiv.tier} · {hostDiv.jpTitle}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5 truncate">
                        <span className="font-semibold text-cyan-300">{cfg.label}</span> ·{' '}
                        <span className="font-mono-num text-slate-200">
                          {item.playerCount}/{item.maxPlayers}
                        </span>{' '}
                        · <span className="font-mono-num text-slate-300">{item.roomCode}</span> ·
                        Step {item.minStep}–{item.maxStep} ·{' '}
                        <span
                          className={
                            item.stakes === 'RANKED' ? 'text-orange-300' : 'text-cyan-300'
                          }
                        >
                          {item.stakes === 'RANKED' ? 'Ranked' : 'Friendly'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={busy || (season.isCooldown && item.stakes === 'RANKED')}
                    onClick={() => void handleJoinByCode(item.roomCode)}
                    className={`min-h-[44px] px-4 py-2 rounded-xl font-display font-bold text-xs whitespace-nowrap shrink-0 ${
                      season.isCooldown && item.stakes === 'RANKED'
                        ? 'bg-white/6 text-slate-400 cursor-not-allowed'
                        : 'bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 cursor-pointer'
                    }`}
                  >
                    {season.isCooldown && item.stakes === 'RANKED' ? 'Cooldown' : 'Gabung'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Mobile Tab Switcher for Custom Room / Join by Code */}
      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#11182A] border border-white/8 lg:hidden">
        <button
          type="button"
          onClick={() => setMobilePanel('CREATE')}
          className={`min-h-[44px] rounded-lg text-xs font-display font-bold whitespace-nowrap cursor-pointer ${
            mobilePanel === 'CREATE'
              ? 'bg-orange-500 text-slate-950'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          Buat Room
        </button>
        <button
          type="button"
          onClick={() => setMobilePanel('JOIN')}
          className={`min-h-[44px] rounded-lg text-xs font-display font-bold whitespace-nowrap cursor-pointer ${
            mobilePanel === 'JOIN'
              ? 'bg-cyan-500 text-slate-950'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          Pakai Kode 6 Karakter
        </button>
      </div>

      {/* Custom Create & Join by Code */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
        {/* Create Room Card */}
        <div
          className={`rounded-2xl bg-[#11182A] border border-white/8 p-5 sm:p-6 flex-col justify-between space-y-5 ${
            mobilePanel === 'CREATE' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div className="space-y-4">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-orange-400">
                <Plus className="w-4 h-4" />
                <span>Host Pertandingan</span>
              </div>
              <h2 className="font-display font-bold text-xl sm:text-2xl text-white mt-0.5">
                Buat Room Party Kustom
              </h2>
            </div>

            {/* Format 1v1 / 2v2 / 4v4 */}
            <div>
              <div className="text-xs text-slate-300 mb-1.5">Format Pertandingan</div>
              <div className="grid grid-cols-3 gap-2">
                {FORMAT_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setCreateMode(opt.value)}
                    className={`min-h-[52px] px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                      createMode === opt.value
                        ? 'bg-orange-500/15 border-orange-400 text-white'
                        : 'bg-[#080C16]/70 border-white/8 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <div className="font-display font-bold text-sm">{opt.label}</div>
                    <div className="text-[11px] text-slate-400">{opt.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="min-step-select" className="block text-xs text-slate-300 mb-1.5">
                  Step Awal
                </label>
                <select
                  id="min-step-select"
                  value={minStep}
                  onChange={(e) => handleMinStepChange(Number(e.target.value))}
                  className="w-full min-h-[44px] rounded-xl bg-[#080C16] border border-white/12 px-3 py-2 text-sm font-medium text-white focus:border-orange-400 focus:outline-none"
                >
                  {Array.from({ length: 14 }, (_, i) => i + 2).map((s) => (
                    <option key={s} value={s}>
                      Step {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="max-step-select" className="block text-xs text-slate-300 mb-1.5">
                  Step Akhir
                </label>
                <select
                  id="max-step-select"
                  value={maxStep}
                  onChange={(e) => setMaxStep(Number(e.target.value))}
                  className="w-full min-h-[44px] rounded-xl bg-[#080C16] border border-white/12 px-3 py-2 text-sm font-medium text-white focus:border-orange-400 focus:outline-none"
                >
                  {Array.from({ length: 14 }, (_, i) => i + 2)
                    .filter((s) => s >= minStep)
                    .map((s) => (
                      <option key={s} value={s}>
                        Step {s}
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setStakes('FRIENDLY')}
                className={`min-h-[56px] px-3.5 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  stakes === 'FRIENDLY' || season.isCooldown
                    ? 'bg-cyan-500/15 border-cyan-400 text-white'
                    : 'bg-[#080C16]/70 border-white/8 text-slate-400 hover:text-slate-200'
                }`}
              >
                <div className="flex items-center gap-1.5 text-sm font-bold">
                  <Users className="w-4 h-4 text-cyan-400" />
                  <span>Friendly</span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">Tanpa ubah RP</div>
              </button>

              <button
                type="button"
                disabled={season.isCooldown}
                onClick={() => setStakes('RANKED')}
                className={`min-h-[56px] px-3.5 py-2.5 rounded-xl border text-left transition-colors ${
                  season.isCooldown
                    ? 'bg-[#080C16]/40 border-white/6 text-slate-500 cursor-not-allowed opacity-70'
                    : stakes === 'RANKED'
                      ? 'bg-orange-500/15 border-orange-400 text-white cursor-pointer'
                      : 'bg-[#080C16]/70 border-white/8 text-slate-400 hover:text-slate-200 cursor-pointer'
                }`}
              >
                <div className="flex items-center gap-1.5 text-sm font-bold">
                  {season.isCooldown ? (
                    <Clock className="w-4 h-4 text-amber-300" />
                  ) : (
                    <Flame className="w-4 h-4 text-orange-400" />
                  )}
                  <span>Ranked</span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {season.isCooldown ? 'Dibuka 05:00 WIB' : 'Memengaruhi RP'}
                </div>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setVisibility('PUBLIC')}
                className={`min-h-[48px] px-3.5 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                  visibility === 'PUBLIC'
                    ? 'bg-emerald-500/15 border-emerald-400 text-white'
                    : 'bg-[#080C16]/70 border-white/8 text-slate-400 hover:text-slate-200'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <Globe className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Publik</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setVisibility('PRIVATE')}
                className={`min-h-[48px] px-3.5 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                  visibility === 'PRIVATE'
                    ? 'bg-slate-700/35 border-slate-400 text-white'
                    : 'bg-[#080C16]/70 border-white/8 text-slate-400 hover:text-slate-200'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <Lock className="w-3.5 h-3.5 text-slate-300" />
                  <span>Privat (Kode)</span>
                </div>
              </button>
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={handleCreateRoom}
            className="min-h-[48px] w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-orange-500 hover:bg-orange-400 disabled:opacity-50 text-slate-950 font-display font-bold text-sm whitespace-nowrap transition-all active:scale-[0.98] cursor-pointer"
          >
            <Swords className="w-4 h-4" />
            <span>
              {busy ? 'Membuat Room...' : `Buat Room ${createMode.toLowerCase()} (6 Karakter)`}
            </span>
          </button>
        </div>

        {/* Join Room Card */}
        <form
          onSubmit={handleJoinSubmit}
          className={`rounded-2xl bg-[#11182A] border border-white/8 p-5 sm:p-6 flex-col justify-between space-y-5 ${
            mobilePanel === 'JOIN' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div className="space-y-4">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-cyan-400">
                <DoorOpen className="w-4 h-4" />
                <span>Masuk dengan Kode Privat</span>
              </div>
              <h2 className="font-display font-bold text-xl sm:text-2xl text-white mt-0.5">
                Gabung Room
              </h2>
              <p className="text-xs sm:text-sm text-slate-400 mt-1">
                Masukkan 6 karakter kode room 1v1, 2v2, atau 4v4 dari teman atau gurumu.
              </p>
            </div>

            <div>
              <label htmlFor="join-room-code" className="block text-xs text-slate-300 mb-2">
                Kode Room (6 Karakter)
              </label>
              <input
                id="join-room-code"
                type="text"
                maxLength={6}
                value={joinCodeInput}
                onChange={(e) => {
                  setJoinCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''));
                  setErrorMsg(null);
                }}
                placeholder="K7M9P2"
                className="w-full rounded-xl bg-[#080C16] border border-white/12 focus:border-cyan-400 focus:outline-none px-4 py-4 font-mono-num font-bold text-2xl tracking-[0.28em] text-center text-white uppercase"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy || joinCodeInput.trim().length !== 6}
            className="min-h-[48px] w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-display font-bold text-sm whitespace-nowrap transition-all active:scale-[0.98] cursor-pointer"
          >
            <DoorOpen className="w-4 h-4" />
            <span>{busy ? 'Menghubungkan...' : 'Gabung Room'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
