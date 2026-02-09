/**
 * Base scaffolding API client.
 *
 * Task #1 template only:
 * - Uses backend template endpoints.
 * - Real gameplay endpoints are part of task #6.
 */

const API_HOST = import.meta.env.VITE_API_URL || "http://localhost:3001";
const API_BASE = `${API_HOST}/api`;

export interface BaseTemplateStatus {
  configured: boolean;
  chainId: number;
  hasRpcUrl: boolean;
  hasPokerGameAddress: boolean;
  hasPokerTokenAddress: boolean;
  nextTask: string;
}

export const baseApi = {
  async getTemplateStatus(): Promise<BaseTemplateStatus> {
    const response = await fetch(`${API_BASE}/base/template/status`);
    if (!response.ok) throw new Error("Failed to fetch Base template status");
    return response.json();
  },

  async getTemplateTodos(): Promise<{ pending: string[] }> {
    const response = await fetch(`${API_BASE}/base/template/todos`);
    if (!response.ok) throw new Error("Failed to fetch Base template todos");
    return response.json();
  },
};
