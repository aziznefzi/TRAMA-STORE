import { useStore } from '../../context/StoreContext'
import { UI_CLASSES } from '../../data/catalog'
import AppIcon from '../common/AppIcon'
import ThemeToggle from '../common/ThemeToggle'

export default function AdminTopbar() {
  const { adminQuery, setAdminQuery, setScene, studioName } = useStore()

  const initials = studioName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')

  return (
    <header className="sticky top-0 z-20 flex min-h-16 items-center justify-between gap-2 border-b border-line bg-paper px-3 md:px-7">
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          className={`${UI_CLASSES.iconButton} md:hidden`}
          onClick={() => setScene('adminNav')}
          aria-label="Studio navigation"
        >
          <AppIcon name="menu" />
        </button>

        <label className="flex min-w-0 items-center gap-2 text-muted">
          <AppIcon name="search" size={18} />
          <input
            aria-label="Search studio records"
            value={adminQuery}
            onChange={(e) => setAdminQuery(e.target.value)}
            className="min-h-11 w-full min-w-0 bg-transparent text-sm text-ink placeholder:text-muted md:w-48"
            placeholder="Search studio…"
          />
        </label>
      </div>

      <div className="flex shrink-0 items-center gap-1 sm:gap-3">
        <ThemeToggle />
        <button
          type="button"
          className={UI_CLASSES.iconButton}
          aria-label="Notifications"
          onClick={() => setScene('notifications')}
        >
          <AppIcon name="bell" />
        </button>
        <button
          type="button"
          className="flex min-h-11 items-center gap-2 px-1 text-sm font-medium text-ink hover:text-earth"
          onClick={() => setScene('profile')}
          aria-label="Admin profile"
        >
          <span className="grid size-8 place-items-center rounded-full border border-line bg-panel text-xs font-semibold">
            {initials}
          </span>
          <span className="hidden min-[1150px]:inline">{studioName}</span>
        </button>
      </div>
    </header>
  )
}
