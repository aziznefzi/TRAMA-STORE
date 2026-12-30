import { useStore } from '../../context/StoreContext'
import { UI_CLASSES } from '../../data/catalog'

export default function CouponsSection() {
  const { adminMatch, couponOn, toggleCoupon } = useStore()

  return (
    <section className="flex flex-wrap items-center justify-between gap-4 border border-line bg-paper p-5">
      {adminMatch('ATELIER10 10 percent') ? (
        <>
          <div>
            <h2 className="font-serif text-3xl">ATELIER10</h2>
            <p className="mt-1 text-sm text-muted">10% off the merchandise subtotal.</p>
          </div>
          <button
            type="button"
            className={UI_CLASSES.outline}
            aria-pressed={couponOn}
            onClick={() => toggleCoupon('ATELIER10')}
          >
            {couponOn ? 'Deactivate coupon' : 'Activate coupon'}
          </button>
        </>
      ) : (
        <p className="text-sm text-muted">No matching coupons.</p>
      )}
    </section>
  )
}
