import { useEffect } from 'react'
import CatalogSection from '../components/store/CatalogSection'
import HeroSection from '../components/store/HeroSection'
import ReviewsSection from '../components/store/ReviewsSection'
import StorefrontShell from '../components/store/StorefrontShell'

export default function StorefrontPage() {
  useEffect(() => {
    document.title = 'TRAMA — The Atelier Edit'
  }, [])

  return (
    <StorefrontShell>
      <HeroSection />
      <CatalogSection />
      <ReviewsSection />
    </StorefrontShell>
  )
}
