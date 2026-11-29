/** Small helpers for consistent JSON error responses. */

export class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
  }
}

export function badRequest(message: string): never {
  throw new HttpError(400, message);
}

export function unauthorized(message = 'Authentication required'): never {
  throw new HttpError(401, message);
}

export function forbidden(message = 'You are not allowed to perform this action'): never {
  throw new HttpError(403, message);
}

export function notFound(message = 'Not found'): never {
  throw new HttpError(404, message);
}

export function conflict(message: string): never {
  throw new HttpError(409, message);
}

export function bodyOf(req: { body?: unknown }): Record<string, unknown> {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) return {};
  return body as Record<string, unknown>;
}

export function asString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    badRequest(`"${field}" is required and must be a non-empty string`);
  }
  return (value as string).trim();
}

export function asOptionalString(value: unknown, field: string): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') badRequest(`"${field}" must be a string`);
  const trimmed = (value as string).trim();
  return trimmed === '' ? null : trimmed;
}

export function asInt(value: unknown, field: string): number {
  const parsed = typeof value === 'number' ? value : Number.parseInt(String(value ?? ''), 10);
  if (!Number.isInteger(parsed)) badRequest(`"${field}" must be an integer`);
  return parsed;
}

export function asOptionalInt(value: unknown, field: string): number | null {
  if (value === undefined || value === null || value === '') return null;
  return asInt(value, field);
}

export function asBool(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') return ['true', '1', 'yes', 'on'].includes(value.toLowerCase());
  return false;
}

/** Accepts an ISO-8601 string (or anything `Date` understands) and normalises it to UTC ISO. */
export function asIsoDate(value: unknown, field: string): string {
  if (typeof value !== 'string' && typeof value !== 'number') {
    badRequest(`"${field}" must be an ISO-8601 datetime string`);
  }
  const date = new Date(value as string);
  if (Number.isNaN(date.getTime())) badRequest(`"${field}" must be a valid ISO-8601 datetime`);
  return date.toISOString();
}

export function asOptionalIsoDate(value: unknown, field: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  return asIsoDate(value, field);
}

export function asEnum<T extends string>(
  value: unknown,
  field: string,
  allowed: readonly T[],
): T {
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    badRequest(`"${field}" must be one of: ${allowed.join(', ')}`);
  }
  return value as T;
}
