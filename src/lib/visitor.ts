const VISITOR_KEY = 'paisa.visitor.v1';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

let memoryVisitorId: string | null = null;

function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  return bytes;
}

/** RFC 4122-ish v4 UUID that works even outside secure contexts. */
export function createUuid(): string {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const bytes = randomBytes(16);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0'));
  return `${hex.slice(0, 4).join('')}-${hex.slice(4, 6).join('')}-${hex.slice(6, 8).join('')}-${hex.slice(8, 10).join('')}-${hex.slice(10, 16).join('')}`;
}

export function createSessionId(): string {
  return createUuid();
}

/**
 * Stable, random, non-personal visitor identifier kept in localStorage.
 * It is the only thing tying visits together for anonymous guests.
 */
export function getVisitorId(): string {
  if (memoryVisitorId) return memoryVisitorId;

  try {
    const stored = localStorage.getItem(VISITOR_KEY);
    if (stored && stored.length >= 8 && stored.length <= 64) {
      memoryVisitorId = stored;
      return stored;
    }
    const fresh = createUuid();
    localStorage.setItem(VISITOR_KEY, fresh);
    memoryVisitorId = fresh;
    return fresh;
  } catch {
    memoryVisitorId = createUuid();
    return memoryVisitorId;
  }
}

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}
