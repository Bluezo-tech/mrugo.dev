import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

function localVoiceTranscription(): Plugin {
  return {
    name: 'local-bluezo-voice-transcription',
    configureServer(server) {
      server.middlewares.use('/api/bluezo-transcribe', async (request, response) => {
        response.setHeader('Content-Type', 'application/json; charset=utf-8')
        if (request.method !== 'POST') { response.statusCode = 405; response.end(JSON.stringify({ error: 'Method not allowed' })); return }
        const key = process.env.GROQ_API_KEY
        if (!key) { response.statusCode = 503; response.end(JSON.stringify({ error: 'Transcription is not configured' })); return }
        try {
          const chunks: Buffer[] = []
          let size = 0
          for await (const chunk of request) {
            const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
            size += bytes.length
            if (size > 10 * 1024 * 1024) { response.statusCode = 413; response.end(JSON.stringify({ error: 'Voice note is too large' })); return }
            chunks.push(bytes)
          }
          if (!size) { response.statusCode = 400; response.end(JSON.stringify({ error: 'Voice note is empty' })); return }
          const form = new FormData()
          form.set('model', 'whisper-large-v3-turbo')
          const wordTimes = new URL(request.url || '/', 'http://localhost').searchParams.get('wordTimes') === '1'
          form.set('response_format', wordTimes ? 'verbose_json' : 'json')
          if (wordTimes) form.append('timestamp_granularities[]', 'word')
          const contentType = String(request.headers['content-type'] || 'audio/webm').split(';')[0]
          const extension = contentType === 'audio/mpeg' ? 'mp3' : contentType === 'audio/wav' ? 'wav' : contentType === 'audio/ogg' ? 'ogg' : 'webm'
          form.set('file', new Blob([Buffer.concat(chunks)], { type: contentType }), `voice-note.${extension}`)
          const groqResponse = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
            method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form, signal: AbortSignal.timeout(30000),
          })
          if (!groqResponse.ok) { response.statusCode = 502; response.end(JSON.stringify({ error: 'Transcription service did not accept the voice note' })); return }
          const result = await groqResponse.json() as { text?: unknown; words?: unknown }
          const text = typeof result.text === 'string' ? result.text.trim() : ''
          if (!text) { response.statusCode = 422; response.end(JSON.stringify({ error: 'No speech was detected' })); return }
          response.end(JSON.stringify(wordTimes ? { text, words: result.words } : { text }))
        } catch {
          response.statusCode = 502
          response.end(JSON.stringify({ error: 'Transcription is temporarily unavailable' }))
        }
      })
    },
  }
}

// Include the public routes and each independently reachable experience page.
const publicRoutes = [
  '/', '/about', '/experience', '/projects', '/source-code', '/ebooks', '/classes', '/socials', '/hire', '/privacy',
  '/experience/stem-lantern', '/experience/somtico-technologies',
  '/experience/somtico-fashion-hub', '/experience/bluezo-tech',
]

function publicSiteMetadata(siteUrl: string, indexable: boolean): Plugin {
  const base = siteUrl.replace(/\/$/, '')
  return {
    name: 'public-site-metadata',
    transformIndexHtml(html) {
      if (!base) return html.replace('"url":"PUBLIC_PERSON_URL",', '')
      return html.replace('PUBLIC_PERSON_URL', `${base}/`).replace('<!-- PUBLIC_SITE_METADATA -->', [
        `<meta property="og:url" content="${base}/" />`,
        `<meta property="og:image" content="${base}/ugo-preview-square-4k.jpg" />`,
        `<meta property="og:image:type" content="image/jpeg" />`,
        `<meta property="og:image:width" content="3840" />`,
        `<meta property="og:image:height" content="3840" />`,
        `<meta property="og:image:alt" content="Portrait of Ugochukwu Chukwuekem (Mr Ugo)" />`,
        `<meta name="twitter:image" content="${base}/ugo-preview-square-4k.jpg" />`,
      ].join('\n    '))
    },
    generateBundle() {
      const robots = indexable && base
        ? `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /payment/return\nSitemap: ${base}/sitemap.xml\n`
        : 'User-agent: *\nDisallow: /\n'
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robots })
      if (indexable && base) {
        const urls = publicRoutes.map((path) => `  <url><loc>${base}${path}</loc></url>`).join('\n')
        this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n` })
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const configuredUrl = env.VITE_PUBLIC_SITE_URL?.trim()
  const vercelUrl = process.env.VERCEL_ENV === 'production' ? process.env.VERCEL_PROJECT_PRODUCTION_URL : undefined
  const cloudflareUrl = process.env.CF_PAGES_BRANCH === 'main' ? process.env.CF_PAGES_URL : undefined
  const siteUrl = configuredUrl || (cloudflareUrl || vercelUrl ? 'https://mrugo.dev' : '')
  const indexable = Boolean(siteUrl) && (Boolean(configuredUrl) || process.env.VERCEL_ENV === 'production' || Boolean(cloudflareUrl))
  return {
  plugins: [react(), localVoiceTranscription(), publicSiteMetadata(siteUrl, indexable)],
  server: {
    allowedHosts: true,
    proxy: {
      '/api/bluezo-chat': {
        target: 'http://127.0.0.1:5678',
        changeOrigin: true,
        rewrite: () => '/webhook/support-chat-v1',
      },
      '/api/submit-inquiry': {
        target: env.VITE_SUPABASE_URL,
        changeOrigin: true,
        rewrite: () => '/functions/v1/submit-inquiry',
        configure(proxy) {
          proxy.on('proxyReq', (proxyReq) => proxyReq.removeHeader('origin'))
        },
      },
      '/api/payments': {
        target: env.VITE_SUPABASE_URL,
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/payments/, '/functions/v1/payments'),
        configure(proxy) {
          proxy.on('proxyReq', (proxyReq) => proxyReq.setHeader('origin', 'http://localhost:5173'))
        },
      },
    },
    watch: {
      usePolling: true,
    }
  }

}})
