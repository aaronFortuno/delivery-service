import type { Point } from './map.js';

export interface VehicleDefinition {
  id: string;
  name: string;
  /** Base speed in meters per second */
  baseSpeed: number;
  /** Acceleration in m/s² */
  acceleration: number;
  /** Turn speed in radians per second */
  turnSpeed: number;
  /** Multiplier for uphill speed penalty (higher = more penalty) */
  hillPenalty: number;
  /** Multiplier for downhill speed bonus */
  downhillBoost: number;
  /** Visual color */
  color: string;
}

export interface PlayerState {
  id: string;
  name: string;
  vehicleId: string;
  /** Assigned color index — consistent across all clients */
  colorIndex: number;
  position: Point;
  /** Facing angle in radians (0 = east, π/2 = north) */
  angle: number;
  /** Current speed in m/s */
  speed: number;
  /** Index of next checkpoint to reach (legacy, kept for compat) */
  currentCheckpoint: number;
  /** Set of checkpoint indices this player has visited */
  visitedCheckpoints: number[];
  /** Whether the player has finished the mission */
  finished: boolean;
  /** Timestamp when finished (ms since game start) */
  finishTime: number | null;
  /** Timestamps when each checkpoint was reached (ms since game start) */
  checkpointTimes: number[];
}

export interface Checkpoint {
  index: number;
  name: string;
  position: Point;
  /** Radius in meters to trigger collection */
  radius: number;
}

export interface Mission {
  checkpoints: Checkpoint[];
  /** Time limit in seconds (0 = no limit) */
  timeLimit: number;
}

/** Game configuration — set by the host before starting */
export interface GameConfig {
  /** Show satellite orthophoto on terrain */
  showOrtophoto: boolean;
  /** Load and apply elevation data */
  showElevation: boolean;
  /** Show GPS direction arrow pointing to nearest checkpoint */
  showDirectionArrow: boolean;
  /** Where to show other players: 'map' (3D + minimap), 'minimap' (only minimap), 'none' */
  showPlayers: 'map' | 'minimap' | 'none';
  /** Where to show mission checkpoints: 'map' (3D + minimap), 'minimap' (only minimap) */
  showCheckpoints: 'map' | 'minimap';
  /** Number of checkpoints */
  numCheckpoints: number;
  /** Time limit in seconds (0 = no limit) */
  timeLimit: number;
}

export const DEFAULT_GAME_CONFIG: GameConfig = {
  showOrtophoto: true,
  showElevation: true,
  showDirectionArrow: true,
  showPlayers: 'map',
  showCheckpoints: 'map',
  numCheckpoints: 5,
  timeLimit: 600,
};

export type RoomStatus =
  | 'created'
  | 'loading_map'
  | 'lobby'
  | 'vehicle_select'
  | 'playing'
  | 'finished';

export interface RoomState {
  code: string;
  status: RoomStatus;
  hostId: string;
  players: PlayerState[];
  mission: Mission | null;
  /** Elapsed time in ms since game started */
  elapsedTime: number;
  mapCenter: { lat: number; lon: number };
}

export interface PlayerResult {
  playerId: string;
  playerName: string;
  vehicleId: string;
  /** Total distance traveled in meters */
  totalDistance: number;
  /** Total time in ms */
  totalTime: number;
  /** Route taken as array of positions (sampled) */
  route: Point[];
  /** Time to reach each checkpoint */
  checkpointTimes: number[];
  finished: boolean;
}
