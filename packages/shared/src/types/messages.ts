import type { PlayerState, RoomState, Mission, PlayerResult, GameConfig } from './game.js';

/** Client → Server events */
export interface ClientEvents {
  'room:create': (data: {
    hostName: string;
  }) => void;

  'room:setLocation': (data: {
    lat: number;
    lon: number;
  }) => void;

  'room:join': (data: {
    roomCode: string;
    playerName: string;
  }) => void;

  'vehicle:select': (data: {
    vehicleId: string;
  }) => void;

  'game:start': (data: { config: GameConfig }) => void;

  'player:update': (data: {
    x: number;
    y: number;
    angle: number;
    speed: number;
  }) => void;

  'game:end': () => void;
}

/** Server → Client events */
export interface ServerEvents {
  'room:created': (data: {
    roomCode: string;
    state: RoomState;
  }) => void;

  'room:joined': (data: {
    playerId: string;
    state: RoomState;
  }) => void;

  'room:playerJoined': (data: {
    player: PlayerState;
  }) => void;

  'room:playerLeft': (data: {
    playerId: string;
  }) => void;

  'map:ready': (data: {
    mapBundleUrl: string;
  }) => void;

  'elevation:progress': (data: {
    batch: number;
    totalBatches: number;
    percent: number;
  }) => void;

  'elevation:ready': (data: {
    elevationUrl: string;
  }) => void;

  'elevation:failed': () => void;

  'game:countdown': (data: {
    seconds: number;
  }) => void;

  'game:started': (data: {
    mission: Mission;
    config: GameConfig;
    startTime: number;
  }) => void;

  'game:state': (data: {
    tick: number;
    elapsedMs: number;
    timeLimitMs: number;
    players: Array<{
      id: string;
      colorIndex: number;
      x: number;
      y: number;
      angle: number;
      speed: number;
      currentCheckpoint: number;
      visitedCheckpoints: number[];
      finished: boolean;
    }>;
  }) => void;

  'checkpoint:reached': (data: {
    playerId: string;
    checkpointIndex: number;
    time: number;
  }) => void;

  'player:finished': (data: {
    playerId: string;
    totalTime: number;
  }) => void;

  'game:ended': (data: {
    results: PlayerResult[];
  }) => void;

  'error': (data: {
    message: string;
  }) => void;
}
