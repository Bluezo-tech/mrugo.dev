import { useLayoutEffect } from 'react'

/**
 * Reveals elements marked with data-reveal as they scroll into view.
 *
 * Deliberately cautious:
 * - does nothing if the browser lacks IntersectionObserver
 * - does nothing when the visitor prefers reduced motion
 * - sections reveal as they enter view
 */
export default function useScrollReveal(routeKey: string) {
  useLayoutEffect(() => {
    const root = document.documentElement

    if (!('IntersectionObserver' in window)) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const targets = Array.from(
      document.querySelectorAll<HTMLElement>('[data-reveal], main .section-head, main .project-card, main .preview-card, main .book-card, main .list-card, main .course-card, main .social-card, main .stat-card, main .organization-item, main .xp-card, main .xp-intro-copy'),
    )
    if (targets.length === 0) return

    root.classList.add('reveal-ready')
    targets.forEach((target) => target.classList.add('reveal'))

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return
          entry.target.classList.add('is-visible')
          observer.unobserve(entry.target)
        })
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.06 },
    )

    targets.forEach((target) => observer.observe(target))
    return () => {
      observer.disconnect()
      root.classList.remove('reveal-ready')
      targets.forEach((target) => target.classList.remove('reveal', 'is-visible'))
    }
  }, [routeKey])
}
