// Server-side only. Keep the bot token and destination chat ID in Edge Function secrets.
export async function notifyTelegram(text: string, label: string) {
  const token = Deno.env.get('TELEGRAM_BOT_TOKEN')
  const chatId = Deno.env.get('TELEGRAM_CHAT_ID')
  if (!token || !chatId) return

  // Telegram limits sendMessage text to 4096 characters. Leave room for the part label.
  const chunks = text.match(/[\s\S]{1,3500}/g) ?? []
  for (let index = 0; index < chunks.length; index++) {
    const part = chunks.length > 1 ? `${label} (${index + 1}/${chunks.length})\n\n${chunks[index]}` : chunks[index]
    const send = () => fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: part, disable_web_page_preview: true }),
      signal: AbortSignal.timeout(60000),
    })

    try {
      let response = await send()
      if (response.status === 429) {
        const error = await response.json().catch(() => null) as { parameters?: { retry_after?: number } } | null
        const retryAfter = error?.parameters?.retry_after
        if (typeof retryAfter === 'number' && Number.isFinite(retryAfter) && retryAfter > 0) {
          await new Promise((resolve) => setTimeout(resolve, retryAfter * 1000))
          response = await send() // One retry only, even if Telegram returns 429 again.
        }
      }
      if (!response.ok) {
        console.error(`Telegram ${label} alert failed (HTTP ${response.status})`)
        return
      }
    } catch {
      // Never log the token, chat ID, or visitor details.
      console.error(`Telegram ${label} alert failed (network/timeout)`)
      return
    }
  }
}
