import { LeaderboardEntry, PlayerProfile, RankTier } from '../types/game';
import { getDivisionFromRp, TIER_ORDER } from '../engine/rankSystem';
import { AVATAR_PRESETS } from '../data/avatars';

interface SharePayloadV1 {
  v: 1;
  u: string; // username
  a: string; // avatarId
  t: RankTier; // tier
  r: number; // rp
  ac: number; // accuracy %
  sp: number; // reflex ms
  st: number; // maxStep (2-15)
}

function toBase64Utf8(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary);
}

function fromBase64Utf8(b64: string): string {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeShareCode(profile: PlayerProfile): string {
  const accuracy =
    profile.totalAnswers > 0
      ? Math.round((profile.correctAnswers / profile.totalAnswers) * 100)
      : 0;
  const speed =
    profile.bestReflexMs ??
    (profile.correctAnswers > 0
      ? Math.round(profile.totalReactionMs / profile.correctAnswers)
      : 0);

  const safeAvatar = AVATAR_PRESETS.some((p) => p.id === profile.avatarId)
    ? profile.avatarId
    : AVATAR_PRESETS[0].id;

  const payload: SharePayloadV1 = {
    v: 1,
    u: profile.username.slice(0, 16),
    a: safeAvatar,
    t: profile.tier,
    r: Math.max(0, Math.round(profile.rp)),
    ac: Math.max(0, Math.min(100, accuracy)),
    sp: Math.max(0, Math.round(speed)),
    st: Math.max(2, Math.min(15, profile.maxStepReached)),
  };

  return `KA-${toBase64Utf8(JSON.stringify(payload))}`;
}

export function decodeShareCode(rawInput: string): LeaderboardEntry {
  const trimmed = rawInput.trim();
  if (!trimmed.startsWith('KA-')) {
    throw new Error('Kode skor tidak valid. Kode harus diawali dengan "KA-".');
  }

  const encoded = trimmed.slice(3);
  let parsed: SharePayloadV1;
  try {
    const json = fromBase64Utf8(encoded);
    parsed = JSON.parse(json) as SharePayloadV1;
  } catch {
    throw new Error('Format Base64 pada kode skor rusak atau tidak terbaca.');
  }

  if (!parsed || typeof parsed.u !== 'string' || typeof parsed.r !== 'number') {
    throw new Error('Data profil di dalam kode skor tidak lengkap.');
  }

  const username = parsed.u.trim().slice(0, 16);
  if (!username) {
    throw new Error('Nama siswa di dalam kode skor kosong.');
  }

  const rp = Math.max(0, Math.round(parsed.r));
  const tier: RankTier = TIER_ORDER.includes(parsed.t)
    ? parsed.t
    : getDivisionFromRp(rp).tier;
  const avatarId = AVATAR_PRESETS.some((p) => p.id === parsed.a)
    ? parsed.a
    : AVATAR_PRESETS[0].id;
  const accuracy = typeof parsed.ac === 'number' ? Math.max(0, Math.min(100, Math.round(parsed.ac))) : 0;
  const speed = typeof parsed.sp === 'number' && parsed.sp > 0 ? Math.round(parsed.sp) : 2500;
  const maxStep =
    typeof parsed.st === 'number' ? Math.max(2, Math.min(15, Math.round(parsed.st))) : 2;

  return {
    id: `class-${username.toLowerCase().replace(/[^a-z0-9]/g, '')}-${rp}`,
    username,
    avatarId,
    tier,
    rp,
    accuracy,
    bestReflexMs: speed,
    maxStep,
    source: 'CLASS',
    importedAt: Date.now(),
  };
}
