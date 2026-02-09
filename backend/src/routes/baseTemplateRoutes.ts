import { Router, Request, Response } from "express";
import { getBaseRuntimeConfig, isBaseConfigured } from "../services/BaseChainService";

const router: Router = Router();

/**
 * Task #1 scaffolding route:
 * reports Base wiring status and expected env shape.
 */
router.get("/base/template/status", (_req: Request, res: Response) => {
  const cfg = getBaseRuntimeConfig();
  res.json({
    configured: isBaseConfigured(),
    chainId: cfg.chainId,
    hasRpcUrl: Boolean(cfg.rpcUrl),
    hasPokerGameAddress: Boolean(cfg.pokerGameAddress),
    hasPokerTokenAddress: Boolean(cfg.pokerTokenAddress),
    nextTask: "task#5 integrate actual contract calls",
  });
});

router.get("/base/template/todos", (_req: Request, res: Response) => {
  res.json({
    pending: [
      "Implement createRoom/joinRoom/startGame/processAllCards contract writes",
      "Implement settleGame/closeRoom contract writes",
      "Hook task#6 API routes to call BaseChainService",
      "Wire frontend Base hooks to these API endpoints",
    ],
  });
});

export { router as baseTemplateRoutes };
