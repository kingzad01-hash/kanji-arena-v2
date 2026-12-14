import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, BookOpen, CheckCircle2, Music, RotateCcw, XCircle } from 'lucide-react';
import { KanjiEntry, QuizQuestion } from '../types/game';
import { filterEntriesByStepRange, generateWordReadingQuestion } from '../engine/quizEngine';
import { RenMascot, RenMood } from './RenMascot';
import { audioEngine } from '../utils/audioEngine';

interface PracticeViewProps {
  initialStep: number;
  dataset: KanjiEntry[];
  onRecordPracticeStats: (correct: boolean, reactionMs: number, step: number) => void;
  onExit: () => void;
}

export const PracticeView: React.FC<PracticeViewProps> = ({
  initialStep,
  dataset,
  onRecordPracticeStats,
  onExit,
}) => {
  const [selectedStep, setSelectedStep] = useState<number>(initialStep);
  const [correctCount, setCorrectCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [bgmMuted, setBgmMuted] = useState<boolean>(() => audioEngine.isBgmMuted());

  useEffect(() => {
    return audioEngine.subscribe(() => {
      setBgmMuted(audioEngine.isBgmMuted());
    });
  }, []);
  const [lastFeedback, setLastFeedback] = useState<{
    correct: boolean;
    reactionMs: number;
    entry: KanjiEntry;
  } | null>(null);

  const [renState, setRenState] = useState<{ message: string; mood: RenMood }>({
    message: `Mode Latihan Step ${initialStep}! Tidak ada pengurangan RP di sini—kuasai setiap bacaannya!`,
    mood: 'neutral',
  });

  const stepPool = useMemo(
    () => filterEntriesByStepRange(dataset, selectedStep, selectedStep),
    [dataset, selectedStep]
  );

  const exactStepCount = useMemo(
    () => dataset.filter((d) => d.step === selectedStep).length,
    [dataset, selectedStep]
  );

  const usedIdsRef = useRef<Set<number>>(new Set());
  const questionShownAtRef = useRef<number>(performance.now());
  const [question, setQuestion] = useState<QuizQuestion>(() =>
    generateWordReadingQuestion(stepPool, dataset, usedIdsRef.current)
  );

  const loadQuestionForPool = useCallback(
    (pool: KanjiEntry[]) => {
      const nextQ = generateWordReadingQuestion(pool, dataset, usedIdsRef.current);
      setQuestion(nextQ);
      setSelectedIdx(null);
      questionShownAtRef.current = performance.now();
    },
    [dataset]
  );

  const handleStepChange = (step: number) => {
    setSelectedStep(step);
    usedIdsRef.current.clear();
    const newPool = filterEntriesByStepRange(dataset, step, step);
    setLastFeedback(null);
    setStreak(0);
    setRenState({
      message: `Beralih ke Step ${step}. Ayo berlatih dengan santai namun cepat!`,
      mood: 'neutral',
    });
    loadQuestionForPool(newPool);
  };

  const handleAnswer = useCallback(
    (idx: number) => {
      if (selectedIdx !== null) return;
      const reactionMs = Math.max(100, Math.round(performance.now() - questionShownAtRef.current));
      setSelectedIdx(idx);

      const isCorrect = idx === question.correctIndex;
      setTotalCount((t) => t + 1);
      onRecordPracticeStats(isCorrect, reactionMs, selectedStep);

      if (isCorrect) {
        const nextStreak = streak + 1;
        setCorrectCount((c) => c + 1);
        setStreak(nextStreak);
        audioEngine.playCorrect(nextStreak);
        setRenState({
          message:
            nextStreak >= 3
              ? `Luar biasa! Streak latihan ${nextStreak}x di Step ${selectedStep}!`
              : `Tepat sekali! Waktu reaksimu ${reactionMs} ms.`,
          mood: 'hype',
        });
      } else {
        setStreak(0);
        audioEngine.playWrong();
        setRenState({
          message: `Jangan menyerah, kamu bisa! Bacaan yang benar adalah "${question.entry.wordReading}".`,
          mood: 'encourage',
        });
      }

      setLastFeedback({
        correct: isCorrect,
        reactionMs,
        entry: question.entry,
      });

      window.setTimeout(() => {
        usedIdsRef.current.add(question.entry.id);
        if (usedIdsRef.current.size >= stepPool.length) {
          usedIdsRef.current.clear();
        }
        loadQuestionForPool(stepPool);
      }, 950);
    },
    [
      loadQuestionForPool,
      onRecordPracticeStats,
      question.correctIndex,
      question.entry,
      selectedIdx,
      selectedStep,
      stepPool,
      streak,
    ]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '1') handleAnswer(0);
      if (e.key === '2') handleAnswer(1);
      if (e.key === '3') handleAnswer(2);
      if (e.key === '4') handleAnswer(3);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleAnswer]);

  const accuracy = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;

  return (
    <div className="max-w-4xl mx-auto w-full px-4 sm:px-6 py-5 sm:py-7 space-y-4 sm:space-y-5">
      {/* Compact Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#11182A] border border-white/8 p-3.5 sm:p-5">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onExit}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
            title="Kembali ke Lobi"
            aria-label="Kembali ke Lobi"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-cyan-300 font-medium">
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Latihan · Tanpa Pengaruh RP</span>
            </div>
            <h1 className="font-display font-bold text-lg sm:text-xl text-white truncate">
              Step {selectedStep} ({exactStepCount} kosakata)
            </h1>
          </div>
        </div>

        <select
          aria-label="Pilih Step Latihan"
          value={selectedStep}
          onChange={(e) => handleStepChange(Number(e.target.value))}
          className="min-h-[44px] rounded-xl bg-[#080C16] border border-white/12 px-3.5 py-2 text-sm font-semibold text-white focus:border-cyan-400 focus:outline-none"
        >
          {Array.from({ length: 14 }, (_, i) => i + 2).map((step) => (
            <option key={step} value={step}>
              Step {step}
            </option>
          ))}
        </select>
      </div>

      {/* Ren Commentary */}
      <RenMascot size="sm" mood={renState.mood} message={renState.message} />

      {/* Practice Quiz Card */}
      <div className="rounded-2xl bg-[#11182A] border border-white/8 p-4 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span>
            Streak <strong className="font-mono-num text-orange-300">{streak}x</strong> · Akurasi{' '}
            <strong className="font-mono-num text-emerald-400">{accuracy}%</strong> ({correctCount}/
            {totalCount})
          </span>
          <span>
            Kanji <strong className="font-jp text-slate-200">{question.entry.kanji}</strong> (
            {question.entry.kanjiReading})
          </span>
        </div>

        <div className="py-4 sm:py-6 text-center">
          <div className="font-jp font-black text-5xl sm:text-6xl text-white tracking-wide">
            {question.entry.word}
          </div>
        </div>

        {/* Feedback Banner */}
        <div className="min-h-[28px] flex items-center justify-center text-center">
          {lastFeedback ? (
            <div
              className={`inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium ${
                lastFeedback.correct ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {lastFeedback.correct ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <XCircle className="w-4 h-4 shrink-0" />
              )}
              <span>
                {lastFeedback.entry.word} = {lastFeedback.entry.wordReading} ({lastFeedback.reactionMs} ms)
              </span>
            </div>
          ) : (
            <span className="text-[11px] sm:text-xs text-slate-400">
              Pilih bacaan yang tepat untuk kata di atas
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3.5">
          {question.options.map((opt, idx) => {
            const isChosen = selectedIdx === idx;
            const isAnswer = idx === question.correctIndex;
            let style =
              'bg-[#080C16]/85 border-white/12 hover:border-cyan-400 active:scale-[0.98] text-white';

            if (selectedIdx !== null) {
              if (isAnswer) style = 'bg-emerald-500/20 border-emerald-400 text-emerald-200';
              else if (isChosen) style = 'bg-red-500/20 border-red-400 text-red-200';
              else style = 'bg-[#080C16]/40 border-white/5 text-slate-500';
            }

            return (
              <button
                key={`${question.entry.id}-${idx}`}
                type="button"
                disabled={selectedIdx !== null}
                onClick={() => handleAnswer(idx)}
                className={`min-h-[56px] sm:min-h-[64px] rounded-xl border px-4 sm:px-5 py-3 flex items-center justify-between gap-3 text-left transition-all duration-150 cursor-pointer disabled:cursor-not-allowed ${style}`}
              >
                <span className="font-jp font-bold text-xl sm:text-2xl truncate">{opt}</span>
                <span className="hidden sm:inline-flex font-mono-num text-xs font-bold px-2 py-1 rounded bg-white/8 text-slate-300 shrink-0">
                  {idx + 1}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-white/8">
          <button
            type="button"
            onClick={() => {
              setCorrectCount(0);
              setTotalCount(0);
              setStreak(0);
              setLastFeedback(null);
            }}
            className="min-h-[40px] inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Sesi</span>
          </button>

          <button
            type="button"
            onClick={() => audioEngine.setBgmMuted(!audioEngine.isBgmMuted())}
            className={`min-h-[40px] inline-flex items-center gap-1.5 text-xs cursor-pointer ${
              bgmMuted ? 'text-slate-400 hover:text-slate-200' : 'text-cyan-300 hover:text-cyan-200'
            }`}
          >
            <Music className="w-3.5 h-3.5" />
            <span>{bgmMuted ? 'OST Mati' : 'Zen Focus OST'}</span>
          </button>

          <button
            type="button"
            onClick={onExit}
            className="min-h-[40px] text-xs font-medium text-cyan-300 hover:text-cyan-200 cursor-pointer"
          >
            Selesai Latihan
          </button>
        </div>
      </div>
    </div>
  );
};
