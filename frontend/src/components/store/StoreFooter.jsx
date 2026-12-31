import { useStore } from '../../context/StoreContext'
import { NAV_GROUPS, TRAMA_CONTACT } from '../../data/catalog'
import AppIcon from '../common/AppIcon'
import BrandLogo from '../common/BrandLogo'

export default function StoreFooter() {
  const { browse, scrollReviews, openSupport, goHome } = useStore()

  const handleSupportClick = (event) => {
    event.preventDefault()
    openSupport()
  }

  return (
    <footer className="border-t border-line bg-paper text-ink">
      <div className="mx-auto max-w-[1800px] px-5 pt-14 pb-8 sm:px-10 lg:px-12 lg:pt-16 lg:pb-10">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12 md:gap-8">
          <div className="md:col-span-5 lg:col-span-5">
            <button
              type="button"
              onClick={goHome}
              aria-label="TRAMA home"
              className="inline-flex min-h-11 items-center"
            >
              <BrandLogo variant="footer" />
            </button>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted">
              Considered clothing. Quietly made. Tailored silhouettes crafted in limited runs from
              honest natural fibers.
            </p>
            <p className="mt-5 text-xs tracking-[.16em] text-muted uppercase">
              {TRAMA_CONTACT.location}
            </p>
            <p className="mt-1 text-xs text-muted">{TRAMA_CONTACT.hours}</p>
          </div>

          <nav aria-label="Footer collection links" className="md:col-span-3 lg:col-span-3">
            <p className="text-xs font-semibold tracking-[.18em] text-earth uppercase">
              Collection
            </p>
            <ul className="mt-3 space-y-0.5">
              <li>
                <a
                  href="/products"
                  onClick={(event) => {
                    event.preventDefault()
                    browse('All pieces')
                  }}
                  className="inline-flex min-h-11 items-center text-sm font-medium text-ink transition hover:text-earth"
                >
                  All Pieces
                </a>
              </li>
              {NAV_GROUPS.map((item) => (
                <li key={item}>
                  <button
                    type="button"
                    onClick={() => browse(item)}
                    className="inline-flex min-h-11 items-center text-sm text-ink transition hover:text-earth"
                  >
                    {item}
                  </button>
                </li>
              ))}
              <li>
                <button
                  type="button"
                  onClick={scrollReviews}
                  className="inline-flex min-h-11 items-center text-sm text-ink transition hover:text-earth"
                >
                  Client Impressions
                </button>
              </li>
            </ul>
          </nav>

          <div className="md:col-span-4 lg:col-span-4">
            <p className="text-xs font-semibold tracking-[.18em] text-earth uppercase">
              Client Care
            </p>
            <address className="mt-3 space-y-1 not-italic">
              <a
                href={`mailto:${TRAMA_CONTACT.email}`}
                className="flex min-h-11 items-center gap-3 text-sm text-ink transition hover:text-earth"
              >
                <AppIcon name="mail" size={17} className="text-muted" />
                <span className="break-all">{TRAMA_CONTACT.email}</span>
              </a>
              <a
                href={TRAMA_CONTACT.phoneHref}
                className="flex min-h-11 items-center gap-3 text-sm text-ink transition hover:text-earth"
              >
                <AppIcon name="phone" size={17} className="text-muted" />
                <span>{TRAMA_CONTACT.phoneDisplay}</span>
              </a>
            </address>

            <div className="mt-4 border-t border-line pt-4">
              <a
                href="/support"
                onClick={handleSupportClick}
                className="inline-flex min-h-11 items-center gap-2.5 text-sm font-medium text-ink transition hover:text-earth"
              >
                <AppIcon name="support" size={17} className="text-earth" />
                <span>Contact Support Team</span>
                <AppIcon name="diagonal" size={15} className="text-muted" />
              </a>
              <p className="text-xs leading-relaxed text-muted">
                Questions on sizing, orders, returns, or garment care.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6 text-xs text-muted">
          <p>© {new Date().getFullYear()} TRAMA Atelier. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-6">
            <a
              href="/support"
              onClick={handleSupportClick}
              className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted transition hover:text-ink"
            >
              Client Support <AppIcon name="diagonal" size={14} />
            </a>
          </div>
        </div>
      </div>
    </footer>
  )
}
