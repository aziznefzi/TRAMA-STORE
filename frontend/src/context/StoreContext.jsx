import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import {
  PRODUCTS,
  SIZES,
  createInitialOrders,
  dayOffset,
  findProduct,
  formatMoney,
  isSameCartItem,
  variantKey,
} from '../data/catalog'

const StoreContext = createContext(null)

export function StoreProvider({ children }) {
  const [initialOrders] = useState(createInitialOrders)
  const [admin, setAdmin] = useState(() => window.location.hash === '#studio')
  const [section, setSection] = useState('Overview')
  const [collapsed, setCollapsed] = useState(false)
  const [navOpen, setNavOpen] = useState(false)

  const [cart, setCart] = useState([])
  const [orders, setOrders] = useState(initialOrders)
  const [inventory, setInventory] = useState({})
  const [audit, setAudit] = useState(() => [{ text: 'Studio workspace opened', date: dayOffset(0) }])

  const [couponOn, setCouponOn] = useState(true)
  const [promo, setPromo] = useState('')
  const [discount, setDiscount] = useState(false)
  const [promoMessage, setPromoMessage] = useState('')

  const [scene, setScene] = useState('')
  const [quickProduct, setQuickProduct] = useState(null)
  const [variantProduct, setVariantProduct] = useState(null)
  const [orderDetail, setOrderDetail] = useState(null)
  const [confirmedOrderId, setConfirmedOrderId] = useState('')

  const [group, setGroup] = useState('All pieces')
  const [category, setCategory] = useState('')
  const [filterSize, setFilterSize] = useState('')
  const [filterColor, setFilterColor] = useState('')
  const [price, setPrice] = useState('')
  const [sort, setSort] = useState('')
  const [query, setQuery] = useState('')
  const [searchDraft, setSearchDraft] = useState('')
  const [filtersOpen, setFiltersOpen] = useState(true)

  const [adminQuery, setAdminQuery] = useState('')
  const [period, setPeriod] = useState(30)
  const [metric, setMetric] = useState('Revenue')
  const [studioName, setStudioName] = useState('Studio Admin')

  useEffect(() => {
    const onHash = () => {
      setAdmin(window.location.hash === '#studio')
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const closeScene = useCallback(() => setScene(''), [])

  const switchView = useCallback((nextAdmin) => {
    setScene('')
    setAdmin(nextAdmin)
    setNavOpen(false)
    if (nextAdmin) {
      window.location.hash = 'studio'
    } else if (window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search)
    }
    window.scrollTo(0, 0)
  }, [])

  const logAction = useCallback((text) => {
    setAudit((prev) => [{ text, date: dayOffset(0) }, ...prev])
  }, [])

  const getStock = useCallback(
    (product, color, size) => {
      const key = variantKey(product, color, size)
      if (inventory[key] !== undefined) return inventory[key]
      const base = product.stock[SIZES.indexOf(size)] ?? 0
      return Math.max(0, base - product.colors.indexOf(color))
    },
    [inventory],
  )

  const variants = useMemo(
    () =>
      PRODUCTS.flatMap((product) =>
        product.colors.flatMap((color) =>
          SIZES.map((size) => ({
            p: product,
            c: color,
            s: size,
            count: getStock(product, color, size),
          })),
        ),
      ),
    [getStock],
  )

  const lowStockVariants = useMemo(
    () => variants.filter((item) => item.count > 0 && item.count <= 2),
    [variants],
  )

  const cartCount = useMemo(() => cart.reduce((sum, item) => sum + item.qty, 0), [cart])
  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + findProduct(item.id).price * item.qty, 0),
    [cart],
  )
  const savings = discount && couponOn ? subtotal * 0.1 : 0
  const shipping = subtotal >= 200 || !subtotal ? 0 : 12
  const total = subtotal - savings + shipping

  const scrollCatalog = useCallback(() => {
    requestAnimationFrame(() => {
      document.getElementById('catalog')?.scrollIntoView({ block: 'start' })
    })
  }, [])

  const browse = useCallback(
    (nextGroup = 'All pieces') => {
      setGroup(nextGroup)
      setQuery('')
      setCategory('')
      setFilterColor('')
      setFilterSize('')
      setPrice('')
      setNavOpen(false)
      scrollCatalog()
    },
    [scrollCatalog],
  )

  const goHome = useCallback(() => {
    setGroup('All pieces')
    setQuery('')
    setNavOpen(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  const visibleProducts = useMemo(() => {
    return PRODUCTS.filter(
      (p) =>
        (!['Women', 'Men'].includes(group) || p.category === group) &&
        (!category || p.type === category) &&
        (!price || (price === 'under' ? p.price < 200 : p.price >= 200)) &&
        (!filterColor || p.colors.includes(filterColor)) &&
        (!filterSize ||
          (filterColor ? [filterColor] : p.colors).some((c) => getStock(p, c, filterSize) > 0)) &&
        (!query ||
          `${p.name} ${p.type} ${p.category} ${p.colors.join(' ')}`
            .toLowerCase()
            .includes(query.toLowerCase())),
    ).sort((a, b) => (sort === 'asc' ? a.price - b.price : sort === 'desc' ? b.price - a.price : 0))
  }, [group, category, price, filterColor, filterSize, query, sort, getStock])

  const hasActiveFilters = Boolean(category || filterSize || filterColor || price || query)

  const addToCart = useCallback((item) => {
    setCart((old) =>
      old.some((existing) => isSameCartItem(existing, item))
        ? old.map((existing) =>
            isSameCartItem(existing, item) ? { ...existing, qty: existing.qty + 1 } : existing,
          )
        : [...old, item],
    )
    setQuickProduct(null)
    setScene('bag')
  }, [])

  const changeQty = useCallback(
    (item, delta) => {
      setCart((old) =>
        old
          .map((entry) =>
            isSameCartItem(entry, item)
              ? {
                  ...entry,
                  qty: Math.min(getStock(findProduct(entry.id), entry.color, entry.size), entry.qty + delta),
                }
              : entry,
          )
          .filter((entry) => entry.qty > 0),
      )
    },
    [getStock],
  )

  const removeFromCart = useCallback((item) => {
    setCart((old) => old.filter((entry) => !isSameCartItem(entry, item)))
  }, [])

  const applyPromoCode = useCallback(() => {
    const isValid = couponOn && promo.trim().toUpperCase() === 'ATELIER10'
    setDiscount(isValid)
    setPromoMessage(
      isValid ? 'ATELIER10 applied: 10% off.' : 'That promo code is not active. Try ATELIER10.',
    )
  }, [couponOn, promo])

  const placeOrder = useCallback(
    (formData) => {
      if (!cart.length) return
      const invalid = cart.some(
        (item) => getStock(findProduct(item.id), item.color, item.size) < item.qty,
      )
      if (invalid) {
        setScene('bag')
        setPromoMessage('Stock has changed. Please adjust your bag before checking out.')
        return
      }

      const id = `TR-${1049 + orders.length - initialOrders.length}`
      const readField = (key) => String(formData.get(key) ?? '').trim()
      const delivery = {
        phone: readField('phone'),
        address: readField('address'),
        city: readField('city'),
        notes: readField('notes'),
        payment: readField('payment'),
      }

      setOrders((prev) => [
        {
          id,
          customer: readField('name'),
          email: readField('email'),
          date: dayOffset(0),
          total,
          status: 'Pending',
          items: cart,
          delivery,
        },
        ...prev,
      ])

      setInventory((prev) => ({
        ...prev,
        ...Object.fromEntries(
          cart.map((item) => {
            const product = findProduct(item.id)
            return [
              variantKey(product, item.color, item.size),
              getStock(product, item.color, item.size) - item.qty,
            ]
          }),
        ),
      }))

      logAction(`Order ${id} placed`)
      setCart([])
      setDiscount(false)
      setPromo('')
      setPromoMessage('')
      setConfirmedOrderId(id)
      setScene('confirmation')
    },
    [cart, getStock, orders.length, initialOrders.length, total, logAction],
  )

  const selectSection = useCallback((nextSection) => {
    setSection(nextSection)
    setAdminQuery('')
    window.scrollTo(0, 0)
  }, [])

  const updateOrderStatus = useCallback(
    (orderId, status) => {
      setOrders((prev) => prev.map((order) => (order.id === orderId ? { ...order, status } : order)))
      logAction(`${orderId} marked ${status.toLowerCase()}`)
      setOrderDetail(null)
    },
    [logAction],
  )

  const updateProductInventory = useCallback(
    (productName, formEntries) => {
      setInventory((prev) => ({
        ...prev,
        ...Object.fromEntries(formEntries.map(([key, val]) => [key, Number(val)])),
      }))
      logAction(`Variants updated for ${productName}`)
      setVariantProduct(null)
    },
    [logAction],
  )

  const toggleCoupon = useCallback(() => {
    setCouponOn((prev) => {
      logAction(`ATELIER10 ${prev ? 'deactivated' : 'activated'}`)
      return !prev
    })
  }, [logAction])

  const updateStudioName = useCallback(
    (nextName) => {
      const trimmed = nextName.trim()
      if (!trimmed) return
      setStudioName(trimmed)
      logAction('Studio profile updated')
      setScene('saved')
    },
    [logAction],
  )

  const periodOrders = useMemo(() => {
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    start.setDate(start.getDate() - (period - 1))
    return orders.filter((order) => new Date(order.date) >= start)
  }, [orders, period])

  const activeOrders = useMemo(
    () => periodOrders.filter((order) => order.status !== 'Cancelled'),
    [periodOrders],
  )

  const revenue = useMemo(
    () => activeOrders.reduce((sum, order) => sum + order.total, 0),
    [activeOrders],
  )

  const adminMatch = useCallback(
    (text) => text.toLowerCase().includes(adminQuery.toLowerCase()),
    [adminQuery],
  )

  const tableOrders = useMemo(() => {
    const list = section === 'Overview' ? periodOrders.slice(0, 5) : orders
    return list.filter((o) => adminMatch(`${o.id} ${o.customer} ${o.email} ${o.status}`))
  }, [section, periodOrders, orders, adminMatch])

  const kpis = useMemo(
    () => [
      ['Total Revenue', formatMoney(revenue), 'Excludes cancelled orders', 'chart'],
      ['Total Orders', String(periodOrders.length), `In the last ${period} days`, 'bag'],
      [
        'Average Order Value',
        formatMoney(activeOrders.length ? revenue / activeOrders.length : 0),
        'Across non-cancelled orders',
        'tag',
      ],
      ['Low Stock Alerts', String(lowStockVariants.length), 'Variants with 1–2 units left', 'box'],
    ],
    [revenue, periodOrders.length, period, activeOrders.length, lowStockVariants.length],
  )

  const value = {
    admin,
    switchView,
    section,
    selectSection,
    collapsed,
    setCollapsed,
    navOpen,
    setNavOpen,
    cart,
    cartCount,
    subtotal,
    savings,
    shipping,
    total,
    addToCart,
    changeQty,
    removeFromCart,
    promo,
    setPromo,
    discount,
    promoMessage,
    applyPromoCode,
    placeOrder,
    confirmedOrderId,
    orders,
    tableOrders,
    periodOrders,
    updateOrderStatus,
    getStock,
    variants,
    lowStockVariants,
    updateProductInventory,
    audit,
    couponOn,
    toggleCoupon,
    scene,
    setScene,
    closeScene,
    quickProduct,
    setQuickProduct,
    variantProduct,
    setVariantProduct,
    orderDetail,
    setOrderDetail,
    group,
    setGroup,
    category,
    setCategory,
    filterSize,
    setFilterSize,
    filterColor,
    setFilterColor,
    price,
    setPrice,
    sort,
    setSort,
    query,
    setQuery,
    searchDraft,
    setSearchDraft,
    filtersOpen,
    setFiltersOpen,
    browse,
    goHome,
    scrollCatalog,
    visibleProducts,
    hasActiveFilters,
    adminQuery,
    setAdminQuery,
    adminMatch,
    period,
    setPeriod,
    metric,
    setMetric,
    studioName,
    updateStudioName,
    kpis,
  }

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore() {
  const context = useContext(StoreContext)
  if (!context) {
    throw new Error('useStore must be used within a StoreProvider')
  }
  return context
}
