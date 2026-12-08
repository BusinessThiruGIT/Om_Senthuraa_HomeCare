// Client for the Apps Script API. POST with text/plain is a "simple" CORS request (no preflight),
// which is what Apps Script web apps support.
export const API_URL = process.env.NEXT_PUBLIC_API_URL || '';

export class ApiError extends Error {
  code: string;
  data: Record<string, unknown>;
  constructor(code: string, message: string, data: Record<string, unknown> = {}) { super(message); this.code = code; this.data = data; }
}

export function newRequestId() {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export async function api<T = unknown>(action: string, payload: object = {}, opts: { token?: string; requestId?: string; mutating?: boolean } = {}): Promise<T> {
  if (!API_URL) throw new ApiError('OFFLINE', 'The store service is not configured.');
  const body = JSON.stringify({ action, payload, token: opts.token, requestId: opts.requestId || (opts.mutating ? newRequestId() : undefined) });
  let res: Response;
  try {
    res = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body, redirect: 'follow' });
  } catch {
    throw new ApiError('NETWORK', 'Could not reach the store. Check your internet connection and try again.');
  }
  let json: { ok: boolean; data?: T; error?: { code: string; message: string; [k: string]: unknown } };
  try { json = await res.json(); } catch { throw new ApiError('NETWORK', 'The store sent an unexpected response. Please try again.'); }
  if (!json.ok) {
    const { code = 'ERROR', message = 'Something went wrong.', ...rest } = json.error || ({} as never);
    throw new ApiError(code, message, rest);
  }
  return json.data as T;
}
