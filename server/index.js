// Socket.IO + Express server for multi-user OR simulator sessions.
//
// Each "room" is a shared simulation. A room is identified by a string
// (default: "main"). Anyone hitting "/?room=foo" joins room "foo" and sees
// the same patient state as everyone else in that room in real time.
//
// In production this same server also serves the built Vite app from /dist,
// so one Node process is enough to deploy on Render / Railway / Fly / etc.

import express from 'express';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3001;
const IS_PROD = process.env.NODE_ENV === 'production';

const app = express();
const httpServer = createServer(app);

const io = new SocketIOServer(httpServer, {
  cors: {
    // In dev the Vite app runs on :5173 and connects cross-origin.
    // In prod it's same-origin so this is harmless.
    origin: IS_PROD ? false : ['http://localhost:5173', 'http://127.0.0.1:5173'],
    methods: ['GET', 'POST'],
  },
});

// Last-known state per room so a late joiner gets the current snapshot.
const roomState = new Map(); // roomId -> { patientState, actionLogs, scenario, elapsedSeconds, isRunning }

io.on('connection', (socket) => {
  let joinedRoom = null;

  socket.on('join', ({ room, name }) => {
    const r = (room || 'main').toString().slice(0, 64);
    joinedRoom = r;
    socket.join(r);
    socket.data.name = (name || 'Clinician').toString().slice(0, 40);

    // Send the current snapshot (if any) to the newcomer.
    const snap = roomState.get(r);
    if (snap) socket.emit('snapshot', snap);

    // Tell the rest of the room a user joined.
    const peerCount = io.sockets.adapter.rooms.get(r)?.size || 1;
    io.to(r).emit('presence', { count: peerCount, joined: socket.data.name });
    console.log(`[${r}] ${socket.data.name} joined (${peerCount} in room)`);
  });

  // The "host" (whichever client is driving the sim loop) pushes state ticks.
  socket.on('state', (payload) => {
    if (!joinedRoom) return;
    roomState.set(joinedRoom, { ...(roomState.get(joinedRoom) || {}), ...payload });
    socket.to(joinedRoom).emit('state', payload);
  });

  // Any client can take an action (give meds, intubate, etc.) — broadcast to all.
  socket.on('action', (payload) => {
    if (!joinedRoom) return;
    io.to(joinedRoom).emit('action', { ...payload, by: socket.data.name });
  });

  // Scenario start / reset events.
  socket.on('scenario', (payload) => {
    if (!joinedRoom) return;
    roomState.set(joinedRoom, { ...(roomState.get(joinedRoom) || {}), scenario: payload });
    io.to(joinedRoom).emit('scenario', payload);
  });

  socket.on('reset', () => {
    if (!joinedRoom) return;
    roomState.delete(joinedRoom);
    io.to(joinedRoom).emit('reset');
  });

  socket.on('disconnect', () => {
    if (!joinedRoom) return;
    const peerCount = io.sockets.adapter.rooms.get(joinedRoom)?.size || 0;
    io.to(joinedRoom).emit('presence', { count: peerCount, left: socket.data.name });
    console.log(`[${joinedRoom}] ${socket.data.name} left (${peerCount} remaining)`);
  });
});

// Health check so deploy platforms know we're up.
app.get('/healthz', (_req, res) => res.json({ ok: true, rooms: roomState.size }));

// In production, serve the built Vite app.
if (IS_PROD) {
  const distDir = path.resolve(__dirname, '..', 'dist');
  app.use(express.static(distDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

httpServer.listen(PORT, () => {
  console.log(`Socket.IO server listening on :${PORT} (${IS_PROD ? 'prod' : 'dev'})`);
});
