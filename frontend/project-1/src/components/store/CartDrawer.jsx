import { useStore } from '../../context/StoreContext'
import { UI_CLASSES, formatMoney, getProductImageForColor, variantKey } from '../../data/catalog'
import AppIcon from '../common/AppIcon'
import ProductImage from '../common/ProductImage'
import TramaDialog from '../common/TramaDialog'

export default function CartDrawer() {
  const {
    scene,
    closeScene,
    setScene,
    cart,
    cartCount,
    subtotal,
    savings,
    promo,
    setPromo,
    promoMessage,
    applyPromoCode,
    changeQty,
    removeFromCart,
    getStock,
    findProductById,
    scrollCatalog,
  } = useStore()

  if (scene !== 'bag') return null

  return (
    <TramaDialog key="bag" title={`Shopping Bag (${cartCount})`} close={closeScene} kind="drawer">
      <div className="flex min-h-[calc(100dvh-62px)] flex-col p-5 sm:p-6">
        {!cart.length ? (
          <div className="grid flex-1 content-center justify-items-center gap-4 py-16 text-center">
            <AppIcon name="bag" size={32} />
            <p className="font-serif text-3xl">Your bag is empty.</p>
            <button
              type="button"
              className={UI_CLASSES.primary}
              onClick={() => {
                closeScene()
                scrollCatalog()
              }}
            >
              Continue shopping
            </button>
          </div>
        ) : (
          <>
            <ul className="flex-1 divide-y divide-line">
              {cart.map((item) => {
                const product = findProductById(item.id)
                if (!product) return null
                const maxStock = getStock(product, item.color, item.size)

                return (
                  <li
                    key={variantKey(product, item.color, item.size)}
                    className="flex gap-4 py-4 first:pt-0"
                  >
                    <ProductImage
                      id={product.slug || product.id}
                      src={getProductImageForColor(product, item.color)}
                      alt={product.name}
                      className="h-29 w-[77px] shrink-0 object-cover object-top"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap justify-between gap-x-2 text-sm font-medium">
                        <span>{product.name}</span>
                        <span>{formatMoney(product.price * item.qty)}</span>
                      </div>
                      <p className="mt-1 text-sm text-muted">
                        {item.color} / {item.size}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2">
                        <div className="flex items-center border border-line">
                          <button
                            type="button"
                            className={UI_CLASSES.iconButton}
                            aria-label={`Decrease ${product.name} quantity`}
                            onClick={() => changeQty(item, -1)}
                          >
                            <AppIcon name="minus" size={16} />
                          </button>
                          <span className="min-w-4 text-center text-sm">{item.qty}</span>
                          <button
                            type="button"
                            disabled={item.qty >= maxStock}
                            className={`${UI_CLASSES.iconButton} disabled:text-muted`}
                            aria-label={`Increase ${product.name} quantity`}
                            onClick={() => changeQty(item, 1)}
                          >
                            <AppIcon name="plus" size={16} />
                          </button>
                        </div>
                        <button
                          type="button"
                          className="min-h-11 text-sm text-muted underline hover:text-ink"
                          onClick={() => removeFromCart(item)}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>

            <form
              className="mt-5 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                applyPromoCode()
              }}
            >
              <input
                className={UI_CLASSES.input}
                aria-label="Promo code"
                placeholder="Promo code"
                value={promo}
                onChange={(e) => setPromo(e.target.value)}
              />
              <button type="submit" className={UI_CLASSES.outline}>
                Apply
              </button>
            </form>

            {promoMessage && (
              <p role="status" className="mt-2 text-sm text-earth">
                {promoMessage}
              </p>
            )}

            <div className="mt-5 space-y-2 border-t border-line pt-4 text-sm">
              <div className="flex justify-between font-semibold">
                <span>Subtotal</span>
                <span>{formatMoney(subtotal)}</span>
              </div>
              {savings > 0 && (
                <div className="flex justify-between text-earth">
                  <span>Discount</span>
                  <span>−{formatMoney(savings)}</span>
                </div>
              )}
              <p className="text-muted">Shipping calculated at checkout.</p>
            </div>

            <button
              type="button"
              className={`${UI_CLASSES.primary} mt-5 w-full`}
              onClick={() => setScene('checkout')}
            >
              Proceed to Checkout <AppIcon name="arrow" size={18} />
            </button>
          </>
        )}
      </div>
    </TramaDialog>
  )
}
