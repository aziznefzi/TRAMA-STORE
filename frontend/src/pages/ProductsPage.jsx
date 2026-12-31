import { useEffect } from 'react'
import AppIcon from '../components/common/AppIcon'
import CatalogSection from '../components/store/CatalogSection'
import StorefrontShell from '../components/store/StorefrontShell'
import { useStore } from '../context/StoreContext'

export default function ProductsPage() {
  const { goHome } = useStore()

  useEffect(() => {
    document.title = 'All Pieces — TRAMA'
  }, [])

  return (
    <StorefrontShell>
      <div className="mx-auto max-w-[1800px] px-5 pt-6 sm:px-10 lg:px-12">
        <button
          type="button"
          onClick={goHome}
          className="inline-flex min-h-11 items-center gap-2 text-sm text-muted transition hover:text-ink"
        >
          <AppIcon name="arrowLeft" size={16} />
          Return to homepage
        </button>
      </div>
      <CatalogSection />
    </StorefrontShell>
  )
}
