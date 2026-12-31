import { useEffect } from 'react'
import HeroSection from '../components/store/HeroSection'
import HomeShowcaseSection from '../components/store/HomeShowcaseSection'
import ReviewsSection from '../components/store/ReviewsSection'
import StorefrontShell from '../components/store/StorefrontShell'

export default function StorefrontPage() {
  useEffect(() => {
    document.title = 'TRAMA — The Atelier Edit'
  }, [])

  return (
    <StorefrontShell>
      <HeroSection />
      <HomeShowcaseSection />
      <ReviewsSection />
    </StorefrontShell>
  )
}
