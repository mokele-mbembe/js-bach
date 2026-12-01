export const maxBytes = 32 * 1024 * 1024;
export const maxItems = 1_000_000;

function textDecoder(): TextDecoder {
  return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
}

export function invalid(detail: string): never {
  throw new Error(`Invalid compact score: ${detail}`);
}

export function unsigned(value: number): number {
  if (!Number.isSafeInteger(value) || value < 0 || Object.is(value, -0)) invalid("expected an unsigned safe integer");
  return value;
}

export function positive(value: number): number {
  if (unsigned(value) === 0) invalid("expected a positive safe integer");
  return value;
}

function tempo(value: number): number {
  if (!Number.isFinite(value) || value <= 0) invalid("expected a positive, finite tempo");
  return value;
}

export class Writer {
  #bytes = new Uint8Array(128);
  #offset = 0;
  #textEncoder?: TextEncoder;
  #textDecoder?: TextDecoder;

  #reserve(length: number): void {
    const required = this.#offset + length;
    if (required > maxBytes) invalid("size limit exceeded");
    if (required <= this.#bytes.length) return;
    const grown = new Uint8Array(Math.min(maxBytes, Math.max(required, this.#bytes.length * 2)));
    grown.set(this.#bytes);
    this.#bytes = grown;
  }

  byte(value: number): void {
    this.#reserve(1);
    this.#bytes[this.#offset++] = value;
  }

  u(value: number): void {
    unsigned(value);
    while (value >= 128) {
      this.byte(value % 128 + 128);
      value = Math.floor(value / 128);
    }
    this.byte(value);
  }

  s(value: number): void {
    if (!Number.isSafeInteger(value)) invalid("expected a signed safe integer");
    // Store a sign bit and six magnitude bits in the first byte. This keeps
    // both extrema and signed zero exact without doubling a safe integer.
    const magnitude = Math.abs(value);
    const high = Math.floor(magnitude / 64);
    const sign = value < 0 || Object.is(value, -0) ? 1 : 0;
    this.byte((magnitude % 64) * 2 + sign + (high === 0 ? 0 : 128));
    if (high !== 0) this.u(high);
  }

  raw(bytes: Uint8Array): void {
    this.#reserve(bytes.length);
    this.#bytes.set(bytes, this.#offset);
    this.#offset += bytes.length;
  }

  count(length: number): void {
    if (length > maxItems) invalid("item limit exceeded");
    this.u(length);
  }

  text(value: string): void {
    const encoder = this.#textEncoder ??= new TextEncoder();
    const decoder = this.#textDecoder ??= textDecoder();
    const utf8Bytes = encoder.encode(value);
    // JavaScript strings from callers may contain a lone UTF-16 surrogate.
    // JSON's escaped representation keeps that rare case lossless.
    const escaped = decoder.decode(utf8Bytes) !== value;
    const bytes = escaped ? encoder.encode(JSON.stringify(value)) : utf8Bytes;
    this.u(bytes.length * 2 + Number(escaped));
    this.raw(bytes);
  }

  tempo(value: number): void {
    this.#reserve(8);
    new DataView(this.#bytes.buffer).setFloat64(this.#offset, tempo(value), true);
    this.#offset += 8;
  }

  finish(): Uint8Array {
    return this.#bytes.slice(0, this.#offset);
  }
}

export class Reader {
  #offset = 0;
  #view: DataView;
  #textDecoder?: TextDecoder;

  constructor(private readonly bytes: Uint8Array) {
    if (bytes.length > maxBytes) invalid("size limit exceeded");
    this.#view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  get remaining(): number {
    return this.bytes.length - this.#offset;
  }

  byte(): number {
    if (this.remaining === 0) invalid("truncated payload");
    return this.bytes[this.#offset++];
  }

  u(): number {
    let place = 1;
    let value = 0;
    for (;;) {
      const byte = this.byte();
      const digit = byte % 128;
      value = unsigned(value + digit * place);
      if (byte < 128) {
        if (place !== 1 && digit === 0) invalid("noncanonical varint");
        return value;
      }
      place = unsigned(place * 128);
    }
  }

  s(): number {
    const byte = this.byte();
    const high = byte >= 128 ? this.u() : 0;
    if (byte >= 128 && high === 0) invalid("noncanonical signed varint");
    const magnitude = unsigned(high * 64 + Math.floor((byte % 128) / 2));
    return byte % 2 === 1 ? -magnitude : magnitude;
  }

  take(length: number): Uint8Array {
    if (length > this.remaining) invalid("truncated payload");
    const block = this.bytes.subarray(this.#offset, this.#offset + length);
    this.#offset += length;
    return block;
  }

  count(minimumItemSize = 1): number {
    const count = this.u();
    if (count > maxItems || count > Math.floor(this.remaining / minimumItemSize)) invalid("item count exceeds bounds");
    return count;
  }

  text(): string {
    const size = this.u();
    let decoded: string;
    try {
      const decoder = this.#textDecoder ??= textDecoder();
      decoded = decoder.decode(this.take(Math.floor(size / 2)));
      if (size % 2 !== 0) {
        const escaped: unknown = JSON.parse(decoded);
        if (typeof escaped !== "string" || JSON.stringify(escaped) !== decoded) invalid("noncanonical escaped string");
        return escaped;
      }
    } catch {
      invalid("truncated or invalid UTF-8 string");
    }
    return decoded;
  }

  tempo(): number {
    if (this.remaining < 8) invalid("truncated tempo");
    const result = tempo(this.#view.getFloat64(this.#offset, true));
    this.#offset += 8;
    return result;
  }
}
