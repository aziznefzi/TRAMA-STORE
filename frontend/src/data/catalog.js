export const SIZES = ['XS', 'S', 'M', 'L', 'XL']

export const COLOR_HEX = {
  Charcoal: '#272826',
  Oat: '#d8cbb6',
  Espresso: '#4d382e',
  Stone: '#9d8c78',
  Black: '#171717',
  Ivory: '#ede4d4',
}

export const PRODUCTS = [
  {
    id: 'blazer',
    name: 'The Sculpted Blazer',
    category: 'Women',
    type: 'Tailoring',
    price: 245,
    colors: ['Charcoal', 'Stone', 'Black'],
    stock: [5, 8, 7, 3, 0],
    badge: 'NEW',
    note: 'A softly structured silhouette with a defined shoulder and a relaxed, considered drape.',
  },
  {
    id: 'knit',
    name: 'The Merino Crew',
    category: 'Men',
    type: 'Knitwear',
    price: 145,
    colors: ['Oat', 'Espresso', 'Charcoal'],
    stock: [0, 9, 12, 5, 2],
    badge: '',
    note: 'Fine merino wool, knitted for a soft hand and an easy fit that layers naturally.',
  },
  {
    id: 'dress',
    name: 'The Column Dress',
    category: 'Women',
    type: 'Dresses',
    price: 195,
    colors: ['Espresso', 'Black'],
    stock: [2, 7, 6, 3, 0],
    badge: '',
    note: 'An understated, fluid column with a clean neckline and an easy, full-length fall.',
  },
  {
    id: 'coat',
    name: 'The Atelier Trench',
    category: 'Men',
    type: 'Outerwear',
    price: 320,
    colors: ['Stone', 'Espresso', 'Ivory'],
    stock: [0, 3, 8, 6, 1],
    badge: 'LIMITED',
    note: 'A generous, longline trench, finished with clean topstitching and a quietly sculptural collar.',
  },
]

export const NAV_GROUPS = ['New Arrivals', 'Men', 'Women', 'Collections']

export const PRODUCT_TYPES = ['Tailoring', 'Knitwear', 'Dresses', 'Outerwear', 'Accessories']

export const PRODUCT_CATEGORIES = ['Women', 'Men', 'Unisex']

export const ADMIN_SECTIONS = [
  ['Overview', 'grid'],
  ['Products & Variants', 'box'],
  ['Orders', 'bag'],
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
    'inline-flex min-h-11 items-center justify-center gap-2 border border-line bg-paper px-4 text-sm text-ink transition hover:border-muted',
  iconButton:
    'inline-flex size-11 shrink-0 items-center justify-center text-ink transition hover:bg-panel',
  input:
    'min-h-11 w-full border border-line bg-paper px-3 text-sm text-ink placeholder:text-muted',
}

export function dayOffset(offset = 0) {
  const date = new Date()
  date.setDate(date.getDate() - offset)
  return date.toISOString()
}

export function createInitialOrders() {
  return [
    { id: 'TR-1048', customer: 'Olivia Bennett', email: 'olivia@example.com', date: dayOffset(0), total: 390, status: 'Delivered' },
    { id: 'TR-1047', customer: 'Theo Laurent', email: 'theo@example.com', date: dayOffset(1), total: 320, status: 'Shipped' },
    { id: 'TR-1046', customer: 'Amelia Chen', email: 'amelia@example.com', date: dayOffset(2), total: 195, status: 'Pending' },
    { id: 'TR-1045', customer: 'Isla Morgan', email: 'isla@example.com', date: dayOffset(4), total: 465, status: 'Delivered' },
    { id: 'TR-1044', customer: 'Noah Williams', email: 'noah@example.com', date: dayOffset(9), total: 145, status: 'Cancelled' },
    { id: 'TR-1043', customer: 'Mia Rossi', email: 'mia@example.com', date: dayOffset(13), total: 245, status: 'Delivered' },
    { id: 'TR-1042', customer: 'Elias Hart', email: 'elias@example.com', date: dayOffset(21), total: 515, status: 'Delivered' },
  ]
}

export function formatMoney(amount) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: amount % 1 ? 2 : 0,
  }).format(amount)
}

export function formatDate(isoDate) {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(isoDate))
}

export function findProduct(id) {
  return PRODUCTS.find((product) => product.id === id)
}

export function isSameCartItem(a, b) {
  return a.id === b.id && a.color === b.color && a.size === b.size
}

export function variantKey(product, color, size) {
  return `${product.id}-${color}-${size}`
}

export function buildSku(product, color, size) {
  return `TR-${product.id.slice(0, 3)}-${color.slice(0, 3)}-${size}`.toUpperCase()
}
