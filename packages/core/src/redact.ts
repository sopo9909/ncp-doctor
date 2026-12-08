const MIN_SECRET_LENGTH = 6;
const secrets = new Set<string>();

const HEADER_PATTERN = /(x-ncp-iam-access-key|x-ncp-apigw-signature-v2|x-ncp-apigw-timestamp)(["']?\s*[:=]\s*["']?)[^\s"',}]+/gi;

export function registerSecret(value: string | undefined): void {
  if (value && value.length >= MIN_SECRET_LENGTH) secrets.add(value);
}

export function clearRegisteredSecrets(): void {
  secrets.clear();
}

export function redact(text: string): string {
  let out = text;
  for (const secret of secrets) out = out.split(secret).join('***');
  return out.replace(HEADER_PATTERN, '$1$2***');
}

export function safeErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    const cause = error.cause !== undefined ? ` (cause: ${safeErrorMessage(error.cause)})` : '';
    return redact(error.message) + cause;
  }
  return redact(String(error));
}
