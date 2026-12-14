import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Flame, LogOut, Music, RotateCcw, ShieldAlert, Trophy, Zap } from 'lucide-react';
import {
  AiRival,
  BattleMode,
  KanjiEntry,
  PlayerProfile,
  QuizQuestion,
  RankTier,
} from '../types/game';
import { PlayerAvatar } from '../data/avatars';
import {
  getDivisionByTier,
  getTierStepLabel,
  resolveRankedRpOutcome,
} from '../engine/rankSystem';
import { filterEntriesByStepRange, generateWordReadingQuestion } from '../engine/quizEngine';
import { RenMascot, RenMood } from './RenMascot';
import { TitleBadge } from './TitleBadge';
import { audioEngine } from '../utils/audioEngine';

interface BattleArenaViewProps {
  profile: PlayerProfile;
  rival: AiRival;
  mode: BattleMode;
  targetTier: RankTier;
  dataset: KanjiEntry[];
  isPlayerGm?: boolean;
  onFinishRanked: (result: {
    won: boolean;
    newRp: number;
    rpDelta: number;
    newTier: RankTier;
    triggeredPromotionTo: RankTier | null;
    correctCount: number;
    wrongCount: number;
    totalReactionMs: number;
    fastestMs: number | null;
    maxCombo: number;
    minStepPlayed: number;
    maxStepPlayed: number;
    playerPercent: number;
    mode: 'AI_RANKED' | 'PROMOTION';
    opponentName: string;
    opponentAvatarId: string;
    opponentTier: RankTier;
  }) => void;
  onStartPromotionImmediately: (nextTier: RankTier) => void;
  onExitToLobby: () => void;
}

const MATCH_DURATION_SEC = 60;
const STUN_DURATION_MS = 1500;
const SPEED_BONUS_THRESHOLD_MS = 1500;

export const BattleArenaView: React.FC<BattleArenaViewProps> = ({
  profile,
  rival,
  mode,
  targetTier,
  dataset,
  isPlayerGm = false,
  onFinishRanked,
  onStartPromotionImmediately,
  onExitToLobby,
}) => {
  const activeTier = mode === 'PROMOTION' ? targetTier : profile.tier;
  const division = useMemo(() => getDivisionByTier(activeTier), [activeTier]);
  const playerDiv = useMemo(() => getDivisionByTier(profile.tier), [profile.tier]);
  const rivalDiv = useMemo(() => getDivisionByTier(rival.tier), [rival.tier]);
  const questionPool = useMemo(
    () => filterEntriesByStepRange(dataset, division.minStep, division.maxStep),
    [dataset, division.minStep, division.maxStep]
  );

  // Promotion BO3 tracking
  const [roundNumber, setRoundNumber] = useState(1);
  const [promoWins, setPromoWins] = useState(0);
  const [promoLosses, setPromoLosses] = useState(0);

  // Match loop states
  const [tugPercent, setTugPercent] = useState(50);
  const [timeLeftMs, setTimeLeftMs] = useState(MATCH_DURATION_SEC * 1000);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [totalReactionMs, setTotalReactionMs] = useState(0);
  const [fastestMs, setFastestMs] = useState<number | null>(null);
  const [stunUntil, setStunUntil] = useState<number>(0);
  const [nowTs, setNowTs] = useState<number>(() => Date.now());
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'correct' | 'speed' | 'wrong' | 'ai';
    text: string;
  } | null>(null);

  const [renState, setRenState] = useState<{ message: string; mood: RenMood }>({
    message:
      mode === 'PROMOTION'
        ? 'PROMOTION MATCH! Saatnya bersinar!'
        : 'Ayo lebih cepat! Pilih cara baca kata yang tepat!',
    mood: mode === 'PROMOTION' ? 'promo' : 'hype',
  });

  // Question state
  const usedIdsRef = useRef<Set<number>>(new Set());
  const [question, setQuestion] = useState<QuizQuestion>(() =>
    generateWordReadingQuestion(questionPool, dataset, usedIdsRef.current)
  );
  const questionShownAtRef = useRef<number>(performance.now());
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [bgmMuted, setBgmMuted] = useState<boolean>(() => audioEngine.isBgmMuted());

  useEffect(() => {
    return audioEngine.subscribe(() => {
      setBgmMuted(audioEngine.isBgmMuted());
    });
  }, []);

  // Round / Series outcome state
  const [roundOutcome, setRoundOutcome] = useState<{
    won: boolean;
    finalTug: number;
    rpResult?: {
      newRp: number;
      rpDelta: number;
      newTier: RankTier;
      triggeredPromotionTo: RankTier | null;
    };
    seriesCompleted?: boolean;
    seriesWon?: boolean;
  } | null>(null);

  // Refs to avoid stale closures inside timers
  const tugRef = useRef(50);
  const outcomeSettledRef = useRef(false);
  const lastWarningSecRef = useRef<number>(11);
  const statsRef = useRef({
    correctCount: 0,
    wrongCount: 0,
    totalReactionMs: 0,
    fastestMs: null as number | null,
    maxCombo: 0,
    promoWins: 0,
    promoLosses: 0,
  });

  useEffect(() => {
    tugRef.current = tugPercent;
  }, [tugPercent]);

  useEffect(() => {
    statsRef.current = {
      correctCount,
      wrongCount,
      totalReactionMs,
      fastestMs,
      maxCombo,
      promoWins,
      promoLosses,
    };
  }, [correctCount, wrongCount, totalReactionMs, fastestMs, maxCombo, promoWins, promoLosses]);

  const settleRound = useCallback(
    (won: boolean, finalTug: number) => {
      if (outcomeSettledRef.current) return;
      outcomeSettledRef.current = true;

      const s = statsRef.current;

      if (mode === 'RANKED') {
        const rpOutcome = resolveRankedRpOutcome(
          profile.rp,
          profile.tier,
          won,
          s.maxCombo,
          finalTug
        );

        if (won) {
          audioEngine.playVictory();
          audioEngine.setOstTheme('VICTORY');
          setRenState({
            message: rpOutcome.triggeredPromotionTo
              ? `Luar biasa! Kamu mencapai ambang ${rpOutcome.triggeredPromotionTo}! PROMOTION MATCH menanti!`
              : 'Luar biasa! Kemenangan yang sangat cepat dan akurat!',
            mood: 'victory',
          });
        } else {
          audioEngine.playDefeat();
          audioEngine.setOstTheme('NONE');
          setRenState({
            message: 'Jangan menyerah, kamu bisa! Latih lagi refleks bacaanmu di ronde berikutnya!',
            mood: 'encourage',
          });
        }

        onFinishRanked({
          won,
          newRp: rpOutcome.newRp,
          rpDelta: rpOutcome.rpDelta,
          newTier: profile.tier,
          triggeredPromotionTo: rpOutcome.triggeredPromotionTo,
          correctCount: s.correctCount,
          wrongCount: s.wrongCount,
          totalReactionMs: s.totalReactionMs,
          fastestMs: s.fastestMs,
          maxCombo: s.maxCombo,
          minStepPlayed: division.minStep,
          maxStepPlayed: division.maxStep,
          playerPercent: finalTug,
          mode: 'AI_RANKED',
          opponentName: rival.username,
          opponentAvatarId: rival.avatarId,
          opponentTier: rival.tier,
        });

        setRoundOutcome({
          won,
          finalTug,
          rpResult: {
            newRp: rpOutcome.newRp,
            rpDelta: rpOutcome.rpDelta,
            newTier: profile.tier,
            triggeredPromotionTo: rpOutcome.triggeredPromotionTo,
          },
        });
        return;
      }

      // PROMOTION BO3
      const nextWins = s.promoWins + (won ? 1 : 0);
      const nextLosses = s.promoLosses + (won ? 0 : 1);
      setPromoWins(nextWins);
      setPromoLosses(nextLosses);

      const seriesCompleted = nextWins >= 2 || nextLosses >= 2;
      const seriesWon = nextWins >= 2;

      if (seriesCompleted) {
        const divCurrent = getDivisionByTier(profile.tier);
        const threshold = divCurrent.nextThreshold ?? profile.rp;

        if (seriesWon) {
          audioEngine.playPromotionWin();
          audioEngine.setOstTheme('VICTORY');
          setRenState({
            message: `Luar biasa! Selamat naik ke Divisi ${targetTier}!`,
            mood: 'victory',
          });
          const promotedRp = Math.max(threshold, profile.rp) + 25;
          onFinishRanked({
            won: true,
            newRp: promotedRp,
            rpDelta: promotedRp - profile.rp,
            newTier: targetTier,
            triggeredPromotionTo: null,
            correctCount: s.correctCount,
            wrongCount: s.wrongCount,
            totalReactionMs: s.totalReactionMs,
            fastestMs: s.fastestMs,
            maxCombo: s.maxCombo,
            minStepPlayed: division.minStep,
            maxStepPlayed: division.maxStep,
            playerPercent: finalTug,
            mode: 'PROMOTION',
            opponentName: rival.username,
            opponentAvatarId: rival.avatarId,
            opponentTier: rival.tier,
          });
        } else {
          audioEngine.playDefeat();
          audioEngine.setOstTheme('NONE');
          setRenState({
            message: 'Jangan menyerah, kamu bisa! Kumpulkan RP lagi untuk kembali menantang seri promosi!',
            mood: 'encourage',
          });
          const fallbackRp = Math.max(divCurrent.minRp, threshold - 25);
          onFinishRanked({
            won: false,
            newRp: fallbackRp,
            rpDelta: fallbackRp - profile.rp,
            newTier: profile.tier,
            triggeredPromotionTo: null,
            correctCount: s.correctCount,
            wrongCount: s.wrongCount,
            totalReactionMs: s.totalReactionMs,
            fastestMs: s.fastestMs,
            maxCombo: s.maxCombo,
            minStepPlayed: division.minStep,
            maxStepPlayed: division.maxStep,
            playerPercent: finalTug,
            mode: 'PROMOTION',
            opponentName: rival.username,
            opponentAvatarId: rival.avatarId,
            opponentTier: rival.tier,
          });
        }
      } else {
        if (won) {
          audioEngine.playVictory();
          setRenState({
            message: 'Luar biasa! Satu langkah lagi menuju promosi resmi!',
            mood: 'hype',
          });
        } else {
          audioEngine.playDefeat();
          setRenState({
            message: 'Jangan menyerah, kamu bisa! Rebut ronde berikutnya!',
            mood: 'encourage',
          });
        }
      }

      setRoundOutcome({
        won,
        finalTug,
        seriesCompleted,
        seriesWon,
      });
    },
    [
      division.maxStep,
      division.minStep,
      mode,
      onFinishRanked,
      profile.rp,
      profile.tier,
      rival.avatarId,
      rival.tier,
      rival.username,
      targetTier,
    ]
  );

  // Primary 100ms Match Clock
  useEffect(() => {
    if (roundOutcome) return;

    const startTs = performance.now();
    const timer = window.setInterval(() => {
      const elapsed = performance.now() - startTs;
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
        settleRound(tugRef.current >= 50, tugRef.current);
      }
    }, 100);

    return () => window.clearInterval(timer);
  }, [roundOutcome, roundNumber, settleRound]);

  // AI Rival Auto-Push Loop
  useEffect(() => {
    if (roundOutcome) return;

    let cancelled = false;
    let timeoutId: number;

    const scheduleAiPush = () => {
      const jitter = (Math.random() - 0.5) * 320;
      const delay = Math.max(700, division.aiSpeedMs + jitter);
      timeoutId = window.setTimeout(() => {
        if (cancelled || outcomeSettledRef.current) return;

        // AI accuracy scales subtly by tier (78% Bronze -> 95% GM)
        const aiHitChance = division.tier === 'Bronze' ? 0.8 : division.tier === 'Silver' ? 0.85 : 0.92;
        if (Math.random() <= aiHitChance) {
          setTugPercent((prev) => {
            const next = Math.max(0, prev - 9);
            if (next <= 0) {
              window.setTimeout(() => settleRound(false, 0), 50);
            } else if (next <= 30) {
              setRenState({
                message: 'Jangan menyerah, kamu bisa! Ayo lebih cepat!',
                mood: 'encourage',
              });
            }
            return next;
          });
          setFeedbackBanner({ type: 'ai', text: `${rival.username} mendorong balik!` });
        }

        scheduleAiPush();
      }, delay);
    };

    scheduleAiPush();
    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [division.aiSpeedMs, division.tier, rival.username, roundOutcome, roundNumber, settleRound]);

  const loadNextQuestion = useCallback(() => {
    usedIdsRef.current.add(question.entry.id);
    if (usedIdsRef.current.size >= questionPool.length) {
      usedIdsRef.current.clear();
    }
    const nextQ = generateWordReadingQuestion(questionPool, dataset, usedIdsRef.current);
    setQuestion(nextQ);
    setSelectedIdx(null);
    questionShownAtRef.current = performance.now();
  }, [dataset, question.entry.id, questionPool]);

  const isStunned = nowTs < stunUntil;

  const handleAnswer = useCallback(
    (optionIdx: number) => {
      if (roundOutcome || selectedIdx !== null || Date.now() < stunUntil) return;

      const reactionMs = Math.max(120, Math.round(performance.now() - questionShownAtRef.current));
      setSelectedIdx(optionIdx);

      const isCorrect = optionIdx === question.correctIndex;

      if (isCorrect) {
        const isSpeedBonus = reactionMs < SPEED_BONUS_THRESHOLD_MS;
        const pushAmount = isSpeedBonus ? 15 : 10; // 10% base + 5% speed bonus
        const nextCombo = combo + 1;

        setCombo(nextCombo);
        setMaxCombo((prev) => Math.max(prev, nextCombo));
        setCorrectCount((prev) => prev + 1);
        setTotalReactionMs((prev) => prev + reactionMs);
        setFastestMs((prev) => (prev === null ? reactionMs : Math.min(prev, reactionMs)));

        audioEngine.playCorrect(nextCombo);
        if (isSpeedBonus) {
          audioEngine.playSpeedBonus();
        }

        setFeedbackBanner({
          type: isSpeedBonus ? 'speed' : 'correct',
          text: isSpeedBonus
            ? `SPEED BONUS +${pushAmount}% · ${reactionMs} ms`
            : `BENAR +${pushAmount}% · ${reactionMs} ms`,
        });

        if (nextCombo >= 4) {
          setRenState({
            message: `Luar biasa! Combo ${nextCombo}x! Terus tekan lawanmu!`,
            mood: 'hype',
          });
        } else if (isSpeedBonus) {
          setRenState({
            message: 'Luar biasa! Refleks di bawah 1,5 detik memberi dorongan ekstra!',
            mood: 'hype',
          });
        }

        setTugPercent((prev) => {
          const next = Math.min(100, prev + pushAmount);
          if (next >= 100) {
            window.setTimeout(() => settleRound(true, 100), 120);
          }
          return next;
        });

        window.setTimeout(() => {
          if (!outcomeSettledRef.current) {
            loadNextQuestion();
          }
        }, 180);
      } else {
        setCombo(0);
        setWrongCount((prev) => prev + 1);
        const until = Date.now() + STUN_DURATION_MS;
        setStunUntil(until);
        setNowTs(Date.now());
        audioEngine.playWrong();

        setFeedbackBanner({
          type: 'wrong',
          text: `SALAH · Terbeku 1.5s · Jawaban: ${question.options[question.correctIndex]}`,
        });
        setRenState({
          message: 'Jangan menyerah, kamu bisa! Tunggu sebentar lalu fokus lagi!',
          mood: 'encourage',
        });

        window.setTimeout(() => {
          if (!outcomeSettledRef.current) {
            loadNextQuestion();
          }
        }, 650);
      }
    },
    [
      combo,
      loadNextQuestion,
      question.correctIndex,
      question.options,
      roundOutcome,
      selectedIdx,
      settleRound,
      stunUntil,
    ]
  );

  // Keyboard shortcuts 1-4
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (roundOutcome) return;
      if (e.key === '1') handleAnswer(0);
      if (e.key === '2') handleAnswer(1);
      if (e.key === '3') handleAnswer(2);
      if (e.key === '4') handleAnswer(3);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleAnswer, roundOutcome]);

  const handleNextPromoRound = () => {
    outcomeSettledRef.current = false;
    lastWarningSecRef.current = 11;
    tugRef.current = 50;
    setTugPercent(50);
    setTimeLeftMs(MATCH_DURATION_SEC * 1000);
    setCombo(0);
    setStunUntil(0);
    setFeedbackBanner(null);
    setRoundOutcome(null);
    setRoundNumber((r) => r + 1);
    setRenState({
      message: 'PROMOTION MATCH! Saatnya bersinar di ronde ini!',
      mood: 'promo',
    });
    loadNextQuestion();
    audioEngine.setOstTheme('PROMOTION');
    audioEngine.playMatchStart();
  };

  const secondsDisplay = Math.ceil(timeLeftMs / 1000);
  const stunSecondsLeft = Math.max(0, (stunUntil - nowTs) / 1000).toFixed(1);

  return (
    <div className="max-w-4xl mx-auto w-full px-3.5 sm:px-6 py-4 sm:py-6 space-y-3.5 sm:space-y-5 flex-1 flex flex-col justify-center">
      {/* Compact Arena HUD */}
      <div className="rounded-2xl bg-[#11182A] border border-white/8 p-3.5 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          {/* Player Side */}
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
                  {profile.username}
                </span>
                <TitleBadge
                  label={profile.equippedTitleLabel}
                  rarity={profile.equippedTitleRarity}
                  size="xs"
                  className="hidden sm:inline-flex"
                />
                {isPlayerGm && (
                  <span className="font-display font-extrabold text-[10px] sm:text-xs text-amber-300 tracking-wider shrink-0">
                    GM
                  </span>
                )}
              </div>
              {profile.equippedTitleLabel && (
                <div className="sm:hidden mt-0.5">
                  <TitleBadge
                    label={profile.equippedTitleLabel}
                    rarity={profile.equippedTitleRarity}
                    size="xs"
                  />
                </div>
              )}
              <div className={`text-[10px] sm:text-xs font-semibold truncate ${playerDiv.textClass}`}>
                {playerDiv.tier} · {playerDiv.jpTitle}
              </div>
              <div className="font-mono-num text-[11px] sm:text-xs text-orange-300">
                {tugPercent}% · {combo}x
              </div>
            </div>
          </div>

          {/* Center Clock & Mode */}
          <div className="flex flex-col items-center shrink-0 px-2">
            <div className="text-[10px] sm:text-xs font-medium text-slate-400 whitespace-nowrap">
              {mode === 'PROMOTION'
                ? `BO3 R${roundNumber} (${promoWins}-${promoLosses})`
                : `${division.tier}`}
            </div>
            <div
              className={`font-mono-num font-extrabold text-2xl sm:text-3xl leading-none mt-0.5 ${
                secondsDisplay <= 10 ? 'text-red-400' : 'text-white'
              }`}
            >
              {secondsDisplay}s
            </div>
          </div>

          {/* AI Rival Side */}
          <div className="flex items-center justify-end gap-2.5 min-w-0 flex-1">
            <div className="text-right min-w-0">
              <div className="font-display font-bold text-xs sm:text-base text-white truncate">
                {rival.username}
              </div>
              <div className={`text-[10px] sm:text-xs font-semibold truncate ${rivalDiv.textClass}`}>
                <span className="text-cyan-300">AI</span> · {rivalDiv.tier} · {rivalDiv.jpTitle}
              </div>
              <div className="font-mono-num text-[11px] sm:text-xs text-cyan-300">
                {100 - tugPercent}% · {(division.aiSpeedMs / 1000).toFixed(1)}s
              </div>
            </div>
            <PlayerAvatar
              avatarId={rival.avatarId}
              tier={rival.tier}
              sizeClass="w-10 h-10 sm:w-12 sm:h-12"
              username={rival.username}
            />
          </div>
        </div>

        {/* Tug-of-War Bar */}
        <div className="space-y-1">
          <div className="relative h-4 sm:h-5 rounded-full bg-cyan-950/90 border border-white/10 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-orange-600 to-amber-400 transition-all duration-200"
              style={{ width: `${tugPercent}%` }}
            />
            <div className="absolute inset-y-0 left-1/2 w-0.5 bg-white/75 -translate-x-1/2" />
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Wilayahmu ({tugPercent}%)</span>
            <span>Rival ({100 - tugPercent}%)</span>
          </div>
        </div>
      </div>

      {/* Ren Commentary Bar */}
      <RenMascot
        size="sm"
        mood={renState.mood}
        message={renState.message}
        animatedBattle={!roundOutcome}
      />

      {/* Active Quiz Card */}
      <div className="relative rounded-2xl bg-[#11182A] border border-white/8 p-4 sm:p-7">
        {/* Freeze / Stun Overlay */}
        {isStunned && !roundOutcome && (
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
            Step {question.entry.step} · Kanji{' '}
            <strong className="font-jp text-slate-200">{question.entry.kanji}</strong>
          </span>
          <span className="hidden sm:inline">Tombol 1–4</span>
        </div>

        {/* Target Word */}
        <div className="py-4 sm:py-6 text-center">
          <div className="font-jp font-black text-5xl sm:text-6xl text-white tracking-wide">
            {question.entry.word}
          </div>
        </div>

        {/* Live Feedback Strip */}
        <div className="h-7 flex items-center justify-center mb-3 sm:mb-4">
          {feedbackBanner ? (
            <div
              className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                feedbackBanner.type === 'speed'
                  ? 'text-cyan-300'
                  : feedbackBanner.type === 'correct'
                    ? 'text-emerald-400'
                    : feedbackBanner.type === 'wrong'
                      ? 'text-red-400'
                      : 'text-amber-300'
              }`}
            >
              {feedbackBanner.type === 'speed' && <Zap className="w-3.5 h-3.5" />}
              <span>{feedbackBanner.text}</span>
            </div>
          ) : (
            <span className="text-[11px] sm:text-xs text-slate-400">
              Jawab &lt; 1,5 detik untuk Speed Bonus
            </span>
          )}
        </div>

        {/* 2x2 Options (Thumb-friendly touch buttons) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3.5">
          {question.options.map((option, idx) => {
            const isChosen = selectedIdx === idx;
            const isAnswer = idx === question.correctIndex;
            let btnStyle =
              'bg-[#080C16]/85 border-white/12 hover:border-orange-400 active:scale-[0.98] text-white';

            if (selectedIdx !== null) {
              if (isAnswer) {
                btnStyle = 'bg-emerald-500/20 border-emerald-400 text-emerald-200';
              } else if (isChosen) {
                btnStyle = 'bg-red-500/20 border-red-400 text-red-200';
              } else {
                btnStyle = 'bg-[#080C16]/40 border-white/5 text-slate-500';
              }
            }

            return (
              <button
                key={`${question.entry.id}-${idx}`}
                type="button"
                disabled={isStunned || selectedIdx !== null || Boolean(roundOutcome)}
                onClick={() => handleAnswer(idx)}
                className={`min-h-[56px] sm:min-h-[64px] rounded-xl border px-4 sm:px-5 py-3 flex items-center justify-between gap-3 text-left transition-all duration-150 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 ${btnStyle}`}
              >
                <span className="font-jp font-bold text-xl sm:text-2xl truncate">{option}</span>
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
            onClick={onExitToLobby}
            className="min-h-[40px] inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar ke Lobi</span>
          </button>
        </div>
      </div>

      {/* End-of-Round / Match Summary Modal */}
      {roundOutcome && (
        <div className="fixed inset-0 z-50 bg-[#080C16]/90 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-lg w-full rounded-2xl bg-[#11182A] border border-white/12 p-5 sm:p-7 space-y-5">
            <div className="text-center space-y-1.5">
              {mode === 'PROMOTION' && roundOutcome.seriesCompleted && roundOutcome.seriesWon ? (
                <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-yellow-300">
                  <Trophy className="w-4 h-4 sm:w-5 sm:h-5" />
                  <span>PROMOTION SUKSES · DIVISI BARU</span>
                </div>
              ) : (
                <div className="text-xs font-semibold text-orange-300">
                  {mode === 'PROMOTION'
                    ? `Ronde ${roundNumber} Promotion Series`
                    : 'Hasil Ranked 1v1'}
                </div>
              )}

              <h3 className="font-display font-extrabold text-2xl sm:text-3xl text-white">
                {mode === 'PROMOTION' && roundOutcome.seriesCompleted
                  ? roundOutcome.seriesWon
                    ? `Naik ke ${targetTier}!`
                    : 'Seri Promosi Gagal'
                  : roundOutcome.won
                    ? 'Kemenangan Arena!'
                    : 'Kalah Tipis!'}
              </h3>
            </div>

            <div className="grid grid-cols-4 gap-2 py-4 border-y border-white/8 text-center">
              <div>
                <div className="text-[11px] text-slate-400">Wilayah</div>
                <div className="font-mono-num font-bold text-base sm:text-lg text-white mt-0.5">
                  {roundOutcome.finalTug}%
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

            {roundOutcome.rpResult && (
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-300">Perubahan Peringkat</span>
                <div className="text-right font-mono-num">
                  <span
                    className={`font-bold text-lg ${
                      roundOutcome.rpResult.rpDelta >= 0 ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {roundOutcome.rpResult.rpDelta >= 0 ? '+' : ''}
                    {roundOutcome.rpResult.rpDelta} RP
                  </span>
                  <div className="text-xs text-slate-400">
                    Total: {roundOutcome.rpResult.newRp} RP
                  </div>
                </div>
              </div>
            )}

            {roundOutcome.rpResult?.triggeredPromotionTo && (
              <div className="rounded-xl bg-red-500/15 border border-red-500/50 p-3.5 flex items-center gap-3">
                <Flame className="w-5 h-5 text-red-400 shrink-0" />
                <div className="text-xs sm:text-sm text-red-100">
                  Ambang promosi tercapai! Tantang{' '}
                  <strong>Promotion Match (BO3)</strong> untuk naik ke{' '}
                  <strong>{roundOutcome.rpResult.triggeredPromotionTo}</strong>!
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-1">
              {mode === 'PROMOTION' && !roundOutcome.seriesCompleted ? (
                <button
                  type="button"
                  onClick={handleNextPromoRound}
                  className="min-h-[48px] w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-red-500 hover:bg-red-400 text-white font-display font-bold text-sm cursor-pointer"
                >
                  <span>Lanjut Ronde {roundNumber + 1} ({promoWins}-{promoLosses})</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : roundOutcome.rpResult?.triggeredPromotionTo ? (
                <>
                  <button
                    type="button"
                    onClick={onExitToLobby}
                    className="min-h-[46px] px-4 py-2.5 rounded-xl bg-white/8 hover:bg-white/12 text-slate-200 text-sm font-medium cursor-pointer"
                  >
                    Kembali ke Lobi
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onStartPromotionImmediately(roundOutcome.rpResult!.triggeredPromotionTo!)
                    }
                    className="min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-red-500 hover:bg-red-400 text-white font-display font-bold text-sm cursor-pointer"
                  >
                    <Flame className="w-4 h-4" />
                    <span>Mulai Promotion (BO3)</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={onExitToLobby}
                  className="min-h-[48px] w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-orange-500 hover:bg-orange-400 text-slate-950 font-display font-bold text-sm cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Kembali ke Lobi</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
