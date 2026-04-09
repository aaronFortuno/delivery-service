import type { RoomStatus, PlayerState, Mission } from '@delivery/shared';
import { ROOM_CODE_LENGTH, MAX_PLAYERS } from '@delivery/shared';
import type { ProcessedMap } from '../map/map-processor.js';

export interface Room {
  code: string;
  status: RoomStatus;
  hostId: string;
  players: Map<string, PlayerState>;
  mapRequest: { lat: number; lon: number; radius: number } | null;
  processedMap: ProcessedMap | null;
  mission: Mission | null;
  gameStartTime: number | null;
  routes: Map<string, Array<{ x: number; y: number; t: number }>>;
}

const rooms = new Map<string, Room>();

function generateCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no ambiguous chars
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function createRoom(hostId: string): Room {
  let code = generateCode();
  while (rooms.has(code)) {
    code = generateCode();
  }

  const room: Room = {
    code,
    status: 'lobby',
    hostId,
    players: new Map(),
    mapRequest: null,
    processedMap: null,
    mission: null,
    gameStartTime: null,
    routes: new Map(),
  };

  rooms.set(code, room);
  return room;
}

export function getRoom(code: string): Room | undefined {
  return rooms.get(code.toUpperCase());
}

export function deleteRoom(code: string): void {
  rooms.delete(code);
}

export function addPlayer(room: Room, player: PlayerState): boolean {
  if (room.players.size >= MAX_PLAYERS) return false;
  room.players.set(player.id, player);
  room.routes.set(player.id, []);
  return true;
}

export function removePlayer(room: Room, playerId: string): void {
  room.players.delete(playerId);
  room.routes.delete(playerId);

  // If host left and there are still players, transfer host
  if (room.hostId === playerId && room.players.size > 0) {
    room.hostId = room.players.keys().next().value!;
  }

  // Delete empty rooms
  if (room.players.size === 0) {
    rooms.delete(room.code);
  }
}

export function getPlayersArray(room: Room): PlayerState[] {
  return Array.from(room.players.values());
}

export function recordPosition(room: Room, playerId: string, x: number, y: number): void {
  const route = room.routes.get(playerId);
  if (route) {
    const t = room.gameStartTime ? Date.now() - room.gameStartTime : 0;
    // Sample every ~250ms worth of updates to avoid huge arrays
    const last = route[route.length - 1];
    if (!last || t - last.t > 250) {
      route.push({ x, y, t });
    }
  }
}
