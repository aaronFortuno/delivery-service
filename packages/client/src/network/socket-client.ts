import { io, Socket } from 'socket.io-client';
import type { ClientEvents, ServerEvents } from '@delivery/shared';

const SERVER_URL = window.location.hostname === 'localhost'
  ? 'http://localhost:3002'
  : window.location.origin;

let socket: Socket<ServerEvents, ClientEvents> | null = null;

export function getSocket(): Socket<ServerEvents, ClientEvents> {
  if (!socket) {
    socket = io(SERVER_URL, {
      autoConnect: false,
      transports: ['websocket', 'polling'],
    });
  }
  return socket;
}

export function connectSocket(): Promise<void> {
  const s = getSocket();
  return new Promise((resolve, reject) => {
    if (s.connected) {
      resolve();
      return;
    }
    s.connect();
    s.once('connect', () => resolve());
    s.once('connect_error', (err) => reject(err));
  });
}
