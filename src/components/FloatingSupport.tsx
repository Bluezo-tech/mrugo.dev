import { useEffect, useRef, useState } from 'react'
import { HandCoinsIcon } from './Icons'
import SupportModal from './SupportModal'
import './FloatingSupport.css'

export default function FloatingSupport() {
  const [open, setOpen] = useState(false)
  const [visible, setVisible] = useState(false)
  const [showLabel, setShowLabel] = useState(false)
  const [closingLabel, setClosingLabel] = useState(false)
  const wasLabelVisible = useRef(false)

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

  return <>
    <button
      type="button"
      className={`floating-payment-support${visible ? '' : ' is-hidden'}${showLabel ? ' is-showing-label' : ''}${closingLabel ? ' is-closing-label' : ''}`}
      aria-label="Support the work"
      aria-haspopup="dialog"
      aria-hidden={!visible}
      tabIndex={visible ? 0 : -1}
      onClick={() => setOpen(true)}
    >
      <span className="floating-payment-support-label">Support me</span>
      <span className="floating-payment-support-icon"><HandCoinsIcon /></span>
    </button>
    {open && <SupportModal onClose={() => setOpen(false)} />}
  </>
}
