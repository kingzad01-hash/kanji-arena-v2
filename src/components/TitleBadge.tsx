import React from 'react';
import { Award, Crown, Flame, Shield, Sparkles, Sword, Zap } from 'lucide-react';
import { TitleRarity } from '../types/game';

interface TitleBadgeProps {
  label?: string | null;
  rarity?: TitleRarity | '' | null;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

function getTitleVisualStyle(rarity: TitleRarity | '' | undefined | null): {
  container: string;
  accentText: string;
  icon: React.ReactNode;
} {
  switch (rarity) {
    case 'SEASON_1':
      return {
        container:
          'bg-gradient-to-r from-amber-500/20 via-yellow-500/15 to-amber-900/20 border border-amber-400/55 border-l-2 border-l-amber-300 text-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.16)]',
        accentText: 'text-amber-300',
        icon: <Crown className="w-3 h-3 text-amber-300 shrink-0" />,
      };
    case 'SEASON_2':
      return {
        container:
          'bg-gradient-to-r from-slate-300/18 via-sky-400/12 to-slate-800/40 border border-slate-300/45 border-l-2 border-l-slate-200 text-slate-100',
        accentText: 'text-sky-200',
        icon: <Award className="w-3 h-3 text-slate-200 shrink-0" />,
      };
    case 'SEASON_3':
      return {
        container:
          'bg-gradient-to-r from-orange-500/20 via-amber-700/15 to-orange-950/30 border border-orange-400/45 border-l-2 border-l-orange-300 text-orange-200',
        accentText: 'text-orange-300',
        icon: <Flame className="w-3 h-3 text-orange-300 shrink-0" />,
      };
    case 'LEGENDARY':
      return {
        container:
          'bg-gradient-to-r from-rose-500/20 via-amber-500/10 to-[#11182A] border border-rose-400/50 border-l-2 border-l-rose-400 text-rose-200',
        accentText: 'text-rose-300',
        icon: <Sparkles className="w-3 h-3 text-rose-300 shrink-0" />,
      };
    case 'EPIC':
      return {
        container:
          'bg-gradient-to-r from-purple-500/18 via-fuchsia-500/10 to-[#11182A] border border-purple-400/45 border-l-2 border-l-purple-400 text-purple-200',
        accentText: 'text-purple-300',
        icon: <Zap className="w-3 h-3 text-purple-300 shrink-0" />,
      };
    case 'RARE':
      return {
        container:
          'bg-gradient-to-r from-cyan-500/16 via-sky-500/8 to-[#11182A] border border-cyan-400/40 border-l-2 border-l-cyan-400 text-cyan-200',
        accentText: 'text-cyan-300',
        icon: <Sword className="w-3 h-3 text-cyan-300 shrink-0" />,
      };
    case 'COMMON':
    default:
      return {
        container:
          'bg-[#0D1526] border border-amber-700/45 border-l-2 border-l-amber-500/80 text-amber-100/90',
        accentText: 'text-amber-400/90',
        icon: <Shield className="w-3 h-3 text-amber-400/90 shrink-0" />,
      };
  }
}

/**
 * Clean architectural rankplate for player titles (zero generic rounded-full pill sandwiches).
 */
export const TitleBadge: React.FC<TitleBadgeProps> = ({
  label,
  rarity,
  size = 'xs',
  className = '',
}) => {
  if (!label || !label.trim()) return null;

  const style = getTitleVisualStyle(rarity);
  const sizeClass =
    size === 'md'
      ? 'px-2.5 py-1 text-xs gap-1.5 rounded-md'
      : size === 'sm'
        ? 'px-2 py-0.5 text-[11px] gap-1.5 rounded'
        : 'px-1.5 py-[2px] text-[10px] gap-1 rounded-[4px]';

  return (
    <span
      className={`inline-flex items-center font-display font-extrabold tracking-wide uppercase whitespace-nowrap shrink-0 leading-tight ${style.container} ${sizeClass} ${className}`}
    >
      {style.icon}
      <span>{label}</span>
    </span>
  );
};
