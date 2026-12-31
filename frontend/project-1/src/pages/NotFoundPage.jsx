import { useEffect } from 'react'
import AppIcon from '../components/common/AppIcon'
import StorefrontShell from '../components/store/StorefrontShell'
import { useStore } from '../context/StoreContext'
import { TRAMA_CONTACT, UI_CLASSES } from '../data/catalog'

export default function NotFoundPage() {
  const { currentPath, goHome, openSupport } = useStore()

  useEffect(() => {
    document.title = '404 — Page Not Found · TRAMA'
  }, [])

  return (
    <StorefrontShell>
      <section
        aria-labelledby="trama-404-heading"
        className="mx-auto flex min-h-[calc(100vh-220px)] max-w-[1800px] items-center px-5 py-16 sm:px-10 lg:px-12 lg:py-24"
      >
        <div className="grid w-full items-end gap-10 border-y border-line py-12 lg:grid-cols-[0.95fr_1.15fr] lg:gap-16 lg:py-20">
          <div>
            <p className="flex items-center gap-3 text-xs font-semibold tracking-[.22em] text-earth uppercase">
              <span aria-hidden="true" className="h-px w-7 bg-earth" /> Error 404 / Unlisted Route
            </p>
            <p
              aria-hidden="true"
              className="mt-4 font-serif text-[clamp(6.8rem,17vw,13.5rem)] leading-[.76] font-medium tracking-[-.06em] text-ink select-none"
            >
              404
            </p>
            <p className="mt-6 max-w-xs text-xs tracking-[.16em] text-muted uppercase">
              TRAMA · The Atelier Edit
            </p>
          </div>

          <div className="max-w-xl">
            <h1
              id="trama-404-heading"
              className="font-serif text-[clamp(2.4rem,4vw,4rem)] leading-[.95] font-medium tracking-[-.04em] text-ink"
            >
              This page is not in the <em className="font-normal">atelier.</em>
            </h1>
            <p className="mt-4 text-sm leading-7 text-muted">
              The address you visited may have been moved, withdrawn from the collection, or typed
              incorrectly. Return to the main collection or contact our client care team for
              assistance.
            </p>

            <div className="mt-6 border border-line bg-paper px-4 py-3">
              <p className="text-[11px] tracking-[.16em] text-muted uppercase">Requested path</p>
              <p className="mt-1 break-all font-mono text-xs text-ink">{currentPath || '/'}</p>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button type="button" onClick={goHome} className={UI_CLASSES.primary}>
                Return to Collection
                <AppIcon name="arrow" size={17} />
              </button>
              <a
                href="/support"
                onClick={(event) => {
                  event.preventDefault()
                  openSupport()
                }}
                className={UI_CLASSES.outline}
              >
                <AppIcon name="support" size={16} />
                Contact Support
              </a>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-line pt-5 text-xs text-muted">
              <span>Need direct help?</span>
              <a
                href={`mailto:${TRAMA_CONTACT.email}`}
                className="inline-flex min-h-11 items-center gap-1.5 text-ink transition hover:text-earth"
              >
                <AppIcon name="mail" size={14} className="text-muted" />
                <span className="break-all">{TRAMA_CONTACT.email}</span>
              </a>
              <a
                href={TRAMA_CONTACT.phoneHref}
                className="inline-flex min-h-11 items-center gap-1.5 text-ink transition hover:text-earth"
              >
                <AppIcon name="phone" size={14} className="text-muted" />
                <span>{TRAMA_CONTACT.phoneDisplay}</span>
              </a>
            </div>
          </div>
        </div>
      </section>
    </StorefrontShell>
  )
}
