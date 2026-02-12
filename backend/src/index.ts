import "dotenv/config";
import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import cors from "cors";
import { gameRoutes } from "./routes/gameRoutes";
import { baseTemplateRoutes } from "./routes/baseTemplateRoutes";
import { setupWebSocket } from "./websocket";
import { getBaseOnchainAdapter } from "./services/BaseChainService";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from "../../shared/types";

const app = express();
const httpServer = createServer(app);

const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  cors: {
    origin: true,
    methods: ["GET", "POST"],
  },
});

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.use("/api", gameRoutes);
app.use("/api", baseTemplateRoutes);

// Health check
app.get("/health", (_, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// Setup WebSocket
setupWebSocket(io);

// Setup contract event listeners
async function setupContractListeners() {
  try {
    const adapter = getBaseOnchainAdapter();

    adapter.pokerRead.on(
      "RoomCreated",
      (roomId, creator, buyInMin, buyInMax) => {
        console.log("[Contract Event] RoomCreated:", {
          roomId,
          creator,
          buyInMin: buyInMin.toString(),
          buyInMax: buyInMax.toString(),
        });
      },
    );

    adapter.pokerRead.on("PlayerJoined", (roomId, player, seatIndex, buyIn) => {
      console.log("[Contract Event] PlayerJoined:", {
        roomId,
        player,
        seatIndex,
        buyIn: buyIn.toString(),
      });
    });

    adapter.pokerRead.on("GameStarted", (roomId) => {
      console.log("[Contract Event] GameStarted:", { roomId });
    });

    adapter.pokerRead.on("CardsDealt", (roomId) => {
      console.log("[Contract Event] CardsDealt:", { roomId });
    });

    adapter.pokerRead.on("WinnerDeclared", (roomId, winner, payout) => {
      console.log("[Contract Event] WinnerDeclared:", {
        roomId,
        winner,
        payout: payout.toString(),
      });
    });

    adapter.pokerRead.on("RoomClosed", (roomId) => {
      console.log("[Contract Event] RoomClosed:", { roomId });
    });

    console.log("✓ Contract event listeners initialized");
  } catch (error) {
    console.error("Failed to setup contract listeners:", error);
  }
}

setupContractListeners();

const PORT = process.env.PORT || 3001;

httpServer.listen(PORT, () => {
  console.log(`🃏 Poker server running on http://localhost:${PORT}`);
});

export { io };
