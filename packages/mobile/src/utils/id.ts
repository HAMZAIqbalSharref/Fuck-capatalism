/** Generate a reasonably-unique id for library rows / cover files. */
export function genId(): string {
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}
