import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LogOut, Music, RotateCcw, ShieldAlert, Trophy, Users, WifiOff, Zap } from 'lucide-react';
import {
  BattleRoom,
  KanjiEntry,
  PartyFormat,
  PlayerProfile,
  RankTier,
  RoomParticipant,
  WinnerTeam,
} from '../types/game';
import { PlayerAvatar } from '../data/avatars';
import { filterEntriesByStepRange, generateSeededQuestion } from '../engine/quizEngine';
import { getDivisionByTier, resolveRankedRpOutcome } from '../engine/rankSystem';
import { RenMascot, RenMood } from './RenMascot';
import { TitleBadge } from './TitleBadge';
import { audioEngine } from '../utils/audioEngine';
import {
  fetchRoomState,
  finishPartyRoom,
  getPartyConfig,
  HEARTBEAT_INTERVAL_MS,
  markMatchParticipantOffline,
  sendRoomHeartbeat,
  STALE_PARTICIPANT_MS,
  submitOnlineAnswerScore,
} from '../utils/partyRoomService';

interface OnlineBattleViewProps {
  initialRoom: BattleRoom;
  profile: PlayerProfile;
  uid: string;
  dataset: KanjiEntry[];
  adminUids?: string[];
  onFinishOnlineMatch: (result: {
    won: boolean;
    draw: boolean;
    partyFormat: PartyFormat;
    stakes: 'FRIENDLY' | 'RANKED';
    newRp: number;
    rpDelta: number;
    triggeredPromotionTo: RankTier | null;
    correctCount: number;
    wrongCount: number;
    totalReactionMs: number;
    fastestMs: number | null;
    maxCombo: number;
    minStepPlayed: number;
    maxStepPlayed: number;
    playerPercent: number;
    opponentName: string;
    opponentAvatarId: string;
    opponentTier: RankTier;
  }) => void;
  onExitToLobby: () => void;
}

const MATCH_DURATION_SEC = 60;
const STUN_DURATION_MS = 1500;
const SPEED_BONUS_THRESHOLD_MS = 1500;

function getTugScale(teamSize: number): number {
  if (teamSize <= 1) return 1;
  if (teamSize === 2) return 0.6;
  return 0.4;
}

export const OnlineBattleView: React.FC<OnlineBattleViewProps> = ({
  initialRoom,
  profile,
  uid,
  dataset,
  adminUids = [],
  onFinishOnlineMatch,
  onExitToLobby,
}) => {
  const [room, setRoom] = useState<BattleRoom>(initialRoom);
  const [participants, setParticipants] = useState<RoomParticipant[]>([]);
  const [participantsLoaded, setParticipantsLoaded] = useState(false);

  const questionPool = useMemo(
    () => filterEntriesByStepRange(dataset, room.minStep, room.maxStep),
    [dataset, room.minStep, room.maxStep]
  );

  const [questionIndex, setQuestionIndex] = useState(0);
  const question = useMemo(
    () => generateSeededQuestion(questionPool, dataset, room.questionSeed, questionIndex),
    [dataset, questionIndex, questionPool, room.questionSeed]
  );

  const [timeLeftMs, setTimeLeftMs] = useState(MATCH_DURATION_SEC * 1000);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [stunUntil, setStunUntil] = useState<number>(0);
  const [nowTs, setNowTs] = useState<number>(() => Date.now());

  const [correctCount, setCorrectCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [totalReactionMs, setTotalReactionMs] = useState(0);
  const [fastestMs, setFastestMs] = useState<number | null>(null);
  const [maxCombo, setMaxCombo] = useState(0);
  const [myComboLocal, setMyComboLocal] = useState(0);
  const [myScoreLocal, setMyScoreLocal] = useState(0);
  const [feedbackText, setFeedbackText] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [bgmMuted, setBgmMuted] = useState<boolean>(() => audioEngine.isBgmMuted());

  useEffect(() => {
    return audioEngine.subscribe(() => {
      setBgmMuted(audioEngine.isBgmMuted());
    });
  }, []);

  const [renState, setRenState] = useState<{ message: string; mood: RenMood }>({
    message:
      initialRoom.mode === '1V1'
        ? 'Duel Online dimulai! Jawab cepat untuk mendominasi Tug-of-War!'
        : `Party ${getPartyConfig(initialRoom.mode).label} dimulai! Tarik bersama timmu!`,
    mood: 'hype',
  });

  const [finalOutcome, setFinalOutcome] = useState<{
    won: boolean;
    draw: boolean;
    rpDelta: number;
    newRp: number;
    triggeredPromotionTo: RankTier | null;
  } | null>(null);

  const questionShownAtRef = useRef<number>(performance.now());
  const localMatchStartRef = useRef<number>(Date.now());
  const settledRef = useRef<boolean>(false);
  const lastWarningSecRef = useRef<number>(11);
  const finishTriggeredRef = useRef<boolean>(false);
  const participantsRef = useRef<RoomParticipant[]>([]);
  const roomRef = useRef<BattleRoom>(initialRoom);

  useEffect(() => {
    participantsRef.current = participants;
  }, [participants]);

  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  const statsRef = useRef({
    correctCount: 0,
    wrongCount: 0,
    totalReactionMs: 0,
    fastestMs: null as number | null,
    maxCombo: 0,
  });

  useEffect(() => {
    statsRef.current = {
      correctCount,
      wrongCount,
      totalReactionMs,
      fastestMs,
      maxCombo,
    };
  }, [correctCount, wrongCount, totalReactionMs, fastestMs, maxCombo]);

  const myParticipant = useMemo(
    () => participants.find((p) => p.uid === uid) ?? null,
    [participants, uid]
  );
  const myTeam = myParticipant?.team ?? 'A';
  const myTeamMembers = useMemo(
    () => participants.filter((p) => p.team === myTeam),
    [myTeam, participants]
  );
  const oppTeamMembers = useMemo(
    () => participants.filter((p) => p.team !== myTeam),
    [myTeam, participants]
  );

  const teamAScore = useMemo(
    () =>
      participants
        .filter((p) => p.team === 'A')
        .reduce((sum, p) => sum + (p.uid === uid ? Math.max(p.score, myScoreLocal) : p.score), 0),
    [myScoreLocal, participants, uid]
  );
  const teamBScore = useMemo(
    () =>
      participants
        .filter((p) => p.team === 'B')
        .reduce((sum, p) => sum + (p.uid === uid ? Math.max(p.score, myScoreLocal) : p.score), 0),
    [myScoreLocal, participants, uid]
  );

  const myTeamScore = myTeam === 'A' ? teamAScore : teamBScore;
  const oppTeamScore = myTeam === 'A' ? teamBScore : teamAScore;

  const tugScale = getTugScale(room.teamSize);
  const myTug = Math.max(
    0,
    Math.min(100, Math.round(50 + (myTeamScore - oppTeamScore) * tugScale))
  );
  const oppTug = 100 - myTug;

  const myTeamLabel = myTeam === 'A' ? 'Tim Api' : 'Tim Es';
  const oppTeamLabel = myTeam === 'A' ? 'Tim Es' : 'Tim Api';

  const settleFinishedRoom = useCallback(
    (mapped: BattleRoom, currentParts: RoomParticipant[]) => {
      if (mapped.status !== 'finished' || settledRef.current) return;
      settledRef.current = true;
      const me = currentParts.find((p) => p.uid === uid);
      const resolvedMyTeam = me?.team ?? 'A';
      const myWinnerKey: WinnerTeam = resolvedMyTeam === 'A' ? 'TEAM_A' : 'TEAM_B';

      const draw = mapped.winnerTeam === 'DRAW' || mapped.winnerTeam === '';
      const won = !draw && mapped.winnerTeam === myWinnerKey;
      const s = statsRef.current;

      const teamASum = currentParts
        .filter((p) => p.team === 'A')
        .reduce((acc, p) => acc + p.score, 0);
      const teamBSum = currentParts
        .filter((p) => p.team === 'B')
        .reduce((acc, p) => acc + p.score, 0);
      const mySum = resolvedMyTeam === 'A' ? teamASum : teamBSum;
      const oppSum = resolvedMyTeam === 'A' ? teamBSum : teamASum;
      const finalPercent = Math.max(
        0,
        Math.min(100, Math.round(50 + (mySum - oppSum) * getTugScale(mapped.teamSize)))
      );

      const oppList = currentParts.filter((p) => p.team !== resolvedMyTeam);
      const primaryOpp = oppList[0];
      const resolvedOppName =
        mapped.mode === '1V1'
          ? primaryOpp?.username || 'Penantang'
          : `${resolvedMyTeam === 'A' ? 'Tim Es' : 'Tim Api'} (${mapped.mode.toLowerCase()})`;
      const resolvedOppAvatar = primaryOpp?.avatarId || 'cyber-ninja';
      const resolvedOppTier: RankTier = primaryOpp?.tier || 'Bronze';

      let rpDelta = 0;
      let newRp = profile.rp;
      let triggeredPromotionTo: RankTier | null = null;

      if (mapped.stakes === 'RANKED' && !draw) {
        const rpRes = resolveRankedRpOutcome(
          profile.rp,
          profile.tier,
          won,
          s.maxCombo,
          finalPercent
        );
        rpDelta = rpRes.rpDelta;
        newRp = rpRes.newRp;
        triggeredPromotionTo = rpRes.triggeredPromotionTo;
      }

      if (won) {
        audioEngine.playVictory();
        audioEngine.setOstTheme('VICTORY');
        setRenState({
          message:
            mapped.mode === '1V1'
              ? 'Luar biasa! Kamu memenangkan duel online melawan lawanmu!'
              : `Kemenangan tim ${mapped.mode.toLowerCase()}! Kerja sama yang solid!`,
          mood: 'victory',
        });
      } else if (draw) {
        audioEngine.playVictory();
        audioEngine.setOstTheme('VICTORY');
        setRenState({
          message: 'Pertandingan seri yang sengit! Kedua kubu sama kuat!',
          mood: 'neutral',
        });
      } else {
        audioEngine.playDefeat();
        audioEngine.setOstTheme('NONE');
        setRenState({
          message: 'Jangan menyerah, kamu bisa! Coba duel lagi di ronde berikutnya!',
          mood: 'encourage',
        });
      }

      onFinishOnlineMatch({
        won,
        draw,
        partyFormat: mapped.mode,
        stakes: mapped.stakes,
        newRp,
        rpDelta,
        triggeredPromotionTo,
        correctCount: s.correctCount,
        wrongCount: s.wrongCount,
        totalReactionMs: s.totalReactionMs,
        fastestMs: s.fastestMs,
        maxCombo: s.maxCombo,
        minStepPlayed: mapped.minStep,
        maxStepPlayed: mapped.maxStep,
        playerPercent: finalPercent,
        opponentName: resolvedOppName,
        opponentAvatarId: resolvedOppAvatar,
        opponentTier: resolvedOppTier,
      });

      setFinalOutcome({
        won,
        draw,
        rpDelta,
        newRp,
        triggeredPromotionTo,
      });
    },
    [onFinishOnlineMatch, profile.rp, profile.tier, uid]
  );

  const syncMatchState = useCallback(async () => {
    try {
      const state = await fetchRoomState(initialRoom.roomCode);
      if (!state.room) return;
      const sortedParts = [...state.participants].sort(
        (a, b) => b.score - a.score || a.joinedAtMs - b.joinedAtMs
      );
      setParticipants(sortedParts);
      participantsRef.current = sortedParts;
      setParticipantsLoaded(true);
      setRoom(state.room);
      roomRef.current = state.room;
      setSyncError(null);

      if (state.room.status === 'finished') {
        settleFinishedRoom(state.room, sortedParts);
      }
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : 'Gangguan sinkronisasi skor dengan server.'
      );
    }
  }, [initialRoom.roomCode, settleFinishedRoom]);

  const triggerRoomFinish = useCallback(
    async (winnerTeam: WinnerTeam) => {
      if (!winnerTeam || finishTriggeredRef.current || roomRef.current.status === 'finished') {
        return;
      }
      finishTriggeredRef.current = true;
      try {
        await finishPartyRoom(roomRef.current.roomCode, uid, winnerTeam);
        await syncMatchState();
      } catch (err) {
        finishTriggeredRef.current = false;
        setSyncError(err instanceof Error ? err.message : 'Gagal menyelesaikan pertandingan.');
      }
    },
    [syncMatchState, uid]
  );

  // Poll live room & participant state from Turso /api/rooms
  useEffect(() => {
    void syncMatchState();
    const timer = window.setInterval(() => {
      if (!settledRef.current) {
        void syncMatchState();
      }
    }, 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, [syncMatchState]);

  // Heartbeat, Offline Auto-Exit, and Opposing Team Disconnect Detection
  useEffect(() => {
    if (room.status === 'finished') return;

    const markMyselfOfflineAndExit = () => {
      void markMatchParticipantOffline(initialRoom.roomCode, uid, uid, true);
      onExitToLobby();
    };

    const handlePageHide = () => {
      void markMatchParticipantOffline(initialRoom.roomCode, uid, uid, true);
    };

    window.addEventListener('offline', markMyselfOfflineAndExit);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handlePageHide);

    const hbTimer = window.setInterval(() => {
      if (roomRef.current.status === 'finished') return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        markMyselfOfflineAndExit();
        return;
      }

      void sendRoomHeartbeat(initialRoom.roomCode, uid, false, false);

      // Flag stale peers (>18s) offline
      const now = Date.now();
      const currentParts = participantsRef.current;
      for (const peer of currentParts) {
        if (peer.uid !== uid && peer.online && now - peer.lastSeenAtMs > STALE_PARTICIPANT_MS) {
          void markMatchParticipantOffline(initialRoom.roomCode, uid, peer.uid);
        }
      }
    }, HEARTBEAT_INTERVAL_MS);

    return () => {
      window.removeEventListener('offline', markMyselfOfflineAndExit);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handlePageHide);
      window.clearInterval(hbTimer);
    };
  }, [initialRoom.roomCode, onExitToLobby, room.status, uid]);

  // If entire opposing team goes offline during active match, grant forfeit win
  useEffect(() => {
    if (!participantsLoaded || room.status !== 'playing') return;
    if (oppTeamMembers.length > 0 && oppTeamMembers.every((p) => !p.online)) {
      const winnerTeam: WinnerTeam = myTeam === 'A' ? 'TEAM_A' : 'TEAM_B';
      void triggerRoomFinish(winnerTeam);
    }
  }, [myTeam, oppTeamMembers, participantsLoaded, room.status, triggerRoomFinish]);

  // 60s Match Countdown Clock
  useEffect(() => {
    if (room.status === 'finished') return;

    const timer = window.setInterval(() => {
      const elapsed = Date.now() - localMatchStartRef.current;
      const remaining = Math.max(0, MATCH_DURATION_SEC * 1000 - elapsed);
      setTimeLeftMs(remaining);
      setNowTs(Date.now());

      const secLeft = Math.ceil(remaining / 1000);
      if (secLeft <= 10 && secLeft > 0 && secLeft < lastWarningSecRef.current) {
        lastWarningSecRef.current = secLeft;
        audioEngine.playTickWarning();
      }

      if (remaining <= 0) {
        window.clearInterval(timer);
        if (teamAScore > teamBScore) {
          void triggerRoomFinish('TEAM_A');
        } else if (teamBScore > teamAScore) {
          void triggerRoomFinish('TEAM_B');
        } else {
          void triggerRoomFinish('DRAW');
        }
      }
    }, 100);

    return () => window.clearInterval(timer);
  }, [room.status, teamAScore, teamBScore, triggerRoomFinish]);

  const isStunned = nowTs < stunUntil;

  const advanceQuestion = useCallback(() => {
    setQuestionIndex((idx) => idx + 1);
    setSelectedIdx(null);
    questionShownAtRef.current = performance.now();
  }, []);

  const handleAnswer = useCallback(
    async (optionIdx: number) => {
      if (room.status !== 'playing' || selectedIdx !== null || Date.now() < stunUntil) return;

      const reactionMs = Math.max(110, Math.round(performance.now() - questionShownAtRef.current));
      setSelectedIdx(optionIdx);
      const isCorrect = optionIdx === question.correctIndex;

      if (isCorrect) {
        const isSpeedBonus = reactionMs < SPEED_BONUS_THRESHOLD_MS;
        const pushAmount = isSpeedBonus ? 15 : 10;
        const nextCombo = myComboLocal + 1;
        const nextScore = myScoreLocal + pushAmount;

        setMyComboLocal(nextCombo);
        setMyScoreLocal(nextScore);
        setMaxCombo((prev) => Math.max(prev, nextCombo));
        setCorrectCount((prev) => prev + 1);
        setTotalReactionMs((prev) => prev + reactionMs);
        setFastestMs((prev) => (prev === null ? reactionMs : Math.min(prev, reactionMs)));

        audioEngine.playCorrect(nextCombo);
        if (isSpeedBonus) audioEngine.playSpeedBonus();

        setFeedbackText(
          isSpeedBonus
            ? `SPEED BONUS +${pushAmount} · ${reactionMs} ms`
            : `BENAR +${pushAmount} · ${reactionMs} ms`
        );

        if (nextCombo >= 3) {
          setRenState({
            message: `Luar biasa! Combo ${nextCombo}x mendorong ${myTeamLabel}!`,
            mood: 'hype',
          });
        }

        const projectedMyTeamScore = myTeamScore + pushAmount;
        const projectedTug = Math.max(
          0,
          Math.min(100, Math.round(50 + (projectedMyTeamScore - oppTeamScore) * tugScale))
        );

        try {
          await submitOnlineAnswerScore(
            room.roomCode,
            uid,
            nextScore,
            nextCombo,
            isSpeedBonus ? 'SPEED' : 'CORRECT'
          );
          setSyncError(null);

          if (projectedTug >= 100) {
            await triggerRoomFinish(myTeam === 'A' ? 'TEAM_A' : 'TEAM_B');
          }
        } catch (err) {
          setSyncError(
            err instanceof Error ? err.message : 'Gagal mengirim skor jawaban ke server.'
          );
        }

        window.setTimeout(() => {
          advanceQuestion();
        }, 170);
      } else {
        setMyComboLocal(0);
        setWrongCount((prev) => prev + 1);
        const until = Date.now() + STUN_DURATION_MS;
        setStunUntil(until);
        setNowTs(Date.now());
        audioEngine.playWrong();
        setFeedbackText(
          `SALAH · Terbeku 1.5s · Bacaan: ${question.options[question.correctIndex]}`
        );
        setRenState({
          message: 'Jangan menyerah, kamu bisa! Fokus lagi setelah stun selesai!',
          mood: 'encourage',
        });

        try {
          await submitOnlineAnswerScore(room.roomCode, uid, myScoreLocal, 0, 'STUN');
        } catch {
          // ignore if match finished
        }

        window.setTimeout(() => {
          advanceQuestion();
        }, 620);
      }
    },
    [
      advanceQuestion,
      myComboLocal,
      myScoreLocal,
      myTeam,
      myTeamLabel,
      myTeamScore,
      oppTeamScore,
      question.correctIndex,
      question.options,
      room.roomCode,
      room.status,
      selectedIdx,
      stunUntil,
      triggerRoomFinish,
      tugScale,
      uid,
    ]
  );

  // Keyboard shortcuts 1-4
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (room.status !== 'playing') return;
      if (e.key === '1') handleAnswer(0);
      if (e.key === '2') handleAnswer(1);
      if (e.key === '3') handleAnswer(2);
      if (e.key === '4') handleAnswer(3);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleAnswer, room.status]);

  const handleForfeitAndExit = async () => {
    if (room.status === 'playing') {
      await markMatchParticipantOffline(room.roomCode, uid, uid, true);
      const activeTeammatesLeft = myTeamMembers.some((p) => p.uid !== uid && p.online);
      if (!activeTeammatesLeft) {
        await triggerRoomFinish(myTeam === 'A' ? 'TEAM_B' : 'TEAM_A');
      }
    }
    onExitToLobby();
  };

  const secondsDisplay = Math.ceil(timeLeftMs / 1000);
  const stunSecondsLeft = Math.max(0, (stunUntil - nowTs) / 1000).toFixed(1);
  const cfg = getPartyConfig(room.mode);

  const oppLead = oppTeamMembers[0];
  const myDiv = getDivisionByTier(profile.tier);
  const oppLeadDiv = getDivisionByTier(oppLead?.tier || 'Bronze');
  const isMyGm = adminUids.includes(uid);
  const isOppLeadGm = Boolean(oppLead && adminUids.includes(oppLead.uid));

  return (
    <div className="max-w-4xl mx-auto w-full px-3.5 sm:px-6 py-4 sm:py-6 space-y-3.5 sm:space-y-5 flex-1 flex flex-col justify-center">
      {/* Compact Party Arena HUD */}
      <div className="rounded-2xl bg-[#11182A] border border-white/8 p-3.5 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <PlayerAvatar
              avatarId={profile.avatarId}
              customAvatarBase64={profile.customAvatarBase64}
              googlePhotoUrl={profile.googlePhotoUrl}
              tier={profile.tier}
              sizeClass="w-10 h-10 sm:w-12 sm:h-12"
              username={profile.username}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                <span className="font-display font-bold text-xs sm:text-base text-white truncate">
                  {room.mode === '1V1' ? profile.username : myTeamLabel}
                </span>
                {room.mode === '1V1' && (
                  <TitleBadge
                    label={profile.equippedTitleLabel}
                    rarity={profile.equippedTitleRarity}
                    size="xs"
                    className="hidden sm:inline-flex"
                  />
                )}
                {room.mode === '1V1' && isMyGm && (
                  <span className="font-display font-extrabold text-[10px] sm:text-xs text-amber-300 tracking-wider shrink-0">
                    GM
                  </span>
                )}
              </div>
              {room.mode === '1V1' && profile.equippedTitleLabel && (
                <div className="sm:hidden mt-0.5">
                  <TitleBadge
                    label={profile.equippedTitleLabel}
                    rarity={profile.equippedTitleRarity}
                    size="xs"
                  />
                </div>
              )}
              <div
                className={`text-[10px] sm:text-xs font-semibold truncate ${
                  room.mode === '1V1' ? myDiv.textClass : 'text-slate-300'
                }`}
              >
                {room.mode === '1V1'
                  ? `${myDiv.tier} · ${myDiv.jpTitle}`
                  : `${profile.username}${isMyGm ? ' · GM' : ''} · ${myDiv.tier}`}
              </div>
              <div className="font-mono-num text-[11px] sm:text-xs text-orange-300">
                {myTug}% · {myTeamScore} pts · {myComboLocal}x
              </div>
            </div>
          </div>

          <div className="flex flex-col items-center shrink-0 px-2">
            <div className="text-[10px] sm:text-xs font-medium text-slate-400 whitespace-nowrap">
              {cfg.label} · {room.stakes === 'RANKED' ? 'Ranked' : 'Friendly'}
            </div>
            <div
              className={`font-mono-num font-extrabold text-2xl sm:text-3xl leading-none mt-0.5 ${
                secondsDisplay <= 10 ? 'text-red-400' : 'text-white'
              }`}
            >
              {secondsDisplay}s
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 min-w-0 flex-1">
            <div className="text-right min-w-0">
              <div className="flex items-center justify-end gap-1.5 flex-wrap min-w-0">
                {room.mode === '1V1' && isOppLeadGm && (
                  <span className="font-display font-extrabold text-[10px] sm:text-xs text-amber-300 tracking-wider shrink-0">
                    GM
                  </span>
                )}
                {room.mode === '1V1' && oppLead?.titleLabel && (
                  <TitleBadge
                    label={oppLead.titleLabel}
                    rarity={oppLead.titleRarity}
                    size="xs"
                    className="hidden sm:inline-flex"
                  />
                )}
                <span className="font-display font-bold text-xs sm:text-base text-white truncate">
                  {room.mode === '1V1' ? oppLead?.username || 'Lawan' : oppTeamLabel}
                </span>
              </div>
              {room.mode === '1V1' && oppLead?.titleLabel && (
                <div className="sm:hidden mt-0.5 flex justify-end">
                  <TitleBadge
                    label={oppLead.titleLabel}
                    rarity={oppLead.titleRarity}
                    size="xs"
                  />
                </div>
              )}
              <div
                className={`text-[10px] sm:text-xs font-semibold truncate ${
                  room.mode === '1V1' ? oppLeadDiv.textClass : 'text-slate-300'
                }`}
              >
                {room.mode === '1V1'
                  ? `${oppLeadDiv.tier} · ${oppLeadDiv.jpTitle}`
                  : `${oppTeamMembers.length} Penantang`}
              </div>
              <div className="font-mono-num text-[11px] sm:text-xs text-cyan-300">
                {oppTug}% · {oppTeamScore} pts
              </div>
            </div>
            <PlayerAvatar
              avatarId={oppLead?.avatarId || 'cyber-ninja'}
              googlePhotoUrl={oppLead?.photoUrl}
              tier={oppLead?.tier || 'Bronze'}
              sizeClass="w-10 h-10 sm:w-12 sm:h-12"
              username={oppLead?.username || oppTeamLabel}
            />
          </div>
        </div>

        {/* Live Synced Tug-of-War Bar */}
        <div className="space-y-1.5">
          <div className="relative h-4 sm:h-5 rounded-full bg-cyan-950/90 border border-white/10 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-orange-600 to-amber-400 transition-all duration-200"
              style={{ width: `${myTug}%` }}
            />
            <div className="absolute inset-y-0 left-1/2 w-0.5 bg-white/75 -translate-x-1/2" />
          </div>

          {room.mode !== '1V1' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-slate-300">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                <Users className="w-3 h-3 text-orange-400 shrink-0" />
                {myTeamMembers.map((m) => {
                  const mDiv = getDivisionByTier(m.tier);
                  const isGm = adminUids.includes(m.uid);
                  return (
                    <span key={m.uid} className="inline-flex items-center gap-1 truncate">
                      {isGm && <span className="font-bold text-amber-300">GM</span>}
                      <span className="font-medium text-white">{m.username}</span>
                      <span className={mDiv.textClass}>{mDiv.jpTitle}</span>
                      <span className="font-mono-num text-slate-400">
                        ({m.score}
                        {m.online ? '' : '·off'})
                      </span>
                    </span>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center sm:justify-end gap-x-2 gap-y-0.5 min-w-0">
                {oppTeamMembers.map((m) => {
                  const mDiv = getDivisionByTier(m.tier);
                  const isGm = adminUids.includes(m.uid);
                  return (
                    <span key={m.uid} className="inline-flex items-center gap-1 truncate">
                      {isGm && <span className="font-bold text-amber-300">GM</span>}
                      <span className="font-medium text-white">{m.username}</span>
                      <span className={mDiv.textClass}>{mDiv.jpTitle}</span>
                      <span className="font-mono-num text-slate-400">
                        ({m.score}
                        {m.online ? '' : '·off'})
                      </span>
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Ren Commentary */}
      <RenMascot
        size="sm"
        mood={renState.mood}
        message={renState.message}
        animatedBattle={room.status === 'playing'}
      />

      {syncError && (
        <div className="rounded-xl bg-red-500/10 border border-red-500/40 px-4 py-2.5 text-xs text-red-200">
          {syncError}
        </div>
      )}

      {/* Question Card */}
      <div className="relative rounded-2xl bg-[#11182A] border border-white/8 p-4 sm:p-7">
        {isStunned && room.status === 'playing' && (
          <div className="absolute inset-0 z-20 rounded-2xl bg-[#080C16]/90 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center">
            <ShieldAlert className="w-11 h-11 text-red-400 mb-2.5" />
            <div className="font-display font-extrabold text-xl sm:text-2xl text-red-300">
              TERBEKU · {stunSecondsLeft}s
            </div>
            <p className="text-xs sm:text-sm text-slate-300 mt-1">
              Penalti jawaban salah — bersiap untuk soal berikutnya!
            </p>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 text-xs text-slate-400 mb-2">
          <span>
            Soal #{questionIndex + 1} · Step {question.entry.step} · Kanji{' '}
            <strong className="font-jp text-slate-200">{question.entry.kanji}</strong>
          </span>
          <span className="hidden sm:inline">Tombol 1–4</span>
        </div>

        <div className="py-4 sm:py-6 text-center">
          <div className="font-jp font-black text-5xl sm:text-6xl text-white tracking-wide">
            {question.entry.word}
          </div>
        </div>

        <div className="h-7 flex items-center justify-center mb-3 sm:mb-4">
          {feedbackText ? (
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-300">
              <Zap className="w-3.5 h-3.5" />
              <span>{feedbackText}</span>
            </div>
          ) : (
            <span className="text-[11px] sm:text-xs text-slate-400">
              Urutan soal tersinkronisasi untuk seluruh peserta room
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3.5">
          {question.options.map((opt, idx) => {
            const isChosen = selectedIdx === idx;
            const isAnswer = idx === question.correctIndex;
            let btnStyle =
              'bg-[#080C16]/85 border-white/12 hover:border-orange-400 active:scale-[0.98] text-white';

            if (selectedIdx !== null) {
              if (isAnswer) btnStyle = 'bg-emerald-500/20 border-emerald-400 text-emerald-200';
              else if (isChosen) btnStyle = 'bg-red-500/20 border-red-400 text-red-200';
              else btnStyle = 'bg-[#080C16]/40 border-white/5 text-slate-500';
            }

            return (
              <button
                key={`${questionIndex}-${idx}`}
                type="button"
                disabled={isStunned || selectedIdx !== null || room.status !== 'playing'}
                onClick={() => handleAnswer(idx)}
                className={`min-h-[56px] sm:min-h-[64px] rounded-xl border px-4 sm:px-5 py-3 flex items-center justify-between gap-3 text-left transition-all duration-150 cursor-pointer disabled:cursor-not-allowed ${btnStyle}`}
              >
                <span className="font-jp font-bold text-xl sm:text-2xl truncate">{opt}</span>
                <span className="hidden sm:inline-flex font-mono-num text-xs font-bold px-2 py-1 rounded bg-white/8 text-slate-300 shrink-0">
                  {idx + 1}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => audioEngine.setBgmMuted(!audioEngine.isBgmMuted())}
            className={`min-h-[40px] inline-flex items-center gap-1.5 text-xs cursor-pointer ${
              bgmMuted ? 'text-slate-400 hover:text-slate-200' : 'text-cyan-300 hover:text-cyan-200'
            }`}
          >
            <Music className="w-3.5 h-3.5" />
            <span>{bgmMuted ? 'OST Mati' : 'OST Aktif'}</span>
          </button>

          <button
            type="button"
            onClick={handleForfeitAndExit}
            className="min-h-[40px] inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar Room</span>
          </button>
        </div>
      </div>

      {/* Match Outcome Modal */}
      {finalOutcome && (
        <div className="fixed inset-0 z-50 bg-[#080C16]/90 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="max-w-lg w-full rounded-2xl bg-[#11182A] border border-white/12 p-5 sm:p-7 space-y-5 my-auto">
            <div className="text-center space-y-1.5">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-cyan-300">
                <Trophy className="w-4 h-4 text-yellow-400" />
                <span>
                  {cfg.label} · {room.roomCode} ·{' '}
                  {room.stakes === 'RANKED' ? 'Ranked' : 'Friendly'}
                </span>
              </div>
              <h3 className="font-display font-extrabold text-2xl sm:text-3xl text-white">
                {finalOutcome.draw
                  ? 'Pertandingan Seri!'
                  : finalOutcome.won
                    ? room.mode === '1V1'
                      ? 'Kamu Menang!'
                      : `${myTeamLabel} Menang!`
                    : room.mode === '1V1'
                      ? `${oppLead?.username || 'Lawan'} Menang!`
                      : `${oppTeamLabel} Menang!`}
              </h3>
            </div>

            <div className="grid grid-cols-4 gap-2 py-4 border-y border-white/8 text-center">
              <div>
                <div className="text-[11px] text-slate-400">Wilayah</div>
                <div className="font-mono-num font-bold text-base sm:text-lg text-white mt-0.5">
                  {myTug}%
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Akurasi</div>
                <div className="font-mono-num font-bold text-base sm:text-lg text-emerald-400 mt-0.5">
                  {correctCount}/{correctCount + wrongCount}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Combo</div>
                <div className="font-mono-num font-bold text-base sm:text-lg text-orange-400 mt-0.5">
                  {maxCombo}x
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Tercepat</div>
                <div className="font-mono-num font-bold text-base sm:text-lg text-cyan-300 mt-0.5">
                  {fastestMs ? `${fastestMs}ms` : '-'}
                </div>
              </div>
            </div>

            {/* Party Team Scoreboard */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between font-semibold text-orange-300 pb-1 border-b border-white/8">
                  <span>{myTeamLabel}</span>
                  <span className="font-mono-num">{myTeamScore} pts</span>
                </div>
                {myTeamMembers.map((m) => {
                  const mDiv = getDivisionByTier(m.tier);
                  const isGm = adminUids.includes(m.uid);
                  return (
                    <div key={m.uid} className="flex items-center justify-between gap-2 text-slate-200">
                      <span className="truncate flex items-center gap-1.5 min-w-0">
                        {!m.online && <WifiOff className="w-3 h-3 text-slate-500 shrink-0" />}
                        {isGm && (
                          <span className="font-display font-extrabold text-[10px] text-amber-300 shrink-0">
                            GM
                          </span>
                        )}
                        <span className="truncate">{m.username}</span>
                        <span className={`text-[11px] shrink-0 ${mDiv.textClass}`}>
                          {mDiv.tier} · {mDiv.jpTitle}
                        </span>
                      </span>
                      <span className="font-mono-num font-bold shrink-0">{m.score} pts</span>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between font-semibold text-cyan-300 pb-1 border-b border-white/8">
                  <span>{oppTeamLabel}</span>
                  <span className="font-mono-num">{oppTeamScore} pts</span>
                </div>
                {oppTeamMembers.map((m) => {
                  const mDiv = getDivisionByTier(m.tier);
                  const isGm = adminUids.includes(m.uid);
                  return (
                    <div key={m.uid} className="flex items-center justify-between gap-2 text-slate-200">
                      <span className="truncate flex items-center gap-1.5 min-w-0">
                        {!m.online && <WifiOff className="w-3 h-3 text-slate-500 shrink-0" />}
                        {isGm && (
                          <span className="font-display font-extrabold text-[10px] text-amber-300 shrink-0">
                            GM
                          </span>
                        )}
                        <span className="truncate">{m.username}</span>
                        <span className={`text-[11px] shrink-0 ${mDiv.textClass}`}>
                          {mDiv.tier} · {mDiv.jpTitle}
                        </span>
                      </span>
                      <span className="font-mono-num font-bold shrink-0">{m.score} pts</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {room.stakes === 'RANKED' && !finalOutcome.draw && (
              <div className="flex items-center justify-between text-sm pt-2 border-t border-white/8">
                <span className="text-slate-300">Perubahan RP Online</span>
                <div className="text-right font-mono-num">
                  <span
                    className={`font-bold text-lg ${
                      finalOutcome.rpDelta >= 0 ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {finalOutcome.rpDelta >= 0 ? '+' : ''}
                    {finalOutcome.rpDelta} RP
                  </span>
                  <div className="text-xs text-slate-400">
                    Total: {finalOutcome.newRp} RP
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={onExitToLobby}
              className="min-h-[48px] w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-orange-500 hover:bg-orange-400 text-slate-950 font-display font-bold text-sm cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Kembali ke Lobi</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
