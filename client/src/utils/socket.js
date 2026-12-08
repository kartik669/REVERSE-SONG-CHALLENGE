import { io } from 'socket.io-client';
import { SERVER_URL } from './config.js';

let socketInstance = null;

export function getSocket() {
  if (!socketInstance) {
    socketInstance = io(SERVER_URL || undefined, {
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 500,
      reconnectionDelayMax: 3000,
    });
  }
  return socketInstance;
}

export function emitWithAck(event, payload = {}) {
  const socket = getSocket();
  return new Promise((resolve) => {
    socket.emit(event, payload, (response) => {
      resolve(response || { ok: false, error: 'No response from server.' });
    });
  });
}
