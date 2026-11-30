import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import PhoneInput, { isValidPhoneNumber, type Value } from 'react-phone-number-input'
import { submitInquiry } from '../lib/inquiries'
import SupportModal from './SupportModal'
import InquirySuccess from './InquirySuccess'
import BluezoCall from './BluezoCall'
import idleImage from '../assets/images/bluezo-support/v1-01-idle-white-poster.webp'
import idleVideo from '../assets/images/bluezo-support/v1-01-idle-white-loop.mp4'
import workingImage from '../assets/images/bluezo-support/v1-02-working-typing-white-poster.webp'
import workingVideo from '../assets/images/bluezo-support/v1-02-working-typing-active-loop.mp4'
import thinkingImage from '../assets/images/bluezo-support/v1-03-thinking-looking-around-white-poster.webp'
import thinkingVideo from '../assets/images/bluezo-support/v1-03-thinking-looking-around-white-loop.mp4'
import speakingImage from '../assets/images/bluezo-support/v1-04-speaking-waving-white-poster.webp'
import speakingVideo from '../assets/images/bluezo-support/v1-04-speaking-waving-white-loop.mp4'
import yawningImage from '../assets/images/bluezo-support/v1-05-yawning-white-poster.webp'
import yawningVideo from '../assets/images/bluezo-support/v1-05-yawning-white-loop.mp4'
import turningImage from '../assets/images/bluezo-support/v1-06-turning-around-white-poster.webp'
import turningVideo from '../assets/images/bluezo-support/v1-06-turning-around-white-loop.mp4'
import listeningImage from '../assets/images/bluezo-support/v1-07-half-eyes-listening-white-poster.webp'
import listeningVideo from '../assets/images/bluezo-support/v1-07-half-eyes-listening-white-loop.mp4'
import generatingImage from '../assets/images/bluezo-support/v1-08-camera-motion-white-poster.webp'
import generatingVideo from '../assets/images/bluezo-support/v1-08-camera-motion-white-loop.mp4'
import './BluezoChat.css'

type ChatCard = 'contact' | 'hire' | 'payment'
type Entry = { id: number; role: 'visitor' | 'assistant'; text: string; card?: ChatCard; page?: { label: string; href: string } }
type LauncherPosition = { x: number; y: number }
const launcherPositionKey = (size: 'mobile' | 'desktop') => `bluezo-ai-position-v3-${size}`
const readLauncherPosition = (size: 'mobile' | 'desktop'): LauncherPosition | null => {
  try {
    const saved = localStorage.getItem(launcherPositionKey(size))
    return saved ? JSON.parse(saved) as LauncherPosition : null
  } catch { return null }
}
function Icon({ kind }: { kind: 'close' | 'call' | 'mic' | 'send' | 'trash' }) {
  const paths = {
    close: <path d="M5 5l14 14M19 5 5 19" />,
    call: <path d="M7 3h3l1.3 4-2 2a15 15 0 0 0 5.7 5.7l2-2 4 1.3v3c0 1.1-.9 2-2 2C10.2 19 5 13.8 5 5c0-1.1.9-2 2-2Z" />,
    mic: <><rect x="9" y="3" width="6" height="12" rx="3" /><path d="M6 11a6 6 0 0 0 12 0M12 17v4m-4 0h8" /></>,
    send: <path d="M12 20V4m0 0-7 7m7-7 7 7" />,
    trash: <><path d="M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13M10 11v6m4-6v6" /></>,
  }
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{paths[kind]}</svg>
}
const pages = [
  { terms: /footer|bottom of (?:the )?(?:site|page)/i, label: 'Footer', href: '/#footer' },
  { terms: /social|linkedin|github|tiktok|twitter|whatsapp|\bx\b/i, label: 'Find me on social media', href: '/#socials' },
  { terms: /about|who are you/i, label: 'About', href: '/about' },
  { terms: /project|portfolio|work sample/i, label: 'Projects', href: '/projects' },
  { terms: /experience|worked|career/i, label: 'Experience', href: '/experience' },
  { terms: /ebook|e-book|book/i, label: 'E-books', href: '/ebooks' },
  { terms: /class|course|lesson/i, label: 'Classes', href: '/classes' },
  { terms: /source code|code package/i, label: 'Source code', href: '/source-code' },
  { terms: /contact|email/i, label: 'Contact', href: '/#contact' },
  { terms: /hire|request|project enquiry/i, label: 'Hire Me', href: '/hire' },
  { terms: /pay|donat|support the work/i, label: 'Support', href: '/#support' },
]
const sessionId = () => {
  const key = 'bluezo-ai-session-id'
  let id = sessionStorage.getItem(key)
  if (!id) { id = crypto.randomUUID(); sessionStorage.setItem(key, id) }
  return id
}

const posePoster: Record<string, string> = {
  [idleVideo]: idleImage, [workingVideo]: workingImage, [thinkingVideo]: thinkingImage,
  [speakingVideo]: speakingImage, [yawningVideo]: yawningImage, [turningVideo]: turningImage,
  [listeningVideo]: listeningImage, [generatingVideo]: generatingImage,
}

function Character({ state, wave = false }: { state: 'idle' | 'listening' | 'thinking' | 'talking' | 'generating'; wave?: boolean }) {
  const frameRef = useRef<HTMLSpanElement>(null)
  const [pose, setPose] = useState(idleVideo)
  const [readyPose, setReadyPose] = useState<string | null>(null)
  useEffect(() => {
    const timers: number[] = []
    const later = (callback: () => void, delay: number) => { const timer = window.setTimeout(callback, delay); timers.push(timer); return timer }
    const clean = () => timers.forEach(window.clearTimeout)
    if (wave && state === 'idle') { setPose(speakingVideo); later(() => setPose(idleVideo), 2000); return clean }
    if (state === 'listening') { setPose(listeningVideo); return }
    if (state === 'thinking') { setPose(workingVideo); return }
    if (state === 'talking') { setPose(speakingVideo); return }
    if (state === 'generating') { setPose(generatingVideo); return }
    setPose(idleVideo)
    // Keep the idle avatar visibly alive even when there is no visitor input.
    const idleSequence = [generatingVideo, idleVideo, thinkingVideo, idleVideo, yawningVideo, idleVideo]
    let step = 0
    const interval = window.setInterval(() => {
      setPose(idleSequence[step % idleSequence.length])
      step += 1
    }, 5000)
    return () => { clean(); window.clearInterval(interval) }
  }, [state, wave])
  useEffect(() => {
    setReadyPose(null)
    frameRef.current?.querySelectorAll('video').forEach(video => {
      if (video.dataset.pose === pose) {
        video.currentTime = 0
        void video.play().catch(() => {})
      } else video.pause()
    })
  }, [pose])
  return <span ref={frameRef} className={`bz-character-frame bz-${state}${wave ? ' bz-wave' : ''}`}>
    <img className="bz-pose-poster" src={posePoster[pose]} alt="" aria-hidden="true" />
    {Object.keys(posePoster).map(src => <video key={src} data-pose={src} className={`bz-pose-clip${pose === src && readyPose === src ? ' is-active' : ''}`} src={src} poster={posePoster[src]} loop muted playsInline preload="auto" aria-hidden="true" onTimeUpdate={event => { if (src === pose && event.currentTarget.currentTime > 0) setReadyPose(src) }} />)}
  </span>
}

function InquiryPanel({ kind, onDone, onNeedsReview, onSent, onFailure, submitRequest = 0, initialName = '', initialEmail = '', initialSubject = '', initialMessage = '', onSending }: { kind: 'contact' | 'hire'; onDone: () => void; onNeedsReview: () => void; onSent: () => void; onFailure: (message: string) => void; submitRequest?: number; initialName?: string; initialEmail?: string; initialSubject?: string; initialMessage?: string; onSending: (sending: boolean) => void }) {
  const formRef = useRef<HTMLFormElement>(null)
  const [name, setName] = useState(initialName)
  const [email, setEmail] = useState(initialEmail)
  const [subject, setSubject] = useState(initialSubject)
  const [message, setMessage] = useState(initialMessage)
  const [phone, setPhone] = useState<Value | undefined>()
  const [whatsapp, setWhatsapp] = useState<Value | undefined>()
  const [sameWhatsapp, setSameWhatsapp] = useState(true)
  const [methods, setMethods] = useState<string[]>(['WhatsApp'])
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { if (!name && initialName) setName(initialName) }, [initialName])
  useEffect(() => { if (!email && initialEmail) setEmail(initialEmail) }, [initialEmail])
  useEffect(() => { if (!subject && initialSubject) setSubject(initialSubject) }, [initialSubject])
  useEffect(() => { if (!message && initialMessage) setMessage(initialMessage) }, [initialMessage])
  useEffect(() => {
    if (!submitRequest || !formRef.current) return
    if (!formRef.current.checkValidity()) { formRef.current.reportValidity(); onNeedsReview(); return }
    formRef.current.requestSubmit()
  }, [submitRequest])
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (kind === 'hire') {
      const needsPhone = methods.includes('Phone call') || (methods.includes('WhatsApp') && sameWhatsapp)
      if (!methods.length) { setError('Choose at least one reply method.'); onNeedsReview(); return }
      if ((needsPhone && !phone) || (phone && !isValidPhoneNumber(phone))) { setError('Enter a complete phone number for the selected country.'); onNeedsReview(); return }
      if (methods.includes('WhatsApp') && !sameWhatsapp && (!whatsapp || !isValidPhoneNumber(whatsapp))) { setError('Enter a complete WhatsApp number.'); onNeedsReview(); return }
    }
    setSending(true); onSending(true); setError('')
    try {
      await submitInquiry({ source: kind, name: name.trim(), email: email.trim(), subject: kind === 'hire' ? `Project enquiry: ${subject.trim()}` : subject.trim(), message: message.trim(), project_type: kind === 'hire' ? subject.trim() : undefined, phone: kind === 'hire' ? phone || '' : undefined, whatsapp: kind === 'hire' && methods.includes('WhatsApp') ? (sameWhatsapp ? phone || '' : whatsapp || '') : undefined, preferred_contact: kind === 'hire' ? methods : undefined })
      setSent(true)
      onSent()
    } catch (cause) { const failure = cause instanceof Error ? cause.message : 'Could not send. Please try again.'; setError(failure); onFailure(failure) }
    finally { setSending(false); onSending(false) }
  }
  if (sent) return <InquirySuccess title={kind === 'hire' ? 'Request sent' : 'Message sent'} onAgain={onDone} />
  return <form ref={formRef} className="bluezo-chat-inquiry" onSubmit={submit}>
    <p>{kind === 'hire' ? 'Tell Ugo about the project.' : 'Send Ugo a message.'}</p>
    <label>Your name<input required autoComplete="name" value={name} onChange={e => setName(e.target.value)} /></label>
    <label>Email<input required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></label>
    {kind === 'hire' ? <label>What should I build?<select required value={subject} onChange={e => setSubject(e.target.value)}><option value="">Choose a project type</option><option>Website or online store</option><option>Web app or portal</option><option>Automation or integration</option><option>Something else</option></select></label> : <label>Subject<input required value={subject} onChange={e => setSubject(e.target.value)} /></label>}
    {kind === 'hire' && <><label>Phone number<PhoneInput defaultCountry="NG" international withCountryCallingCode countryCallingCodeEditable={false} value={phone} onChange={setPhone} /></label><label className="bluezo-chat-check"><input type="checkbox" checked={sameWhatsapp} onChange={e => setSameWhatsapp(e.target.checked)} /> Same number on WhatsApp</label>{!sameWhatsapp && <label>WhatsApp number<PhoneInput defaultCountry="NG" international withCountryCallingCode countryCallingCodeEditable={false} value={whatsapp} onChange={setWhatsapp} /></label>}<fieldset className="bluezo-chat-methods"><legend>How should Ugo reach you?</legend>{['Email', 'WhatsApp', 'Phone call'].map(method => <label key={method}><input type="checkbox" checked={methods.includes(method)} onChange={() => setMethods(current => current.includes(method) ? current.filter(item => item !== method) : [...current, method])} /> {method}</label>)}</fieldset></>}
    <label>Message<textarea required maxLength={5000} rows={4} value={message} onChange={e => setMessage(e.target.value)} /></label>
    {error && <p className="bluezo-chat-error" role="alert">{error}</p>}
    <button type="submit" disabled={sending}>{sending ? 'Sending…' : kind === 'hire' ? 'Send request' : 'Send message'}</button>
  </form>
}

export default function BluezoChat() {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [callOpen, setCallOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [entries, setEntries] = useState<Entry[]>([])
  const [pending, setPending] = useState(false)
  const [replyTyping, setReplyTyping] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [visitorTyping, setVisitorTyping] = useState(false)
  const [transcribing, setTranscribing] = useState(false)
  const typingTimer = useRef<number | undefined>(undefined)
  const [recording, setRecording] = useState(false)
  const [micRequesting, setMicRequesting] = useState(false)
  const [recordingSeconds, setRecordingSeconds] = useState(0)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const recordingStream = useRef<MediaStream | null>(null)
  const recordingChunks = useRef<Blob[]>([])
  const recordingTimer = useRef<number | undefined>(undefined)
  const discardRecording = useRef(false)
  const waveform = useRef<HTMLCanvasElement>(null)
  const audioContext = useRef<AudioContext | null>(null)
  const animationFrame = useRef<number | undefined>(undefined)
  const checkingLabel = ''
  const [sendingInquiry, setSendingInquiry] = useState(false)
  const [activeCard, setActiveCard] = useState<number | null>(null)
  const [submitRequest, setSubmitRequest] = useState<{ cardId: number; count: number } | null>(null)
  const [formAssistance, setFormAssistance] = useState<'contact' | 'hire' | null>(null)
  const [wave, setWave] = useState(false)
  const [hint, setHint] = useState(true)
  const launcherSize = useRef<'mobile' | 'desktop'>(window.innerWidth <= 600 ? 'mobile' : 'desktop')
  const [dragPosition, setDragPosition] = useState<LauncherPosition | null>(() => readLauncherPosition(launcherSize.current))
  const dragRef = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null)
  const suppressClick = useRef(false)
  const listRef = useRef<HTMLDivElement>(null)
  const nextId = useRef(0)
  const replyTimer = useRef<number | undefined>(undefined)
  const revealTimer = useRef<number | undefined>(undefined)
  function scrollToLatest(force = false) {
    const list = listRef.current
    if (!list || (!force && list.scrollHeight - list.scrollTop - list.clientHeight > 140)) return
    list.scrollTo({ top: list.scrollHeight, behavior: 'smooth' })
  }
  function showSentResult() {
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
      const list = listRef.current
      const success = list?.querySelector('.inquiry-success')
      if (list && success) list.scrollTop += success.getBoundingClientRect().top - list.getBoundingClientRect().top - 8
    }))
  }
  useEffect(() => { [idleImage, workingImage, thinkingImage, speakingImage, yawningImage, turningImage, listeningImage, generatingImage].forEach(src => { const image = new Image(); image.src = src }) }, [])
  useEffect(() => { if (open && listRef.current) listRef.current.scrollTop = 0 }, [open])
  useEffect(() => {
    const list = listRef.current
    const card = list?.querySelector('.bluezo-chat-card')
    if (activeCard && list && card) list.scrollTop += card.getBoundingClientRect().top - list.getBoundingClientRect().top - 8
  }, [activeCard])
  useEffect(() => {
    if (!open) return
    const previous = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    return () => { document.documentElement.style.overflow = previous }
  }, [open])
  useEffect(() => {
    const keepOnScreen = () => {
      const size = window.innerWidth <= 600 ? 'mobile' : 'desktop'
      if (size !== launcherSize.current) {
        launcherSize.current = size
        setDragPosition(readLauncherPosition(size))
        return
      }
      setDragPosition(current => current ? {
        x: Math.max(8, Math.min(window.innerWidth - 118, current.x)),
        y: Math.max(8, Math.min(window.innerHeight - 152, current.y)),
      } : null)
    }
    keepOnScreen()
    window.addEventListener('resize', keepOnScreen)
    return () => window.removeEventListener('resize', keepOnScreen)
  }, [])
  useEffect(() => () => { window.clearTimeout(replyTimer.current); window.clearInterval(revealTimer.current); window.clearTimeout(typingTimer.current); window.clearInterval(recordingTimer.current); window.cancelAnimationFrame(animationFrame.current || 0); void audioContext.current?.close(); discardRecording.current = true; recorderRef.current?.stop(); recordingStream.current?.getTracks().forEach(track => track.stop()) }, [])
  useEffect(() => {
    setWave(true)
    const waveTimer = window.setTimeout(() => setWave(false), 2000)
    const hintTimer = window.setTimeout(() => setHint(false), 4500)
    return () => { window.clearTimeout(waveTimer); window.clearTimeout(hintTimer) }
  }, [])
  useEffect(() => {
    const onBack = () => setOpen(false)
    window.addEventListener('popstate', onBack)
    return () => window.removeEventListener('popstate', onBack)
  }, [])
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const message = draft.trim()
    if (!message || pending || replyTyping) return
    setDraft(''); setVisitorTyping(false); window.clearTimeout(typingTimer.current)
    await sendMessage(message)
  }
  async function sendMessage(message: string) {
    setEntries(current => [...current, { id: ++nextId.current, role: 'visitor', text: message }])
    window.requestAnimationFrame(() => scrollToLatest(true))
    if (/\b(?:take me to|go to|navigate to)\b|\b(?:open|show me)\b.{0,35}\b(?:page|section)\b/i.test(message)) {
      const href = /\bhome(?:page)?\b/i.test(message) ? '/' : pages.find(item => item.terms.test(message))?.href
      if (href) {
        setEntries(current => [...current, { id: ++nextId.current, role: 'assistant', text: 'Opening that page now.' }])
        openPage(href)
        return
      }
    }
    const submissionRequested = /\b(?:submit|sumit|send)\b.{0,24}\b(?:it|form|message|request|for me)\b|\b(?:submit|sumit)\b/i.test(message)
    if (submissionRequested && activeCard && entries.some(entry => entry.id === activeCard && (entry.card === 'contact' || entry.card === 'hire'))) {
      setSubmitRequest(current => ({ cardId: activeCard, count: (current?.count || 0) + 1 }))
      return
    }
    if (submissionRequested) {
      revealAssistant(++nextId.current, 'Please open the Contact or Hire Me form in this chat first, then I can submit it when you ask.')
      return
    }
    const recentForm = [...entries].reverse().find(entry => entry.card === 'contact' || entry.card === 'hire' || entry.page?.label === 'Contact' || entry.page?.label === 'Hire Me')
    const contextualKind: 'contact' | 'hire' = recentForm?.card === 'hire' || recentForm?.page?.label === 'Hire Me' ? 'hire' : 'contact'
    const wantsHelpFilling = /\b(?:can|could|will)\s+(?:you|u)\s+(?:help\s+me\s+)?fill\b|\bfill\s+(?:in|out|up)\s+(?:my|the|this|it)\s+(?:details|form|contact)/i.test(message)
    if (wantsHelpFilling && !/\b(?:my name is|i am|i'm)\b.*@/i.test(message)) {
      setFormAssistance(contextualKind)
      revealAssistant(++nextId.current, 'Yes. Send me your name, email, subject and message. I’ll place them in the ' + (contextualKind === 'hire' ? 'Hire Me' : 'Contact') + ' form for you to review before you send it.')
      return
    }
    if (formAssistance && /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(message)) {
      const kind = formAssistance
      setFormAssistance(null)
      revealAssistant(++nextId.current, 'I’ve added the details I could identify to the ' + (kind === 'hire' ? 'Hire Me' : 'Contact') + ' form. Please review and complete any missing fields before sending.', kind)
      return
    }
    if (recentForm && (/^\s*where is it[?.!]*\s*$/i.test(message) || /\bopen\s+it\s+(?:in|inside|here in)\s+(?:this\s+|our\s+|the\s+)*chat\b/i.test(message))) {
      revealAssistant(++nextId.current, 'Here is the ' + (contextualKind === 'hire' ? 'Hire Me' : 'Contact') + ' form. Review it before sending.', contextualKind)
      return
    }
    const requestedForm = /\b(?:fill|open|show|send|use)\b.{0,32}\b(?:contact|hire me|hire)\b.{0,18}\b(?:form|message|request)?\b/i.test(message) || /\b(?:contact|hire)\b.{0,24}\b(?:for me|ugo)\b/i.test(message)
    if (requestedForm) {
      const kind: 'contact' | 'hire' = /\b(hire|project request)\b/i.test(message) ? 'hire' : 'contact'
      const id = ++nextId.current
      revealAssistant(id, `I’ve opened the ${kind === 'hire' ? 'Hire Me' : 'Contact'} form here. Review the details, then press Send.`, kind)
      window.requestAnimationFrame(() => scrollToLatest(true))
      return
    }
    if (/^(take me there|go there|open it)\.?$/i.test(message)) {
      const lastPage = [...entries].reverse().find(entry => entry.page)?.page
      if (lastPage) {
        setEntries(current => [...current, { id: ++nextId.current, role: 'assistant', text: `Opening ${lastPage.label}. You can keep chatting here.`, page: lastPage }])
        openPage(lastPage.href)
        return
      }
    }
    setPending(true)
    try {
      const hostedUrl = import.meta.env.VITE_SUPABASE_URL ? `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/bluezo-chat` : ''
      const url = import.meta.env.DEV ? (import.meta.env.VITE_BLUEZO_CHAT_WEBHOOK_URL || hostedUrl) : hostedUrl
      if (!url) throw new Error('Chat is not connected yet.')
      const controller = new AbortController()
      const timeout = window.setTimeout(() => controller.abort(), 65000)
      let response: Response
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (import.meta.env.VITE_SUPABASE_URL && url.startsWith(import.meta.env.VITE_SUPABASE_URL) && import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY) {
        headers.apikey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
        headers.Authorization = `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`
      }
      try { response = await fetch(url, { method: 'POST', headers, body: JSON.stringify({ message, sessionId: sessionId(), history: entries.slice(-6).map(entry => ({ role: entry.role, text: entry.text.slice(0, 1000) })) }), signal: controller.signal }) }
      finally { window.clearTimeout(timeout) }
      if (!response.ok) throw new Error('The chat could not connect. Please try again.')
      const data: unknown = await response.json()
      if (!data || typeof data !== 'object' || !('reply' in data) || typeof data.reply !== 'string') throw new Error('The chat returned an unexpected reply.')
      const action = 'action' in data && typeof data.action === 'string' ? data.action : ''
      const pagePath = 'page' in data && typeof data.page === 'string' ? data.page : ''
      const explicitForm = /\b(?:open|show|fill|use|send|submit|start)\b.{0,35}\b(?:contact|hire me|hire|form|request)\b|\b(?:i want to|i'd like to|can i)\b.{0,25}\b(?:contact|hire|support|pay|donate)\b/i.test(message)
      const card: ChatCard | undefined = explicitForm && (action === 'contact' || action === 'hire' || action === 'payment') ? action : undefined
      const page = action === 'navigate' ? pages.find(item => item.href === pagePath) : undefined
      const id = ++nextId.current
      if (page) {
        setEntries(current => [...current, { id, role: 'assistant', text: data.reply as string, page: { label: page.label, href: page.href } }])
        openPage(page.href)
      } else revealAssistant(id, data.reply as string, card)
    } catch {
      revealAssistant(++nextId.current, 'Chat is temporarily unavailable. Please try again shortly.')
    } finally { setPending(false) }
  }
  function revealAssistant(id: number, answer: string, card?: ChatCard) {
    window.clearInterval(revealTimer.current)
    setEntries(current => [...current, { id, role: 'assistant', text: '' , card }])
    setReplyTyping(true); setSpeaking(true)
    let length = 0
    revealTimer.current = window.setInterval(() => {
      length = Math.min(answer.length, length + 1)
      setEntries(current => current.map(entry => entry.id === id ? { ...entry, text: answer.slice(0, length) } : entry))
      window.requestAnimationFrame(() => scrollToLatest())
      if (length === answer.length) {
        window.clearInterval(revealTimer.current)
        setReplyTyping(false)
        if (card) setActiveCard(id)
        window.clearTimeout(replyTimer.current)
        replyTimer.current = window.setTimeout(() => setSpeaking(false), 1500)
      }
    }, 35)
  }
  function onDraftChange(value: string) {
    setDraft(value)
    window.clearTimeout(typingTimer.current)
    setVisitorTyping(Boolean(value.trim()))
    typingTimer.current = window.setTimeout(() => setVisitorTyping(false), 1100)
  }
  async function toggleRecording() {
    if (recording) { finishRecording('stop'); return }
    if (pending || transcribing || replyTyping || micRequesting) return
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setEntries(current => [...current, { id: ++nextId.current, role: 'assistant', text: 'Voice recording needs a secure connection. Open the HTTPS preview or type your message.' }])
      return
    }
    setMicRequesting(true)
    let requestTimedOut = false
    let requestTimeout: number | undefined
    try {
      const stream = await Promise.race([
        navigator.mediaDevices.getUserMedia({ audio: true }).then(readyStream => {
          if (requestTimedOut) { readyStream.getTracks().forEach(track => track.stop()); throw new Error('Microphone request timed out') }
          return readyStream
        }),
        new Promise<never>((_, reject) => { requestTimeout = window.setTimeout(() => { requestTimedOut = true; reject(new Error('Microphone request timed out')) }, 12000) }),
      ])
      const recorder = new MediaRecorder(stream)
      recordingStream.current = stream; recorderRef.current = recorder; recordingChunks.current = []; discardRecording.current = false
      const context = new AudioContext(); audioContext.current = context
      const analyser = context.createAnalyser(); analyser.fftSize = 2048
      context.createMediaStreamSource(stream).connect(analyser)
      const samples = new Uint8Array(analyser.fftSize)
      const levels: number[] = []
      let lastSample = 0
      const paint = () => {
        const canvas = waveform.current
        if (canvas) {
          const dpr = window.devicePixelRatio || 1, width = canvas.clientWidth, height = canvas.clientHeight
          if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) { canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr) }
          const ctx = canvas.getContext('2d')
          if (ctx) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, width, height)
            const now = performance.now()
            if (now - lastSample > 55) {
              analyser.getByteTimeDomainData(samples)
              let power = 0
              for (const sample of samples) { const amplitude = (sample - 128) / 128; power += amplitude * amplitude }
              const rms = Math.sqrt(power / samples.length)
              levels.push(Math.max(3, Math.min(height - 2, rms * height * 7)))
              lastSample = now
            }
            const bars = Math.max(1, Math.floor(width / 5))
            if (levels.length > bars) levels.splice(0, levels.length - bars)
            ctx.fillStyle = '#3988f2'
            for (let i = 0; i < bars; i++) {
              const barHeight = levels[i - (bars - levels.length)] ?? 3
              ctx.beginPath(); ctx.roundRect(i * 5 + 1, (height - barHeight) / 2, 3, barHeight, 2); ctx.fill()
            }
          }
        }
        animationFrame.current = window.requestAnimationFrame(paint)
      }
      animationFrame.current = window.requestAnimationFrame(paint)
      recorder.ondataavailable = event => { if (event.data.size) recordingChunks.current.push(event.data) }
      recorder.onstop = () => {
        stream.getTracks().forEach(track => track.stop())
        window.cancelAnimationFrame(animationFrame.current || 0); void context.close(); audioContext.current = null
        if (!discardRecording.current && recordingChunks.current.length) void transcribeVoice(new Blob(recordingChunks.current, { type: recorder.mimeType || 'audio/webm' }))
        recordingChunks.current = []; recordingStream.current = null; recorderRef.current = null
      }
      recorder.start(); setRecording(true); setRecordingSeconds(0)
      recordingTimer.current = window.setInterval(() => setRecordingSeconds(value => value + 1), 1000)
    } catch { setEntries(current => [...current, { id: ++nextId.current, role: 'assistant', text: 'Microphone access did not start. Check your browser microphone permission, then try again.' }]) }
    finally { window.clearTimeout(requestTimeout); setMicRequesting(false) }
  }
  function finishRecording(action: 'stop' | 'send' | 'delete') {
    if (!recording) return
    discardRecording.current = action === 'delete'
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop()
    window.clearInterval(recordingTimer.current); setRecording(false)
  }
  async function transcribeVoice(audio: Blob) {
    setTranscribing(true)
    try {
      const url = import.meta.env.DEV ? '/api/bluezo-transcribe' : `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/bluezo-transcribe`
      const headers: Record<string, string> = { 'Content-Type': audio.type || 'audio/webm' }
      if (!import.meta.env.DEV && import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY) {
        headers.apikey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
        headers.Authorization = `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`
      }
      const response = await fetch(url, { method: 'POST', headers, body: audio })
      if (!response.ok) throw new Error('Transcription failed')
      const result: unknown = await response.json()
      if (!result || typeof result !== 'object' || !('text' in result) || typeof result.text !== 'string' || !result.text.trim()) throw new Error('No transcript')
      setTranscribing(false)
      await sendMessage(result.text.trim())
    } catch {
      setEntries(current => [...current, { id: ++nextId.current, role: 'assistant', text: 'I could not hear that clearly — please type it.' }])
      setTranscribing(false)
    }
  }
  function openChat() { window.history.pushState({ ...window.history.state, bluezoChatOpen: true }, '', window.location.href); setOpen(true); setHint(false) }
  // Future voice-call update: function startCall() { setOpen(false); setCallOpen(true) }
  function endCall(summary: string) { setCallOpen(false); setEntries(current => [...current, { id: ++nextId.current, role: 'assistant', text: summary }]); setOpen(true) }
  function closeChat() { if (window.history.state?.bluezoChatOpen) window.history.back(); else setOpen(false) }
  function openPage(href: string) {
    setOpen(false)
    if (window.history.state?.bluezoChatOpen) window.history.replaceState({ ...window.history.state, bluezoChatOpen: false }, '', window.location.href)
    navigate(href)
    if (href.startsWith('/#')) window.requestAnimationFrame(() => document.getElementById(href.slice(2))?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }
  function pointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (open) return
    suppressClick.current = false
    const button = event.currentTarget
    const pointerId = event.pointerId
    button.setPointerCapture(pointerId)
    const rect = button.getBoundingClientRect()
    dragRef.current = { x: event.clientX, y: event.clientY, left: rect.left, top: rect.top, moved: false }
    const move = (moveEvent: globalThis.PointerEvent) => {
      const drag = dragRef.current
      if (!drag || moveEvent.pointerId !== pointerId) return
      const dx = moveEvent.clientX - drag.x, dy = moveEvent.clientY - drag.y
      if (Math.abs(dx) + Math.abs(dy) > 6) drag.moved = true
      if (!drag.moved) return
      const x = Math.max(8, Math.min(window.innerWidth - button.offsetWidth - 8, drag.left + dx))
      const y = Math.max(8, Math.min(window.innerHeight - button.offsetHeight - 8, drag.top + dy))
      button.style.left = `${x}px`
      button.style.top = `${y}px`
      button.style.right = 'auto'
      button.style.bottom = 'auto'
    }
    const finish = (upEvent: globalThis.PointerEvent) => {
      if (upEvent.pointerId !== pointerId) return
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', finish)
      if (dragRef.current?.moved) {
        suppressClick.current = true
        const nextPosition = { x: parseFloat(button.style.left), y: parseFloat(button.style.top) }
        setDragPosition(nextPosition)
        localStorage.setItem(launcherPositionKey(launcherSize.current), JSON.stringify(nextPosition))
      }
      dragRef.current = null
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', finish)
  }
  const state = recording || visitorTyping ? 'listening' : pending || transcribing || micRequesting || checkingLabel || sendingInquiry ? 'thinking' : speaking || replyTyping ? 'talking' : 'idle'
  const visitorMessages = entries.filter(entry => entry.role === 'visitor').map(entry => entry.text).reverse()
  const initialEmail = visitorMessages.map(text => text.match(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i)?.[0]).find(Boolean) || ''
  const initialName = visitorMessages.map(text => text.match(/\b(?:my name is|i am|i'm|name is)\s+([A-Za-z][A-Za-z '-]{1,60}?)(?=\s+(?:and|my email|email|gmail|is)|[.,;!?]|$)/i)?.[1]?.trim()).find(Boolean) || ''
  const initialSubject = visitorMessages.map(text => text.match(/\b(?:subject|topic)\s*(?::|is)\s*(.+?)(?=,?\s*(?:message|body)\s*(?::|is)|[.;]|$)/i)?.[1]?.trim()).find(Boolean) || ''
  const initialMessage = visitorMessages.map(text => text.match(/\b(?:message|body)\s*(?::|is)\s*(.+)$/i)?.[1]?.trim()).find(Boolean) || ''
  return <div className={`bluezo-chat-root${open ? ' is-open' : ''}`}>
    {callOpen && <BluezoCall onEnd={endCall} />}
    {open && <section className={`bluezo-chat-window${entries.length ? ' has-messages' : ''}${recording ? ' is-recording' : ''}`} role="dialog" aria-modal="true" aria-label="Bluezo Support">
      <header className="bluezo-chat-header">
        <div className="bluezo-chat-header-row"><div className="bluezo-chat-header-actions"><button type="button" onClick={closeChat} aria-label="Close chat"><Icon kind="close" /></button></div>{/* Future voice-call update: <div className="bluezo-chat-header-actions"><button type="button" onClick={startCall} aria-label="Start voice call" title="Start voice call"><Icon kind="call" /></button></div> */}</div>
        <div className="bluezo-chat-header-identity"><Character state={state} wave={wave} /><span className="bluezo-chat-name">Bluezo Support</span><small className="bluezo-chat-powered">Powered by Bluezo AI</small>{(recording || pending || transcribing || micRequesting || checkingLabel || visitorTyping || sendingInquiry) && <small className="bluezo-chat-status" role="status">{recording || (visitorTyping && !pending && !transcribing && !checkingLabel) ? <span className="bluezo-status-listening" aria-hidden="true"><Icon kind="mic" /></span> : <span className="bluezo-status-spinner" aria-hidden="true" />}{recording ? 'Listening...' : micRequesting ? 'Waiting for microphone permission...' : transcribing ? 'Transcribing your message...' : sendingInquiry ? 'Sending your message...' : checkingLabel ? `Checking ${checkingLabel}...` : pending ? 'Thinking...' : 'Listening...'}</small>}</div>
        <div className="bluezo-chat-welcome"><p>Hi, I'm Bluezo Support. Ask me where to find something, or send Ugo a message.</p></div>
      </header>
      <div className="bluezo-chat-content" ref={listRef}>
        {entries.map(entry => <div key={entry.id} className="bluezo-chat-entry"><div className={`bluezo-chat-bubble bluezo-chat-bubble--${entry.role}`}><p>{entry.text}</p>{entry.page && <div className="bluezo-chat-page"><strong>{entry.page.label}</strong>{entry.page.label === 'E-books' && <span>Nothing here yet. New e-books will appear here as soon as they are published.</span>}{entry.page.href === '/#socials' && <div className="bluezo-chat-socials"><a href="https://wa.me/2349042715057" target="_blank" rel="noopener noreferrer">WhatsApp · +2349042715057</a><a href="https://github.com/Bluezo-tech" target="_blank" rel="noopener noreferrer">GitHub · Bluezo-tech</a><a href="https://x.com/bluezo_tech" target="_blank" rel="noopener noreferrer">X · bluezo_tech</a><a href="https://www.linkedin.com/in/ugochukwu-chukwuekem/" target="_blank" rel="noopener noreferrer">LinkedIn · ugochukwu-chukwuekem</a><a href="https://www.tiktok.com/@bluezotech" target="_blank" rel="noopener noreferrer">TikTok · @bluezotech</a></div>}<button type="button" onClick={() => openPage(entry.page!.href)}>Open {entry.page.label} →</button></div>}</div>{entry.card && activeCard === entry.id && <div className="bluezo-chat-card">{entry.card === 'payment' ? <SupportModal inline onClose={() => setActiveCard(null)} /> : <InquiryPanel kind={entry.card} initialName={initialName} initialEmail={initialEmail} initialSubject={initialSubject} initialMessage={initialMessage} onSending={setSendingInquiry} submitRequest={submitRequest?.cardId === entry.id ? submitRequest.count : 0} onNeedsReview={() => setEntries(current => [...current, { id: ++nextId.current, role: 'assistant', text: 'Please complete the missing form fields, then ask me to submit it again.' }])} onSent={() => { setEntries(current => [...current, { id: ++nextId.current, role: 'assistant', text: entry.card === 'hire' ? 'Your project request was sent to Ugo.' : 'Your message was sent to Ugo.' }]); showSentResult() }} onFailure={(failure) => setEntries(current => [...current, { id: ++nextId.current, role: 'assistant', text: 'The form could not be sent: ' + failure }])} onDone={() => setActiveCard(null)} />}</div>}</div>)}
        {pending && <div className="bluezo-chat-entry"><div className="bluezo-chat-bubble bluezo-chat-bubble--assistant bluezo-chat-thinking" role="status">Thinking<span className="bluezo-chat-dots" aria-hidden="true"><i /><i /><i /></span></div></div>}
      </div>
      {recording ? <div className="bluezo-chat-composer bluezo-chat-recording"><button type="button" onClick={() => finishRecording('delete')} aria-label="Delete voice note"><Icon kind="trash" /></button><span className="bluezo-recording-time">{Math.floor(recordingSeconds / 60)}:{String(recordingSeconds % 60).padStart(2, '0')}</span><canvas ref={waveform} className="bluezo-recording-waveform" aria-label="Live microphone waveform" /><button type="button" onClick={() => finishRecording('stop')} aria-label="Stop recording and transcribe" className="bluezo-recording-stop"><span /></button><button type="button" onClick={() => finishRecording('send')} aria-label="Send voice note for transcription" className="bluezo-recording-send"><Icon kind="send" /></button></div> : <form className="bluezo-chat-composer" onSubmit={send}><label className="sr-only" htmlFor="bluezo-chat-message">Message Bluezo Support</label><input id="bluezo-chat-message" value={draft} onChange={e => onDraftChange(e.target.value)} placeholder="Message" maxLength={5000} /><button type="button" className="bluezo-chat-mic" onClick={toggleRecording} disabled={pending || transcribing || replyTyping || micRequesting} aria-label="Record voice note"><Icon kind="mic" /></button><button type="submit" disabled={pending || transcribing || replyTyping || !draft.trim()} aria-label="Send chat message"><Icon kind="send" /></button></form>}
    </section>}
    {!open && !callOpen && hint && <span className="bluezo-chat-hint">Click me</span>}
    {!open && !callOpen && <button type="button" className="bluezo-chat-opener" draggable={false} onDragStart={event => event.preventDefault()} style={dragPosition ? { left: dragPosition.x, top: dragPosition.y, right: 'auto', bottom: 'auto' } : undefined} onPointerDown={pointerDown} onClick={() => { if (suppressClick.current) { suppressClick.current = false; return }; openChat() }} aria-label="Open Bluezo AI" aria-expanded={false}><Character state="idle" wave={wave} /><span className="bluezo-chat-name">Bluezo AI</span></button>}
  </div>
}
