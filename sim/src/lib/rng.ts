export type Rng = () => number;

const UUID_SEED_XOR = 0x9e3779b9;

export function createRng(seed: number): Rng {
  if (!Number.isInteger(seed)) {
    throw new TypeError("Seed must be an integer");
  }

  let state = seed >>> 0;

  return function rng() {
    state = (state + 0x6D2B79F5) >>> 0;

    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);

    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function createUuidRng(seed: number): Rng {
  if (!Number.isInteger(seed)) {
    throw new TypeError("Seed must be an integer");
  }

  return createRng(seed ^ UUID_SEED_XOR);
}

export function createUuid(rng: Rng): string {
  const bytes = Array.from(
    { length: 16 },
    () => Math.floor(rng() * 256),
  );

  // Mark this identifier as a UUID version 4.
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;

  // Set the UUID variant bits.
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;

  const hex = bytes
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");

  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}

export function intBetween(
  rng: Rng,
  min: number,
  max: number,
): number {
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || min > max) {
    throw new RangeError("min and max must be safe integers with min <= max");
  }

  return Math.floor(rng() * (max - min + 1)) + min;
}
