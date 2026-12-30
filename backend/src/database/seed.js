const SIZES = ['XS', 'S', 'M', 'L', 'XL']

const INITIAL_PRODUCTS = [
  {
    slug: 'blazer',
    name: 'The Sculpted Blazer',
    category: 'Women',
    type: 'Tailoring',
    priceCents: 24500,
    imageUrl: '/trama/blazer.webp',
    colors: ['Charcoal', 'Stone', 'Black'],
    stock: [5, 8, 7, 3, 0],
    badge: 'NEW',
    note: 'A softly structured silhouette with a defined shoulder and a relaxed, considered drape.',
  },
  {
    slug: 'knit',
    name: 'The Merino Crew',
    category: 'Men',
    type: 'Knitwear',
    priceCents: 14500,
    imageUrl: '/trama/knit.webp',
    colors: ['Oat', 'Espresso', 'Charcoal'],
    stock: [0, 9, 12, 5, 2],
    badge: '',
    note: 'Fine merino wool, knitted for a soft hand and an easy fit that layers naturally.',
  },
  {
    slug: 'dress',
    name: 'The Column Dress',
    category: 'Women',
    type: 'Dresses',
    priceCents: 19500,
    imageUrl: '/trama/dress.webp',
    colors: ['Espresso', 'Black'],
    stock: [2, 7, 6, 3, 0],
    badge: '',
    note: 'An understated, fluid column with a clean neckline and an easy, full-length fall.',
  },
  {
    slug: 'coat',
    name: 'The Atelier Trench',
    category: 'Men',
    type: 'Outerwear',
    priceCents: 32000,
    imageUrl: '/trama/coat.webp',
    colors: ['Stone', 'Espresso', 'Ivory'],
    stock: [0, 3, 8, 6, 1],
    badge: 'LIMITED',
    note: 'A generous, longline trench, finished with clean topstitching and a quietly sculptural collar.',
  },
]

function buildSku(slug, color, size) {
  return `TR-${slug.slice(0, 4)}-${color.slice(0, 3)}-${size}`.toUpperCase()
}

/**
 * Idempotently seeds flagship TRAMA catalog products and the ATELIER10 coupon
 * when the database tables are empty (never overwrites Admin edits).
 */
export async function ensureInitialCatalogSeed(db) {
  const existingProducts = await db.product.count()
  if (existingProducts === 0) {
    for (const item of INITIAL_PRODUCTS) {
      const variants = []
      item.colors.forEach((color, colorIdx) => {
        SIZES.forEach((size, sizeIdx) => {
          const baseStock = item.stock[sizeIdx] ?? 0
          variants.push({
            color,
            size,
            sku: buildSku(item.slug, color, size),
            stock: Math.max(0, baseStock - colorIdx),
          })
        })
      })

      await db.product.create({
        data: {
          slug: item.slug,
          name: item.name,
          category: item.category,
          type: item.type,
          priceCents: item.priceCents,
          imageUrl: item.imageUrl,
          badge: item.badge,
          note: item.note,
          variants: { create: variants },
        },
      })
    }
  }

  const existingCoupons = await db.coupon.count()
  if (existingCoupons === 0) {
    await db.coupon.create({
      data: {
        code: 'ATELIER10',
        discountPercent: 10,
        isActive: true,
      },
    })
  }
}
