/**
 * Extract a human-readable message from any value thrown by Tauri's invoke().
 *
 * Tauri v2 serialises Rust `Err` values as JSON objects on the JS side.
 * Our HubError has `#[serde(tag="kind", content="detail")]`, so a thrown
 * error looks like:  { kind: "NetworkError", detail: "connection refused" }
 * or sometimes a raw JSON string wrapping that object.
 *
 * String(err) on an object gives "[object Object]" — this helper handles
 * all the shapes we might see.
 */
export function tauriErr(err: unknown): string {
  if (err === null || err === undefined) return "Unknown error";

  // Already a plain string (Tauri sometimes throws the JSON as a string)
  if (typeof err === "string") {
    try {
      const parsed = JSON.parse(err);
      if (typeof parsed?.detail === "string") return parsed.detail;
      if (typeof parsed?.message === "string") return parsed.message;
      // If it parsed but has no detail/message, return the original string
      return err;
    } catch {
      return err; // Not JSON — treat as a plain message
    }
  }

  // Object (Tauri v2 throws the deserialised HubError directly)
  if (typeof err === "object") {
    const e = err as Record<string, unknown>;
    if (typeof e.detail === "string") return e.detail;
    if (typeof e.message === "string") return e.message;
    // Fallback: stringify whatever we got
    try { return JSON.stringify(e); } catch { /* ignore */ }
  }

  return String(err);
}
