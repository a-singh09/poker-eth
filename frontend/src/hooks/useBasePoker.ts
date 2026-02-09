import { useCallback, useEffect, useState } from "react";
import { baseApi, type BaseTemplateStatus } from "../services/baseApi";

/**
 * Base scaffolding hook.
 *
 * Task #1 template only:
 * - Exposes backend/Base readiness.
 * - Contract-call methods are placeholders for task #9.
 */
export function useBasePoker() {
  const [status, setStatus] = useState<BaseTemplateStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshStatus = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const next = await baseApi.getTemplateStatus();
      setStatus(next);
    } catch (err: any) {
      setError(err?.message || "Unknown error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  const createRoom = useCallback(async () => {
    throw new Error("TODO(task#9): implement frontend Base createRoom call");
  }, []);

  const joinRoom = useCallback(async () => {
    throw new Error("TODO(task#9): implement frontend Base joinRoom call");
  }, []);

  const startGame = useCallback(async () => {
    throw new Error("TODO(task#9): implement frontend Base startGame call");
  }, []);

  return {
    status,
    loading,
    error,
    refreshStatus,
    createRoom,
    joinRoom,
    startGame,
  };
}
