import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import path from "path";
import { createServer as createViteServer } from "vite";

async function startServer() {
  const app = express();
  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"]
    }
  });

  const PORT = 3000;

  // Track room state for new joiners
  const roomState = new Map<string, {
    patientState?: unknown;
    scenario?: unknown;
    elapsedSeconds?: number;
    isRunning?: boolean;
    hostId?: string;
  }>();

  io.on("connection", (socket) => {
    console.log("Client connected:", socket.id);

    socket.on("join", ({ room, name }) => {
      socket.join(room);
      console.log(`${name} joined room: ${room}`);

      let state = roomState.get(room);
      if (!state) {
        state = { isRunning: false, hostId: socket.id };
        roomState.set(room, state);
      } else if (!state.hostId) {
        state.hostId = socket.id;
      }

      // Send current snapshot to the new joiner
      socket.emit("snapshot", {
        ...state,
        isHostTaken: state.hostId !== socket.id
      });

      // Broadcast presence
      const clients = io.sockets.adapter.rooms.get(room);
      io.to(room).emit("presence", {
        count: clients ? clients.size : 1,
        joined: name
      });
    });

    socket.on("state", (payload) => {
      const rooms = Array.from(socket.rooms).filter(r => r !== socket.id);
      rooms.forEach(room => {
        const state = roomState.get(room);
        if (state && state.hostId === socket.id) {
          state.patientState = payload.patientState;
          state.elapsedSeconds = payload.elapsedSeconds;
          state.isRunning = payload.isRunning;
          // Relay state to viewers
          socket.to(room).emit("state", payload);
        }
      });
    });

    socket.on("scenario", (scenario) => {
      const rooms = Array.from(socket.rooms).filter(r => r !== socket.id);
      rooms.forEach(room => {
        const state = roomState.get(room);
        if (state && state.hostId === socket.id) {
          state.scenario = scenario;
          socket.to(room).emit("scenario", scenario);
        }
      });
    });

    socket.on("action", (action) => {
      const rooms = Array.from(socket.rooms).filter(r => r !== socket.id);
      rooms.forEach(room => {
        const state = roomState.get(room);
        if (state && state.hostId) {
          // Forward action to the host
          io.to(state.hostId).emit("action", { ...action, by: socket.id });
        }
      });
    });

    socket.on("reset", () => {
      const rooms = Array.from(socket.rooms).filter(r => r !== socket.id);
      rooms.forEach(room => {
        const state = roomState.get(room);
        if (state && state.hostId === socket.id) {
          state.patientState = undefined;
          state.scenario = undefined;
          state.isRunning = false;
          state.elapsedSeconds = 0;
          socket.to(room).emit("reset");
        }
      });
    });

    socket.on("disconnecting", () => {
      socket.rooms.forEach(room => {
        if (room !== socket.id) {
          const state = roomState.get(room);
          if (state && state.hostId === socket.id) {
            // Find a new host if possible
            const clients = Array.from(io.sockets.adapter.rooms.get(room) || []);
            const nextHost = clients.find(id => id !== socket.id);
            state.hostId = nextHost;
          }
          const clients = io.sockets.adapter.rooms.get(room);
          socket.to(room).emit("presence", {
            count: clients ? clients.size - 1 : 0,
            left: socket.id
          });
        }
      });
    });

    socket.on("disconnect", () => {
      console.log("Client disconnected:", socket.id);
    });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
