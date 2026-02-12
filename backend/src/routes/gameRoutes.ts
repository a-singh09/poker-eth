import { Router, Request, Response } from "express";
import { GameService } from "../services/GameService";
import type { CreateGameRequest } from "../../../shared/types";

const router: Router = Router();

// Create a new game
router.post("/games", async (req: Request, res: Response) => {
  const {
    hostId,
    hostName,
    name,
    settings,
    hostWalletAddress,
    hostSeatAddress,
    roomId,
    gameAddress,
  } = req.body as CreateGameRequest;

  if (!hostId || !hostName || !name || !settings) {
    return res.status(400).json({ error: "Missing required fields" });
  }

  const result = GameService.createGame(
    hostId,
    hostName,
    name,
    settings,
    hostWalletAddress,
    hostSeatAddress,
    gameAddress,
    roomId, // Pass roomId to use as gameId for on-chain games
  );

  res.status(201).json({
    ...result,
    chain: "base",
  });
});

// Get all active games
router.get("/games", (_req: Request, res: Response) => {
  const games = GameService.getActiveGames();
  res.json(games);
});

// Get a specific game
router.get("/games/:id", (req: Request, res: Response) => {
  const game = GameService.getGame(req.params.id);

  if (!game) {
    return res.status(404).json({ error: "Game not found" });
  }

  res.json({
    id: game.id,
    name: game.name,
    hostId: game.hostId,
    status: game.status,
    playerCount: game.players.length,
    maxPlayers: game.settings.maxPlayers,
    settings: game.settings,
  });
});

export { router as gameRoutes };
