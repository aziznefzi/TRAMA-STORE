import { useStore } from '../../context/StoreContext'
import { NAV_GROUPS, UI_CLASSES } from '../../data/catalog'
import AppIcon from '../common/AppIcon'
import BrandLogo from '../common/BrandLogo'
import ThemeToggle from '../common/ThemeToggle'

export default function StoreHeader() {
  const {
    route,
    group,
    query,
    cartCount,
    navOpen,
    setNavOpen,
    setSearchDraft,
    setScene,
    browse,
    scrollReviews,
    openSupport,
    goHome,
  } = useStore()

  const mobileLinks = ['All pieces', ...NAV_GROUPS, 'Reviews', 'Support', 'Account']

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-canvas">
      <div className="mx-auto grid min-h-[73px] max-w-[1800px] grid-cols-[1fr_auto] items-center px-4 sm:px-10 lg:grid-cols-[1fr_auto_1fr] lg:px-12">
        <div className="flex items-center">
          <button
            type="button"
            className={`${UI_CLASSES.iconButton} -ml-2 lg:hidden`}
            aria-label="Menu"
            aria-expanded={navOpen}
            onClick={() => setNavOpen(!navOpen)}
          >
            <AppIcon name="menu" />
          </button>
          <button
            type="button"
            aria-label="TRAMA home"
            onClick={goHome}
            className="inline-flex min-h-11 items-center"
          >
            <BrandLogo variant="header" />
          </button>
        </div>

        <nav aria-label="Store navigation" className="hidden items-center gap-8 lg:flex">
          <button
            type="button"
            onClick={() => browse('All pieces')}
            className={`min-h-11 text-sm transition ${
              route === 'products' && group === 'All pieces' ? 'text-earth' : 'text-ink'
            } hover:text-earth`}
          >
            All Pieces
          </button>
          {NAV_GROUPS.map((item) => (
            <button
              type="button"
              key={item}
              onClick={() => browse(item)}
              className={`min-h-11 text-sm transition ${
                route === 'products' && group === item ? 'text-earth' : 'text-ink'
              } hover:text-earth`}
            >
              {item}
            </button>
          ))}
          <button
            type="button"
            onClick={scrollReviews}
            className="min-h-11 text-sm text-ink transition hover:text-earth"
          >
            Reviews
          </button>
        </nav>

        <div className="flex items-center justify-end sm:gap-1">
          <button
            type="button"
            className={UI_CLASSES.iconButton}
            aria-label="Search store"
            onClick={() => {
              setSearchDraft(query)
              setScene('search')
            }}
          >
            <AppIcon name="search" />
          </button>
          <ThemeToggle />
          <button
            type="button"
            className={`${UI_CLASSES.iconButton} hidden sm:inline-flex`}
            aria-label="Account"
            onClick={() => setScene('account')}
          >
            <AppIcon name="user" />
          </button>
          <button
            type="button"
            className="inline-flex min-h-11 items-center gap-1.5 px-2 text-ink transition hover:bg-panel"
            aria-label={`Shopping bag, ${cartCount} items`}
            onClick={() => setScene('bag')}
          >
            <AppIcon name="bag" />
            <span
              aria-live="polite"
              className="grid min-w-5 place-items-center rounded-full bg-ink px-1 text-xs leading-5 text-canvas"
            >
              {cartCount}
            </span>
          </button>
        </div>
      </div>

      {navOpen && (
        <nav
          className="flex flex-wrap gap-x-5 border-t border-line px-5 lg:hidden"
          aria-label="Mobile navigation"
        >
          {mobileLinks.map((item) => (
            <button
              type="button"
              key={item}
              className="min-h-11 text-sm text-ink hover:text-earth"
              onClick={() => {
                if (item === 'Support') {
                  openSupport()
                } else if (item === 'Reviews') {
                  scrollReviews()
                } else if (item === 'Account') {
                  setScene('account')
                  setNavOpen(false)
                } else {
                  browse(item)
                }
              }}
            >
              {item}
            </button>
          ))}
        </nav>
      )}
    </header>
  )
}
