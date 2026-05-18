// Socket.IO client singleton.
//
// The server URL is configurable via VITE_SOCKET_URL. If omitted, we connect
// to the same origin that served the page (which is what happens in
// production where Express serves the built app and Socket.IO together).
//
// Room is read from the URL query string (?room=foo) so users can share a
// link and end up in the same shared OR session. Default room is "main".

import { io, Socket } from 'socket.io-client';

let socket: Socket | null = null;

export function getRoomFromUrl(): string {
  if (typeof window === 'undefined') return 'main';
  const params = new URLSearchParams(window.location.search);
  return (params.get('room') || 'main').slice(0, 64);
}

export function getDisplayName(): string {
  if (typeof window === 'undefined') return 'Clinician';
  const params = new URLSearchParams(window.location.search);
  const fromUrl = params.get('name');
  if (fromUrl) return fromUrl.slice(0, 40);
  const fromStorage = window.localStorage.getItem('or-sim-name');
  if (fromStorage) return fromStorage;
  const fallback = `Clinician-${Math.floor(Math.random() * 1000)}`;
  window.localStorage.setItem('or-sim-name', fallback);
  return fallback;
}

export function getSocket(): Socket {
  if (socket) return socket;

  const url = import.meta.env.VITE_SOCKET_URL as string | undefined;
  socket = url ? io(url, { transports: ['websocket', 'polling'] })
              : io({ transports: ['websocket', 'polling'] }); // same-origin

  socket.on('connect', () => {
    console.log('[socket] connected', socket?.id);
    socket?.emit('join', { room: getRoomFromUrl(), name: getDisplayName() });
  });

  socket.on('disconnect', (reason) => {
    console.log('[socket] disconnected', reason);
  });

  return socket;
}

export function shareableLink(): string {
  if (typeof window === 'undefined') return '';
  const url = new URL(window.location.href);
  if (!url.searchParams.has('room')) {
    url.searchParams.set('room', getRoomFromUrl());
  }
  return url.toString();
}
