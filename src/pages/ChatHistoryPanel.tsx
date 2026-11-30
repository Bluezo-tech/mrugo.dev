import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'

type ChatMessage = {
  id: string
  session_id: string
  role: 'visitor' | 'assistant'
  message: string
  created_at: string
}

const pageSize = 200

export default function ChatHistoryPanel() {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [hasMore, setHasMore] = useState(false)

  async function loadMore(reset = false) {
    if (!supabase) return
    setLoading(true)
    setError('')
    const start = reset ? 0 : messages.length
    const { data, error: failure } = await supabase.from('portfolio_chat_messages')
      .select('id,session_id,role,message,created_at')
      .order('created_at', { ascending: false })
      .range(start, start + pageSize - 1)
    if (failure) setError('Could not load Bluezo chats. Please try again.')
    else {
      const next = (data ?? []) as ChatMessage[]
      setMessages(current => reset ? next : [...current, ...next])
      setHasMore(next.length === pageSize)
    }
    setLoading(false)
  }

  useEffect(() => { void loadMore(true) }, [])

  const conversations = useMemo(() => {
    const grouped = new Map<string, ChatMessage[]>()
    for (const message of messages) {
      const group = grouped.get(message.session_id) ?? []
      group.push(message)
      grouped.set(message.session_id, group)
    }
    return [...grouped.entries()].map(([session, items]) => ({
      session,
      items: items.sort((a, b) => a.created_at.localeCompare(b.created_at)),
      latest: items.reduce((latest, item) => item.created_at > latest ? item.created_at : latest, ''),
      preview: items.find(item => item.role === 'visitor')?.message ?? 'Bluezo conversation',
    })).sort((a, b) => b.latest.localeCompare(a.latest))
  }, [messages])

  const active = conversations.find(item => item.session === selected) ?? conversations[0]

  return <section className="admin-chat-history" aria-label="Bluezo chat history">
    <div className="admin-chat-history-list">
      <div className="admin-chat-history-heading"><h2>Conversations</h2><button type="button" onClick={() => void loadMore(true)} disabled={loading}>Refresh</button></div>
      {conversations.length === 0 && !loading && !error && <p>No Bluezo chats saved yet.</p>}
      {conversations.map((item, index) => <button type="button" key={item.session} className={active?.session === item.session ? 'is-active' : ''} onClick={() => setSelected(item.session)}>
        <strong>Conversation {conversations.length - index}</strong>
        <time dateTime={item.latest}>{new Date(item.latest).toLocaleString()}</time>
        <span>{item.preview}</span>
      </button>)}
      {hasMore && <button type="button" onClick={() => void loadMore()} disabled={loading}>{loading ? 'Loading…' : 'Load older chats'}</button>}
      {error && <p role="alert">{error}</p>}
    </div>
    <div className="admin-chat-history-thread">
      {active ? <><h2>Conversation</h2><p>Started {new Date(active.items[0].created_at).toLocaleString()} · {active.items.length} messages</p>
        {active.items.map(message => <article key={message.id} className={`admin-chat-history-message is-${message.role}`}><strong>{message.role === 'visitor' ? 'Visitor' : 'Bluezo AI'}</strong><p>{message.message}</p><time dateTime={message.created_at}>{new Date(message.created_at).toLocaleTimeString()}</time></article>)}
      </> : <p>Select a conversation to read it.</p>}
    </div>
  </section>
}
