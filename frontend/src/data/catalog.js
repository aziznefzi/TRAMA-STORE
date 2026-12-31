export const SIZES = ['XS', 'S', 'M', 'L', 'XL']

export const COLOR_HEX = {
  Charcoal: '#272826',
  Oat: '#d8cbb6',
  Espresso: '#4d382e',
  Stone: '#9d8c78',
  Black: '#171717',
  Ivory: '#ede4d4',
  Navy: '#1e2a3a',
  Olive: '#4f5946',
  Burgundy: '#5d262c',
  Camel: '#b08968',
  Sand: '#cfc3b0',
  White: '#f5f4f0',
}

export const NAV_GROUPS = ['New Arrivals', 'Men', 'Women', 'Collections']

export const TRAMA_CONTACT = {
  email: 'admindashbord.trama@gmail.com',
  phoneDisplay: '+216 71 842 395',
  phoneHref: 'tel:+21671842395',
  hours: 'Mon – Sat, 09:00 – 19:00 CET',
  location: 'Tunis · Paris Atelier',
}

export const SUPPORT_TOPICS = [
  ['Order & Delivery', 'Order & Delivery'],
  ['Sizing & Tailoring', 'Sizing & Tailoring'],
  ['Returns & Exchanges', 'Returns & Exchanges'],
  ['Garment Care', 'Garment Care'],
  ['General Inquiry', 'General Inquiry'],
]

export const PRODUCT_TYPES = ['Tailoring', 'Knitwear', 'Dresses', 'Outerwear', 'Accessories']

export const PRODUCT_CATEGORIES = ['Women', 'Men', 'Unisex']

export const ADMIN_SECTIONS = [
  ['Overview', 'grid'],
  ['Products & Variants', 'box'],
  ['Orders', 'bag'],
  ['Reviews', 'starOutline'],
  ['Customers', 'people'],
  ['Coupons', 'tag'],
  ['Audit Log', 'clock'],
  ['Settings', 'settings'],
]

export const ORDER_STATUSES = ['Pending', 'Confirmed', 'Shipped', 'Delivered', 'Cancelled']

export const ORDER_STATUS_TO_API = {
  Pending: 'PENDING',
  Confirmed: 'CONFIRMED',
  Shipped: 'SHIPPED',
  Delivered: 'DELIVERED',
  Cancelled: 'CANCELLED',
}

export const UI_CLASSES = {
  primary:
    'inline-flex min-h-12 items-center justify-center gap-3 bg-ink px-6 text-sm font-medium text-canvas transition hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40',
  outline:
    'inline-flex min-h-11 items-center justify-center gap-2 border border-line bg-paper px-4 text-sm text-ink transition hover:border-muted disabled:cursor-not-allowed disabled:opacity-40',
  iconButton:
    'inline-flex size-11 shrink-0 items-center justify-center text-ink transition hover:bg-panel',
  input:
    'min-h-11 w-full border border-line bg-paper px-3 text-sm text-ink placeholder:text-muted',
}

export function formatMoney(amount) {
  const num = Number(amount) || 0
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: num % 1 ? 2 : 0,
  }).format(num)
}

export function formatDate(isoDate) {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(isoDate))
}

export function isSameCartItem(a, b) {
  return a.id === b.id && a.color === b.color && a.size === b.size
}

export function variantKey(product, color, size) {
  return `${product.id}-${color}-${size}`
}

export function getProductColorHex(product, color) {
  return product?.colorHexMap?.[color] || COLOR_HEX[color] || '#171717'
}

export function getProductImageForColor(product, color) {
  if (!product) return ''
  const images = Array.isArray(product.images) ? product.images : []
  if (color) {
    const match = images.find((img) => img.color === color)
    if (match?.url) return match.url
  }
  return images[0]?.url || product.imageUrl || ''
}

export function getProductImagesForColor(product, color) {
  if (!product) return []
  const images = Array.isArray(product.images) ? product.images : []
  const matched = color ? images.filter((img) => img.color === color) : []
  if (matched.length) return matched
  if (images.length) return images
  if (product.imageUrl) {
    return [{ id: 'primary', url: product.imageUrl, color: color || product.colors?.[0] || 'Black' }]
  }
  return []
}
