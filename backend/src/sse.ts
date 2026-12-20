/** Formats one Server-Sent Events frame. JSON.stringify escapes newlines, so each frame is a single data line. */
export function formatSse(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}
