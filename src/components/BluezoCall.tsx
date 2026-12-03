import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { submitInquiry } from '../lib/inquiries'
import idleVideo from '../assets/images/bluezo-support/v3-01-idle-loop.mp4'
import idleImage from '../assets/images/bluezo-support/v3-01-idle.webp'
import workingVideo from '../assets/images/bluezo-support/v3-02-working-typing-loop.mp4'
import workingImage from '../assets/images/bluezo-support/v3-02-working-typing.webp'
import greetingAudioFile from '../assets/images/bluezo-support/muse-ugo-greeting.mp3'
import './BluezoCall.css'

type Kind = 'contact' | 'hire'
type Step = 'name' | 'email' | 'message' | 'confirm'
type Form = { kind: Kind; step: Step; name: string; email: string; message: string }
type Props = { onEnd: (summary: string, failed?: boolean) => void }
const UGO_PRONUNCIATION = { written: 'Ugo', spoken: 'oo-goh', ipa: '/uːɡoʊ/' } as const
const UGOCHUKWU_PRONUNCIATION = { written: 'Ugochukwu', spoken: 'oo-go-CHOO-kwoo' } as const
const formatTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
const emailPattern = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i
const initialTestSeconds = () => {
  if (!import.meta.env.DEV) return 0
  const value = Number(new URLSearchParams(window.location.search).get('__callTestAt'))
  return Number.isInteger(value) && value >= 0 && value < 600 ? value : 0
}
const navigation = [
  { pattern: /home(?:page)?|start page/i, href: '/' },
  { pattern: /footer|bottom of (?:the )?(?:site|page)/i, href: '/#footer' },
  { pattern: /social|linkedin|github|tiktok|twitter/i, href: '/#socials' },
  { pattern: /about/i, href: '/about' },
  { pattern: /project|portfolio|work sample/i, href: '/projects' },
  { pattern: /experience|career/i, href: '/experience' },
  { pattern: /e-book|ebook|book/i, href: '/ebooks' },
  { pattern: /class|course|lesson/i, href: '/classes' },
  { pattern: /source code/i, href: '/source-code' },
  { pattern: /contact/i, href: '/#contact' },
  { pattern: /hire/i, href: '/hire' },
  { pattern: /support|donat|payment/i, href: '/#support' },
]

export default function BluezoCall({ onEnd }: Props) {
  const navigate = useNavigate()
  const [seconds, setSeconds] = useState(initialTestSeconds)
  const [speakerMuted, setSpeakerMuted] = useState(false)
  const [micMuted, setMicMuted] = useState(false)
  const [status, setStatus] = useState<'starting' | 'listening' | 'thinking' | 'speaking' | 'mic-muted' | 'error'>('starting')
  const [micError, setMicError] = useState('')
  const [mouthOpen, setMouthOpen] = useState(false)
  const [form, setForm] = useState<Form | null>(null)
  const [sending, setSending] = useState(false)
  const recorder = useRef<MediaRecorder | null>(null)
  const stream = useRef<MediaStream | null>(null)
  const context = useRef<AudioContext | null>(null)
  const frame = useRef<number | undefined>(undefined)
  const listenTimer = useRef<number | undefined>(undefined)
  const active = useRef(true)
  const speakerMutedRef = useRef(false)
  const micMutedRef = useRef(false)
  const speakingRef = useRef(false)
  const greetingAudio = useRef<HTMLAudioElement | null>(null)
  const nameAudio = useRef<HTMLAudioElement | null>(null)
  const selectedVoice = useRef<SpeechSynthesisVoice | null>(null)
  const voiceChosen = useRef(false)
  const speechGeneration = useRef(0)
  const mouthTimer = useRef<number | undefined>(undefined)
  const thinkingCueTimer = useRef<number | undefined>(undefined)
  const thinkingCueUsed = useRef(false)
  const intro = useRef<'ask-name' | 'confirm-name' | 'ask-pronunciation' | 'ready'>('ask-name')
  const visitorName = useRef('')
  const ringTimer = useRef<number | undefined>(undefined)
  const ringAudio = useRef<AudioContext | null>(null)
  const formRef = useRef<Form | null>(null)
  const turns = useRef<string[]>([])
  const history = useRef<{ role: 'visitor' | 'assistant'; text: string }[]>([])
  const lastSpoken = useRef('')
  const callSessionId = useRef<string>(sessionStorage.getItem('bluezo-ai-session-id') || crypto.randomUUID())
  const speakRef = useRef<(text: string) => void>(() => {})
  const startListeningRef = useRef<(interrupt?: boolean) => void>(() => {})
  const secondsRef = useRef(seconds)

  function stopMedia() {
    window.cancelAnimationFrame(frame.current || 0)
    window.clearTimeout(listenTimer.current)
    if (recorder.current?.state === 'recording') { recorder.current.onstop = null; recorder.current.stop() }
    recorder.current = null
    stream.current?.getTracks().forEach(track => track.stop())
    stream.current = null
    void context.current?.close()
    context.current = null
  }

  function speechText(text: string) {
    return text
      .replace(/\bMr\.?\s+Ugo\b/gi, `Mister ${UGO_PRONUNCIATION.spoken}`)
      .replace(/\bUgochukwu\b/gi, UGOCHUKWU_PRONUNCIATION.spoken)
      .replace(/\bUgo\b/gi, UGO_PRONUNCIATION.spoken)
  }

  function stopSpeaking() {
    speechGeneration.current += 1
    speakingRef.current = false
    if (greetingAudio.current) {
      greetingAudio.current.onended = null
      greetingAudio.current.pause()
      greetingAudio.current = null
    }
    if (nameAudio.current) {
      nameAudio.current.onended = null
      nameAudio.current.pause()
      nameAudio.current = null
    }
    window.clearTimeout(mouthTimer.current)
    setMouthOpen(false)
    window.speechSynthesis?.cancel()
  }

  function clearThinkingCue() {
    window.clearTimeout(thinkingCueTimer.current)
    thinkingCueTimer.current = undefined
    thinkingCueUsed.current = false
  }

  function scheduleThinkingCue() {
    if (thinkingCueTimer.current !== undefined || thinkingCueUsed.current || speakerMutedRef.current) return
    thinkingCueTimer.current = window.setTimeout(() => {
      thinkingCueTimer.current = undefined
      if (!active.current || speakingRef.current) return
      thinkingCueUsed.current = true
      const cue = new SpeechSynthesisUtterance('One moment.')
      if (selectedVoice.current) cue.voice = selectedVoice.current
      const generation = speechGeneration.current
      cue.volume = 0.9
      cue.onstart = () => { if (active.current && generation === speechGeneration.current) setStatus('speaking') }
      cue.onend = () => { if (active.current && generation === speechGeneration.current) setStatus('thinking') }
      window.speechSynthesis.speak(cue)
    }, 2000)
  }

  function playTone(frequency: number, duration: number) {
    if (speakerMutedRef.current) return
    try {
      const audio = ringAudio.current || new AudioContext()
      ringAudio.current = audio
      void audio.resume().catch(() => {})
      const oscillator = audio.createOscillator()
      const gain = audio.createGain()
      oscillator.frequency.value = frequency
      gain.gain.setValueAtTime(0.001, audio.currentTime)
      gain.gain.linearRampToValueAtTime(0.045, audio.currentTime + 0.02)
      gain.gain.linearRampToValueAtTime(0.001, audio.currentTime + duration)
      oscillator.connect(gain).connect(audio.destination)
      oscillator.start()
      oscillator.stop(audio.currentTime + duration + 0.02)
    } catch { /* Audio is optional when the browser blocks it. */ }
  }

  function stopRing() { window.clearInterval(ringTimer.current); ringTimer.current = undefined }

  function finish(failed = false, extra = '') {
    if (!active.current) return
    active.current = false
    stopMedia()
    clearThinkingCue()
    stopSpeaking()
    stopRing()
    playTone(392, 0.16)
    const endingAudio = ringAudio.current
    ringAudio.current = null
    window.setTimeout(() => void endingAudio?.close(), 300)
    const summary = failed ? 'The call ended — please continue in the chat.' : [
      'Call ended.',
      turns.current.length ? `Discussed: ${turns.current.slice(-3).join('; ')}.` : '',
      formRef.current ? `${formRef.current.kind === 'hire' ? 'Hire Me' : 'Contact'} form ${formRef.current.step === 'confirm' ? 'ready for confirmation' : 'partly filled'}.` : '',
      extra,
    ].filter(Boolean).join(' ')
    onEnd(summary, failed)
  }

  function speak(text: string) {
    if (!active.current) return
    text = text.replace(/^(?:sorry|no worries at all)[,.! ]*/i, '').trim() || 'I could not verify that from the site information.'
    clearThinkingCue()
    stopMedia()
    history.current.push({ role: 'assistant', text })
    lastSpoken.current = text.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim()
    setStatus(micMutedRef.current ? 'mic-muted' : 'speaking')
    if (speakerMutedRef.current || !('speechSynthesis' in window)) {
      speakingRef.current = false
      window.setTimeout(() => { if (active.current && !micMutedRef.current) startListeningRef.current() }, 600)
      return
    }
    stopSpeaking()
    speakingRef.current = true
    const generation = speechGeneration.current
    if (!voiceChosen.current) {
      const voices = window.speechSynthesis.getVoices()
      selectedVoice.current = voices.find(voice => /^en/i.test(voice.lang) && /jenny|aria|samantha|female|zira/i.test(voice.name)) || voices.find(voice => /^en/i.test(voice.lang)) || null
      voiceChosen.current = true
    }
    const ended = () => {
      if (!active.current || generation !== speechGeneration.current) return
      speakingRef.current = false
      setMouthOpen(false)
      stopMedia()
      if (!micMutedRef.current) window.setTimeout(() => { if (active.current && !micMutedRef.current) startListeningRef.current() }, 500)
    }
    const playPart = () => {
      if (!active.current || generation !== speechGeneration.current) return
      const utterance = new SpeechSynthesisUtterance(speechText(text))
      utterance.rate = 1
      utterance.pitch = 1.12
      utterance.volume = 0.9
      if (selectedVoice.current) utterance.voice = selectedVoice.current
      utterance.onstart = () => { stopRing(); if (active.current && !micMutedRef.current) startListeningRef.current(true) }
      utterance.onboundary = event => {
        if (!active.current || generation !== speechGeneration.current || event.name === 'sentence') return
        setMouthOpen(true)
        window.clearTimeout(mouthTimer.current)
        mouthTimer.current = window.setTimeout(() => setMouthOpen(false), 160)
      }
      utterance.onend = () => { setMouthOpen(false); ended() }
      utterance.onerror = () => { setMouthOpen(false); ended() }
      window.speechSynthesis.speak(utterance)
    }
    playPart()
  }
  speakRef.current = speak

  async function handleSpeech(text: string) {
    if (!active.current) return
    if (/^(?:close|goodbye|hang up|end the call|bye for now)[.! ]*$/i.test(text.trim())) { finish(false, 'The visitor ended the call by voice.'); return }
    turns.current.push(text.slice(0, 100))
    history.current.push({ role: 'visitor', text })
    if (intro.current === 'ask-name') {
      const name = text.replace(/^(?:my name is|i am|i'm|it's|this is)\s+/i, '').replace(/[.!?]+$/, '').trim()
      if (name.length < 2 || name.length > 60) { speak('What name should I call you?'); return }
      visitorName.current = name
      intro.current = 'confirm-name'
      speak(`Hello ${name}. Did I say your name right?`)
      return
    }
    if (intro.current === 'confirm-name') {
      if (/\b(no|wrong|not quite|incorrect)\b/i.test(text)) { intro.current = 'ask-pronunciation'; speak('Please tell me how to say your name.'); return }
      intro.current = 'ready'
      speak('How can I help you today?')
      return
    }
    if (intro.current === 'ask-pronunciation') {
      visitorName.current = text.trim()
      intro.current = 'ready'
      speak('Thank you. How can I help you today?')
      return
    }
    const current = formRef.current
    if (current) {
      if (current.step === 'name') {
        const name = text.replace(/^(?:my name is|i am|i'm|it's)\s+/i, '').replace(/[.!?]+$/, '').trim()
        if (name.length < 2) { speak('I did not catch your name. Please say it again.'); return }
        const next = { ...current, name, step: 'email' as Step }; formRef.current = next; setForm(next)
        speak(`Thanks, ${name}. What is your email address?`); return
      }
      if (current.step === 'email') {
        const email = (text.match(emailPattern)?.[0] || text.toLowerCase().replace(/\s+at\s+/g, '@').replace(/\s+dot\s+/g, '.').replace(/\s/g, '')).trim()
        if (!emailPattern.test(email)) { speak('I did not catch a valid email address. Please say it again, or end the call and type it in chat.'); return }
        const next = { ...current, email, step: 'message' as Step }; formRef.current = next; setForm(next)
        speak(current.kind === 'hire' ? 'What would you like Ugo to build?' : 'What would you like to tell Ugo?'); return
      }
      if (current.step === 'message') {
        const next = { ...current, message: text.trim(), step: 'confirm' as Step }; formRef.current = next; setForm(next)
        speak(`I have ${next.name}, ${next.email}, and your message: ${next.message}. Shall I send it to Ugo?`); return
      }
      if (/\b(yes|send it|confirm|go ahead|please do)\b/i.test(text)) {
        setSending(true)
        try {
          await submitInquiry({ source: current.kind, name: current.name, email: current.email, subject: current.kind === 'hire' ? 'Project enquiry via Bluezo call' : 'Message via Bluezo call', message: current.message, project_type: current.kind === 'hire' ? 'Project enquiry' : undefined, preferred_contact: current.kind === 'hire' ? ['Email'] : undefined })
          formRef.current = null; setForm(null)
          speak('Sent — Ugo has your message and will follow up.')
        } catch (error) { speak(`The message was not sent. ${error instanceof Error ? error.message : 'Please try the text chat.'}`) }
        finally { setSending(false) }
        return
      }
      if (/\b(no|cancel|change|edit)\b/i.test(text)) { formRef.current = null; setForm(null); speak('Okay. I have not sent anything. What would you like to do?'); return }
      speak('Please say yes to send it, or no to cancel.'); return
    }
    if (/\b(?:take me to|go to|navigate to|open|show me)\b/i.test(text)) {
      const page = navigation.find(item => item.pattern.test(text))
      if (page) {
        navigate(page.href)
        if (page.href.includes('#')) window.setTimeout(() => document.getElementById(page.href.split('#')[1])?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80)
        speak(`Opening ${page.href === '/' ? 'the homepage' : page.href.split('#').pop()?.replace('/', '') || 'that page'} now.`)
        return
      }
    }
    if (/\b(?:contact|hire me|send (?:ugo|a message)|project enquiry)\b/i.test(text) && /\b(?:fill|write|send|message|contact|hire|start)\b/i.test(text)) {
      const kind: Kind = /\b(?:hire|project)\b/i.test(text) ? 'hire' : 'contact'
      const next: Form = { kind, step: 'name', name: '', email: '', message: '' }
      formRef.current = next; setForm(next)
      speak(`I can fill the ${kind === 'hire' ? 'Hire Me' : 'Contact'} form as we talk. What is your name?`)
      return
    }
    if (/\b(?:pay|donate|support the work)\b/i.test(text)) {
      navigate('/#support')
      window.setTimeout(() => document.getElementById('support')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80)
      speak('Opening the existing Support section. Please choose and confirm an amount before paying.')
      return
    }
    setStatus('thinking')
    scheduleThinkingCue()
    try {
      const hostedUrl = import.meta.env.VITE_SUPABASE_URL ? `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/bluezo-chat` : ''
      const url = import.meta.env.DEV ? (import.meta.env.VITE_BLUEZO_CHAT_WEBHOOK_URL || hostedUrl) : hostedUrl
      if (!url) throw new Error('The assistant is not connected.')
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (import.meta.env.VITE_SUPABASE_URL && url.startsWith(import.meta.env.VITE_SUPABASE_URL) && import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY) {
        headers.apikey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
        headers.Authorization = `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`
      }
      const response = await fetch(url, { method: 'POST', headers, body: JSON.stringify({ message: text, sessionId: callSessionId.current, history: history.current.slice(-6) }), signal: AbortSignal.timeout(65000) })
      if (!response.ok) throw new Error(`Assistant HTTP ${response.status}`)
      const data: unknown = await response.json()
      if (!data || typeof data !== 'object' || !('reply' in data) || typeof data.reply !== 'string') throw new Error('Assistant returned no reply')
      const pagePath = 'page' in data && typeof data.page === 'string' ? data.page : ''
      if ('action' in data && data.action === 'navigate' && navigation.some(item => item.href === pagePath)) {
        navigate(pagePath)
        if (pagePath.includes('#')) window.setTimeout(() => document.getElementById(pagePath.split('#')[1])?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80)
      }
      speak(data.reply)
    } catch (error) {
      speak(error instanceof Error ? `I could not answer right now. ${error.message}` : 'I could not answer right now. Please continue in chat.')
    }
  }

  async function startListening(interrupt = false) {
    if (!active.current || secondsRef.current >= 600 || micMutedRef.current || stream.current) return
    if (!interrupt) setStatus('listening')
    try {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      if (!active.current) { mic.getTracks().forEach(track => track.stop()); return }
      if (micMutedRef.current || stream.current) { mic.getTracks().forEach(track => track.stop()); return }
      setMicError('')
      stream.current = mic
      const audio = new AudioContext()
      context.current = audio
      const analyser = audio.createAnalyser()
      analyser.fftSize = 2048
      audio.createMediaStreamSource(mic).connect(analyser)
      const samples = new Uint8Array(analyser.fftSize)
      const chunks: Blob[] = []
      const media = new MediaRecorder(mic)
      recorder.current = media
      const started = performance.now()
      let spokeAt = 0
      let hasSpeech = false
      let voiceFrames = 0
      let voicedMs = 0
      let lastFrame = started
      let finishing = false
      let interrupted = false
      media.ondataavailable = event => { if (event.data.size) chunks.push(event.data) }
      media.onstop = async () => {
        window.cancelAnimationFrame(frame.current || 0)
        mic.getTracks().forEach(track => track.stop())
        if (stream.current === mic) stream.current = null
        await audio.close()
        if (context.current === audio) context.current = null
        if (!active.current) return
        if (!hasSpeech || voicedMs < 450 || !chunks.length) { window.setTimeout(() => startListeningRef.current(speakingRef.current), 350); return }
        setStatus('thinking')
        scheduleThinkingCue()
        try {
          const response = await fetch('/api/bluezo-transcribe', { method: 'POST', headers: { 'Content-Type': media.mimeType || 'audio/webm' }, body: new Blob(chunks, { type: media.mimeType || 'audio/webm' }), signal: AbortSignal.timeout(35000) })
          if (!response.ok) throw new Error(`Groq transcription HTTP ${response.status}`)
          const result: unknown = await response.json()
          if (!result || typeof result !== 'object' || !('text' in result) || typeof result.text !== 'string' || !result.text.trim()) throw new Error('No speech detected')
          const transcript = result.text.trim()
          const normalized = transcript.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim()
          if (/^(?:thank you(?: for watching)?|subscribe|okay|so|you|Продолжение следует)[.!\s]*$/i.test(transcript) || (normalized.length > 8 && lastSpoken.current.includes(normalized))) { startListeningRef.current(speakingRef.current); return }
          await handleSpeech(transcript)
        } catch { speakRef.current('I could not hear that clearly. Please try speaking again, or continue in the chat.') }
      }
      media.start()
      const measure = () => {
        if (!active.current || finishing || media.state !== 'recording') return
        analyser.getByteTimeDomainData(samples)
        let sum = 0
        for (const value of samples) sum += (value - 128) ** 2
        const level = Math.sqrt(sum / samples.length) / 128
        const now = performance.now()
        const delta = Math.min(50, now - lastFrame)
        lastFrame = now
        if (level > (speakingRef.current ? 0.07 : 0.04)) { voiceFrames += 1; voicedMs += delta; if (voiceFrames >= 6) { hasSpeech = true; spokeAt = now } }
        else voiceFrames = 0
        if (interrupt && !interrupted && hasSpeech && voicedMs > 400 && speakingRef.current) {
          interrupted = true
          stopSpeaking()
          setStatus('listening')
        }
        if ((hasSpeech && now - spokeAt > 850 && now - started > 900) || now - started > 15000) {
          finishing = true; media.stop(); return
        }
        frame.current = requestAnimationFrame(measure)
      }
      frame.current = requestAnimationFrame(measure)
    } catch {
      if (!active.current || micMutedRef.current) return
      setMicError('Microphone access is needed. Allow it in your browser, then press Retry microphone.')
      setStatus('error')
      stopSpeaking()
      const request = new SpeechSynthesisUtterance('Please allow the microphone to talk to me.')
      window.speechSynthesis?.speak(request)
    }
  }
  startListeningRef.current = interrupt => { void startListening(interrupt) }

  useEffect(() => {
    active.current = true
    sessionStorage.setItem('bluezo-ai-session-id', callSessionId.current)
    playTone(440, 0.18)
    ringTimer.current = window.setInterval(() => playTone(440, 0.18), 750)
    const greeting = new Audio(greetingAudioFile)
    greeting.volume = 0.9
    greetingAudio.current = greeting
    greeting.onplay = () => {
      stopRing()
      speakingRef.current = true
      setStatus('speaking')
      if (!micMutedRef.current) startListeningRef.current(true)
    }
    greeting.onended = () => {
      greetingAudio.current = null
      speakingRef.current = false
      stopMedia()
      if (active.current) speakRef.current('What is your name?')
    }
    void greeting.play().catch(() => {
      greetingAudio.current = null
      stopRing()
      speakRef.current(`Hello, welcome to Mr ${UGO_PRONUNCIATION.written}'s portfolio. How can I help you today? What is your name?`)
    })
    const timer = window.setInterval(() => {
      if (!active.current) return
      secondsRef.current += 1
      setSeconds(secondsRef.current)
      if (secondsRef.current === 480) speakRef.current('Your voice call will end soon.')
      if (secondsRef.current >= 600) {
        window.clearInterval(timer)
        stopMedia()
        if ('speechSynthesis' in window) {
          window.speechSynthesis.cancel()
          const utterance = new SpeechSynthesisUtterance('Please continue in the chat')
          utterance.onend = () => finish(false, 'Please continue in the chat.')
          utterance.onerror = () => finish(false, 'Please continue in the chat.')
          window.speechSynthesis.speak(utterance)
          window.setTimeout(() => finish(false, 'Please continue in the chat.'), 3500)
        } else finish(false, 'Please continue in the chat.')
      }
    }, 1000)
    return () => { window.clearInterval(timer); stopRing(); clearThinkingCue(); if (active.current) void ringAudio.current?.close(); active.current = false; stopMedia(); greetingAudio.current?.pause(); greetingAudio.current = null; window.speechSynthesis?.cancel() }
  }, [])

  const working = status === 'thinking'
  return <>
    {form && <aside className="bluezo-call-form" aria-label={`${form.kind === 'hire' ? 'Hire Me' : 'Contact'} form being filled`}>
      <strong>{form.kind === 'hire' ? 'Hire Me' : 'Contact'}</strong>
      <label>Name<input value={form.name} onChange={event => { const next = { ...form, name: event.target.value }; formRef.current = next; setForm(next) }} aria-label="Call form name" /></label>
      <label>Email<input value={form.email} onChange={event => { const next = { ...form, email: event.target.value }; formRef.current = next; setForm(next) }} aria-label="Call form email" /></label>
      <label>{form.kind === 'hire' ? 'Project' : 'Message'}<textarea value={form.message} onChange={event => { const next = { ...form, message: event.target.value }; formRef.current = next; setForm(next) }} aria-label="Call form message" rows={3} /></label>
      <small>{sending ? 'Sending…' : form.step === 'confirm' ? 'Waiting for your yes before sending' : `Listening for ${form.step}`}</small>
    </aside>}
    <section className="bluezo-call" role="dialog" aria-label="Bluezo Support voice call">
      <div className="bluezo-call-avatar" aria-hidden="true">
        <video className={`bluezo-call-clip${working ? '' : ' is-active'}`} src={idleVideo} poster={idleImage} autoPlay loop muted playsInline preload="auto" />
        <video className={`bluezo-call-clip${working ? ' is-active' : ''}`} src={workingVideo} poster={workingImage} autoPlay loop muted playsInline preload="auto" />
        <span className={`bluezo-call-mouth${mouthOpen && !working ? ' is-open' : ''}`} />
      </div>
      <strong>Bluezo Support</strong>
      <time aria-label="Call duration">{formatTime(seconds)}</time>
      <span className="bluezo-call-status" role="status">{micMuted ? 'Mic muted' : status === 'starting' ? 'Connecting…' : status === 'listening' ? 'Listening…' : status === 'thinking' ? 'Thinking…' : status === 'speaking' ? 'Speaking…' : 'Microphone needed'}</span>
      {micError && <div className="bluezo-call-mic-error"><p>{micError}</p><button type="button" onClick={() => { setMicError(''); startListeningRef.current() }}>Retry microphone</button></div>}
      <div className="bluezo-call-actions">
        <button type="button" onClick={() => {
          speakerMutedRef.current = !speakerMutedRef.current
          setSpeakerMuted(speakerMutedRef.current)
          if (speakerMutedRef.current && speakingRef.current) { stopSpeaking(); stopMedia(); if (!micMutedRef.current) startListeningRef.current() }
        }} aria-label={speakerMuted ? 'Unmute speaker' : 'Mute speaker'}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />{speakerMuted ? <path d="m17 9 5 6m0-6-5 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /> : <path d="M16 9c2 1.4 2 4.6 0 6m2-9c4 3 4 9 0 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />}</svg></button>
        <button type="button" onClick={() => {
          micMutedRef.current = !micMutedRef.current
          setMicMuted(micMutedRef.current)
          if (micMutedRef.current) { stopMedia(); if (!speakingRef.current) setStatus('mic-muted') }
          else startListeningRef.current(speakingRef.current)
        }} aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'}><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="12" rx="3" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M6 11a6 6 0 0 0 12 0M12 17v4m-4 0h8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />{micMuted && <path d="M3 3 21 21" stroke="currentColor" strokeWidth="2" />}</svg></button>
        <button className="bluezo-call-end" type="button" onClick={() => finish()} aria-label="End call"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 14c4.8-4.5 11.2-4.5 16 0l-1.5 3.5-4-1.4v-2.2a11.6 11.6 0 0 0-5 0v2.2l-4 1.4L4 14Z" fill="currentColor" /></svg></button>
      </div>
    </section>
  </>
}
