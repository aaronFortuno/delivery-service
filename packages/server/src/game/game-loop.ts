import { Server } from 'socket.io';
import { TICK_RATE, CHECKPOINT_RADIUS, distance } from '@delivery/shared';
import type { Room } from './room-manager.js';

const activeLoops = new Map<string, ReturnType<typeof setInterval>>();

/**
 * Start the game loop: broadcasts state, detects checkpoints, manages timer.
 */
export function startGameLoop(io: Server, room: Room): void {
  if (activeLoops.has(room.code)) return;

  const interval = setInterval(() => {
    if (room.status !== 'playing') {
      stopGameLoop(room.code);
      return;
    }

    const now = Date.now();
    const elapsedMs = room.gameStartTime ? now - room.gameStartTime : 0;
    const mission = room.mission;

    // === Checkpoint detection ===
    if (mission && mission.checkpoints.length > 0) {
      for (const p of room.players.values()) {
        if (p.finished) continue;

        for (const cp of mission.checkpoints) {
          // Skip already visited
          if (p.visitedCheckpoints.includes(cp.index)) continue;

          const d = distance(p.position, cp.position);
          if (d <= CHECKPOINT_RADIUS) {
            // Checkpoint reached!
            p.visitedCheckpoints.push(cp.index);
            p.checkpointTimes.push(elapsedMs);
            p.currentCheckpoint = p.visitedCheckpoints.length;

            io.to(room.code).emit('checkpoint:reached', {
              playerId: p.id,
              checkpointIndex: cp.index,
              time: elapsedMs,
            });

            console.log(`Player ${p.name} reached checkpoint ${cp.index} "${cp.name}" at ${(elapsedMs / 1000).toFixed(1)}s`);

            // All checkpoints visited?
            if (p.visitedCheckpoints.length >= mission.checkpoints.length) {
              p.finished = true;
              p.finishTime = elapsedMs;
              io.to(room.code).emit('player:finished', {
                playerId: p.id,
                totalTime: elapsedMs,
              });
              console.log(`Player ${p.name} FINISHED in ${(elapsedMs / 1000).toFixed(1)}s`);
            }
          }
        }
      }

      // Check if ALL players finished
      const allFinished = [...room.players.values()].every((p) => p.finished);
      if (allFinished) {
        room.status = 'finished';
        emitGameEnded(io, room);
        stopGameLoop(room.code);
        return;
      }
    }

    // === Time limit check ===
    if (mission && mission.timeLimit > 0) {
      const timeLimitMs = mission.timeLimit * 1000;
      if (elapsedMs >= timeLimitMs) {
        console.log(`Time limit reached for room ${room.code}`);
        room.status = 'finished';
        emitGameEnded(io, room);
        stopGameLoop(room.code);
        return;
      }
    }

    // === Broadcast state ===
    const players: Array<{
      id: string;
      colorIndex: number;
      x: number;
      y: number;
      angle: number;
      speed: number;
      currentCheckpoint: number;
      visitedCheckpoints: number[];
      finished: boolean;
    }> = [];

    for (const p of room.players.values()) {
      players.push({
        id: p.id,
        colorIndex: p.colorIndex,
        x: p.position.x,
        y: p.position.y,
        angle: p.angle,
        speed: p.speed,
        currentCheckpoint: p.currentCheckpoint,
        visitedCheckpoints: p.visitedCheckpoints,
        finished: p.finished,
      });
    }

    io.to(room.code).emit('game:state', {
      tick: now,
      players,
      elapsedMs,
      timeLimitMs: mission ? mission.timeLimit * 1000 : 0,
    });
  }, 1000 / TICK_RATE);

  activeLoops.set(room.code, interval);
}

function emitGameEnded(io: Server, room: Room): void {
  const results = [...room.players.values()].map((p) => ({
    playerId: p.id,
    playerName: p.name,
    vehicleId: p.vehicleId,
    totalDistance: calculateRouteDistance(room.routes.get(p.id) ?? []),
    totalTime: p.finishTime ?? (room.gameStartTime ? Date.now() - room.gameStartTime : 0),
    route: (room.routes.get(p.id) ?? []).map((r) => ({ x: r.x, y: r.y })),
    checkpointTimes: p.checkpointTimes,
    finished: p.finished,
  }));

  io.to(room.code).emit('game:ended', { results });
}

function calculateRouteDistance(route: Array<{ x: number; y: number }>): number {
  let total = 0;
  for (let i = 1; i < route.length; i++) {
    const dx = route[i].x - route[i - 1].x;
    const dy = route[i].y - route[i - 1].y;
    total += Math.sqrt(dx * dx + dy * dy);
  }
  return total;
}

export function stopGameLoop(roomCode: string): void {
  const interval = activeLoops.get(roomCode);
  if (interval) {
    clearInterval(interval);
    activeLoops.delete(roomCode);
  }
}
