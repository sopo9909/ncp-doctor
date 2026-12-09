import { redact } from '../redact.js';

export class NcpApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
  ) {
    super(redact(`NCP API 오류 (HTTP ${status}${code ? `, code ${code}` : ''}): ${message}`));
    this.name = 'NcpApiError';
  }
}

export class NcpPermissionError extends NcpApiError {
  constructor(status: number, message: string, code?: string) {
    super(status, message, code);
    this.name = 'NcpPermissionError';
  }
}

export function apiErrorFromResponse(status: number, body: unknown): NcpApiError {
  const { code, message } = extractError(body);
  const Ctor = isPermissionFailure(status, code) ? NcpPermissionError : NcpApiError;
  return new Ctor(status, message ?? 'request failed', code);
}

function isPermissionFailure(status: number, code?: string): boolean {
  if (status === 401 || status === 403) return true;
  return code === '401' || code === '403' || code === '210';
}

function extractError(body: unknown): { code?: string; message?: string } {
  if (typeof body === 'string') return { message: body.slice(0, 300) };
  if (!body || typeof body !== 'object') return {};
  const record = body as Record<string, any>;
  const inner = record.responseError ?? record.error ?? record;
  return {
    code: stringOrUndefined(inner.returnCode ?? inner.errorCode ?? inner.code),
    message: stringOrUndefined(inner.returnMessage ?? inner.message ?? inner.details),
  };
}

function stringOrUndefined(value: unknown): string | undefined {
  return value === undefined || value === null ? undefined : String(value);
}
