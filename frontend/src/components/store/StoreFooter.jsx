import { useStore } from '../../context/StoreContext'
import AppIcon from '../common/AppIcon'
import BrandLogo from '../common/BrandLogo'

export default function StoreFooter() {
  const { switchView } = useStore()

  return (
    <footer className="border-t border-line px-6 py-10 sm:px-12">
      <div className="mx-auto flex max-w-[1704px] flex-wrap items-end justify-between gap-5">
        <div>
          <BrandLogo variant="footer" />
          <p className="mt-2 text-sm text-muted">Considered clothing. Quietly made.</p>
        </div>
        <button
          type="button"
          onClick={() => switchView(true)}
          className="inline-flex min-h-11 items-center gap-2 text-sm text-ink hover:underline"
        >
          Studio admin <AppIcon name="diagonal" size={15} />
        </button>
      </div>
    </footer>
  )
}
