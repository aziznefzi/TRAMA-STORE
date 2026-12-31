import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import {
  ORDER_STATUS_TO_API,
  formatMoney,
  isSameCartItem,
  variantKey,
} from '../data/catalog'
import { storeApi } from '../services/storeApi'

const StoreContext = createContext(null)

function resolveRoute(pathname = window.location.pathname, hash = window.location.hash) {
  const normalizedPath =
    pathname && pathname.length > 1 ? pathname.replace(/\/+$/, '').toLowerCase() : '/'
  const normalizedHash = (hash || '').toLowerCase()

  if (normalizedPath === '/studio' || (normalizedPath === '/' && normalizedHash === '#studio')) {
    return 'admin'
  }
  if (normalizedPath === '/support' || (normalizedPath === '/' && normalizedHash === '#support')) {
    return 'support'
  }
  if (
    normalizedPath === '/products' ||
    normalizedPath === '/collection' ||
    (normalizedPath === '/' && normalizedHash === '#products')
  ) {
    return 'products'
  }
  if (normalizedPath === '/' || normalizedPath === '/index.html') {
    if (normalizedHash === '#404') return 'not-found'
    return 'store'
  }
  return 'not-found'
}

export function StoreProvider({ children }) {
  const [route, setRoute] = useState(() => resolveRoute())
  const [currentPath, setCurrentPath] = useState(
    () => window.location.pathname + window.location.search,
  )
  const admin = route === 'admin'
  const [section, setSection] = useState('Overview')
  const [collapsed, setCollapsed] = useState(false)
  const [navOpen, setNavOpen] = useState(false)

  // Strictly real PostgreSQL backend data — ZERO hardcoded mock/demo records!
  const [products, setProducts] = useState([])
  const [productsLoading, setProductsLoading] = useState(true)
  const [productsError, setProductsError] = useState('')
  const [cart, setCart] = useState([])
  const [orders, setOrders] = useState([])
  const [analytics, setAnalytics] = useState(null)
  const [audit, setAudit] = useState([])
  const [coupons, setCoupons] = useState([])
  const [featuredReviews, setFeaturedReviews] = useState([])
  const [featuredReviewsLoading, setFeaturedReviewsLoading] = useState(true)
  const [featuredReviewsError, setFeaturedReviewsError] = useState('')
  const [reviewsStats, setReviewsStats] = useState({
    totalCount: 0,
    featuredCount: 0,
    maxFeatured: 3,
    averageRating: 0,
  })
  const [adminReviews, setAdminReviews] = useState([])
  const [adminReviewsStats, setAdminReviewsStats] = useState({
    totalCount: 0,
    featuredCount: 0,
    maxFeatured: 3,
    averageRating: 0,
  })
  const [adminLoading, setAdminLoading] = useState(false)
  const [adminFeedback, setAdminFeedback] = useState({ type: '', message: '' })
  const [checkoutError, setCheckoutError] = useState('')
  const [checkoutSubmitting, setCheckoutSubmitting] = useState(false)

  const [promo, setPromo] = useState('')
  const [appliedCoupon, setAppliedCoupon] = useState(null) // { code, discountPercent }
  const [promoMessage, setPromoMessage] = useState('')

  const [scene, setScene] = useState('')
  const [quickProduct, setQuickProduct] = useState(null)
  const [variantProduct, setVariantProduct] = useState(null)
  const [editingProduct, setEditingProduct] = useState(null) // null | { mode: 'create' } | { mode: 'edit', product }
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

  const showAdminFeedback = useCallback((type, message) => {
    setAdminFeedback({ type, message })
  }, [])

  const refreshProducts = useCallback(async () => {
    setProductsLoading(true)
    setProductsError('')
    try {
      const data = await storeApi.listProducts()
      setProducts(Array.isArray(data?.products) ? data.products : [])
    } catch (err) {
      setProducts([])
      setProductsError(err.message || 'Unable to load garments right now.')
    } finally {
      setProductsLoading(false)
    }
  }, [])

  const refreshFeaturedReviews = useCallback(async () => {
    setFeaturedReviewsLoading(true)
    setFeaturedReviewsError('')
    try {
      const data = await storeApi.listFeaturedReviews()
      setFeaturedReviews(Array.isArray(data?.reviews) ? data.reviews : [])
      if (data?.stats) {
        setReviewsStats(data.stats)
      }
    } catch (err) {
      setFeaturedReviews([])
      setFeaturedReviewsError(err.message || 'Unable to load client impressions right now.')
    } finally {
      setFeaturedReviewsLoading(false)
    }
  }, [])

  const refreshAnalytics = useCallback(
    async (days = period) => {
      try {
        const data = await storeApi.getAnalyticsOverview(days)
        setAnalytics(data)
      } catch {
        // Ignore if unauthenticated
      }
    },
    [period],
  )

  const refreshAdminWorkspace = useCallback(
    async (days = period) => {
      setAdminLoading(true)
      try {
        const [productsRes, ordersRes, analyticsRes, couponsRes, logsRes, reviewsRes] =
          await Promise.all([
            storeApi.listProducts(),
            storeApi.listOrders(),
            storeApi.getAnalyticsOverview(days),
            storeApi.listCoupons(),
            storeApi.listAuditLogs(50),
            storeApi.listAdminReviews(),
          ])

        setProducts(Array.isArray(productsRes?.products) ? productsRes.products : [])
        setOrders(Array.isArray(ordersRes?.orders) ? ordersRes.orders : [])
        setAnalytics(analyticsRes || null)
        setCoupons(Array.isArray(couponsRes?.coupons) ? couponsRes.coupons : [])
        setAdminReviews(Array.isArray(reviewsRes?.reviews) ? reviewsRes.reviews : [])
        if (reviewsRes?.stats) {
          setAdminReviewsStats(reviewsRes.stats)
        }
        setAudit(
          Array.isArray(logsRes?.logs)
            ? logsRes.logs.map((entry) => ({
                id: entry.id,
                text: `${entry.eventType}${
                  entry.metadata?.orderNumber
                    ? ` · #${entry.metadata.orderNumber}`
                    : entry.metadata?.name
                      ? ` · ${entry.metadata.name}`
                      : ''
                }`,
                severity: entry.severity,
                date: entry.createdAt,
              }))
            : [],
        )
      } catch (err) {
        showAdminFeedback('error', err.message || 'Could not sync workspace data from backend.')
      } finally {
        setAdminLoading(false)
      }
    },
    [period, showAdminFeedback],
  )

  useEffect(() => {
    refreshProducts()
    refreshFeaturedReviews()
  }, [refreshProducts, refreshFeaturedReviews])

  useEffect(() => {
    const syncLocation = () => {
      setRoute(resolveRoute())
      setCurrentPath(window.location.pathname + window.location.search)
      setNavOpen(false)
      window.scrollTo(0, 0)
    }
    window.addEventListener('popstate', syncLocation)
    window.addEventListener('hashchange', syncLocation)
    return () => {
      window.removeEventListener('popstate', syncLocation)
      window.removeEventListener('hashchange', syncLocation)
    }
  }, [])

  const closeScene = useCallback(() => {
    setScene('')
    setCheckoutError('')
  }, [])

  const navigateTo = useCallback((targetPath) => {
    const nextUrl = targetPath || '/'
    setScene('')
    setNavOpen(false)
    if (window.location.pathname + window.location.search + window.location.hash !== nextUrl) {
      window.history.pushState(null, '', nextUrl)
    }
    setRoute(resolveRoute())
    setCurrentPath(window.location.pathname + window.location.search)
    window.scrollTo(0, 0)
  }, [])

  const openSupport = useCallback(() => {
    navigateTo('/support')
  }, [navigateTo])

  const openProducts = useCallback(
    (nextGroup = 'All pieces') => {
      setGroup(nextGroup)
      setQuery('')
      setCategory('')
      setFilterColor('')
      setFilterSize('')
      setPrice('')
      navigateTo('/products')
    },
    [navigateTo],
  )

  const switchView = useCallback(
    (nextAdmin) => {
      setScene('')
      setNavOpen(false)
      if (nextAdmin) {
        if (window.location.pathname !== '/' || window.location.hash !== '#studio') {
          window.history.pushState(null, '', '/#studio')
        }
      } else {
        window.history.pushState(null, '', '/')
      }
      setRoute(resolveRoute())
      setCurrentPath(window.location.pathname + window.location.search)
      window.scrollTo(0, 0)
    },
    [],
  )

  const findProductById = useCallback(
    (id) => products.find((p) => p.id === id || p.slug === id) || null,
    [products],
  )

  const getStock = useCallback((product, color, size) => {
    if (!product) return 0
    const found = (product.variants || []).find((v) => v.color === color && v.size === size)
    return found ? found.stock : 0
  }, [])

  const variants = useMemo(
    () =>
      products.flatMap((product) =>
        (product.variants || []).map((v) => ({
          p: product,
          c: v.color,
          colorHex: v.colorHex,
          s: v.size,
          sku: v.sku,
          count: v.stock,
        })),
      ),
    [products],
  )

  const lowStockVariants = useMemo(
    () => variants.filter((item) => item.count > 0 && item.count <= 2),
    [variants],
  )

  const cartCount = useMemo(() => cart.reduce((sum, item) => sum + item.qty, 0), [cart])
  const subtotal = useMemo(
    () =>
      cart.reduce((sum, item) => {
        const product = findProductById(item.id)
        return sum + (product ? product.price * item.qty : 0)
      }, 0),
    [cart, findProductById],
  )
  const discount = Boolean(appliedCoupon)
  const savings = appliedCoupon ? subtotal * (appliedCoupon.discountPercent / 100) : 0
  const shipping = subtotal >= 200 || !subtotal ? 0 : 12
  const total = Math.max(0, subtotal - savings + shipping)

  const scrollCatalog = useCallback(() => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        document.getElementById('catalog')?.scrollIntoView({ block: 'start' })
      })
    })
  }, [])

  const scrollReviews = useCallback(() => {
    setNavOpen(false)
    if (route !== 'store') {
      navigateTo('/')
    }
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        document.getElementById('reviews')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      })
    })
  }, [route, navigateTo])

  const browse = useCallback(
    (nextGroup = 'All pieces') => {
      setGroup(nextGroup)
      setQuery('')
      setCategory('')
      setFilterColor('')
      setFilterSize('')
      setPrice('')
      setNavOpen(false)
      if (route !== 'products') {
        navigateTo('/products')
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' })
      }
    },
    [route, navigateTo],
  )

  const goHome = useCallback(() => {
    setGroup('All pieces')
    setQuery('')
    setNavOpen(false)
    if (route !== 'store') {
      navigateTo('/')
      return
    }
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [route, navigateTo])

  const availableColors = useMemo(() => {
    const map = new Map()
    for (const p of products) {
      for (const color of p.colors || []) {
        if (!map.has(color)) {
          map.set(color, p.colorHexMap?.[color] || null)
        }
      }
    }
    return Array.from(map.entries()) // [colorName, hex]
  }, [products])

  const visibleProducts = useMemo(() => {
    return products
      .filter(
        (p) =>
          (!['Women', 'Men'].includes(group) || p.category === group) &&
          (!category || p.type === category) &&
          (!price || (price === 'under' ? p.price < 200 : p.price >= 200)) &&
          (!filterColor || (p.colors || []).includes(filterColor)) &&
          (!filterSize ||
            (filterColor ? [filterColor] : p.colors || []).some(
              (c) => getStock(p, c, filterSize) > 0,
            )) &&
          (!query ||
            `${p.name} ${p.type} ${p.category} ${(p.colors || []).join(' ')}`
              .toLowerCase()
              .includes(query.toLowerCase())),
      )
      .sort((a, b) => (sort === 'asc' ? a.price - b.price : sort === 'desc' ? b.price - a.price : 0))
  }, [products, group, category, price, filterColor, filterSize, query, sort, getStock])

  // Homepage 4-Piece Showcase:
  // - Uses Admin-pinned pieces first (up to 4, ordered by `featuredOrder ASC`).
  // - Automatically fills remaining slots (or all 4 when none pinned) with the latest uploaded pieces (`createdAt DESC`).
  const homeShowcase = useMemo(() => {
    const MAX_HOME = 4
    const active = products.filter((p) => p.isActive !== false)
    const pinned = active
      .filter((p) => p.isFeatured)
      .sort((a, b) => {
        const orderDiff = (a.featuredOrder ?? 99) - (b.featuredOrder ?? 99)
        if (orderDiff !== 0) return orderDiff
        return new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
      })
      .slice(0, MAX_HOME)

    const pinnedIds = new Set(pinned.map((p) => p.id))
    const latestFill = active
      .filter((p) => !pinnedIds.has(p.id))
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
      .slice(0, MAX_HOME - pinned.length)

    const items = [...pinned, ...latestFill].slice(0, MAX_HOME)
    const mode =
      pinned.length === 0 ? 'auto' : pinned.length >= MAX_HOME ? 'curated' : 'hybrid'

    return {
      items,
      pinned,
      pinnedIds: pinned.map((p) => p.id),
      pinnedCount: pinned.length,
      maxFeatured: MAX_HOME,
      mode,
    }
  }, [products])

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
          .map((entry) => {
            if (!isSameCartItem(entry, item)) return entry
            const product = findProductById(entry.id)
            return {
              ...entry,
              qty: Math.min(getStock(product, entry.color, entry.size), entry.qty + delta),
            }
          })
          .filter((entry) => entry.qty > 0),
      )
    },
    [findProductById, getStock],
  )

  const removeFromCart = useCallback((item) => {
    setCart((old) => old.filter((entry) => !isSameCartItem(entry, item)))
  }, [])

  const applyPromoCode = useCallback(async () => {
    const trimmed = promo.trim().toUpperCase()
    if (!trimmed) return
    try {
      const result = await storeApi.validateCoupon(trimmed)
      if (result.valid) {
        setAppliedCoupon({ code: result.code, discountPercent: result.discountPercent })
        setPromoMessage(`${result.code} applied: ${result.discountPercent}% off.`)
      } else {
        setAppliedCoupon(null)
        setPromoMessage('That promo code is not active.')
      }
    } catch (err) {
      setAppliedCoupon(null)
      setPromoMessage(err.message || 'Unable to verify promo code right now.')
    }
  }, [promo])

  const placeOrder = useCallback(
    async (formData, dwellMs) => {
      if (!cart.length) return
      setCheckoutError('')
      setCheckoutSubmitting(true)

      const readField = (key) => String(formData.get(key) ?? '').trim()
      try {
        const res = await storeApi.placeOrder(
          {
            customerName: readField('name'),
            customerEmail: readField('email'),
            customerPhone: readField('phone'),
            shippingAddress: readField('address'),
            shippingCity: readField('city'),
            deliveryNotes: readField('notes'),
            paymentMethod: readField('payment') || 'Cash on Delivery',
            couponCode: appliedCoupon?.code || '',
            website: readField('website'),
            items: cart.map((item) => ({
              productId: item.id,
              color: item.color,
              size: item.size,
              qty: item.qty,
            })),
          },
          dwellMs,
        )

        const createdOrder = res.order
        setCart([])
        setAppliedCoupon(null)
        setPromo('')
        setPromoMessage('')
        setConfirmedOrderId(createdOrder.orderNumber)
        setScene('confirmation')
        await refreshProducts()
      } catch (err) {
        setCheckoutError(err.message || 'Could not place order. Please review your details.')
      } finally {
        setCheckoutSubmitting(false)
      }
    },
    [cart, appliedCoupon, refreshProducts],
  )

  const createProduct = useCallback(
    async (payload) => {
      const res = await storeApi.createProduct(payload)
      await refreshAdminWorkspace()
      showAdminFeedback('success', `Product "${res.product.name}" added to catalog.`)
      setEditingProduct(null)
      return res.product
    },
    [refreshAdminWorkspace, showAdminFeedback],
  )

  const editProduct = useCallback(
    async (id, payload) => {
      const res = await storeApi.updateProduct(id, payload)
      await refreshAdminWorkspace()
      showAdminFeedback('success', `Product "${res.product.name}" updated.`)
      setEditingProduct(null)
      return res.product
    },
    [refreshAdminWorkspace, showAdminFeedback],
  )

  const deleteProduct = useCallback(
    async (product) => {
      await storeApi.deleteProduct(product.id)
      await refreshAdminWorkspace()
      showAdminFeedback('success', `Product "${product.name}" removed.`)
    },
    [refreshAdminWorkspace, showAdminFeedback],
  )

  const updateFeaturedProducts = useCallback(
    async (productIds) => {
      const res = await storeApi.setFeaturedProducts(productIds)
      if (Array.isArray(res?.products)) {
        setProducts(res.products)
      } else {
        await refreshProducts()
      }
      const count = Array.isArray(productIds) ? productIds.length : 0
      showAdminFeedback(
        'success',
        count === 0
          ? 'Homepage showcase reset to automatic latest 4 pieces.'
          : `Homepage showcase updated (${count} / 4 pinned).`,
      )
    },
    [refreshProducts, showAdminFeedback],
  )

  const updateProductInventory = useCallback(
    async (product, formEntries) => {
      const variantsPayload = formEntries.map(([key, val]) => {
        const [, color, size] = key.split('::')
        return {
          color,
          colorHex: product.colorHexMap?.[color],
          size,
          stock: Math.max(0, Number(val) || 0),
        }
      })
      await storeApi.updateProductVariants(product.id, variantsPayload)
      await refreshAdminWorkspace()
      showAdminFeedback('success', `Stock saved for "${product.name}".`)
      setVariantProduct(null)
    },
    [refreshAdminWorkspace, showAdminFeedback],
  )

  const acceptOrder = useCallback(
    async (orderId) => {
      const res = await storeApi.acceptOrder(orderId)
      setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)))
      setOrderDetail((prev) => (prev?.id === orderId ? res.order : prev))
      await refreshAnalytics()
      showAdminFeedback('success', `Order #${res.order.orderNumber} accepted (Confirmed).`)
    },
    [refreshAnalytics, showAdminFeedback],
  )

  const updateOrderStatus = useCallback(
    async (orderId, statusLabel) => {
      const statusCode = ORDER_STATUS_TO_API[statusLabel] || statusLabel
      const res = await storeApi.updateOrderStatus(orderId, statusCode)
      setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)))
      setOrderDetail(null)
      await Promise.all([refreshAnalytics(), refreshProducts()])
      showAdminFeedback('success', `Order #${res.order.orderNumber} marked ${res.order.status}.`)
    },
    [refreshAnalytics, refreshProducts, showAdminFeedback],
  )

  const deleteOrder = useCallback(
    async (order) => {
      await storeApi.deleteOrder(order.id)
      setOrders((prev) => prev.filter((o) => o.id !== order.id))
      setOrderDetail((prev) => (prev?.id === order.id ? null : prev))
      await Promise.all([refreshAnalytics(), refreshProducts()])
      showAdminFeedback('success', `Order #${order.orderNumber || order.id} deleted.`)
    },
    [refreshAnalytics, refreshProducts, showAdminFeedback],
  )

  const toggleCoupon = useCallback(
    async (code) => {
      const res = await storeApi.toggleCoupon(code)
      setCoupons((prev) => prev.map((c) => (c.code === res.coupon.code ? res.coupon : c)))
      showAdminFeedback(
        'success',
        `${res.coupon.code} ${res.coupon.isActive ? 'activated' : 'deactivated'}.`,
      )
    },
    [showAdminFeedback],
  )

  const submitReview = useCallback(
    async (payload, dwellMs) => {
      const res = await storeApi.submitReview(payload, dwellMs)
      await refreshFeaturedReviews()
      return res.review
    },
    [refreshFeaturedReviews],
  )

  const updateFeaturedReviews = useCallback(
    async (reviewIds) => {
      const res = await storeApi.setFeaturedReviews(reviewIds)
      setAdminReviews(Array.isArray(res?.reviews) ? res.reviews : [])
      if (res?.stats) {
        setAdminReviewsStats(res.stats)
      }
      await refreshFeaturedReviews()
      const count = Array.isArray(reviewIds) ? reviewIds.length : 0
      showAdminFeedback(
        'success',
        count === 0
          ? 'Storefront review showcase cleared.'
          : `Storefront showcase updated (${count} / 3 featured).`,
      )
    },
    [refreshFeaturedReviews, showAdminFeedback],
  )

  const deleteReview = useCallback(
    async (review) => {
      await storeApi.deleteReview(review.id)
      const reviewsRes = await storeApi.listAdminReviews()
      setAdminReviews(Array.isArray(reviewsRes?.reviews) ? reviewsRes.reviews : [])
      if (reviewsRes?.stats) {
        setAdminReviewsStats(reviewsRes.stats)
      }
      await refreshFeaturedReviews()
      showAdminFeedback('success', `Review from "${review.customerName}" removed.`)
    },
    [refreshFeaturedReviews, showAdminFeedback],
  )

  const selectSection = useCallback((nextSection) => {
    setSection(nextSection)
    setAdminQuery('')
    setAdminFeedback({ type: '', message: '' })
    window.scrollTo(0, 0)
  }, [])

  const updateStudioName = useCallback((nextName) => {
    const trimmed = nextName.trim()
    if (!trimmed) return
    setStudioName(trimmed)
    setScene('saved')
  }, [])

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
    (text) => String(text || '').toLowerCase().includes(adminQuery.toLowerCase()),
    [adminQuery],
  )

  const tableOrders = useMemo(() => {
    const list = section === 'Overview' ? orders.slice(0, 6) : orders
    return list.filter((o) => {
      const itemsText = (o.items || []).map((i) => i.productName).join(' ')
      return adminMatch(
        `${o.orderNumber || o.id} ${o.customer} ${o.email} ${o.phone || ''} ${o.status} ${itemsText}`,
      )
    })
  }, [section, orders, adminMatch])

  const kpis = useMemo(() => {
    if (analytics?.kpis) {
      const k = analytics.kpis
      return [
        ['Total Revenue', formatMoney(k.totalRevenue), `Last ${analytics.periodDays} days (excl. cancelled)`, 'chart'],
        ['Total Orders', String(k.totalOrders), `${k.pendingOrders} pending · ${k.confirmedOrders} accepted`, 'bag'],
        ['Average Order Value', formatMoney(k.averageOrderValue), 'Across active orders', 'tag'],
        ['Low Stock Alerts', String(k.lowStockCount), `${k.outOfStockCount} variants out of stock`, 'box'],
      ]
    }
    return [
      ['Total Revenue', formatMoney(revenue), 'Excludes cancelled orders', 'chart'],
      ['Total Orders', String(periodOrders.length), `In the last ${period} days`, 'bag'],
      [
        'Average Order Value',
        formatMoney(activeOrders.length ? revenue / activeOrders.length : 0),
        'Across non-cancelled orders',
        'tag',
      ],
      ['Low Stock Alerts', String(lowStockVariants.length), 'Variants with 1–2 units left', 'box'],
    ]
  }, [analytics, revenue, periodOrders.length, period, activeOrders.length, lowStockVariants.length])

  const value = {
    route,
    currentPath,
    navigateTo,
    openSupport,
    openProducts,
    admin,
    switchView,
    section,
    selectSection,
    collapsed,
    setCollapsed,
    navOpen,
    setNavOpen,
    products,
    productsLoading,
    productsError,
    availableColors,
    findProductById,
    refreshProducts,
    refreshAdminWorkspace,
    refreshAnalytics,
    adminLoading,
    adminFeedback,
    setAdminFeedback,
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
    checkoutError,
    checkoutSubmitting,
    confirmedOrderId,
    orders,
    tableOrders,
    periodOrders,
    analytics,
    acceptOrder,
    updateOrderStatus,
    deleteOrder,
    createProduct,
    editProduct,
    deleteProduct,
    updateFeaturedProducts,
    editingProduct,
    setEditingProduct,
    getStock,
    variants,
    lowStockVariants,
    updateProductInventory,
    audit,
    coupons,
    toggleCoupon,
    featuredReviews,
    featuredReviewsLoading,
    featuredReviewsError,
    reviewsStats,
    refreshFeaturedReviews,
    submitReview,
    adminReviews,
    adminReviewsStats,
    updateFeaturedReviews,
    deleteReview,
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
    scrollReviews,
    visibleProducts,
    homeShowcase,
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
    variantKey,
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
