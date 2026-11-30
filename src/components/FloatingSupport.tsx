import { useEffect, useRef, useState } from 'react'
import { HandCoinsIcon } from './Icons'
import SupportModal from './SupportModal'
import './FloatingSupport.css'

type Point = { x: number; y: number }
const positionKey = () => `floating-payment-support-position-v5-${window.innerWidth <= 600 ? 'mobile' : 'desktop'}`
const savedPosition = (): Point | null => {
  try { return JSON.parse(localStorage.getItem(positionKey()) || 'null') as Point | null } catch { return null }
}

export default function FloatingSupport() {
  const [open, setOpen] = useState(false)
  const [visible, setVisible] = useState(false)
  const [showLabel, setShowLabel] = useState(false)
  const [closingLabel, setClosingLabel] = useState(false)
  const [automaticPosition, setAutomaticPosition] = useState<Point | null>(null)
  const [position, setPosition] = useState<Point | null>(savedPosition)
  const drag = useRef<{ x: number; y: number; startX: number; startY: number; moved: boolean } | null>(null)
  const hasDragged = useRef(false)
  const suppressClick = useRef(false)
  const wasLabelVisible = useRef(false)
  const sizeClass = useRef(window.innerWidth <= 600 ? 'mobile' : 'desktop')

  useEffect(() => {
    if (showLabel) { setClosingLabel(false); wasLabelVisible.current = true; return }
    if (!wasLabelVisible.current) return
    wasLabelVisible.current = false
    setClosingLabel(true)
    const timer = window.setTimeout(() => setClosingLabel(false), 850)
    return () => window.clearTimeout(timer)
  }, [showLabel])

  useEffect(() => {
    const timers: number[] = []
    const later = (fn: () => void, ms: number) => { timers.push(window.setTimeout(fn, ms)) }
    let repeatTimer: number | undefined
    const showOnce = () => {
      setVisible(true)
      later(() => setShowLabel(true), 1000)
      later(() => setShowLabel(false), 6500)
      later(() => setShowLabel(true), 9000)
      later(() => setShowLabel(false), 14500)
      later(() => setVisible(false), 18500)
    }
    later(() => {
      showOnce()
      repeatTimer = window.setInterval(showOnce, 30000)
    }, 20000)
    return () => { timers.forEach(window.clearTimeout); window.clearInterval(repeatTimer) }
  }, [])

  useEffect(() => {
    if (position && hasDragged.current) localStorage.setItem(positionKey(), JSON.stringify(position))
  }, [position])

  useEffect(() => {
    const onResize = () => {
      const nextClass = window.innerWidth <= 600 ? 'mobile' : 'desktop'
      if (nextClass === sizeClass.current) return
      sizeClass.current = nextClass
      hasDragged.current = false
      setAutomaticPosition(null)
      setPosition(savedPosition())
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    if (position) return
    const placeAboveAvatar = () => {
      const avatar = document.querySelector('.bluezo-chat-root:not(.is-open) .bluezo-chat-opener')?.getBoundingClientRect()
      if (!avatar) return
      const next = {
        x: Math.max(120, Math.min(window.innerWidth - 62, avatar.left + (avatar.width - (window.innerWidth <= 600 ? 48 : 54)) / 2)),
        y: Math.max(8, Math.min(window.innerHeight - 62, avatar.top - 64)),
      }
      setAutomaticPosition(previous => previous?.x === next.x && previous?.y === next.y ? previous : next)
    }
    placeAboveAvatar()
    const interval = window.setInterval(placeAboveAvatar, 800)
    window.addEventListener('resize', placeAboveAvatar)
    return () => { window.clearInterval(interval); window.removeEventListener('resize', placeAboveAvatar) }
  }, [position])

  function onPointerDown(event: React.PointerEvent<HTMLButtonElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    drag.current = { x: rect.left, y: rect.top, startX: event.clientX, startY: event.clientY, moved: false }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function onPointerMove(event: React.PointerEvent<HTMLButtonElement>) {
    if (!drag.current) return
    const current = drag.current
    const dx = event.clientX - current.startX
    const dy = event.clientY - current.startY
    if (Math.hypot(dx, dy) > 7) current.moved = true
    if (!current.moved) return
    hasDragged.current = true
    setPosition({
      x: Math.max(120, Math.min(window.innerWidth - 62, current.x + dx)),
      y: Math.max(8, Math.min(window.innerHeight - 62, current.y + dy)),
    })
  }

  function onPointerUp() {
    suppressClick.current = Boolean(drag.current?.moved)
    drag.current = null
  }

  return <>
    <button
      type="button"
      className={`floating-payment-support${visible ? '' : ' is-hidden'}${showLabel ? ' is-showing-label' : ''}${closingLabel ? ' is-closing-label' : ''}`}
      style={position || automaticPosition ? { left: Math.max(120, Math.min(window.innerWidth - 62, (position || automaticPosition)!.x)), top: (position || automaticPosition)!.y, right: 'auto', bottom: 'auto' } : undefined}
      aria-label="Support the work"
      aria-haspopup="dialog"
      aria-hidden={!visible}
      tabIndex={visible ? 0 : -1}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onClick={() => { if (suppressClick.current) { suppressClick.current = false; return }; setOpen(true) }}
    >
      <span className="floating-payment-support-label">Support me</span>
      <span className="floating-payment-support-icon"><HandCoinsIcon /></span>
    </button>
    {open && <SupportModal onClose={() => setOpen(false)} />}
  </>
}
