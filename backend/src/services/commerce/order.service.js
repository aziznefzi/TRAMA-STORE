import crypto from 'node:crypto'
import { AppError } from '../../utils/errors.util.js'

const FREE_SHIPPING_THRESHOLD_CENTS = 20000 // $200
const STANDARD_SHIPPING_CENTS = 1200 // $12

const STATUS_LABEL_MAP = {
  PENDING: 'Pending',
  CONFIRMED: 'Confirmed',
  SHIPPED: 'Shipped',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
}

function serializeOrder(order) {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    customer: order.customerName,
    customerName: order.customerName,
    email: order.customerEmail,
    phone: order.customerPhone,
    status: STATUS_LABEL_MAP[order.status] || order.status,
    statusCode: order.status,
    date: order.createdAt,
    createdAt: order.createdAt,
    subtotal: Number((order.subtotalCents / 100).toFixed(2)),
    discount: Number((order.discountCents / 100).toFixed(2)),
    shipping: Number((order.shippingCents / 100).toFixed(2)),
    total: Number((order.totalCents / 100).toFixed(2)),
    couponCode: order.couponCode || null,
    delivery: {
      phone: order.customerPhone,
      address: order.shippingAddress,
      city: order.shippingCity,
      notes: order.deliveryNotes || '',
      payment: order.paymentMethod,
    },
    items: (order.items || []).map((item) => ({
      id: item.id,
      productId: item.productId,
      productName: item.productName,
      productImageUrl: item.productImageUrl,
      color: item.color,
      size: item.size,
      qty: item.quantity,
      unitPrice: Number((item.unitPriceCents / 100).toFixed(2)),
      lineTotal: Number((item.lineTotalCents / 100).toFixed(2)),
    })),
  }
}

function generateOrderNumber() {
  const num = crypto.randomInt(1000, 9999)
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase()
  return `TR-${num}-${suffix}`
}

export function createOrderService({ db, auditService }) {
  /**
   * Atomic Server-Side Guest Order Creation:
   *   - Fetches real product prices & coupon rates strictly from PostgreSQL (NEVER trusts client prices).
   *   - Decrements variant stock conditionally (`WHERE stock >= qty`) inside a transaction to prevent overselling races.
   */
  async function createGuestOrder(payload, { deviceContext, requestId } = {}) {
    // Deduplicate identical productId+color+size lines so stock check is accurate
    const mergedItemsMap = new Map()
    for (const item of payload.items) {
      const key = `${item.productId}::${item.color}::${item.size}`
      const existing = mergedItemsMap.get(key)
      if (existing) {
        existing.qty += item.qty
      } else {
        mergedItemsMap.set(key, { ...item })
      }
    }
    const requestedItems = Array.from(mergedItemsMap.values())

    const created = await db.$transaction(async (tx) => {
      let subtotalCents = 0
      const orderItemsData = []

      for (const reqItem of requestedItems) {
        const product = await tx.product.findFirst({
          where: {
            isActive: true,
            OR: [{ id: reqItem.productId }, { slug: reqItem.productId }],
          },
          include: { images: true, variants: true },
        })

        if (!product) {
          throw new AppError('One or more selected products are no longer available.', {
            statusCode: 404,
            code: 'PRODUCT_NOT_FOUND',
          })
        }

        const variant = product.variants.find(
          (v) => v.color === reqItem.color && v.size === reqItem.size,
        )
        if (!variant) {
          throw new AppError(`Selected variant (${reqItem.color} / ${reqItem.size}) is unavailable.`, {
            statusCode: 400,
            code: 'VARIANT_UNAVAILABLE',
          })
        }

        // Atomic conditional decrement eliminates overselling race conditions!
        const dec = await tx.productVariant.updateMany({
          where: {
            id: variant.id,
            stock: { gte: reqItem.qty },
          },
          data: {
            stock: { decrement: reqItem.qty },
          },
        })

        if (dec.count !== 1) {
          throw new AppError(
            `Insufficient stock for ${product.name} (${reqItem.color} / ${reqItem.size}).`,
            { statusCode: 409, code: 'INSUFFICIENT_STOCK' },
          )
        }

        const colorImage = (product.images || []).find((img) => img.color === reqItem.color)
        const lineTotalCents = product.priceCents * reqItem.qty
        subtotalCents += lineTotalCents
        orderItemsData.push({
          productId: product.id,
          productName: product.name,
          productImageUrl: colorImage?.url || product.imageUrl,
          color: reqItem.color,
          size: reqItem.size,
          quantity: reqItem.qty,
          unitPriceCents: product.priceCents,
          lineTotalCents,
        })
      }

      // Validate coupon strictly against PostgreSQL
      let discountCents = 0
      let appliedCouponCode = null
      const normalizedCoupon = String(payload.couponCode || '').trim().toUpperCase()
      if (normalizedCoupon) {
        const coupon = await tx.coupon.findUnique({ where: { code: normalizedCoupon } })
        if (coupon && coupon.isActive) {
          discountCents = Math.round((subtotalCents * coupon.discountPercent) / 100)
          appliedCouponCode = coupon.code
        }
      }

      const shippingCents =
        subtotalCents >= FREE_SHIPPING_THRESHOLD_CENTS || subtotalCents === 0
          ? 0
          : STANDARD_SHIPPING_CENTS
      const totalCents = Math.max(0, subtotalCents - discountCents + shippingCents)

      return tx.order.create({
        data: {
          orderNumber: generateOrderNumber(),
          customerName: payload.customerName,
          customerEmail: payload.customerEmail,
          customerPhone: payload.customerPhone,
          shippingAddress: payload.shippingAddress,
          shippingCity: payload.shippingCity,
          deliveryNotes: payload.deliveryNotes || '',
          paymentMethod: payload.paymentMethod,
          status: 'PENDING',
          subtotalCents,
          discountCents,
          shippingCents,
          totalCents,
          couponCode: appliedCouponCode,
          deviceHash: deviceContext?.deviceHash || null,
          networkHash: deviceContext?.networkHash || null,
          items: { create: orderItemsData },
        },
        include: { items: true },
      })
    })

    await auditService.record({
      eventType: 'ORDER_CREATED',
      severity: 'INFO',
      deviceHash: deviceContext?.deviceHash || null,
      networkHash: deviceContext?.networkHash || null,
      requestId,
      metadata: {
        orderId: created.id,
        orderNumber: created.orderNumber,
        totalCents: created.totalCents,
        itemCount: created.items.length,
      },
    })

    return serializeOrder(created)
  }

  async function listOrders({ status, limit = 100 } = {}) {
    const orders = await db.order.findMany({
      where: status ? { status } : undefined,
      include: { items: true },
      orderBy: { createdAt: 'desc' },
      take: Math.min(Math.max(1, limit), 200),
    })
    return orders.map(serializeOrder)
  }

  async function acceptOrder(id, { deviceContext, requestId } = {}) {
    const existing = await db.order.findUnique({ where: { id }, include: { items: true } })
    if (!existing) {
      throw new AppError('Order not found.', { statusCode: 404, code: 'ORDER_NOT_FOUND' })
    }
    if (existing.status === 'CANCELLED') {
      throw new AppError('Cancelled orders cannot be accepted.', {
        statusCode: 400,
        code: 'INVALID_STATUS_TRANSITION',
      })
    }

    const updated = await db.order.update({
      where: { id },
      data: { status: 'CONFIRMED' },
      include: { items: true },
    })

    await auditService.record({
      eventType: 'ORDER_ACCEPTED',
      severity: 'INFO',
      deviceHash: deviceContext?.deviceHash || null,
      networkHash: deviceContext?.networkHash || null,
      requestId,
      metadata: { orderId: id, orderNumber: updated.orderNumber },
    })

    return serializeOrder(updated)
  }

  async function updateOrderStatus(id, nextStatus, { deviceContext, requestId } = {}) {
    const existing = await db.order.findUnique({ where: { id }, include: { items: true } })
    if (!existing) {
      throw new AppError('Order not found.', { statusCode: 404, code: 'ORDER_NOT_FOUND' })
    }

    const updated = await db.$transaction(async (tx) => {
      // Restore stock when transitioning from non-cancelled -> CANCELLED
      if (existing.status !== 'CANCELLED' && nextStatus === 'CANCELLED') {
        for (const item of existing.items) {
          if (item.productId) {
            await tx.productVariant.updateMany({
              where: {
                productId: item.productId,
                color: item.color,
                size: item.size,
              },
              data: { stock: { increment: item.quantity } },
            })
          }
        }
      }

      return tx.order.update({
        where: { id },
        data: { status: nextStatus },
        include: { items: true },
      })
    })

    await auditService.record({
      eventType: 'ORDER_STATUS_UPDATED',
      severity: 'INFO',
      deviceHash: deviceContext?.deviceHash || null,
      networkHash: deviceContext?.networkHash || null,
      requestId,
      metadata: { orderId: id, from: existing.status, to: nextStatus },
    })

    return serializeOrder(updated)
  }

  async function deleteOrder(id, { deviceContext, requestId } = {}) {
    const existing = await db.order.findUnique({ where: { id }, include: { items: true } })
    if (!existing) {
      throw new AppError('Order not found.', { statusCode: 404, code: 'ORDER_NOT_FOUND' })
    }

    await db.$transaction(async (tx) => {
      // If deleting an unfulfilled PENDING order, restore reserved variant stock atomically
      if (existing.status === 'PENDING') {
        for (const item of existing.items) {
          if (item.productId) {
            await tx.productVariant.updateMany({
              where: {
                productId: item.productId,
                color: item.color,
                size: item.size,
              },
              data: { stock: { increment: item.quantity } },
            })
          }
        }
      }

      await tx.order.delete({ where: { id } })
    })

    await auditService.record({
      eventType: 'ORDER_DELETED',
      severity: 'WARN',
      deviceHash: deviceContext?.deviceHash || null,
      networkHash: deviceContext?.networkHash || null,
      requestId,
      metadata: {
        orderId: id,
        orderNumber: existing.orderNumber,
        previousStatus: existing.status,
      },
    })

    return { id, orderNumber: existing.orderNumber, deleted: true }
  }

  return Object.freeze({
    createGuestOrder,
    listOrders,
    acceptOrder,
    updateOrderStatus,
    deleteOrder,
  })
}
