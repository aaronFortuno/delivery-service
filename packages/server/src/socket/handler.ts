import { Server, Socket } from 'socket.io';
import type { PlayerState } from '@delivery/shared';
import {
  createRoom,
  getRoom,
  deleteRoom,
  addPlayer,
  removePlayer,
  getPlayersArray,
  recordPosition,
} from '../game/room-manager.js';
import { startGameLoop, stopGameLoop } from '../game/game-loop.js';
import { processMap } from '../map/map-processor.js';
import { getCachedMap, setCachedMap } from '../map/map-cache.js';
import { fetchElevationGrid } from '../map/elevation-fetcher.js';
import { getCachedElevation, setCachedElevation } from '../map/elevation-cache.js';
import { estimateRadius } from '../map/density-analyzer.js';
import { generateMission } from '../game/mission-generator.js';

/** Track which room each socket is in */
const socketRooms = new Map<string, string>();
/** Auto-incrementing color index per room */
const roomColorCounters = new Map<string, number>();

function makePlayerState(id: string, name: string, colorIndex: number): PlayerState {
  return {
    id,
    name,
    vehicleId: 'bicycle',
    colorIndex,
    position: { x: 0, y: 0 },
    angle: Math.PI / 2,
    speed: 0,
    currentCheckpoint: 0,
    visitedCheckpoints: [],
    finished: false,
    finishTime: null,
    checkpointTimes: [],
  };
}

export function setupSocketHandlers(io: Server): void {
  io.on('connection', (socket: Socket) => {
    console.log(`Client connected: ${socket.id}`);

    // === CREATE ROOM (no location yet — host picks it in the waiting room) ===
    socket.on('room:create', (data: { hostName: string }) => {
      const room = createRoom(socket.id);
      roomColorCounters.set(room.code, 0);

      const colorIdx = roomColorCounters.get(room.code)!;
      roomColorCounters.set(room.code, colorIdx + 1);
      const player = makePlayerState(socket.id, data.hostName, colorIdx);
      addPlayer(room, player);

      socket.join(room.code);
      socketRooms.set(socket.id, room.code);

      socket.emit('room:created', {
        roomCode: room.code,
        state: {
          code: room.code,
          status: room.status,
          hostId: room.hostId,
          players: getPlayersArray(room),
          mission: null,
          elapsedTime: 0,
          mapCenter: { lat: 0, lon: 0 },
        },
      });
    });

    // === SET LOCATION (host only, from map picker) ===
    socket.on('room:setLocation', async (data: { lat: number; lon: number }) => {
      const roomCode = socketRooms.get(socket.id);
      if (!roomCode) return;
      const room = getRoom(roomCode);
      if (!room || room.hostId !== socket.id) return;

      // Analyze density to determine optimal radius
      const autoRadius = await estimateRadius(data.lat, data.lon);
      room.mapRequest = { lat: data.lat, lon: data.lon, radius: autoRadius };

      const { lat, lon, radius } = room.mapRequest;
      console.log(`Host set location: (${lat}, ${lon}), radius=${radius}m (auto), processing map...`);

      // Step 1: Load map with progress feedback
      io.to(room.code).emit('map:progress' as any, { step: 'density', detail: `Radi adaptat: ${radius}m` });

      const emitProgress = (detail: string) => {
        io.to(room.code).emit('map:progress' as any, { step: 'loading', detail });
      };

      let processed = getCachedMap(lat, lon, radius);
      if (processed) {
        emitProgress('Mapa des de cache!');
      } else {
        for (let attempt = 1; attempt <= 2; attempt++) {
          try {
            if (attempt > 1) emitProgress(`Reintentant... (intent ${attempt})`);
            processed = await processMap(lat, lon, radius, emitProgress);
            setCachedMap(lat, lon, radius, processed);
            break;
          } catch (err) {
            console.error(`Map processing attempt ${attempt} failed:`, err);
            if (attempt === 2) {
              socket.emit('error', { message: 'No s\'ha pogut carregar el mapa. Tots els servidors han fallat. Prova una altra ubicació.' });
              return;
            }
          }
        }
      }

      room.processedMap = processed!;
      io.to(room.code).emit('map:ready', {
        mapBundleUrl: `/api/map?lat=${lat}&lon=${lon}&radius=${radius}`,
      });

      // Step 2: Load elevation in background with progress
      const cachedElev = getCachedElevation(lat, lon, radius);
      if (cachedElev) {
        // Send cached grid immediately
        io.to(room.code).emit('elevation:progress' as any, { batch: 1, totalBatches: 1, percent: 100 });
        io.to(room.code).emit('elevation:data' as any, Buffer.from(cachedElev.grid.buffer));
      } else {
        let lastSentBatch = 0;
        fetchElevationGrid(lat, lon, radius, 20, (progress) => {
          io.to(room.code).emit('elevation:progress' as any, {
            batch: progress.batch,
            totalBatches: progress.totalBatches,
            percent: progress.percent,
          });
        }).then((elevation) => {
          setCachedElevation(lat, lon, radius, elevation);

          const r = getRoom(room.code);
          if (!r) return;

          // Send full grid via socket (no HTTP round-trip needed)
          io.to(room.code).emit('elevation:data' as any, Buffer.from(elevation.grid.buffer));
        }).catch(() => {
          io.to(room.code).emit('elevation:failed' as any);
        });
      }
    });

    // === JOIN ROOM ===
    socket.on('room:join', (data: { roomCode: string; playerName: string }) => {
      const room = getRoom(data.roomCode);

      if (!room) {
        socket.emit('error', { message: 'Room not found' });
        return;
      }
      if (room.status !== 'lobby') {
        socket.emit('error', { message: 'Game already in progress' });
        return;
      }

      const colorIdx = roomColorCounters.get(room.code) ?? room.players.size;
      roomColorCounters.set(room.code, colorIdx + 1);
      const player = makePlayerState(socket.id, data.playerName, colorIdx);
      if (!addPlayer(room, player)) {
        socket.emit('error', { message: 'Room is full' });
        return;
      }

      socket.join(room.code);
      socketRooms.set(socket.id, room.code);

      socket.emit('room:joined', {
        playerId: socket.id,
        state: {
          code: room.code,
          status: room.status,
          hostId: room.hostId,
          players: getPlayersArray(room),
          mission: null,
          elapsedTime: 0,
          mapCenter: room.mapRequest
            ? { lat: room.mapRequest.lat, lon: room.mapRequest.lon }
            : { lat: 0, lon: 0 },
        },
      });

      // Notify others
      socket.to(room.code).emit('room:playerJoined', { player });

      // If map is already ready, send the URL
      if (room.processedMap && room.mapRequest) {
        const { lat, lon, radius } = room.mapRequest;
        socket.emit('map:ready', {
          mapBundleUrl: `/api/map?lat=${lat}&lon=${lon}&radius=${radius}`,
        });
      }
    });

    // === SELECT VEHICLE ===
    socket.on('vehicle:select', (data: { vehicleId: string }) => {
      const roomCode = socketRooms.get(socket.id);
      if (!roomCode) return;
      const room = getRoom(roomCode);
      if (!room) return;

      const player = room.players.get(socket.id);
      if (player) {
        player.vehicleId = data.vehicleId;
      }
    });

    // === START GAME (host only) ===
    socket.on('game:start', (data: { config?: any } = {}) => {
      const roomCode = socketRooms.get(socket.id);
      if (!roomCode) return;
      const room = getRoom(roomCode);
      if (!room || room.hostId !== socket.id) return;
      if (!room.processedMap) {
        socket.emit('error', { message: 'Map not ready yet' });
        return;
      }

      const config = data?.config ?? {};

      // Generate mission from map POIs with admin-configured checkpoint count
      const numCp = config.numCheckpoints ?? 5;
      const timeLimit = config.timeLimit ?? 600;
      const mission = generateMission(room.processedMap.bundle.pois, numCp, timeLimit);
      room.mission = mission;

      // Reset all players for game start
      for (const p of room.players.values()) {
        p.visitedCheckpoints = [];
        p.checkpointTimes = [];
        p.currentCheckpoint = 0;
        p.finished = false;
        p.finishTime = null;
      }

      room.status = 'playing';
      room.gameStartTime = Date.now();

      io.to(room.code).emit('game:started', {
        mission,
        config,
        startTime: room.gameStartTime,
      });

      startGameLoop(io, room);
    });

    // === PLAYER POSITION UPDATE ===
    socket.on('player:update', (data: { x: number; y: number; angle: number; speed: number }) => {
      const roomCode = socketRooms.get(socket.id);
      if (!roomCode) return;
      const room = getRoom(roomCode);
      if (!room || room.status !== 'playing') return;

      const player = room.players.get(socket.id);
      if (player) {
        player.position.x = data.x;
        player.position.y = data.y;
        player.angle = data.angle;
        player.speed = data.speed;

        recordPosition(room, socket.id, data.x, data.y);
      }
    });

    // === END GAME (host only) ===
    socket.on('game:end', () => {
      const roomCode = socketRooms.get(socket.id);
      if (!roomCode) return;
      const room = getRoom(roomCode);
      if (!room || room.hostId !== socket.id) return;

      room.status = 'finished';
      stopGameLoop(room.code);

      io.to(room.code).emit('game:ended', { results: [] });
    });

    // === DISCONNECT ===
    socket.on('disconnect', () => {
      console.log(`Client disconnected: ${socket.id}`);
      const roomCode = socketRooms.get(socket.id);
      if (!roomCode) return;

      const room = getRoom(roomCode);
      if (room) {
        const wasHost = room.hostId === socket.id;
        removePlayer(room, socket.id);

        if (wasHost) {
          // Host left — dissolve the room, kick all players
          console.log(`Host left room ${room.code}, dissolving`);
          io.to(room.code).emit('room:dissolved' as any, {
            message: 'L\'administrador ha abandonat la sala.',
          });
          // Disconnect all remaining sockets from the room
          for (const playerId of room.players.keys()) {
            socketRooms.delete(playerId);
          }
          stopGameLoop(room.code);
          deleteRoom(room.code);
        } else {
          io.to(room.code).emit('room:playerLeft', { playerId: socket.id });
        }
      }
      socketRooms.delete(socket.id);
    });
  });
}
