import AccountModal from '../components/store/AccountModal'
import AnnouncementBar from '../components/store/AnnouncementBar'
import CartDrawer from '../components/store/CartDrawer'
import CatalogSection from '../components/store/CatalogSection'
import CheckoutModal from '../components/store/CheckoutModal'
import HeroSection from '../components/store/HeroSection'
import OrderConfirmationModal from '../components/store/OrderConfirmationModal'
import QuickViewModal from '../components/store/QuickViewModal'
import ReviewModal from '../components/store/ReviewModal'
import ReviewsSection from '../components/store/ReviewsSection'
import SearchModal from '../components/store/SearchModal'
import StoreFooter from '../components/store/StoreFooter'
import StoreHeader from '../components/store/StoreHeader'

export default function StorefrontPage() {
  return (
    <>
      <AnnouncementBar />
      <StoreHeader />
      <main>
        <HeroSection />
        <CatalogSection />
        <ReviewsSection />
      </main>
      <StoreFooter />

      <QuickViewModal />
      <SearchModal />
      <AccountModal />
      <CartDrawer />
      <CheckoutModal />
      <OrderConfirmationModal />
      <ReviewModal />
    </>
  )
}
