import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import path from "path";
import { createServer as createViteServer } from "vite";
import Anthropic from "@anthropic-ai/sdk";
import { registerRecaptchaRoutes } from "./server/recaptcha.ts";

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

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

  // Express middleware
  app.use(express.json());
  // Proxies in front of the app, so req.ip is the visitor rather than a proxy:
  // 3 on Render (Cloudflare plus two of its own), none elsewhere unless
  // TRUST_PROXY_HOPS says so. Trusting more hops than exist lets clients
  // choose their own address.
  const hopsSetting = process.env.TRUST_PROXY_HOPS?.trim();
  const proxyHops = hopsSetting ? Number(hopsSetting) : process.env.RENDER ? 3 : 0;
  app.set("trust proxy", Number.isInteger(proxyHops) && proxyHops >= 0 ? proxyHops : 0);

  // reCAPTCHA Enterprise assessments for protected actions
  registerRecaptchaRoutes(app);

  // API endpoint for Claude scenario generation
  app.post("/api/generate-scenario", async (req, res) => {
    try {
      const { userRequest } = req.body;

      if (!userRequest) {
        return res.status(400).json({ error: "User request is required" });
      }

      const prompt = `You are an AI assistant designed to create immersive medical simulation scenarios for "OR-sim", an anesthesia operating room simulator.

Based on the following instructor request, generate a detailed scenario for medical students.

Format your response as ONLY a valid JSON object (no markdown, no extra text) with these keys:
- title: string (short scenario name)
- description: string (comprehensive overview, up to 1000 characters)
- characters: string[] (key roles involved, e.g., "Patient", "Surgeon", "Circulating Nurse")
- setting: string (where the scenario takes place)
- objectives: string[] (learning goals/challenges)

Example output:
{
  "title": "Difficult Airway Management",
  "description": "A 65-year-old male patient with obesity and limited neck mobility presents for elective surgery. Anesthesia induction reveals a difficult airway with limited mouth opening. Trainees must quickly assess the situation, prepare alternative airway equipment, and manage the patient safely.",
  "characters": ["Anesthesiologist", "Surgeon", "Surgical Nurse", "Patient (65M, obese)"],
  "setting": "Operating Room, General Surgery Suite",
  "objectives": ["Assess airway difficulty", "Prepare backup equipment", "Communicate with surgical team", "Manage emergency intubation"]
}

Instructor Request: "${userRequest}"

Generate the scenario now. Respond ONLY with valid JSON:`;

      const message = await anthropic.messages.create({
        model: "claude-3-5-sonnet-20241022",
        max_tokens: 1024,
        messages: [
          {
            role: "user",
            content: prompt,
          },
        ],
      });

      const responseText = message.content[0].type === 'text' ? message.content[0].text : '';
      
      // Clean up any markdown formatting
      const jsonString = responseText
        .replace(/```json\n?/g, '')
        .replace(/```\n?/g, '')
        .trim();

      const scenario = JSON.parse(jsonString);

      res.json({ success: true, scenario });
    } catch (error) {
      console.error("Error generating scenario:", error);
      res.status(500).json({
        error: "Failed to generate scenario",
        details: error instanceof Error ? error.message : String(error),
      });
    }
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
