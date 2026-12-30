import { useStore } from '../../context/StoreContext'
import { UI_CLASSES } from '../../data/catalog'
import EmptyState from '../common/EmptyState'

export default function CouponsSection() {
  const { coupons, adminMatch, toggleCoupon, refreshAdminWorkspace, adminLoading } = useStore()

  const matched = coupons.filter((c) => adminMatch(`${c.code} ${c.discountPercent}`))

  if (!matched.length) {
    return (
      <EmptyState
        message="No coupons available right now."
        detail="Active promotional codes will appear here once configured."
        onRefresh={() => refreshAdminWorkspace()}
        refreshing={adminLoading}
      />
    )
  }

  return (
    <div className="space-y-3">
      {matched.map((coupon) => (
        <section
          key={coupon.code}
          className="flex flex-wrap items-center justify-between gap-4 border border-line bg-paper p-5"
        >
          <div>
            <h2 className="font-serif text-3xl">{coupon.code}</h2>
            <p className="mt-1 text-sm text-muted">
              {coupon.discountPercent}% off the merchandise subtotal ·{' '}
              {coupon.isActive ? 'Active' : 'Inactive'}
            </p>
          </div>
          <button
            type="button"
            className={UI_CLASSES.outline}
            aria-pressed={coupon.isActive}
            onClick={() => toggleCoupon(coupon.code)}
          >
            {coupon.isActive ? 'Deactivate coupon' : 'Activate coupon'}
          </button>
        </section>
      ))}
    </div>
  )
}
