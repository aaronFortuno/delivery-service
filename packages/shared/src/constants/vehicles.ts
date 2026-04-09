import type { VehicleDefinition } from '../types/game.js';
import { GAME_SPEED } from './game.js';

export const VEHICLES: VehicleDefinition[] = [
  {
    id: 'bicycle',
    name: 'Bicicleta',
    baseSpeed: 5.5 * GAME_SPEED,       // ~60 km/h in-game
    acceleration: 8.0 * GAME_SPEED,
    turnSpeed: 4.0,
    hillPenalty: 2.5,
    downhillBoost: 1.8,
    color: '#4CAF50',
  },
  {
    id: 'ebike',
    name: 'Bici elèctrica',
    baseSpeed: 7.0 * GAME_SPEED,       // ~75 km/h in-game
    acceleration: 9.0 * GAME_SPEED,
    turnSpeed: 3.5,
    hillPenalty: 1.0,
    downhillBoost: 1.2,
    color: '#2196F3',
  },
  {
    id: 'scooter',
    name: 'Scooter',
    baseSpeed: 8.3 * GAME_SPEED,       // ~90 km/h in-game
    acceleration: 10.0 * GAME_SPEED,
    turnSpeed: 3.0,
    hillPenalty: 0.8,
    downhillBoost: 0.5,
    color: '#FF9800',
  },
  {
    id: 'skateboard',
    name: 'Monopatí',
    baseSpeed: 4.0 * GAME_SPEED,       // ~43 km/h in-game
    acceleration: 6.0 * GAME_SPEED,
    turnSpeed: 5.0,
    hillPenalty: 3.0,
    downhillBoost: 2.5,
    color: '#E91E63',
  },
];
