import type { MapBundle, VehicleDefinition, Mission, Checkpoint } from '@delivery/shared';
import { VEHICLES, CLIENT_SEND_RATE, distance } from '@delivery/shared';
import { Renderer } from './render/renderer.js';
import type { PlayerRenderData } from './render/renderer.js';
import { loadMapBundle, loadCollisionGrid } from './map/map-loader.js';
import { CollisionMap } from './map/collision-map.js';
import { ElevationMap } from './map/elevation-map.js';
import { InputHandler } from './game/input-handler.js';
import { PlayerController } from './game/player-controller.js';
import { GameStats } from './game/game-stats.js';
import { connectSocket, getSocket } from './network/socket-client.js';
import { StateBuffer } from './network/state-buffer.js';
import { showLobby } from './ui/screens/lobby.js';
import { showResults } from './ui/screens/results.js';
import type { GameConfig } from '@delivery/shared';
import { DEFAULT_GAME_CONFIG } from '@delivery/shared';
import {
  showWaitingRoom,
  showStartButton,
  showMapError,
  updateElevationProgress,
  showElevationReady,
  showElevationFailed,
  updatePlayerList,
  updateLoadingDetail,
  onCancelLoad,
  getGameConfig,
  hideWaitingRoom,
} from './ui/screens/waiting-room.js';

// Game state
let renderer: Renderer;
let map: MapBundle | null = null;
let player: PlayerController | null = null;
let input: InputHandler;
let stats: GameStats;
let lastTime = 0;
let currentVehicle: VehicleDefinition = VEHICLES[0];
let myPlayerId: string = '';

// Consistent color palette — each player gets a unique color based on their index
const PLAYER_COLORS = ['#4CAF50', '#2196F3', '#FF9800', '#E91E63', '#9C27B0', '#00BCD4', '#CDDC39', '#FF5722', '#3F51B5', '#009688'];
let myColorIndex = 0; // set when we know our position in the player list

// Remote players
const remotePlayers = new Map<string, { buffer: StateBuffer; vehicle: VehicleDefinition }>();

// Mission state
let currentMission: Mission | null = null;
let myVisitedCheckpoints: number[] = [];
let myFinished = false;
let gameElapsedMs = 0;
let gameTimeLimitMs = 0;

// Player trail for minimap
const playerTrail: Array<{ x: number; y: number }> = [];

// Game config (set by admin, received from server)
let gameConfig: GameConfig = DEFAULT_GAME_CONFIG;

// Send rate limiter
let lastSendTime = 0;
const sendInterval = 1000 / CLIENT_SEND_RATE;

// Stored map URL for loading when game starts
let pendingMapUrl: string | null = null;

async function init() {
  const container = document.getElementById('game-container')!;
  renderer = new Renderer(container);
  input = new InputHandler();
  stats = new GameStats();

  // Step 1: Lobby — just name + create/join
  const lobbyResult = await showLobby();

  showStatus('Connectant...');

  try {
    await connectSocket();
    const socket = getSocket();

    // Track player list for waiting room UI
    const knownPlayers: Map<string, any> = new Map();

    if (lobbyResult.action === 'create') {
      // === HOST FLOW ===
      socket.emit('room:create', {
        hostName: lobbyResult.playerName,
      });

      const roomData = await waitForEvent<{
        roomCode: string;
        state: { players: any[]; hostId: string; code: string };
      }>(socket, 'room:created');
      myPlayerId = socket.id!;

      // Initialize known players
      for (const p of roomData.state.players) knownPlayers.set(p.id, p);

      hideStatus();

      // Step 2: Waiting room with map picker
      showWaitingRoom(roomData.roomCode, true, roomData.state.players, {
        onLocationConfirmed: (result) => {
          socket.emit('room:setLocation', {
            lat: result.lat,
            lon: result.lon,
          });
          // Setup cancel button — restores map picker
          onCancelLoad(() => {
            showMapError('Càrrega cancel·lada. Tria una altra ubicació.');
          });
        },
        onStartGame: () => {
          const cfg = getGameConfig() ?? DEFAULT_GAME_CONFIG;
          socket.emit('game:start', { config: cfg });
        },
      });

      // Map loading progress feedback
      socket.on('map:progress' as any, (data: { step: string; detail: string }) => {
        updateLoadingDetail(data.detail);
      });

      // When map is ready, show start button
      socket.on('map:ready', (data) => {
        pendingMapUrl = data.mapBundleUrl;
        showStartButton();
      });

    } else {
      // === PLAYER FLOW ===
      socket.emit('room:join', {
        roomCode: lobbyResult.roomCode!,
        playerName: lobbyResult.playerName,
      });

      const joinData = await waitForEvent<{
        playerId: string;
        state: { players: any[]; hostId: string; code: string };
      }>(socket, 'room:joined');
      myPlayerId = joinData.playerId;

      // Initialize known players
      for (const p of joinData.state.players) knownPlayers.set(p.id, p);

      hideStatus();

      // Step 2: Waiting room (no map picker)
      showWaitingRoom(joinData.state.code, false, joinData.state.players, {
        onLocationConfirmed: () => {},
        onStartGame: () => {},
      });

      // Listen for map ready (will be used when game starts)
      socket.on('map:ready', (data) => {
        pendingMapUrl = data.mapBundleUrl;
      });
    }

    // Shared listeners
    let pendingElevationUrl: string | null = null;

    socket.on('room:playerJoined', (data) => {
      knownPlayers.set(data.player.id, data.player);
      updatePlayerList(Array.from(knownPlayers.values()));
    });

    socket.on('room:playerLeft', (data) => {
      knownPlayers.delete(data.playerId);
      updatePlayerList(Array.from(knownPlayers.values()));
      remotePlayers.delete(data.playerId);
    });

    // Host left — room dissolved, reload to go back to lobby
    socket.on('room:dissolved' as any, (data: { message: string }) => {
      alert(data.message);
      window.location.reload();
    });

    socket.on('error', (data) => {
      showMapError(data.message);
    });

    // Elevation progress + data received directly via socket
    let pendingElevationGrid: Float32Array | null = null;

    socket.on('elevation:progress' as any, (data: { batch: number; totalBatches: number; percent: number }) => {
      updateElevationProgress(data.batch, data.totalBatches, data.percent);
      renderer.elevationPercent = data.percent;
    });

    socket.on('elevation:data' as any, (buffer: ArrayBuffer) => {
      pendingElevationGrid = new Float32Array(buffer);
      renderer.elevationPercent = 100;
      showElevationReady();
      // If game already running, apply immediately
      if (player && map) {
        player.setElevationMap(new ElevationMap(pendingElevationGrid, map.meta));
        renderer.applyElevation(pendingElevationGrid, map.meta);
      }
    });

    socket.on('elevation:failed' as any, () => {
      showElevationFailed();
    });

    // When game starts, load map and begin playing
    socket.on('game:started', async (data) => {
      hideWaitingRoom();
      currentMission = data.mission;
      gameConfig = data.config ?? DEFAULT_GAME_CONFIG;
      myVisitedCheckpoints = [];
      myFinished = false;

      if (!pendingMapUrl) {
        showStatus('Esperant dades del mapa...');
        pendingMapUrl = await new Promise<string>((resolve) => {
          socket.once('map:ready', (data) => resolve(data.mapBundleUrl));
        });
      }

      showStatus('Carregant mapa...');

      try {
        const url = new URL(pendingMapUrl, window.location.origin);
        const lat = parseFloat(url.searchParams.get('lat')!);
        const lon = parseFloat(url.searchParams.get('lon')!);
        const radius = parseFloat(url.searchParams.get('radius')!);

        // Load map + collision (fast, required)
        const [mapData, collisionGrid] = await Promise.all([
          loadMapBundle(lat, lon, radius),
          loadCollisionGrid(lat, lon, radius),
        ]);

        map = mapData;
        renderer.cacheBackground(map, gameConfig);

        const collisionMap = new CollisionMap(collisionGrid, map.meta);

        if (!collisionMap.hasAnyWalkable()) {
          showStatus('Aquesta zona no té carrers. Tria una altra ubicació.');
          return;
        }

        // Start game immediately with flat terrain
        player = new PlayerController(currentVehicle, collisionMap);
        player.spawn(0, 0);

        renderer.camera.x = player.x;
        renderer.camera.y = player.y;
        renderer.camera.followRotation = true;
        renderer.camera.zoom = 5;

        // Create checkpoint markers in 3D scene
        if (currentMission && currentMission.checkpoints.length > 0) {
          const minimapOnly = gameConfig.showCheckpoints === 'minimap';
          renderer.createCheckpoints(currentMission.checkpoints, minimapOnly);
        }

        hideStatus();
        stats.start();
        lastTime = performance.now();
        requestAnimationFrame(gameLoop);

        // Apply elevation if already received
        if (pendingElevationGrid) {
          player.setElevationMap(new ElevationMap(pendingElevationGrid, map.meta));
          renderer.applyElevation(pendingElevationGrid, map.meta);
        }

        // Checkpoint events
        socket.on('checkpoint:reached', (cpData) => {
          if (cpData.playerId === myPlayerId) {
            myVisitedCheckpoints = [...myVisitedCheckpoints, cpData.checkpointIndex];
            renderer.updateCheckpoints(myVisitedCheckpoints);
          }
        });

        socket.on('player:finished', (finData) => {
          if (finData.playerId === myPlayerId) {
            myFinished = true;
          }
        });

        // Listen for game state broadcasts
        socket.on('game:state', (data) => {
          gameElapsedMs = data.elapsedMs;
          gameTimeLimitMs = data.timeLimitMs;

          for (const p of data.players) {
            const color = PLAYER_COLORS[p.colorIndex % PLAYER_COLORS.length];

            if (p.id === myPlayerId) {
              myVisitedCheckpoints = p.visitedCheckpoints;
              myFinished = p.finished;
              if (currentVehicle.color !== color) {
                currentVehicle = { ...currentVehicle, color };
              }
              continue;
            }

            let remote = remotePlayers.get(p.id);
            if (!remote) {
              remote = {
                buffer: new StateBuffer(),
                vehicle: { ...VEHICLES[0], color },
              };
              remotePlayers.set(p.id, remote);
            } else if (remote.vehicle.color !== color) {
              remote.vehicle = { ...remote.vehicle, color };
            }
            remote.buffer.push(p.x, p.y, p.angle, p.speed);
          }

          // Clean up disconnected players
          const activeIds = new Set(data.players.map((p) => p.id));
          for (const id of remotePlayers.keys()) {
            if (!activeIds.has(id)) remotePlayers.delete(id);
          }
        });

      } catch (err) {
        showStatus(`Error carregant mapa: ${err}`);
        console.error(err);
      }
    });

    socket.on('game:ended', (data) => {
      showResults(data.results, currentMission?.checkpoints ?? []);
    });

  } catch (err) {
    showStatus(`Error de connexió: ${err}`);
    console.error(err);
  }
}

function gameLoop(now: number) {
  const dt = Math.min((now - lastTime) / 1000, 0.1);
  lastTime = now;

  if (map && player) {
    player.update(input.getState(), dt);
    stats.update(player.x, player.y, player.speed);

    // Send position to server
    if (now - lastSendTime >= sendInterval) {
      const socket = getSocket();
      if (socket.connected) {
        socket.emit('player:update', {
          x: player.x,
          y: player.y,
          angle: player.angle,
          speed: player.speed,
        });
      }
      lastSendTime = now;
    }

    renderer.camera.follow(player.getPosition(), player.angle, dt);

    const players: PlayerRenderData[] = [
      {
        id: myPlayerId,
        x: player.x,
        y: player.y,
        angle: player.angle,
        speed: player.speed,
        vehicle: currentVehicle,
        isLocal: true,
      },
    ];

    // Only show remote players on main map if config allows
    if (gameConfig.showPlayers === 'map') {
      for (const [remoteId, remote] of remotePlayers) {
        const state = remote.buffer.getInterpolated();
        if (state) {
          players.push({
            id: remoteId,
            x: state.x,
            y: state.y,
            angle: state.angle,
            speed: state.speed,
            vehicle: remote.vehicle,
            isLocal: false,
          });
        }
      }
    }

    // Build mission info for HUD
    let missionInfo = undefined;
    if (currentMission && currentMission.checkpoints.length > 0) {
      // Find nearest unvisited checkpoint
      const visited = new Set(myVisitedCheckpoints);
      let nearestCp: Checkpoint | null = null;
      let nearestDist = Infinity;
      for (const cp of currentMission.checkpoints) {
        if (visited.has(cp.index)) continue;
        const d = distance(player.getPosition(), cp.position);
        if (d < nearestDist) {
          nearestDist = d;
          nearestCp = cp;
        }
      }

      // Direction arrow angle (relative to screen up, accounting for camera rotation)
      let nearestAngle = 0;
      if (nearestCp) {
        const worldAngle = Math.atan2(
          nearestCp.position.y - player.y,
          nearestCp.position.x - player.x,
        );
        // Convert to screen angle (camera rotates the view)
        // Convert world angle to screen angle:
        // Screen "up" corresponds to the camera's facing direction (rotation)
        nearestAngle = -(worldAngle - renderer.camera.rotation);
      }

      missionInfo = {
        totalCheckpoints: currentMission.checkpoints.length,
        visitedCount: myVisitedCheckpoints.length,
        nearestName: nearestCp?.name ?? '',
        showDirectionArrow: gameConfig.showDirectionArrow,
        nearestDist,
        nearestAngle,
        timeRemainingMs: gameTimeLimitMs > 0 ? gameTimeLimitMs - gameElapsedMs : 0,
        finished: myFinished,
      };

      // Update checkpoint markers in 3D
      renderer.updateCheckpoints(myVisitedCheckpoints);
    }

    // Save trail point (every ~200ms)
    if (playerTrail.length === 0 || now - lastTime > 0.15) {
      playerTrail.push({ x: player.x, y: player.y });
      if (playerTrail.length > 5000) playerTrail.shift();
    }

    renderer.render(map, players, stats, currentVehicle, player.currentSlope, player.currentElevation, missionInfo);
  }

  requestAnimationFrame(gameLoop);
}

/** Helper to wait for a single socket event */
function waitForEvent<T>(socket: any, event: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const onSuccess = (data: T) => {
      socket.off('error', onError);
      resolve(data);
    };
    const onError = (data: { message: string }) => {
      socket.off(event, onSuccess);
      reject(new Error(data.message));
    };
    socket.once(event, onSuccess);
    socket.once('error', onError);
  });
}

// Status overlay
let statusEl: HTMLDivElement | null = null;

function showStatus(text: string) {
  if (!statusEl) {
    statusEl = document.createElement('div');
    statusEl.style.cssText =
      'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);' +
      'color:#e0e0e0;font:20px system-ui;background:rgba(0,0,0,0.7);' +
      'padding:20px 40px;border-radius:8px;z-index:300;';
    document.body.appendChild(statusEl);
  }
  statusEl.textContent = text;
  statusEl.style.display = 'block';
}

function hideStatus() {
  if (statusEl) statusEl.style.display = 'none';
}

init();
