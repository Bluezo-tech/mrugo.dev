import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const html = readFileSync(process.argv[2] || 'dist/index.html', 'utf8')
for (const [, body] of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)) {
  if (body.trim()) console.log(`'sha256-${createHash('sha256').update(body).digest('base64')}'`)
}
