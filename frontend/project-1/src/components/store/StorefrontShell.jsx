import AccountModal from './AccountModal'
import AnnouncementBar from './AnnouncementBar'
import CartDrawer from './CartDrawer'
import CheckoutModal from './CheckoutModal'
import OrderConfirmationModal from './OrderConfirmationModal'
import QuickViewModal from './QuickViewModal'
import ReviewModal from './ReviewModal'
import SearchModal from './SearchModal'
import StoreFooter from './StoreFooter'
import StoreHeader from './StoreHeader'

export default function StorefrontShell({ children }) {
  return (
    <div className="flex min-h-screen flex-col">
      <AnnouncementBar />
      <StoreHeader />
      <main className="flex-1">{children}</main>
      <StoreFooter />

      <QuickViewModal />
      <SearchModal />
      <AccountModal />
      <CartDrawer />
      <CheckoutModal />
      <OrderConfirmationModal />
      <ReviewModal />
    </div>
  )
}
