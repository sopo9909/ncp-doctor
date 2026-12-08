import { createHmac } from 'node:crypto';

export interface SignInput {
  method: string;
  /** Request path including the query string, e.g. `/vserver/v2/getServerInstanceList?regionCode=KR`. */
  pathWithQuery: string;
  /** Epoch milliseconds as a string. */
  timestamp: string;
  accessKey: string;
  secretKey: string;
}

/** `x-ncp-apigw-signature-v2`: Base64(HmacSHA256(secretKey, "METHOD URI\nTIMESTAMP\nACCESS_KEY")). */
export function createSignature(input: SignInput): string {
  const message = `${input.method} ${input.pathWithQuery}\n${input.timestamp}\n${input.accessKey}`;
  return createHmac('sha256', input.secretKey).update(message, 'utf8').digest('base64');
}

export function signedHeaders(input: SignInput): Record<string, string> {
  return {
    'x-ncp-apigw-timestamp': input.timestamp,
    'x-ncp-iam-access-key': input.accessKey,
    'x-ncp-apigw-signature-v2': createSignature(input),
  };
}
