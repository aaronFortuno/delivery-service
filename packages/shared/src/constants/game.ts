/** Server tick rate in Hz */
export const TICK_RATE = 20;

/** Client sends position updates at this rate in Hz */
export const CLIENT_SEND_RATE = 20;

/** Maximum players per room */
export const MAX_PLAYERS = 30;

/** Default mission checkpoint count */
export const DEFAULT_CHECKPOINTS = 5;

/** Radius in meters to trigger checkpoint collection */
export const CHECKPOINT_RADIUS = 8;

/** Default time limit in seconds (0 = no limit) */
export const DEFAULT_TIME_LIMIT = 600; // 10 minutes

/** Room code length */
export const ROOM_CODE_LENGTH = 5;

/**
 * Game speed multiplier — scales all vehicle speeds.
 * Real-world speeds feel too slow for gameplay;
 * 3x makes movement snappy while keeping map scale realistic.
 */
export const GAME_SPEED = 3;

/** Map data density thresholds for adaptive radius */
export const MAP_MIN_RADIUS = 500;
export const MAP_MAX_RADIUS = 3000;
export const MAP_TARGET_DATA_SIZE = 2_000_000; // 2MB target
