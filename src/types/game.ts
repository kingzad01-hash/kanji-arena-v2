export type RankTier = 'Bronze' | 'Silver' | 'Gold' | 'Platinum' | 'Grandmaster';

export type KanjiStatus = '初出' | '再出';

export interface KanjiEntry {
  id: number;
  kanji: string;
  kanjiReading: string;
  word: string;
  wordReading: string;
  status: KanjiStatus;
  step: number; // 2 to 15
  lesson: number;
}

export interface DivisionConfig {
  tier: RankTier;
  jpTitle: string;
  minRp: number;
  maxRp: number;
  nextThreshold: number | null;
  minStep: number;
  maxStep: number;
  aiSpeedMs: number;
  accentHex: string;
  borderClass: string;
  textClass: string;
  bgTintClass: string;
}

export type TitleRarity =
  | 'COMMON'
  | 'RARE'
  | 'EPIC'
  | 'LEGENDARY'
  | 'SEASON_1'
  | 'SEASON_2'
  | 'SEASON_3';

export interface PlayerProfile {
  uid?: string;
  username: string;
  avatarId: string; // preset id, 'google', or 'custom'
  customAvatarBase64: string | null;
  googlePhotoUrl?: string | null;
  rp: number;
  tier: RankTier;
  wins: number;
  losses: number;
  lifetimeWins?: number;
  totalAnswers: number;
  correctAnswers: number;
  totalReactionMs: number;
  bestReflexMs: number | null;
  bestCombo: number;
  maxStepReached: number;
  pendingPromotionTo: RankTier | null;
  seasonId?: string;
  lastSeasonId?: string;
  lastSeasonTier?: RankTier | null;
  lastSeasonRp?: number;
  isOnline?: boolean;
  lastActiveAtMs?: number;
  equippedTitleId?: string;
  equippedTitleLabel?: string;
  equippedTitleRarity?: TitleRarity | '';
  unlockedAchievements?: string[];
  unlockedTitles?: string[];
}

export type GameView =
  | 'WELCOME'
  | 'PROFILE_SETUP'
  | 'LOBBY'
  | 'ROOM_HUB'
  | 'ONLINE_BATTLE'
  | 'MATCHMAKING'
  | 'BATTLE'
  | 'PRACTICE'
  | 'LEADERBOARD'
  | 'PROFILE';

export type BattleMode = 'RANKED' | 'PROMOTION';

export type PartyFormat = '1V1' | '2V2' | '4V4';

export type RoomTeam = 'A' | 'B';

export type WinnerTeam = '' | 'TEAM_A' | 'TEAM_B' | 'DRAW';

export type RoomStakes = 'FRIENDLY' | 'RANKED';

export type RoomVisibility = 'PUBLIC' | 'PRIVATE';

export type RoomStatus = 'waiting' | 'ready' | 'playing' | 'finished';

export interface RoomParticipant {
  uid: string;
  username: string;
  avatarId: string;
  photoUrl: string;
  tier: RankTier;
  rp: number;
  titleLabel?: string;
  titleRarity?: TitleRarity | '';
  team: RoomTeam;
  score: number;
  combo: number;
  lastEvent: string;
  online: boolean;
  lastSeenAtMs: number;
  joinedAtMs: number;
}

export interface BattleRoom {
  roomCode: string;
  mode: PartyFormat;
  teamSize: number;
  maxPlayers: number;
  playerCount: number;
  visibility: RoomVisibility;
  hostUid: string;
  hostName: string;
  hostAvatarId: string;
  hostPhotoUrl: string;
  hostTier: RankTier;
  hostRp: number;
  hostTitleLabel?: string;
  hostTitleRarity?: TitleRarity | '';
  minStep: number;
  maxStep: number;
  stakes: RoomStakes;
  status: RoomStatus;
  questionSeed: number;
  winnerTeam: WinnerTeam;
  startedAtMs: number;
  updatedAtMs: number;
}

export type MatchMode = 'PVP_ONLINE' | 'AI_RANKED' | 'PROMOTION';

export type MatchResult = 'WIN' | 'LOSS' | 'DRAW';

export interface MatchRecord {
  matchId: string;
  playerUid: string;
  opponentName: string;
  opponentAvatarId: string;
  opponentTier: RankTier;
  mode: MatchMode;
  partyFormat: PartyFormat;
  stakes: RoomStakes;
  result: MatchResult;
  playerPercent: number;
  correctCount: number;
  wrongCount: number;
  avgReactionMs: number;
  fastestMs: number;
  maxCombo: number;
  rpDelta: number;
  minStep: number;
  maxStep: number;
  createdAtMs: number;
}

export interface AiRival {
  id: string;
  username: string;
  avatarId: string;
  tier: RankTier;
  rp: number;
  bestReflexMs: number;
  accuracy: number;
  maxStep: number;
  specialty: string;
}

export interface QuizQuestion {
  entry: KanjiEntry;
  options: string[];
  correctIndex: number;
}

export interface LeaderboardEntry {
  id: string;
  username: string;
  avatarId: string;
  customAvatarBase64?: string | null;
  tier: RankTier;
  rp: number;
  bestReflexMs: number;
  accuracy: number;
  maxStep: number;
  source: 'PLAYER' | 'AI' | 'CLASS' | 'ONLINE';
  importedAt?: number;
  seasonId?: string;
  isOnline?: boolean;
  lastActiveAtMs?: number;
  equippedTitleLabel?: string;
  equippedTitleRarity?: TitleRarity | '';
}

export interface SeasonWinnerEntry {
  rank: 1 | 2 | 3;
  uid: string;
  username: string;
  avatarId: string;
  photoUrl: string;
  tier: RankTier;
  rp: number;
}

export interface SeasonWinnerRecord {
  seasonId: string;
  winners: SeasonWinnerEntry[];
  finalizedByUid: string;
  finalizedAtMs: number;
}

export interface AdminRole {
  uid: string;
  username: string;
  grantedByUid: string;
  grantedAtMs: number;
}

export interface GlobalQuestionBankMeta {
  isCustom: boolean;
  entryCount: number;
  sourceName: string;
  updatedByName: string;
  updatedAtMs: number;
}


