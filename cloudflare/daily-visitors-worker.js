export default {
  async scheduled(_controller, env) {
    const response = await fetch(env.DIGEST_ENDPOINT, {
      method: 'POST',
      headers: { 'x-report-secret': env.REPORT_TRIGGER_SECRET },
      signal: AbortSignal.timeout(30000),
    })
    if (!response.ok) throw new Error(`Daily visitor report returned HTTP ${response.status}`)
  },
}
