export interface ApiRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

export interface ApiResponse {
  status(code: number): ApiResponse;
  json(payload: unknown): void;
  setHeader(name: string, value: string): void;
}

export function getQueryParam(req: ApiRequest, key: string): string {
  const raw = req.query?.[key];
  if (Array.isArray(raw)) return typeof raw[0] === 'string' ? raw[0].trim() : '';
  return typeof raw === 'string' ? raw.trim() : '';
}

export function getHeader(req: ApiRequest, name: string): string {
  const target = name.toLowerCase();
  for (const [k, v] of Object.entries(req.headers || {})) {
    if (k.toLowerCase() === target) {
      if (Array.isArray(v)) return typeof v[0] === 'string' ? v[0] : '';
      return typeof v === 'string' ? v : '';
    }
  }
  return '';
}

export function parseJsonBody<T = Record<string, unknown>>(req: ApiRequest): T {
  const raw = req.body;
  if (raw && typeof raw === 'object' && !Buffer.isBuffer(raw)) {
    return raw as T;
  }
  if (typeof raw === 'string' && raw.trim()) {
    return JSON.parse(raw) as T;
  }
  if (Buffer.isBuffer(raw) && raw.length > 0) {
    return JSON.parse(raw.toString('utf8')) as T;
  }
  return {} as T;
}

export function sendError(
  res: ApiResponse,
  statusCode: number,
  message: string,
  code?: string
): void {
  res.status(statusCode).json({
    ok: false,
    error: message,
    ...(code ? { code } : {}),
  });
}
