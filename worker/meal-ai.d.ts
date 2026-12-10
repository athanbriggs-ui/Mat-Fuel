export interface LogRow { id: string; name: string; updated: string; data: string }
export interface LogStore {
  put(row: LogRow): Promise<boolean>;
  remove(id: string): Promise<void>;
  all(): Promise<LogRow[]>;
  linkPut(id: string, data: string): Promise<string | null>;
  linkGet(id: string): Promise<{ updated: string; data: string } | null>;
  linkRemove(id: string): Promise<void>;
  teamGet(): Promise<{ updated: string; data: string } | null>;
  teamPut(data: string): Promise<string>;
  teamRemove(): Promise<void>;
}
declare const worker: {
  fetch(req: Request, env: Record<string, unknown>, ctx?: unknown, fetcher?: typeof fetch): Promise<Response>;
};
export default worker;
export function readRequest(b: unknown): any;
export function buildPrompt(req: any): string;
export function cleanAnswer(answer: unknown, req: any): Record<string, any[]>;
export const SCHEMA: unknown;
export function readEstimate(b: unknown): any;
export function estimatePrompt(req: any): string;
export function cleanEstimate(answer: unknown, fallbackName?: string): { name: string; lines: string[]; P: number; C: number; F: number } | null;
export function memoryStore(): LogStore;
export function readSync(b: unknown, raw: string): LogRow | { error: string };
export const PANTRY_SCHEMA: unknown;
export function readPantry(b: unknown): { text: string; images: { mime: string; data: string }[] } | { error: string };
export function pantryPrompt(q: { text: string; images: unknown[] }): string;
export function cleanPantry(answer: unknown): { name: string; category: string; amount?: string }[];
export function usdaFood(f: unknown, detail?: unknown): { name: string; brand: string; upc: string; fdcId: number; serving: string; label?: { P: number; C: number; F: number; kcal: number } };
export function linkCode(v: unknown): string;
export function readLink(b: unknown): { code: string; data: string } | { error: string };
export function thinkingFor(model: string): { thinkingBudget: number } | { thinkingLevel: string } | null;
export function modelsToTry(env: Record<string, unknown>): string[];
export function readTeamSched(x: unknown): any;
