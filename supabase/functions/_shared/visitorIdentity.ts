// The last X-Forwarded-For hop is usable only when the hosting gateway appends
// the peer address. Do not accept CF-Connecting-IP here: direct function callers
// may supply that header. Verify gateway behavior before relying on this limit.
export function visitorIdentity(request: Request, fallback: string): string {
  const candidate = request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() ?? ''
  if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(candidate) &&
      candidate.split('.').every(part => Number(part) <= 255)) return `ip:${candidate}`
  if (candidate.includes(':') && candidate.length <= 45 && /^[0-9a-fA-F:.]+$/.test(candidate)) {
    try { return `ip:${new URL(`http://[${candidate}]/`).hostname}` } catch { /* invalid IPv6 */ }
  }
  return `fallback:${fallback}`
}
