import { useStore } from '../../context/StoreContext'
import { ADMIN_SECTIONS, UI_CLASSES } from '../../data/catalog'
import AppIcon from '../common/AppIcon'
import BrandLogo from '../common/BrandLogo'

export default function AdminSidebar({ onSignOut }) {
  const { section, selectSection, collapsed, setCollapsed, switchView } = useStore()

  return (
    <aside
      className={`sticky top-0 hidden h-screen shrink-0 flex-col border-r border-line bg-paper md:flex ${
        collapsed ? 'w-[76px]' : 'w-[234px]'
      }`}
    >
      <div className="flex h-[82px] items-center justify-between px-4">
        <button
          type="button"
          aria-label={collapsed ? 'Expand sidebar' : 'TRAMA studio overview'}
          onClick={() => (collapsed ? setCollapsed(false) : selectSection('Overview'))}
          className="inline-flex min-h-11 items-center text-ink"
        >
          <BrandLogo variant="sidebar" collapsed={collapsed} />
        </button>

        {!collapsed && (
          <button
            type="button"
            className={UI_CLASSES.iconButton}
            aria-label="Collapse sidebar"
            onClick={() => setCollapsed(true)}
          >
            <AppIcon name="menu" size={18} />
          </button>
        )}
      </div>

      {!collapsed && (
        <p className="px-5 pb-3 text-xs font-semibold tracking-[.18em] text-muted uppercase">
          Studio workspace
        </p>
      )}

      <nav className="space-y-1 px-3" aria-label="Studio navigation">
        {ADMIN_SECTIONS.map(([name, icon]) => (
          <button
            type="button"
            key={name}
            title={name}
            aria-label={name}
            aria-current={name === section ? 'page' : undefined}
            onClick={() => selectSection(name)}
            className={`flex min-h-11 w-full items-center gap-3 px-3 text-left text-sm transition ${
              name === section
                ? 'bg-panel font-semibold text-earth'
                : 'text-muted hover:bg-panel hover:text-ink'
            }`}
          >
            <AppIcon name={icon} size={18} />
            {!collapsed && name}
          </button>
        ))}
      </nav>

      <div className="mx-3 mt-auto mb-5 space-y-1 border-t border-line pt-2">
        {onSignOut && (
          <button
            type="button"
            aria-label="Sign out"
            onClick={onSignOut}
            className="flex min-h-11 w-full items-center gap-3 px-3 text-sm text-muted hover:text-earth"
          >
            <AppIcon name="logout" size={17} />
            {!collapsed && 'Sign out'}
          </button>
        )}
        <button
          type="button"
          aria-label="Back to storefront"
          onClick={() => switchView(false)}
          className="flex min-h-11 w-full items-center gap-3 px-3 text-sm text-ink hover:text-earth"
        >
          <AppIcon name="diagonal" size={17} />
          {!collapsed && 'Back to storefront'}
        </button>
      </div>
    </aside>
  )
}
