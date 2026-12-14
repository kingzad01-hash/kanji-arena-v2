import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Clock, Home, LogOut, Music, RefreshCw, Swords, Trophy, User as UserIcon } from 'lucide-react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  AdminRole,
  AiRival,
  BattleMode,
  BattleRoom,
  GameView,
  GlobalQuestionBankMeta,
  KanjiEntry,
  LeaderboardEntry,
  PartyFormat,
  PlayerProfile,
  RankTier,
} from './types/game';
import {
  clearCustomKanjiDataset,
  createDefaultProfile,
  loadActiveKanjiDataset,
  loadClassLeaderboard,
  loadPlayerProfile,
  saveClassLeaderboard,
  saveCustomKanjiDataset,
  savePlayerProfile,
} from './utils/storage';
import {
  auth,
  formatFirebaseAuthError,
  getFirebaseAuthErrorCode,
  isRunningInIframe,
  isSuperGmEmail,
  resolveGoogleRedirectResult,
  sanitizeHttpsPhotoUrl,
  signInWithGoogle,
  signOutUser,
} from './firebase';
import {
  ensureSuperGmAdminDoc,
  fetchAdminAndBankState,
  fetchAllSeasonWinners,
  fetchOnlineProfile,
  finalizeSeasonTopThreeIfNeeded,
  initializeTursoDatabase,
  PLAYER_HEARTBEAT_INTERVAL_MS,
  publishGlobalQuestionBank,
  resetGlobalQuestionBank,
  saveProgressAndMatchScore,
  sendPlayerPresenceHeartbeat,
  upsertOnlineProfile,
} from './utils/apiClient';
import { pickRivalForTier } from './data/aiRivals';
import { getDivisionByTier, getNextTier } from './engine/rankSystem';
import {
  evaluateAndUnlockAchievements,
  getTitleMeta,
  makeSeasonPodiumTitleId,
} from './engine/achievementSystem';
import {
  applyWeeklySeasonReset,
  getWeeklySeasonStatus,
  useWeeklySeason,
} from './engine/seasonSystem';
import { leavePartyRoom } from './utils/partyRoomService';
import { audioEngine, OstTheme } from './utils/audioEngine';
import { WelcomeView } from './components/WelcomeView';
import { ProfileSetupView } from './components/ProfileSetupView';
import { LobbyView } from './components/LobbyView';
import { RoomHubView } from './components/RoomHubView';
import { OnlineBattleView } from './components/OnlineBattleView';
import { MatchmakingView } from './components/MatchmakingView';
import { BattleArenaView } from './components/BattleArenaView';
import { PracticeView } from './components/PracticeView';
import { LeaderboardView } from './components/LeaderboardView';
import { ProfileManagerView } from './components/ProfileManagerView';
import { RenMascot } from './components/RenMascot';

export default function App() {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isHydratingProfile, setIsHydratingProfile] = useState(false);
  const [profileLoadError, setProfileLoadError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authErrorCode, setAuthErrorCode] = useState<string | null>(null);

  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [view, setView] = useState<GameView>('WELCOME');
  const hydratedUidRef = useRef<string | null>(null);
  const seasonFinalizingRef = useRef<string | null>(null);
  const lastHeartbeatSentAtRef = useRef<number>(0);
  const profileRef = useRef<PlayerProfile | null>(null);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  const initialDataset = loadActiveKanjiDataset();
  const [dataset, setDataset] = useState<KanjiEntry[]>(initialDataset.entries);
  const [isCustomDataset, setIsCustomDataset] = useState<boolean>(initialDataset.isCustom);
  const [globalBankMeta, setGlobalBankMeta] = useState<GlobalQuestionBankMeta | null>(null);
  const [adminRoles, setAdminRoles] = useState<AdminRole[]>([]);

  const [classEntries, setClassEntries] = useState<LeaderboardEntry[]>(() =>
    loadClassLeaderboard()
  );

  // Active Battle / Room / Practice states
  const [practiceStep, setPracticeStep] = useState<number>(2);
  const [battleMode, setBattleMode] = useState<BattleMode>('RANKED');
  const [promotionTargetTier, setPromotionTargetTier] = useState<RankTier>('Silver');
  const [currentRival, setCurrentRival] = useState<AiRival>(() => pickRivalForTier('Bronze'));
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [activeOnlineRoom, setActiveOnlineRoom] = useState<BattleRoom | null>(null);
  const [bgmMuted, setBgmMuted] = useState<boolean>(() => audioEngine.isBgmMuted());
  const season = useWeeklySeason();
  const [seasonResetNotice, setSeasonResetNotice] = useState<{
    newSeasonLabel: string;
    prevSeasonId: string;
    prevTier: RankTier;
    prevRp: number;
  } | null>(null);

  const adminUids = useMemo(() => adminRoles.map((role) => role.uid), [adminRoles]);
  const isSuperGm = isSuperGmEmail(authUser?.email);
  const isGameMaster = isSuperGm || Boolean(authUser && adminUids.includes(authUser.uid));

  // Startup Turso database initialization
  useEffect(() => {
    void initializeTursoDatabase().catch(() => {});
  }, []);

  // Keep UI OST mute indicator synchronized with audioEngine
  useEffect(() => {
    return audioEngine.subscribe(() => {
      setBgmMuted(audioEngine.isBgmMuted());
    });
  }, []);

  // Automatically switch OST theme song based on current screen & battle mode
  useEffect(() => {
    let desiredTheme: OstTheme = 'LOBBY';
    if (view === 'PRACTICE') {
      desiredTheme = 'PRACTICE';
    } else if (view === 'MATCHMAKING' || view === 'BATTLE') {
      desiredTheme = battleMode === 'PROMOTION' ? 'PROMOTION' : 'BATTLE';
    } else if (view === 'ONLINE_BATTLE') {
      desiredTheme = 'BATTLE';
    }
    audioEngine.setOstTheme(desiredTheme);
  }, [battleMode, view]);

  const refreshAdminAndBank = useCallback(async () => {
    if (!auth.currentUser) {
      setAdminRoles([]);
      setGlobalBankMeta(null);
      return;
    }
    try {
      const state = await fetchAdminAndBankState();
      setAdminRoles(state.admins);
      if (state.questionBank) {
        saveCustomKanjiDataset(state.questionBank.entries);
        setDataset(state.questionBank.entries);
        setIsCustomDataset(true);
        setGlobalBankMeta(state.questionBank.meta);
      } else {
        clearCustomKanjiDataset();
        const def = loadActiveKanjiDataset();
        setDataset(def.entries);
        setIsCustomDataset(false);
        setGlobalBankMeta(null);
      }
    } catch {
      // Non-blocking refresh; preserve current dataset
    }
  }, []);

  // Fetch Game Master roles & Global Server Question Bank when authenticated
  useEffect(() => {
    if (!authUser) {
      setAdminRoles([]);
      setGlobalBankMeta(null);
      return;
    }

    void refreshAdminAndBank();
  }, [authUser, refreshAdminAndBank]);

  // Automatically sync Super GM into Turso admins table so all players see their GM nametag
  useEffect(() => {
    if (!authUser || !profile || !isSuperGm) return;
    if (!adminUids.includes(authUser.uid)) {
      void ensureSuperGmAdminDoc(authUser.uid, profile.username).then(() => {
        void refreshAdminAndBank();
      });
    }
  }, [adminUids, authUser, isSuperGm, profile, refreshAdminAndBank]);

  const fetchEarnedSeasonTitleIds = useCallback(async (targetUid: string): Promise<string[]> => {
    try {
      const records = await fetchAllSeasonWinners(12);
      const earned: string[] = [];
      for (const rec of records) {
        const hit = rec.winners.find((w) => w.uid === targetUid);
        if (hit) {
          earned.push(makeSeasonPodiumTitleId(rec.seasonId, hit.rank));
        }
      }
      return earned;
    } catch {
      return [];
    }
  }, []);

  const hydrateAuthenticatedUser = useCallback(
    async (user: User, forceReload = false) => {
      if (!forceReload && hydratedUidRef.current === user.uid) {
        return;
      }
      hydratedUidRef.current = user.uid;
      setIsHydratingProfile(true);
      setProfileLoadError(null);
      setApiError(null);

      try {
        await initializeTursoDatabase();
        const cloudProfile = await fetchOnlineProfile(user.uid);
        const localSaved = loadPlayerProfile();
        const safeGooglePhoto = sanitizeHttpsPhotoUrl(user.photoURL) || null;

        if (cloudProfile) {
          const merged: PlayerProfile = {
            ...cloudProfile,
            uid: user.uid,
            googlePhotoUrl: safeGooglePhoto || cloudProfile.googlePhotoUrl || null,
            customAvatarBase64:
              localSaved && localSaved.uid === user.uid ? localSaved.customAvatarBase64 : null,
          };
          const currentSeason = getWeeklySeasonStatus();
          if (currentSeason.seasonNumber > 1) {
            await finalizeSeasonTopThreeIfNeeded(
              `S${currentSeason.seasonNumber - 1}`,
              user.uid
            );
          }
          if (
            cloudProfile.seasonId &&
            /^S[0-9]{1,8}$/.test(cloudProfile.seasonId) &&
            cloudProfile.seasonId !== currentSeason.seasonId &&
            cloudProfile.seasonId !== `S${currentSeason.seasonNumber - 1}`
          ) {
            await finalizeSeasonTopThreeIfNeeded(cloudProfile.seasonId, user.uid);
          }

          const earnedSeasonTitles = await fetchEarnedSeasonTitleIds(user.uid);
          const resetRes = applyWeeklySeasonReset(merged, currentSeason);
          const evaluated = evaluateAndUnlockAchievements(resetRes.updated, earnedSeasonTitles);
          const finalProfile: PlayerProfile = {
            ...evaluated.profile,
            isOnline: true,
          };
          savePlayerProfile(finalProfile);
          setProfile(finalProfile);
          upsertOnlineProfile(user.uid, finalProfile).catch((err) => {
            setApiError(
              err instanceof Error ? err.message : 'Gagal menyinkronkan profil dengan server.'
            );
          });
          if (resetRes.didReset && resetRes.previousSummary) {
            setSeasonResetNotice({
              newSeasonLabel: currentSeason.seasonLabel,
              prevSeasonId: resetRes.previousSummary.seasonId,
              prevTier: resetRes.previousSummary.tier,
              prevRp: resetRes.previousSummary.rp,
            });
          }
          setView('LOBBY');
        } else {
          setProfile(null);
          setView('PROFILE_SETUP');
        }
      } catch (err) {
        const errMsg =
          err instanceof Error ? err.message : 'Gagal memuat profil online dari server.';
        const localSaved = loadPlayerProfile();
        if (localSaved && localSaved.uid === user.uid) {
          const currentSeason = getWeeklySeasonStatus();
          const resetRes = applyWeeklySeasonReset(localSaved, currentSeason);
          const evaluated = evaluateAndUnlockAchievements(resetRes.updated);
          const fallbackProfile: PlayerProfile = {
            ...evaluated.profile,
            isOnline: true,
          };
          savePlayerProfile(fallbackProfile);
          setProfile(fallbackProfile);
          setApiError(`Koneksi database bermasalah: ${errMsg}`);
          setView('LOBBY');
        } else {
          hydratedUidRef.current = null;
          setProfileLoadError(errMsg);
        }
      } finally {
        setIsHydratingProfile(false);
        setAuthReady(true);
      }
    },
    [fetchEarnedSeasonTitleIds]
  );

  // Automatically trigger weekly season reset & Top 3 snapshot if midnight Sunday->Monday passes while user is active
  useEffect(() => {
    if (!authUser || !profile) return;
    if (profile.seasonId === season.seasonId) return;

    const resetRes = applyWeeklySeasonReset(profile, season);
    if (resetRes.updated !== profile) {
      const evaluated = evaluateAndUnlockAchievements(resetRes.updated);
      const nextProfile: PlayerProfile = {
        ...evaluated.profile,
        isOnline: true,
      };
      savePlayerProfile(nextProfile);
      setProfile(nextProfile);
      upsertOnlineProfile(authUser.uid, nextProfile).catch(() => {});
      if (resetRes.didReset && resetRes.previousSummary) {
        setSeasonResetNotice({
          newSeasonLabel: season.seasonLabel,
          prevSeasonId: resetRes.previousSummary.seasonId,
          prevTier: resetRes.previousSummary.tier,
          prevRp: resetRes.previousSummary.rp,
        });
      }

      if (season.seasonNumber > 1) {
        const prevSeasonId = `S${season.seasonNumber - 1}`;
        if (seasonFinalizingRef.current !== prevSeasonId) {
          seasonFinalizingRef.current = prevSeasonId;
          void (async () => {
            await finalizeSeasonTopThreeIfNeeded(prevSeasonId, authUser.uid);
            const earned = await fetchEarnedSeasonTitleIds(authUser.uid);
            if (earned.length === 0) return;
            setProfile((curr) => {
              if (!curr) return curr;
              const withTitles = evaluateAndUnlockAchievements(curr, earned);
              if (withTitles.newlyUnlockedTitles.length === 0) return curr;
              savePlayerProfile(withTitles.profile);
              upsertOnlineProfile(authUser.uid, withTitles.profile).catch(() => {});
              return withTitles.profile;
            });
          })();
        }
      }
    }
  }, [authUser, fetchEarnedSeasonTitleIds, profile, season]);

  // Keep player Online/Offline presence accurate (>2 minutes inactive -> Offline in Leaderboard)
  const hasActiveProfile = Boolean(profile);
  useEffect(() => {
    if (!authUser || !hasActiveProfile) return;
    const uid = authUser.uid;

    const sendBeat = (online: boolean, keepalive = false) => {
      if (online) {
        lastHeartbeatSentAtRef.current = Date.now();
      }
      void sendPlayerPresenceHeartbeat(uid, online, keepalive);
    };

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine !== false) {
        sendBeat(true);
      }
    }, PLAYER_HEARTBEAT_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && navigator.onLine !== false) {
        if (Date.now() - lastHeartbeatSentAtRef.current >= 20_000) {
          sendBeat(true);
        }
      }
    };

    const handleGoOffline = () => {
      sendBeat(false, true);
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('offline', handleGoOffline);
    window.addEventListener('pagehide', handleGoOffline);
    window.addEventListener('beforeunload', handleGoOffline);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('offline', handleGoOffline);
      window.removeEventListener('pagehide', handleGoOffline);
      window.removeEventListener('beforeunload', handleGoOffline);
    };
  }, [authUser, hasActiveProfile]);

  // Auth Readiness Gate (including redirect result completion)
  useEffect(() => {
    let active = true;
    let redirectDone = false;

    resolveGoogleRedirectResult()
      .then((redirectUser) => {
        redirectDone = true;
        if (!active) return;
        if (redirectUser) {
          setAuthUser(redirectUser);
          setAuthError(null);
          setAuthErrorCode(null);
          void hydrateAuthenticatedUser(redirectUser);
        } else if (!auth.currentUser) {
          setAuthReady(true);
        }
      })
      .catch((err) => {
        redirectDone = true;
        if (!active) return;
        setAuthError(formatFirebaseAuthError(err));
        setAuthErrorCode(getFirebaseAuthErrorCode(err));
        if (!auth.currentUser) {
          setAuthReady(true);
        }
      });

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (!active) return;
      setAuthUser(user);

      if (!user) {
        hydratedUidRef.current = null;
        setProfile(null);
        setProfileLoadError(null);
        setIsHydratingProfile(false);
        setActiveRoomCode(null);
        setActiveOnlineRoom(null);
        setView('WELCOME');
        if (redirectDone) {
          setAuthReady(true);
        }
        return;
      }

      setAuthError(null);
      setAuthErrorCode(null);
      void hydrateAuthenticatedUser(user);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [hydrateAuthenticatedUser]);

  const handleGoogleLogin = async (forceRedirect = false) => {
    setAuthError(null);
    setAuthErrorCode(null);
    setIsSigningIn(true);
    try {
      const signedInUser = await signInWithGoogle({ forceRedirect });
      if (signedInUser) {
        setAuthUser(signedInUser);
        await hydrateAuthenticatedUser(signedInUser);
      }
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err));
      setAuthErrorCode(getFirebaseAuthErrorCode(err));
    } finally {
      setIsSigningIn(false);
    }
  };

  const leaveWaitingRoomIfAny = useCallback(() => {
    if (view === 'ROOM_HUB' && activeRoomCode && authUser) {
      void leavePartyRoom(activeRoomCode, authUser.uid);
      setActiveRoomCode(null);
    }
  }, [activeRoomCode, authUser, view]);

  const navigateToView = useCallback(
    (nextView: GameView) => {
      if (activeRoomCode && authUser && (nextView !== 'ROOM_HUB' || view === 'ROOM_HUB')) {
        void leavePartyRoom(activeRoomCode, authUser.uid);
        setActiveRoomCode(null);
      }
      setView(nextView);
    },
    [activeRoomCode, authUser, view]
  );

  const handleSignOut = async () => {
    if (activeRoomCode && authUser) {
      await leavePartyRoom(activeRoomCode, authUser.uid);
    }
    if (authUser) {
      await sendPlayerPresenceHeartbeat(authUser.uid, false);
    }
    hydratedUidRef.current = null;
    setProfileLoadError(null);
    setAuthError(null);
    setAuthErrorCode(null);
    setActiveRoomCode(null);
    setActiveOnlineRoom(null);
    setProfile(null);
    setView('WELCOME');
    await signOutUser();
  };

  const handleSaveNewProfile = async (
    username: string,
    avatarId: string,
    customAvatarBase64: string | null
  ) => {
    if (!authUser) return;
    await initializeTursoDatabase();
    const googlePhoto = sanitizeHttpsPhotoUrl(authUser.photoURL) || null;
    const baseCreated: PlayerProfile = {
      ...createDefaultProfile(username, avatarId, customAvatarBase64),
      uid: authUser.uid,
      googlePhotoUrl: googlePhoto,
      isOnline: true,
    };
    const created = evaluateAndUnlockAchievements(baseCreated).profile;
    await upsertOnlineProfile(authUser.uid, created);
    savePlayerProfile(created);
    setProfile(created);
    setApiError(null);
    setView('LOBBY');
  };

  const handleUpdateExistingProfile = async (
    username: string,
    avatarId: string,
    customAvatarBase64: string | null
  ) => {
    if (!profile || !authUser) return;
    const updated: PlayerProfile = {
      ...profile,
      uid: authUser.uid,
      username,
      avatarId,
      customAvatarBase64,
      isOnline: true,
    };
    await upsertOnlineProfile(authUser.uid, updated);
    savePlayerProfile(updated);
    setProfile(updated);
    setApiError(null);
  };

  const handleEquipTitle = useCallback(
    (titleId: string) => {
      if (!authUser || !profileRef.current) return;
      const prev = profileRef.current;
      const cleanId = titleId.trim();
      const isUnlocked = cleanId ? (prev.unlockedTitles ?? []).includes(cleanId) : false;
      const meta = isUnlocked ? getTitleMeta(cleanId) : null;
      const updated: PlayerProfile = {
        ...prev,
        equippedTitleId: meta ? meta.id : '',
        equippedTitleLabel: meta ? meta.label : '',
        equippedTitleRarity: meta ? meta.rarity : '',
      };
      savePlayerProfile(updated);
      setProfile(updated);
      upsertOnlineProfile(authUser.uid, updated).catch((err) => {
        setApiError(err instanceof Error ? err.message : 'Gagal menyimpan title aktif ke server.');
      });
    },
    [authUser]
  );

  const launchRankedOrPromotion = useCallback(
    (forcedPromoTier?: RankTier) => {
      if (!profile || season.isCooldown) return;
      leaveWaitingRoomIfAny();
      const targetPromo = forcedPromoTier ?? profile.pendingPromotionTo;
      if (targetPromo) {
        setBattleMode('PROMOTION');
        setPromotionTargetTier(targetPromo);
        setCurrentRival(pickRivalForTier(targetPromo));
      } else {
        setBattleMode('RANKED');
        setPromotionTargetTier(getNextTier(profile.tier) ?? profile.tier);
        setCurrentRival(pickRivalForTier(profile.tier));
      }
      setView('MATCHMAKING');
    },
    [leaveWaitingRoomIfAny, profile, season.isCooldown]
  );

  const handleFinishRanked = useCallback(
    (result: {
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
    }) => {
      if (!authUser) return;
      const avgMs =
        result.correctCount > 0 ? Math.round(result.totalReactionMs / result.correctCount) : 0;

      const matchRecord = {
        opponentName: result.opponentName,
        opponentAvatarId: result.opponentAvatarId,
        opponentTier: result.opponentTier,
        mode: result.mode,
        partyFormat: '1V1' as const,
        stakes: 'RANKED' as const,
        result: (result.won ? 'WIN' : 'LOSS') as 'WIN' | 'LOSS',
        playerPercent: result.playerPercent,
        correctCount: result.correctCount,
        wrongCount: result.wrongCount,
        avgReactionMs: avgMs,
        fastestMs: result.fastestMs ?? 0,
        maxCombo: result.maxCombo,
        rpDelta: result.rpDelta,
        minStep: result.minStepPlayed,
        maxStep: result.maxStepPlayed,
      };

      const prev = profileRef.current;
      const liveSeasonId = getWeeklySeasonStatus().seasonId;
      let nextProfileToSave: PlayerProfile | undefined;

      if (prev && (!prev.seasonId || prev.seasonId === liveSeasonId)) {
        const nextBestReflex =
          result.fastestMs !== null
            ? prev.bestReflexMs === null
              ? result.fastestMs
              : Math.min(prev.bestReflexMs, result.fastestMs)
            : prev.bestReflexMs;

        const baseUpdated: PlayerProfile = {
          ...prev,
          rp: result.newRp,
          tier: result.newTier,
          wins: prev.wins + (result.won ? 1 : 0),
          losses: prev.losses + (result.won ? 0 : 1),
          lifetimeWins: Math.max(prev.lifetimeWins ?? prev.wins, prev.wins) + (result.won ? 1 : 0),
          totalAnswers: prev.totalAnswers + result.correctCount + result.wrongCount,
          correctAnswers: prev.correctAnswers + result.correctCount,
          totalReactionMs: prev.totalReactionMs + result.totalReactionMs,
          bestReflexMs: nextBestReflex,
          bestCombo: Math.max(prev.bestCombo, result.maxCombo),
          maxStepReached: Math.max(prev.maxStepReached, result.maxStepPlayed),
          pendingPromotionTo: result.triggeredPromotionTo,
          isOnline: true,
        };
        const updated = evaluateAndUnlockAchievements(baseUpdated).profile;
        savePlayerProfile(updated);
        setProfile(updated);
        profileRef.current = updated;
        nextProfileToSave = updated;
      }

      saveProgressAndMatchScore(authUser.uid, {
        profile: nextProfileToSave,
        matchRecord,
      }).catch((err) => {
        setApiError(
          err instanceof Error ? err.message : 'Gagal menyimpan hasil duel Ranked ke server.'
        );
      });
    },
    [authUser]
  );

  const handleFinishOnlineMatch = useCallback(
    (result: {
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
    }) => {
      if (!authUser) return;
      const avgMs =
        result.correctCount > 0 ? Math.round(result.totalReactionMs / result.correctCount) : 0;

      const matchRecord = {
        opponentName: result.opponentName,
        opponentAvatarId: result.opponentAvatarId,
        opponentTier: result.opponentTier,
        mode: 'PVP_ONLINE' as const,
        partyFormat: result.partyFormat,
        stakes: result.stakes,
        result: (result.draw ? 'DRAW' : result.won ? 'WIN' : 'LOSS') as 'DRAW' | 'WIN' | 'LOSS',
        playerPercent: result.playerPercent,
        correctCount: result.correctCount,
        wrongCount: result.wrongCount,
        avgReactionMs: avgMs,
        fastestMs: result.fastestMs ?? 0,
        maxCombo: result.maxCombo,
        rpDelta: result.stakes === 'RANKED' ? result.rpDelta : 0,
        minStep: result.minStepPlayed,
        maxStep: result.maxStepPlayed,
      };

      const prev = profileRef.current;
      const liveSeasonId = getWeeklySeasonStatus().seasonId;
      let nextProfileToSave: PlayerProfile | undefined;

      if (prev && !(result.stakes === 'RANKED' && prev.seasonId && prev.seasonId !== liveSeasonId)) {
        const nextBestReflex =
          result.fastestMs !== null
            ? prev.bestReflexMs === null
              ? result.fastestMs
              : Math.min(prev.bestReflexMs, result.fastestMs)
            : prev.bestReflexMs;

        const baseUpdated: PlayerProfile = {
          ...prev,
          rp: result.stakes === 'RANKED' ? result.newRp : prev.rp,
          wins: prev.wins + (result.won ? 1 : 0),
          losses: prev.losses + (!result.won && !result.draw ? 1 : 0),
          lifetimeWins: Math.max(prev.lifetimeWins ?? prev.wins, prev.wins) + (result.won ? 1 : 0),
          totalAnswers: prev.totalAnswers + result.correctCount + result.wrongCount,
          correctAnswers: prev.correctAnswers + result.correctCount,
          totalReactionMs: prev.totalReactionMs + result.totalReactionMs,
          bestReflexMs: nextBestReflex,
          bestCombo: Math.max(prev.bestCombo, result.maxCombo),
          maxStepReached: Math.max(prev.maxStepReached, result.maxStepPlayed),
          pendingPromotionTo:
            result.stakes === 'RANKED' && result.triggeredPromotionTo
              ? result.triggeredPromotionTo
              : prev.pendingPromotionTo,
          isOnline: true,
        };
        const updated = evaluateAndUnlockAchievements(baseUpdated).profile;
        savePlayerProfile(updated);
        setProfile(updated);
        profileRef.current = updated;
        nextProfileToSave = updated;
      }

      saveProgressAndMatchScore(authUser.uid, {
        profile: nextProfileToSave,
        matchRecord,
      }).catch((err) => {
        setApiError(
          err instanceof Error ? err.message : 'Gagal menyimpan hasil duel PvP ke server.'
        );
      });
    },
    [authUser]
  );

  const handleRecordPracticeStats = useCallback(
    (correct: boolean, reactionMs: number, step: number) => {
      if (!authUser || !profileRef.current) return;
      const prev = profileRef.current;
      const baseUpdated: PlayerProfile = {
        ...prev,
        totalAnswers: prev.totalAnswers + 1,
        correctAnswers: prev.correctAnswers + (correct ? 1 : 0),
        totalReactionMs: prev.totalReactionMs + (correct ? reactionMs : 0),
        bestReflexMs:
          correct && (prev.bestReflexMs === null || reactionMs < prev.bestReflexMs)
            ? reactionMs
            : prev.bestReflexMs,
        maxStepReached: Math.max(prev.maxStepReached, step),
        isOnline: true,
      };
      const evaluated = evaluateAndUnlockAchievements(baseUpdated);
      const updated = evaluated.profile;
      savePlayerProfile(updated);
      setProfile(updated);
      profileRef.current = updated;

      if (updated.totalAnswers % 5 === 0 || evaluated.newlyUnlockedAchievements.length > 0) {
        saveProgressAndMatchScore(authUser.uid, { profile: updated }).catch((err) => {
          setApiError(
            err instanceof Error ? err.message : 'Gagal menyinkronkan progres latihan ke server.'
          );
        });
      }
    },
    [authUser]
  );

  const handleImportDataset = async (entries: KanjiEntry[], sourceName: string) => {
    if (!authUser || !profile || !isGameMaster) {
      throw new Error('Hanya Game Master / Admin yang dapat mengimpor soal global.');
    }
    await publishGlobalQuestionBank({
      entries,
      sourceName,
      actorUid: authUser.uid,
      actorName: profile.username,
    });
    saveCustomKanjiDataset(entries);
    setDataset(entries);
    setIsCustomDataset(true);
    await refreshAdminAndBank();
  };

  const handleResetDataset = async () => {
    if (!authUser || !isGameMaster) {
      throw new Error('Hanya Game Master / Admin yang dapat mereset bank soal global.');
    }
    await resetGlobalQuestionBank(authUser.uid);
    clearCustomKanjiDataset();
    const def = loadActiveKanjiDataset();
    setDataset(def.entries);
    setIsCustomDataset(false);
    setGlobalBankMeta(null);
    await refreshAdminAndBank();
  };

  const handleAddClassEntries = (incoming: LeaderboardEntry[]) => {
    setClassEntries((prev) => {
      const map = new Map<string, LeaderboardEntry>();
      prev.forEach((item) => map.set(item.username.toLowerCase(), item));
      incoming.forEach((item) => map.set(item.username.toLowerCase(), item));
      const merged = Array.from(map.values());
      saveClassLeaderboard(merged);
      return merged;
    });
  };

  const handleClearClassEntries = () => {
    saveClassLeaderboard([]);
    setClassEntries([]);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#090D16] arena-grid-bg text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full">
          <RenMascot
            size="sm"
            mood="neutral"
            message="Menghubungkan ke Kanji Arena Online..."
          />
        </div>
      </div>
    );
  }

  const showTopBar =
    authUser !== null &&
    profile !== null &&
    view !== 'WELCOME' &&
    view !== 'PROFILE_SETUP' &&
    view !== 'MATCHMAKING' &&
    view !== 'BATTLE' &&
    view !== 'ONLINE_BATTLE';

  const suggestedName = authUser?.displayName
    ? authUser.displayName.replace(/\s+/g, '_').slice(0, 16)
    : 'Kanji_Challenger';
  const suggestedPhoto = sanitizeHttpsPhotoUrl(authUser?.photoURL) || null;

  const isViewportLockedView =
    authUser !== null && profile !== null && view === 'LEADERBOARD';

  return (
    <div
      className={
        isViewportLockedView
          ? 'h-[100dvh] overflow-hidden bg-[#080C16] arena-grid-bg text-slate-100 flex flex-col'
          : 'min-h-screen bg-[#080C16] arena-grid-bg text-slate-100 flex flex-col'
      }
    >
      {/* Strict 3-Zone Top Bar Contract */}
      {showTopBar && profile && (
        <header className="sticky top-0 z-30 shrink-0 border-b border-white/8 bg-[#080C16]/90 backdrop-blur-md">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 h-13 md:h-14 flex items-center justify-between gap-4 sm:gap-8">
            {/* Zone 1: Single text element wordmark */}
            <button
              type="button"
              onClick={() => navigateToView('LOBBY')}
              className="font-display font-extrabold text-base sm:text-lg tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              KANJI ARENA
            </button>

            {/* Zone 2: 5 concise single-line navigation links (desktop) */}
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
              <button
                type="button"
                onClick={() => navigateToView('LOBBY')}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  view === 'LOBBY'
                    ? 'border-orange-400 text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-100'
                }`}
              >
                Lobi
              </button>
              <button
                type="button"
                onClick={() => navigateToView('ROOM_HUB')}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  view === 'ROOM_HUB'
                    ? 'border-cyan-400 text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-100'
                }`}
              >
                Room PvP
              </button>
              <button
                type="button"
                onClick={() => navigateToView('PRACTICE')}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  view === 'PRACTICE'
                    ? 'border-cyan-400 text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-100'
                }`}
              >
                Latihan
              </button>
              <button
                type="button"
                onClick={() => navigateToView('LEADERBOARD')}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  view === 'LEADERBOARD'
                    ? 'border-orange-400 text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-100'
                }`}
              >
                Peringkat
              </button>
              <button
                type="button"
                onClick={() => navigateToView('PROFILE')}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  view === 'PROFILE'
                    ? 'border-orange-400 text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-100'
                }`}
              >
                Profil
              </button>
            </nav>

            {/* Zone 3: OST Toggle, Primary Action & Log Out */}
            <div className="shrink-0 flex items-center gap-2">
              <button
                type="button"
                onClick={() => audioEngine.setBgmMuted(!audioEngine.isBgmMuted())}
                title={bgmMuted ? 'Nyalakan Musik OST' : 'Matikan Musik OST'}
                aria-label={bgmMuted ? 'Nyalakan Musik OST' : 'Matikan Musik OST'}
                className={`min-h-[36px] min-w-[36px] inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  bgmMuted
                    ? 'bg-white/4 border-white/10 text-slate-400 hover:text-slate-200'
                    : 'bg-cyan-500/15 border-cyan-400/35 text-cyan-200 hover:bg-cyan-500/25'
                }`}
              >
                <Music className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">{bgmMuted ? 'OST Mati' : 'OST'}</span>
              </button>

              <button
                type="button"
                disabled={season.isCooldown}
                onClick={() => launchRankedOrPromotion()}
                title={
                  season.isCooldown
                    ? `Season Cooldown (00:00–05:00 WIB) · Dibuka dalam ${season.countdownText}`
                    : undefined
                }
                className={`px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-lg text-xs font-display font-bold whitespace-nowrap shrink-0 transition-all active:scale-[0.97] inline-flex items-center gap-1.5 ${
                  season.isCooldown
                    ? 'bg-amber-500/15 border border-amber-400/35 text-amber-200 cursor-not-allowed opacity-85'
                    : profile.pendingPromotionTo
                      ? 'bg-red-500 hover:bg-red-400 text-white cursor-pointer'
                      : 'bg-orange-500 hover:bg-orange-400 text-slate-950 cursor-pointer'
                }`}
              >
                {season.isCooldown && <Clock className="w-3.5 h-3.5 shrink-0" />}
                <span>
                  {season.isCooldown
                    ? 'Cooldown 05:00'
                    : profile.pendingPromotionTo
                      ? 'Promotion Match'
                      : 'Mulai Ranked'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleSignOut}
                title="Log Out"
                aria-label="Log Out"
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-white/6 hover:bg-red-500/15 border border-white/10 hover:border-red-400/40 text-slate-300 hover:text-red-300 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Log Out</span>
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Main Content Stage */}
      <main
        className={
          isViewportLockedView
            ? 'flex-1 min-h-0 flex flex-col overflow-hidden pb-[calc(3.75rem+env(safe-area-inset-bottom,0px))] md:pb-0'
            : `flex-1 flex flex-col ${showTopBar ? 'pb-20 md:pb-6' : ''}`
        }
      >
        {apiError && (
          <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 pt-3 shrink-0">
            <div className="rounded-xl bg-red-500/12 border border-red-500/45 px-4 py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm text-red-200">
              <span className="truncate">{apiError}</span>
              <button
                type="button"
                onClick={() => setApiError(null)}
                className="px-2.5 py-1 rounded-lg bg-red-500/20 hover:bg-red-500/35 text-red-100 text-xs font-semibold shrink-0 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        )}

        {!authUser && (
          <WelcomeView
            onGoogleLogin={() => handleGoogleLogin(false)}
            onGoogleRedirectLogin={
              !isRunningInIframe() ? () => handleGoogleLogin(true) : undefined
            }
            isInIframe={isRunningInIframe()}
            isSigningIn={isSigningIn}
            authError={authError}
            authErrorCode={authErrorCode}
          />
        )}

        {authUser && (isHydratingProfile || (!profileLoadError && view === 'WELCOME')) && (
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="max-w-md w-full">
              <RenMascot
                size="sm"
                mood="hype"
                message="Akun Google terhubung! Menyiapkan Kartu Penantang Anda..."
              />
            </div>
          </div>
        )}

        {authUser && !isHydratingProfile && profileLoadError && !profile && view !== 'PROFILE_SETUP' && (
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="max-w-md w-full rounded-2xl bg-[#11182A] border border-red-500/35 p-6 space-y-4 text-center">
              <h2 className="font-display font-bold text-lg text-white">
                Gagal Memuat Profil Online
              </h2>
              <p className="text-xs sm:text-sm text-red-200 leading-relaxed break-words">
                {profileLoadError}
              </p>
              <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    if (authUser) {
                      void hydrateAuthenticatedUser(authUser, true);
                    }
                  }}
                  className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-slate-950 font-display font-bold text-sm cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Coba Lagi</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProfileLoadError(null);
                    setView('PROFILE_SETUP');
                  }}
                  className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 font-semibold text-sm cursor-pointer"
                >
                  Buat Profil Baru
                </button>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full min-h-[40px] text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                Keluar dari Akun Google
              </button>
            </div>
          </div>
        )}

        {authUser && !isHydratingProfile && view === 'PROFILE_SETUP' && (
          <ProfileSetupView
            initialUsername={suggestedName}
            initialAvatarId={suggestedPhoto ? 'google' : 'kendo-student'}
            googlePhotoUrl={suggestedPhoto}
            onSave={handleSaveNewProfile}
            onSignOut={handleSignOut}
          />
        )}

        {authUser && view === 'LOBBY' && profile && (
          <LobbyView
            profile={profile}
            datasetCount={dataset.length}
            isCustomDataset={isCustomDataset}
            isPlayerGm={isGameMaster}
            season={season}
            onStartRanked={() => launchRankedOrPromotion()}
            onOpenRoomHub={() => {
              setActiveRoomCode(null);
              setView('ROOM_HUB');
            }}
            onStartPractice={(step) => {
              setPracticeStep(step);
              setView('PRACTICE');
            }}
            onEditProfile={() => setView('PROFILE')}
            onOpenLeaderboard={() => setView('LEADERBOARD')}
          />
        )}

        {authUser && view === 'ROOM_HUB' && profile && (
          <RoomHubView
            profile={profile}
            uid={authUser.uid}
            activeRoomCode={activeRoomCode}
            adminUids={adminUids}
            season={season}
            onRoomJoined={(code) => setActiveRoomCode(code)}
            onRoomLeft={() => setActiveRoomCode(null)}
            onMatchStarted={(room) => {
              setActiveOnlineRoom(room);
              setView('ONLINE_BATTLE');
            }}
            onBackToLobby={() => setView('LOBBY')}
          />
        )}

        {authUser && view === 'ONLINE_BATTLE' && profile && activeOnlineRoom && (
          <OnlineBattleView
            initialRoom={activeOnlineRoom}
            profile={profile}
            uid={authUser.uid}
            dataset={dataset}
            adminUids={adminUids}
            onFinishOnlineMatch={handleFinishOnlineMatch}
            onExitToLobby={() => {
              setActiveOnlineRoom(null);
              setActiveRoomCode(null);
              setView('LOBBY');
            }}
          />
        )}

        {authUser && view === 'MATCHMAKING' && profile && (
          <MatchmakingView
            profile={profile}
            rival={currentRival}
            mode={battleMode}
            targetTier={promotionTargetTier}
            isPlayerGm={isGameMaster}
            onReady={() => setView('BATTLE')}
            onCancel={() => setView('LOBBY')}
          />
        )}

        {authUser && view === 'BATTLE' && profile && (
          <BattleArenaView
            profile={profile}
            rival={currentRival}
            mode={battleMode}
            targetTier={promotionTargetTier}
            dataset={dataset}
            isPlayerGm={isGameMaster}
            onFinishRanked={handleFinishRanked}
            onStartPromotionImmediately={(nextTier) => launchRankedOrPromotion(nextTier)}
            onExitToLobby={() => setView('LOBBY')}
          />
        )}

        {authUser && view === 'PRACTICE' && (
          <PracticeView
            initialStep={practiceStep}
            dataset={dataset}
            onRecordPracticeStats={handleRecordPracticeStats}
            onExit={() => setView('LOBBY')}
          />
        )}

        {authUser && view === 'LEADERBOARD' && profile && (
          <LeaderboardView
            profile={profile}
            classEntries={classEntries}
            adminUids={adminUids}
            season={season}
            onAddClassEntries={handleAddClassEntries}
            onClearClassEntries={handleClearClassEntries}
          />
        )}

        {authUser && view === 'PROFILE' && profile && (
          <ProfileManagerView
            profile={profile}
            uid={authUser.uid}
            dataset={dataset}
            isCustomDataset={isCustomDataset}
            globalBankMeta={globalBankMeta}
            isGameMaster={isGameMaster}
            isSuperGm={isSuperGm}
            adminRoles={adminRoles}
            season={season}
            onUpdateProfile={handleUpdateExistingProfile}
            onEquipTitle={handleEquipTitle}
            onImportDataset={handleImportDataset}
            onResetDataset={handleResetDataset}
            onRefreshAdminState={refreshAdminAndBank}
            onSignOut={handleSignOut}
          />
        )}
      </main>

      {/* Weekly Season Reset Summary Modal */}
      {seasonResetNotice && (
        <div
          className="fixed inset-0 z-50 bg-[#080C16]/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSeasonResetNotice(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-md w-full rounded-2xl bg-[#11182A] border border-orange-500/45 p-6 space-y-4"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-orange-300">
              <Trophy className="w-4 h-4 text-yellow-400" />
              <span>Reset Season Mingguan</span>
            </div>
            <h2 className="font-display font-extrabold text-2xl text-white">
              {seasonResetNotice.newSeasonLabel} Telah Dimulai!
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Peringkat mingguan direset setiap hari Minggu malam pukul 24:00 WIB dan kembali dibuka
              Senin pukul 05:00 WIB. Semua penantang memulai season baru dari divisi Bronze (0 RP).
            </p>

            <div className="rounded-xl bg-[#080C16]/80 border border-white/8 p-4 flex items-center justify-between text-xs sm:text-sm">
              <div>
                <div className="text-slate-400">Capaian {seasonResetNotice.prevSeasonId}</div>
                <div
                  className={`font-display font-bold text-base mt-0.5 ${
                    getDivisionByTier(seasonResetNotice.prevTier).textClass
                  }`}
                >
                  {seasonResetNotice.prevTier} · {getDivisionByTier(seasonResetNotice.prevTier).jpTitle}
                </div>
              </div>
              <div className="text-right font-mono-num">
                <div className="text-slate-400">RP Akhir</div>
                <div className="font-bold text-base text-white mt-0.5">
                  {seasonResetNotice.prevRp} RP
                </div>
              </div>
            </div>

            {season.isCooldown && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-400/35 px-4 py-3 text-xs text-amber-200 flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-300 shrink-0" />
                <span>
                  Saat ini sedang masa Cooldown (00:00–05:00 WIB). Mode Ranked dibuka dalam{' '}
                  <strong className="font-mono-num">{season.countdownText}</strong>.
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={() => setSeasonResetNotice(null)}
              className="min-h-[46px] w-full rounded-xl bg-orange-500 hover:bg-orange-400 text-slate-950 font-display font-bold text-sm cursor-pointer"
            >
              Siap Bertarung!
            </button>
          </div>
        </div>
      )}

      {/* Fixed Thumb-Zone Bottom Navigation Bar (Mobile < md) */}
      {showTopBar && profile && (
        <nav
          aria-label="Navigasi utama ponsel"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#080C16]/95 backdrop-blur-md border-t border-white/10 pb-safe"
        >
          <div className="grid grid-cols-5 h-15 items-center">
            <button
              type="button"
              onClick={() => navigateToView('LOBBY')}
              className={`flex flex-col items-center justify-center min-h-[44px] gap-0.5 transition-colors cursor-pointer ${
                view === 'LOBBY' ? 'text-orange-400' : 'text-slate-400'
              }`}
            >
              <Home className="w-5 h-5" />
              <span className="text-[10px] font-semibold">Lobi</span>
            </button>

            <button
              type="button"
              onClick={() => navigateToView('ROOM_HUB')}
              className={`flex flex-col items-center justify-center min-h-[44px] gap-0.5 transition-colors cursor-pointer ${
                view === 'ROOM_HUB' ? 'text-cyan-400' : 'text-slate-400'
              }`}
            >
              <Swords className="w-5 h-5" />
              <span className="text-[10px] font-semibold">PvP</span>
            </button>

            <button
              type="button"
              onClick={() => navigateToView('PRACTICE')}
              className={`flex flex-col items-center justify-center min-h-[44px] gap-0.5 transition-colors cursor-pointer ${
                view === 'PRACTICE' ? 'text-cyan-400' : 'text-slate-400'
              }`}
            >
              <BookOpen className="w-5 h-5" />
              <span className="text-[10px] font-semibold">Latihan</span>
            </button>

            <button
              type="button"
              onClick={() => navigateToView('LEADERBOARD')}
              className={`flex flex-col items-center justify-center min-h-[44px] gap-0.5 transition-colors cursor-pointer ${
                view === 'LEADERBOARD' ? 'text-orange-400' : 'text-slate-400'
              }`}
            >
              <Trophy className="w-5 h-5" />
              <span className="text-[10px] font-semibold">Rank</span>
            </button>

            <button
              type="button"
              onClick={() => navigateToView('PROFILE')}
              className={`flex flex-col items-center justify-center min-h-[44px] gap-0.5 transition-colors cursor-pointer ${
                view === 'PROFILE' ? 'text-orange-400' : 'text-slate-400'
              }`}
            >
              <UserIcon className="w-5 h-5" />
              <span className="text-[10px] font-semibold">Profil</span>
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}
