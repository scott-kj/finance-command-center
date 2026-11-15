/** Only our exact origin may navigate inside Electron; only web URLs may leave it. */
export function navigationTarget(url: string, serverUrl: string): 'internal' | 'external' | 'blocked' {
  try {
    const target = new URL(url);
    if (target.protocol !== 'http:' && target.protocol !== 'https:') return 'blocked';
    return target.origin === new URL(serverUrl).origin ? 'internal' : 'external';
  } catch {
    return 'blocked';
  }
}
