/** Parses SERVICE_KEYS, for example "lending:abc123,consent:def456", into a map of service name to key. */
export function parseServiceKeys(raw: string | undefined): Map<string, string> {
  const map = new Map<string, string>();
  for (const part of (raw ?? "").split(",")) {
    const entry = part.trim();
    if (!entry) continue;
    const colon = entry.indexOf(":");
    if (colon <= 0 || colon === entry.length - 1) {
      throw new Error("SERVICE_KEYS entries must look like name:key");
    }
    map.set(entry.slice(0, colon), entry.slice(colon + 1));
  }
  return map;
}