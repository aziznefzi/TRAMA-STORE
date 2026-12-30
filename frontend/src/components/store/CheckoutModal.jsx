import { useStore } from '../../context/StoreContext'
import { UI_CLASSES, findProduct, formatMoney, variantKey } from '../../data/catalog'
import AppIcon from '../common/AppIcon'
import FormField from '../common/FormField'
import ProductImage from '../common/ProductImage'
import TramaDialog from '../common/TramaDialog'

export default function CheckoutModal() {
  const { scene, closeScene, setScene, cart, subtotal, savings, shipping, total, placeOrder } =
    useStore()

  if (scene !== 'checkout') return null

  return (
    <TramaDialog key="checkout" title="Checkout" close={closeScene} kind="wide">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          placeOrder(new FormData(e.currentTarget))
        }}
        className="grid items-start md:grid-cols-[1.2fr_1fr]"
      >
        <div className="space-y-5 p-5 sm:p-8">
          <div>
            <p className="text-xs font-semibold tracking-[.17em] text-earth uppercase">
              01 / Delivery
            </p>
            <h3 className="mt-1 font-serif text-4xl">Shipping information</h3>
          </div>

          <FormField label="Full Name" name="name" autoComplete="name" />

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Phone Number" name="phone" type="tel" autoComplete="tel" />
            <FormField label="Email" name="email" type="email" autoComplete="email" />
          </div>

          <FormField label="Shipping Address" name="address" autoComplete="street-address" />
          <FormField label="City" name="city" autoComplete="address-level2" />

          <label className="block text-sm text-ink">
            Delivery Notes <span className="text-muted">(optional)</span>
            <textarea name="notes" rows={2} className={`${UI_CLASSES.input} mt-2 py-2`} />
          </label>

          <fieldset className="border-t border-line pt-4">
            <legend className="pr-3 text-sm font-semibold">02 / Payment method</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {['Card', 'Cash on Delivery'].map((method, index) => (
                <label
                  key={method}
                  className="flex min-h-11 items-center gap-2 border border-line px-3 text-sm"
                >
                  <input
                    type="radio"
                    name="payment"
                    value={method}
                    defaultChecked={index === 0}
                    className="accent-earth"
                  />
                  {method}
                </label>
              ))}
            </div>
            <p className="mt-3 text-sm text-muted">Demo checkout. No payment is collected.</p>
          </fieldset>
        </div>

        <aside className="sticky top-0 border-t border-line bg-panel p-5 sm:p-8 md:border-t-0 md:border-l">
          <h3 className="font-serif text-4xl">Order summary</h3>
          <ul className="mt-4 divide-y divide-line">
            {cart.map((item) => {
              const product = findProduct(item.id)
              return (
                <li
                  key={variantKey(product, item.color, item.size)}
                  className="flex items-center gap-3 py-3 text-sm"
                >
                  <ProductImage
                    id={product.id}
                    alt={product.name}
                    className="h-[62px] w-11 shrink-0 object-cover object-top"
                  />
                  <div className="flex-1">
                    <p className="font-medium">{product.name}</p>
                    <p className="mt-1 text-muted">
                      {item.color} / {item.size} × {item.qty}
                    </p>
                  </div>
                  <span>{formatMoney(product.price * item.qty)}</span>
                </li>
              )
            })}
          </ul>

          <div className="mt-4 space-y-3 border-t border-line pt-4 text-sm">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>{formatMoney(subtotal)}</span>
            </div>
            {savings > 0 && (
              <div className="flex justify-between text-earth">
                <span>Discount</span>
                <span>−{formatMoney(savings)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span>Shipping</span>
              <span>{shipping ? formatMoney(shipping) : 'Complimentary'}</span>
            </div>
            <div className="flex justify-between border-t border-line pt-3 text-lg font-semibold">
              <span>Total</span>
              <span>{formatMoney(total)}</span>
            </div>
          </div>

          <button type="submit" className={`${UI_CLASSES.primary} mt-5 w-full`} disabled={!cart.length}>
            <AppIcon name="lock" size={16} /> Place Order
          </button>
          <button
            type="button"
            className="mt-2 min-h-11 w-full text-sm text-muted underline hover:text-ink"
            onClick={() => setScene('bag')}
          >
            Back to bag
          </button>
        </aside>
      </form>
    </TramaDialog>
  )
}
