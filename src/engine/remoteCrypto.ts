import crypto from 'node:crypto';

export function hashPinWithSalt(pin: string, salt: string): string {
  return crypto.scryptSync(pin, salt, 32).toString('hex');
}

export function verifyOwnerPin(pin: string, salt: string, expectedHashHex: string): boolean {
  if (!pin || pin.length < 4) return false;
  const computed = crypto.scryptSync(pin, salt, 32);
  const expected = Buffer.from(expectedHashHex, 'hex');
  if (computed.length !== expected.length) return false;
  return crypto.timingSafeEqual(computed, expected);
}

export function signPayloadHmac(payload: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(payload, 'utf8').digest('hex');
}

export function verifyPayloadHmac(payload: string, signatureHex: string, secret: string): boolean {
  if (!signatureHex) return false;
  const expected = crypto.createHmac('sha256', secret).update(payload, 'utf8').digest();
  const actual = Buffer.from(signatureHex, 'hex');
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export function computeAuditEntryHash(
  previousHash: string,
  timestamp: string,
  commandType: string,
  requestedBy: string,
  hmacDigest: string
): string {
  const canonical = `${previousHash}|${timestamp}|${commandType}|${requestedBy}|${hmacDigest}`;
  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}

export function verifyAuditChain(
  entries: Array<{
    previousHash: string;
    timestamp: string;
    commandType: string;
    requestedBy: string;
    hmacDigest: string;
    entryHash: string;
  }>
): boolean {
  let expectedPrev = 'GENESIS_0000000000000000';
  for (const entry of entries) {
    if (entry.previousHash !== expectedPrev) return false;
    const recomputed = computeAuditEntryHash(
      entry.previousHash,
      entry.timestamp,
      entry.commandType,
      entry.requestedBy,
      entry.hmacDigest
    );
    if (recomputed !== entry.entryHash) return false;
    expectedPrev = entry.entryHash;
  }
  return true;
}
