import { generateDeviceId } from '../utils/deviceId'

const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000/api/v1').replace(
  /\/+$/,
  '',
)
const API_ORIGIN = API_BASE.replace(/\/api\/v1$/, '')

export function resolveImageUrl(imageUrl, fallbackId = '') {
  if (!imageUrl) {
    return fallbackId ? `/trama/${fallbackId}.webp` : ''
  }
  if (imageUrl.startsWith('/api/v1/uploads/')) {
    return `${API_ORIGIN}${imageUrl}`
  }
  return imageUrl
}

async function apiRequest(path, { method = 'GET', body, dwellMs } = {}) {
  const deviceId = await generateDeviceId()
  const headers = {
    'X-Device-Id': deviceId,
    'X-Requested-With': 'TRAMA-Studio',
  }

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }
  if (typeof dwellMs === 'number' && Number.isFinite(dwellMs)) {
    headers['X-Client-Dwell-Ms'] = String(Math.max(0, Math.round(dwellMs)))
  }

  let response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      credentials: 'include',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    const err = new Error('Unable to reach TRAMA server. Ensure the backend is running.')
    err.code = 'NETWORK_OFFLINE'
    err.status = 0
    throw err
  }

  const payload = await response.json().catch(() => null)
  if (!response.ok || !payload?.ok) {
    const firstDetail = Array.isArray(payload?.error?.details)
      ? payload.error.details[0]?.message
      : null
    const err = new Error(firstDetail || payload?.error?.message || 'Request failed.')
    err.code = payload?.error?.code || 'REQUEST_FAILED'
    err.status = response.status
    err.details = payload?.error?.details || null
    throw err
  }

  return payload.data
}

export const storeApi = Object.freeze({
  // Products (Public read + Homepage 4-slot showcase + Admin CRUD)
  listProducts: () => apiRequest('/products'),
  listFeaturedProducts: () => apiRequest('/products/featured'),
  setFeaturedProducts: (productIds) =>
    apiRequest('/products/featured', { method: 'PUT', body: { productIds } }),
  createProduct: (body) => apiRequest('/products', { method: 'POST', body }),
  updateProduct: (id, body) => apiRequest(`/products/${encodeURIComponent(id)}`, { method: 'PATCH', body }),
  updateProductVariants: (id, variants) =>
    apiRequest(`/products/${encodeURIComponent(id)}/variants`, {
      method: 'PATCH',
      body: { variants },
    }),
  deleteProduct: (id) => apiRequest(`/products/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Admin Product Image Upload (raw binary JPEG/PNG/WebP — magic-byte verified on server)
  uploadProductImage: async (file) => {
    const allowed = new Set(['image/jpeg', 'image/png', 'image/webp'])
    if (!file || !allowed.has(file.type)) {
      throw new Error('Only JPEG, PNG, and WebP images are supported.')
    }
    if (file.size > 5 * 1024 * 1024) {
      throw new Error('Image must be 5 MB or smaller.')
    }

    const deviceId = await generateDeviceId()
    const response = await fetch(`${API_BASE}/uploads/product-image`, {
      method: 'POST',
      headers: {
        'Content-Type': file.type,
        'X-Device-Id': deviceId,
        'X-Requested-With': 'TRAMA-Studio',
      },
      credentials: 'include',
      body: file,
    })

    const payload = await response.json().catch(() => null)
    if (!response.ok || !payload?.ok) {
      throw new Error(payload?.error?.message || 'Image upload failed.')
    }
    return payload.data
  },

  // Orders (Guest Checkout + Admin Management)
  placeOrder: (body, dwellMs) => apiRequest('/orders', { method: 'POST', body, dwellMs }),
  listOrders: () => apiRequest('/orders'),
  acceptOrder: (id) => apiRequest(`/orders/${encodeURIComponent(id)}/accept`, { method: 'POST' }),
  updateOrderStatus: (id, status) =>
    apiRequest(`/orders/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: { status } }),
  deleteOrder: (id) => apiRequest(`/orders/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Analytics & Statistics (Admin)
  getAnalyticsOverview: (days = 30) => apiRequest(`/analytics/overview?days=${Number(days) || 30}`),

  // Coupons (Guest validate + Admin list/toggle)
  validateCoupon: (code, website = '') =>
    apiRequest('/coupons/validate', { method: 'POST', body: { code, website } }),
  listCoupons: () => apiRequest('/coupons'),
  toggleCoupon: (code) =>
    apiRequest(`/coupons/${encodeURIComponent(code)}/toggle`, { method: 'PATCH' }),

  // Security Audit Logs (Admin)
  listAuditLogs: (limit = 50) => apiRequest(`/security/audit-logs?limit=${limit}`),

  // Customer Reviews (Public 3-slot showcase + Guest submit + Admin curation/deletion)
  listFeaturedReviews: () => apiRequest('/reviews/featured'),
  submitReview: (body, dwellMs) => apiRequest('/reviews', { method: 'POST', body, dwellMs }),
  listAdminReviews: () => apiRequest('/reviews'),
  setFeaturedReviews: (reviewIds) =>
    apiRequest('/reviews/featured', { method: 'PUT', body: { reviewIds } }),
  deleteReview: (id) => apiRequest(`/reviews/${encodeURIComponent(id)}`, { method: 'DELETE' }),
})
