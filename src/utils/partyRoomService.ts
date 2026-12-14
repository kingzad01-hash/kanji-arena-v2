import {
  BattleRoom,
  PartyFormat,
  PlayerProfile,
  RoomParticipant,
  RoomStakes,
  RoomTeam,
  RoomVisibility,
  WinnerTeam,
} from '../types/game';
import { apiRequest } from './apiClient';

export const STALE_PARTICIPANT_MS = 18_000;
export const HEARTBEAT_INTERVAL_MS = 5_000;

export function getPartyConfig(mode: PartyFormat): {
  mode: PartyFormat;
  teamSize: number;
  maxPlayers: number;
  label: string;
} {
  if (mode === '2V2') {
    return { mode: '2V2', teamSize: 2, maxPlayers: 4, label: '2v2 Party' };
  }
  if (mode === '4V4') {
    return { mode: '4V4', teamSize: 4, maxPlayers: 8, label: '4v4 Party' };
  }
  return { mode: '1V1', teamSize: 1, maxPlayers: 2, label: '1v1 Duel' };
}

export async function fetchPublicRooms(): Promise<BattleRoom[]> {
  const data = await apiRequest<{ ok: boolean; rooms: BattleRoom[] }>('/api/rooms', {
    method: 'GET',
  });
  return Array.isArray(data.rooms) ? data.rooms : [];
}

export async function fetchRoomState(roomCode: string): Promise<{
  room: BattleRoom | null;
  participants: RoomParticipant[];
}> {
  const cleaned = roomCode.trim().toUpperCase();
  const data = await apiRequest<{
    ok: boolean;
    room: BattleRoom | null;
    participants: RoomParticipant[];
  }>(`/api/rooms?roomCode=${encodeURIComponent(cleaned)}`, {
    method: 'GET',
  });
  return {
    room: data.room ?? null,
    participants: Array.isArray(data.participants) ? data.participants : [],
  };
}

export async function cleanupOrphanedHostRooms(uid: string): Promise<void> {
  if (!uid) return;
  try {
    await apiRequest<{ ok: boolean }>('/api/rooms', {
      method: 'POST',
      body: {
        uid,
        action: 'cleanupOrphanedHost',
      },
    });
  } catch {
    // Best-effort cleanup of prior host rooms
  }
}

export async function createPartyRoom(opts: {
  uid: string;
  profile: PlayerProfile;
  mode: PartyFormat;
  minStep: number;
  maxStep: number;
  stakes: RoomStakes;
  visibility: RoomVisibility;
}): Promise<string> {
  const data = await apiRequest<{ ok: boolean; roomCode: string }>('/api/rooms', {
    method: 'POST',
    body: {
      uid: opts.uid,
      action: 'create',
      mode: opts.mode,
      minStep: opts.minStep,
      maxStep: opts.maxStep,
      stakes: opts.stakes,
      visibility: opts.visibility,
      profile: opts.profile,
    },
  });
  return data.roomCode;
}

export async function joinPartyRoom(opts: {
  roomCode: string;
  uid: string;
  profile: PlayerProfile;
}): Promise<BattleRoom> {
  const cleaned = opts.roomCode.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(cleaned)) {
    throw new Error('Kode Room harus 6 huruf/angka (contoh: K7M9P2).');
  }

  const data = await apiRequest<{ ok: boolean; room: BattleRoom }>('/api/rooms', {
    method: 'POST',
    body: {
      uid: opts.uid,
      action: 'join',
      roomCode: cleaned,
      profile: opts.profile,
    },
  });
  return data.room;
}

export async function switchParticipantTeam(
  roomCode: string,
  uid: string,
  targetTeam: RoomTeam
): Promise<void> {
  await apiRequest<{ ok: boolean }>('/api/rooms', {
    method: 'POST',
    body: {
      uid,
      action: 'switchTeam',
      roomCode,
      targetTeam,
    },
  });
}

export async function sendRoomHeartbeat(
  roomCode: string,
  uid: string,
  isHost: boolean,
  bumpRoomTimestamp: boolean
): Promise<void> {
  try {
    await apiRequest<{ ok: boolean }>('/api/rooms', {
      method: 'POST',
      body: {
        uid,
        action: 'heartbeat',
        roomCode,
        isHost,
        bumpRoomTimestamp,
      },
    });
  } catch {
    // Ignore transient errors during heartbeat
  }
}

export async function startPartyMatch(roomCode: string, uid: string): Promise<number> {
  const data = await apiRequest<{ ok: boolean; questionSeed: number }>('/api/rooms', {
    method: 'POST',
    body: {
      uid,
      action: 'start',
      roomCode,
    },
  });
  return data.questionSeed;
}

export async function submitOnlineAnswerScore(
  roomCode: string,
  uid: string,
  score: number,
  combo: number,
  lastEvent: string
): Promise<void> {
  await apiRequest<{ ok: boolean }>('/api/rooms', {
    method: 'POST',
    body: {
      uid,
      action: 'answer',
      roomCode,
      score,
      combo,
      lastEvent,
    },
  });
}

export async function finishPartyRoom(
  roomCode: string,
  uid: string,
  winnerTeam: WinnerTeam
): Promise<void> {
  await apiRequest<{ ok: boolean }>('/api/rooms', {
    method: 'POST',
    body: {
      uid,
      action: 'finish',
      roomCode,
      winnerTeam,
    },
  });
}

export async function leavePartyRoom(
  roomCode: string,
  uid: string,
  keepalive = false
): Promise<void> {
  try {
    await apiRequest<{ ok: boolean }>('/api/rooms', {
      method: 'POST',
      keepalive,
      body: {
        uid,
        action: 'leave',
        roomCode,
      },
    });
  } catch {
    // Best-effort leave; stale heartbeat cleanup acts as safety net
  }
}

export async function evictStaleLobbyParticipant(
  room: BattleRoom,
  _participants: RoomParticipant[],
  staleTarget: RoomParticipant,
  actingUid: string
): Promise<void> {
  if (room.status !== 'waiting' && room.status !== 'ready') return;
  if (staleTarget.uid === actingUid) return;

  try {
    await apiRequest<{ ok: boolean }>('/api/rooms', {
      method: 'POST',
      body: {
        uid: actingUid,
        action: 'evict',
        roomCode: room.roomCode,
        targetUid: staleTarget.uid,
      },
    });
  } catch {
    // Ignore if another active participant already evicted
  }
}

export async function dissolvePartyRoom(roomCode: string, uid: string): Promise<void> {
  await apiRequest<{ ok: boolean }>('/api/rooms', {
    method: 'POST',
    body: {
      uid,
      action: 'dissolve',
      roomCode,
    },
  });
}

export async function markMatchParticipantOffline(
  roomCode: string,
  actingUid: string,
  targetUid: string,
  keepalive = false
): Promise<void> {
  try {
    await apiRequest<{ ok: boolean }>('/api/rooms', {
      method: 'POST',
      keepalive,
      body: {
        uid: actingUid,
        action: 'markOffline',
        roomCode,
        targetUid,
      },
    });
  } catch {
    // Ignore if already offline or room already finished
  }
}
