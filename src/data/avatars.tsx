import React from 'react';
import { RankTier } from '../types/game';
import { getDivisionByTier } from '../engine/rankSystem';

export interface AvatarPreset {
  id: string;
  label: string;
  accent: string;
  bgFrom: string;
  bgTo: string;
}

export const AVATAR_PRESETS: AvatarPreset[] = [
  { id: 'cyber-ninja', label: 'Cyber-Ninja', accent: '#22D3EE', bgFrom: '#0F172A', bgTo: '#164E63' },
  { id: 'kendo-student', label: 'Kendo Student', accent: '#F97316', bgFrom: '#1E1B4B', bgTo: '#431407' },
  { id: 'kimono-scholar', label: 'Kimono Scholar', accent: '#F43F5E', bgFrom: '#1F122B', bgTo: '#4C0519' },
  { id: 'mecha-pilot', label: 'Mecha-Pilot', accent: '#38BDF8', bgFrom: '#0C192C', bgTo: '#1E3A8A' },
  { id: 'fox-spirit', label: 'Fox-Spirit', accent: '#FBBF24', bgFrom: '#271409', bgTo: '#78350F' },
  { id: 'shrine-archer', label: 'Shrine Archer', accent: '#34D399', bgFrom: '#0B241E', bgTo: '#064E3B' },
  { id: 'street-ronin', label: 'Street Ronin', accent: '#A78BFA', bgFrom: '#1B1438', bgTo: '#3B0764' },
  { id: 'neon-calligrapher', label: 'Neon Calligrapher', accent: '#FB7185', bgFrom: '#18181B', bgTo: '#3F1D2B' },
];

export function getAvatarPreset(id: string): AvatarPreset {
  return AVATAR_PRESETS.find((a) => a.id === id) ?? AVATAR_PRESETS[0];
}

export const AvatarArtwork: React.FC<{ avatarId: string; className?: string }> = ({
  avatarId,
  className = 'w-full h-full',
}) => {
  const preset = getAvatarPreset(avatarId);

  const renderCharacterDetails = () => {
    switch (preset.id) {
      case 'cyber-ninja':
        return (
          <>
            {/* Hood & Spiky Hair */}
            <path d="M24 38 C24 18, 76 18, 76 38 L78 88 L22 88 Z" fill="#1E293B" />
            <path d="M28 32 L18 22 L34 26 L44 14 L52 24 L66 15 L64 28 L80 24 L70 36 Z" fill="#0F172A" />
            {/* Face & Mask */}
            <circle cx="50" cy="48" r="18" fill="#FDE6D8" />
            <path d="M32 50 Q50 56 68 50 L66 68 Q50 74 34 68 Z" fill="#0F172A" />
            {/* Cyber Visor */}
            <rect x="33" y="40" width="34" height="8" rx="3" fill="#0891B2" />
            <rect x="36" y="42" width="12" height="3" rx="1.5" fill="#67E8F9" />
            <rect x="52" y="42" width="12" height="3" rx="1.5" fill="#67E8F9" />
            {/* Scarf */}
            <path d="M30 66 Q50 74 70 66 L74 88 L26 88 Z" fill="#0E7490" />
          </>
        );
      case 'kendo-student':
        return (
          <>
            {/* Hair */}
            <path d="M26 42 C24 18, 76 18, 74 42 L72 62 L28 62 Z" fill="#1E1B4B" />
            {/* Face */}
            <circle cx="50" cy="48" r="17" fill="#FAD7C4" />
            {/* Headband Hachimaki */}
            <rect x="31" y="32" width="38" height="7" rx="2" fill="#F97316" />
            <path d="M68 35 L82 28 L79 39 Z" fill="#EA580C" />
            {/* Eyes */}
            <ellipse cx="42" cy="48" rx="3" ry="3.5" fill="#1E1B4B" />
            <ellipse cx="58" cy="48" rx="3" ry="3.5" fill="#1E1B4B" />
            <circle cx="43" cy="47" r="1" fill="#FFFFFF" />
            <circle cx="59" cy="47" r="1" fill="#FFFFFF" />
            <path d="M45 57 Q50 61 55 57" stroke="#9A3412" strokeWidth="2" fill="none" strokeLinecap="round" />
            {/* Keikogi Collar */}
            <path d="M26 70 L50 88 L74 70 L82 92 L18 92 Z" fill="#1E3A8A" />
            <path d="M36 70 L50 86 L64 70" stroke="#F97316" strokeWidth="3.5" fill="none" />
          </>
        );
      case 'kimono-scholar':
        return (
          <>
            {/* Long Hair */}
            <path d="M24 38 C24 14, 76 14, 76 38 L80 86 L20 86 Z" fill="#18181B" />
            {/* Hairpin */}
            <circle cx="67" cy="30" r="4.5" fill="#F43F5E" />
            <line x1="67" y1="30" x2="80" y2="20" stroke="#FBBF24" strokeWidth="2.5" strokeLinecap="round" />
            {/* Face */}
            <circle cx="50" cy="48" r="16.5" fill="#FCE7DC" />
            {/* Bangs */}
            <path d="M33 42 Q42 32 50 40 Q58 32 67 42 L67 32 Q50 24 33 32 Z" fill="#18181B" />
            {/* Glasses */}
            <rect x="36" y="44" width="11" height="8" rx="2" fill="none" stroke="#F43F5E" strokeWidth="1.8" />
            <rect x="53" y="44" width="11" height="8" rx="2" fill="none" stroke="#F43F5E" strokeWidth="1.8" />
            <line x1="47" y1="48" x2="53" y2="48" stroke="#F43F5E" strokeWidth="1.8" />
            <circle cx="41.5" cy="48" r="2" fill="#18181B" />
            <circle cx="58.5" cy="48" r="2" fill="#18181B" />
            {/* Kimono */}
            <path d="M26 70 L50 88 L74 70 L82 92 L18 92 Z" fill="#9F1239" />
            <path d="M38 70 L50 84 L62 70" stroke="#FFF1F2" strokeWidth="4" fill="none" />
          </>
        );
      case 'mecha-pilot':
        return (
          <>
            {/* Helmet */}
            <path d="M25 52 C25 18, 75 18, 75 52 L73 72 L27 72 Z" fill="#E2E8F0" />
            <path d="M24 44 L19 52 L26 56 Z" fill="#38BDF8" />
            <path d="M76 44 L81 52 L74 56 Z" fill="#38BDF8" />
            {/* Face */}
            <circle cx="50" cy="49" r="15" fill="#FAD7C4" />
            {/* Translucent Visor */}
            <path d="M34 40 Q50 36 66 40 L65 50 Q50 53 35 50 Z" fill="#0284C7" fillOpacity="0.65" />
            <circle cx="43" cy="46" r="2.2" fill="#0F172A" />
            <circle cx="57" cy="46" r="2.2" fill="#0F172A" />
            {/* Pilot Suit */}
            <path d="M24 72 L50 82 L76 72 L82 92 L18 92 Z" fill="#1E293B" />
            <path d="M38 72 L50 86 L62 72" fill="#38BDF8" />
          </>
        );
      case 'fox-spirit':
        return (
          <>
            {/* Fox Ears */}
            <path d="M28 36 L22 12 L44 26 Z" fill="#F59E0B" />
            <path d="M72 36 L78 12 L56 26 Z" fill="#F59E0B" />
            <path d="M30 33 L26 18 L40 27 Z" fill="#FEF3C7" />
            <path d="M70 33 L74 18 L60 27 Z" fill="#FEF3C7" />
            {/* Hair */}
            <path d="M28 45 C28 22, 72 22, 72 45 L74 72 L26 72 Z" fill="#FEF3C7" />
            {/* Face */}
            <circle cx="50" cy="49" r="16" fill="#FDE6D8" />
            {/* Fox Eyes & Markings */}
            <path d="M37 47 L45 49 L38 51 Z" fill="#D97706" />
            <path d="M63 47 L55 49 L62 51 Z" fill="#D97706" />
            <path d="M34 55 L40 54" stroke="#EF4444" strokeWidth="2" strokeLinecap="round" />
            <path d="M66 55 L60 54" stroke="#EF4444" strokeWidth="2" strokeLinecap="round" />
            <path d="M46 58 Q50 61 54 58" stroke="#B45309" strokeWidth="1.8" fill="none" />
            {/* Robe */}
            <path d="M24 70 L50 88 L76 70 L82 92 L18 92 Z" fill="#DC2626" />
            <path d="M38 70 L50 84 L62 70" stroke="#FEF3C7" strokeWidth="3.5" fill="none" />
          </>
        );
      case 'shrine-archer':
        return (
          <>
            {/* Hair & Ponytail */}
            <path d="M28 40 C28 18, 72 18, 72 40 L74 76 L26 76 Z" fill="#064E3B" />
            <circle cx="50" cy="48" r="16.5" fill="#FDE6D8" />
            <path d="M33 41 Q50 28 67 41 L66 30 Q50 22 34 30 Z" fill="#064E3B" />
            {/* Eyes */}
            <circle cx="42.5" cy="48" r="2.6" fill="#064E3B" />
            <circle cx="57.5" cy="48" r="2.6" fill="#064E3B" />
            <circle cx="43.5" cy="47" r="0.9" fill="#FFFFFF" />
            <circle cx="58.5" cy="47" r="0.9" fill="#FFFFFF" />
            <path d="M46 57 Q50 59 54 57" stroke="#047857" strokeWidth="1.8" fill="none" />
            {/* Bow accent behind */}
            <path d="M76 18 Q88 50 76 82" stroke="#34D399" strokeWidth="3" fill="none" />
            {/* Hakama */}
            <path d="M26 70 L50 86 L74 70 L82 92 L18 92 Z" fill="#059669" />
            <path d="M38 70 L50 82 L62 70" stroke="#ECFDF5" strokeWidth="3.5" fill="none" />
          </>
        );
      case 'street-ronin':
        return (
          <>
            {/* Straw Hat Silhouette Rim */}
            <path d="M14 34 Q50 10 86 34 Q50 40 14 34 Z" fill="#7C3AED" />
            <path d="M22 33 Q50 20 78 33" stroke="#DDD6FE" strokeWidth="2" fill="none" />
            {/* Face in shadow */}
            <circle cx="50" cy="50" r="16" fill="#F5D0BC" />
            <path d="M34 42 Q50 38 66 42 L66 47 Q50 44 34 47 Z" fill="#2E1065" opacity="0.55" />
            {/* Glowing Eyes */}
            <rect x="38" y="48" width="7" height="3" rx="1.5" fill="#A78BFA" />
            <rect x="55" y="48" width="7" height="3" rx="1.5" fill="#A78BFA" />
            {/* High Collar Jacket */}
            <path d="M24 68 L36 62 L50 82 L64 62 L76 68 L82 92 L18 92 Z" fill="#1E1B4B" />
            <path d="M36 62 L50 82 L64 62" stroke="#A78BFA" strokeWidth="2.5" fill="none" />
          </>
        );
      case 'neon-calligrapher':
      default:
        return (
          <>
            {/* Undercut Hair */}
            <path d="M28 42 C26 18, 74 18, 74 42 L70 58 L30 58 Z" fill="#27272A" />
            <path d="M32 34 L44 20 L52 30 L66 18 L68 36 Z" fill="#FB7185" />
            {/* Face */}
            <circle cx="50" cy="49" r="16" fill="#FDE6D8" />
            <circle cx="42" cy="48" r="2.6" fill="#18181B" />
            <circle cx="58" cy="48" r="2.6" fill="#18181B" />
            <path d="M44 57 Q50 61 56 56" stroke="#BE123C" strokeWidth="2" fill="none" strokeLinecap="round" />
            {/* Brush Behind */}
            <line x1="20" y1="80" x2="78" y2="20" stroke="#F43F5E" strokeWidth="4" strokeLinecap="round" opacity="0.7" />
            {/* Hoodie */}
            <path d="M24 70 L50 84 L76 70 L82 92 L18 92 Z" fill="#18181B" />
            <path d="M36 70 L50 82 L64 70" stroke="#FB7185" strokeWidth="3" fill="none" />
          </>
        );
    }
  };

  return (
    <svg viewBox="0 0 100 100" className={className} aria-label={preset.label}>
      <defs>
        <linearGradient id={`grad-${preset.id}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={preset.bgFrom} />
          <stop offset="100%" stopColor={preset.bgTo} />
        </linearGradient>
      </defs>
      <rect width="100" height="100" fill={`url(#grad-${preset.id})`} />
      <circle cx="50" cy="50" r="42" fill={preset.accent} fillOpacity="0.10" />
      {renderCharacterDetails()}
    </svg>
  );
};

interface PlayerAvatarProps {
  avatarId: string;
  customAvatarBase64?: string | null;
  googlePhotoUrl?: string | null;
  tier?: RankTier;
  sizeClass?: string;
  username?: string;
}

export const PlayerAvatar: React.FC<PlayerAvatarProps> = ({
  avatarId,
  customAvatarBase64,
  googlePhotoUrl,
  tier = 'Bronze',
  sizeClass = 'w-14 h-14',
  username = 'Player',
}) => {
  const [imgErr, setImgErr] = React.useState(false);
  const div = getDivisionByTier(tier);
  const photoSrc = customAvatarBase64 || (avatarId === 'google' ? googlePhotoUrl : null);

  return (
    <div
      className={`relative rounded-xl overflow-hidden border-2 shrink-0 bg-slate-900 ${div.borderClass} ${sizeClass}`}
    >
      {photoSrc && !imgErr ? (
        <img
          src={photoSrc}
          alt={username}
          referrerPolicy="no-referrer"
          onError={() => setImgErr(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <AvatarArtwork avatarId={avatarId === 'google' || avatarId === 'custom' ? 'kendo-student' : avatarId} />
      )}
    </div>
  );
};
