import React, { useState } from 'react';
import { Flame, MessageSquare } from 'lucide-react';
import { audioEngine } from '../utils/audioEngine';

export const REN_IMAGE_PATH = '/assets/aistudio/Gemini_Generated_Image_u8u799u8u799u8u7_644a9e9a.jpeg';

export type RenMood = 'neutral' | 'hype' | 'encourage' | 'promo' | 'victory';

interface RenMascotProps {
  message: string;
  mood?: RenMood;
  size?: 'sm' | 'md' | 'lg';
  animatedBattle?: boolean;
  onPoke?: () => void;
}

export const RenMascot: React.FC<RenMascotProps> = ({
  message,
  mood = 'neutral',
  size = 'md',
  animatedBattle = false,
  onPoke,
}) => {
  const [imgError, setImgError] = useState(false);

  const sizeClasses = {
    sm: 'w-14 h-14 sm:w-16 sm:h-16',
    md: 'w-28 h-28 sm:w-36 sm:h-36',
    lg: 'w-56 h-68 sm:w-72 sm:h-[370px]',
  }[size];

  const moodAccent = {
    neutral: 'border-orange-500/40',
    hype: 'border-amber-400/75',
    encourage: 'border-cyan-400/65',
    promo: 'border-red-500/80',
    victory: 'border-emerald-400/75',
  }[mood];

  const moodLabel = {
    promo: 'Promotion Series',
    hype: 'On Fire',
    encourage: 'Dukungan Arena',
    victory: 'Kemenangan',
    neutral: 'Komentator',
  }[mood];

  const handleClick = () => {
    if (onPoke) {
      audioEngine.playRenTalk();
      onPoke();
    }
  };

  if (size === 'lg') {
    return (
      <div className="relative flex flex-col items-center w-full">
        <div
          className={`relative rounded-2xl overflow-hidden border bg-[#11182A] ${moodAccent} ${
            animatedBattle ? 'animate-ren-battle' : 'animate-ren-float'
          } ${sizeClasses}`}
        >
          {!imgError ? (
            <img
              src={REN_IMAGE_PATH}
              alt="Ren (レン) - Maskot Resmi Kanji Arena"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover object-top"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#11182A] via-orange-950/35 to-[#11182A] p-6 text-center">
              <Flame className="w-10 h-10 text-orange-400 mb-2" />
              <span className="font-display font-bold text-lg text-white">Ren (レン)</span>
              <span className="text-xs text-slate-400 mt-1">Maskot Kanji Arena</span>
            </div>
          )}
          <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#080C16] via-[#080C16]/70 to-transparent pointer-events-none" />
          <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-xs text-slate-200">
            <span className="font-display font-bold tracking-wide">Ren (レン)</span>
            <span className="text-orange-300 font-medium">Komentator Arena</span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleClick}
          className="mt-3.5 w-full max-w-sm text-left rounded-2xl bg-[#11182A]/95 border border-white/10 px-4 py-3 transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
        >
          <div className="flex items-start gap-2.5">
            <MessageSquare className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
            <p className="text-xs sm:text-sm text-slate-100 leading-relaxed">{message}</p>
          </div>
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 sm:gap-4 rounded-2xl bg-[#11182A]/90 border border-white/8 p-2.5 sm:p-3">
      <button
        type="button"
        onClick={handleClick}
        title="Ketuk untuk sapaan Ren"
        className={`relative rounded-xl overflow-hidden border shrink-0 bg-[#0B101D] transition-transform duration-150 active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 ${moodAccent} ${
          animatedBattle ? 'animate-ren-battle' : 'animate-ren-float'
        } ${sizeClasses}`}
      >
        {!imgError ? (
          <img
            src={REN_IMAGE_PATH}
            alt="Ren (レン) - Maskot Resmi Kanji Arena"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover object-top"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-[#11182A] p-1.5 text-center">
            <Flame className="w-5 h-5 text-orange-400" />
          </div>
        )}
      </button>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-medium mb-0.5">
          <span className="text-orange-300 font-semibold">Ren (レン)</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="text-slate-400 truncate">{moodLabel}</span>
        </div>
        <p className="text-xs sm:text-sm text-slate-100 leading-snug line-clamp-2 sm:line-clamp-none">
          {message}
        </p>
      </div>
    </div>
  );
};
