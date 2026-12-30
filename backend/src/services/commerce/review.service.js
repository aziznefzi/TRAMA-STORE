import { AppError } from '../../utils/errors.util.js'
import { MAX_FEATURED_REVIEWS } from '../../validators/review.validator.js'

/**
 * Sanitizes a Review database record into a public/admin-safe DTO.
 * SECURITY INVARIANT: Never exposes `deviceHash` or `networkHash` to callers.
 */
function serializeReview(review) {
  return {
    id: review.id,
    customerName: review.customerName,
    customerLocation: review.customerLocation || '',
    productName: review.productName || '',
    rating: review.rating,
    comment: review.comment,
    isFeatured: Boolean(review.isFeatured),
    featuredOrder: review.featuredOrder ?? null,
    createdAt: review.createdAt,
  }
}

function computeStats(allReviews) {
  const totalCount = allReviews.length
  const featuredCount = allReviews.filter((r) => r.isFeatured).length
  const averageRating = totalCount
    ? Number((allReviews.reduce((sum, r) => sum + (Number(r.rating) || 0), 0) / totalCount).toFixed(1))
    : 0
  return {
    totalCount,
    featuredCount,
    maxFeatured: MAX_FEATURED_REVIEWS,
    averageRating,
  }
}

export function createReviewService({ db, auditService }) {
  /**
   * Public Storefront Feed:
   * Returns ONLY the up to 3 Admin-selected featured reviews in their exact curated order.
   */
  async function listFeaturedReviews() {
    const [featuredRows, allRatings] = await Promise.all([
      db.review.findMany({
        where: { isFeatured: true },
        orderBy: [{ featuredOrder: 'asc' }, { createdAt: 'desc' }],
        take: MAX_FEATURED_REVIEWS,
      }),
      db.review.findMany({
        select: { rating: true, isFeatured: true },
      }),
    ])

    return {
      reviews: featuredRows.map(serializeReview),
      stats: computeStats(allRatings),
    }
  }

  /**
   * Guest Customer Review Submission:
   * Reviews start with `isFeatured: false` until the Admin chooses to showcase them.
   * Stores only irreversible HMAC-SHA256 `deviceHash` / `networkHash` — NEVER raw IDs or IPs.
   */
  async function createGuestReview(payload, { deviceContext, requestId } = {}) {
    const created = await db.review.create({
      data: {
        customerName: payload.customerName,
        customerLocation: payload.customerLocation || '',
        productName: payload.productName || '',
        rating: payload.rating,
        comment: payload.comment,
        isFeatured: false,
        featuredOrder: null,
        deviceHash: deviceContext?.deviceHash || null,
        networkHash: deviceContext?.networkHash || null,
      },
    })

    await auditService.record({
      eventType: 'REVIEW_SUBMITTED',
      severity: 'INFO',
      deviceHash: deviceContext?.deviceHash || null,
      networkHash: deviceContext?.networkHash || null,
      requestId,
      metadata: {
        reviewId: created.id,
        rating: created.rating,
        name: created.customerName,
      },
    })

    return serializeReview(created)
  }

  /**
   * Admin Workspace Listing:
   * Returns all submitted reviews (featured first in slot order, then newest) + summary stats.
   */
  async function listAdminReviews({ rating, featured, limit = 100 } = {}) {
    const where = {}
    if (typeof rating === 'number') where.rating = rating
    if (featured === 'true') where.isFeatured = true
    if (featured === 'false') where.isFeatured = false

    const [rows, allRatings] = await Promise.all([
      db.review.findMany({
        where: Object.keys(where).length ? where : undefined,
        orderBy: [{ isFeatured: 'desc' }, { featuredOrder: 'asc' }, { createdAt: 'desc' }],
        take: Math.min(Math.max(1, limit), 200),
      }),
      db.review.findMany({
        select: { rating: true, isFeatured: true },
      }),
    ])

    return {
      reviews: rows.map(serializeReview),
      stats: computeStats(allRatings),
    }
  }

  /**
   * Admin Storefront Curation (0..3 Featured Reviews):
   * Atomically replaces the storefront showcase selection with the exact ordered review IDs.
   */
  async function setFeaturedReviews(reviewIds, { deviceContext, requestId } = {}) {
    if (!Array.isArray(reviewIds) || reviewIds.length > MAX_FEATURED_REVIEWS) {
      throw new AppError(`You may feature at most ${MAX_FEATURED_REVIEWS} reviews.`, {
        statusCode: 400,
        code: 'MAX_FEATURED_EXCEEDED',
      })
    }

    const uniqueIds = Array.from(new Set(reviewIds))
    if (uniqueIds.length !== reviewIds.length) {
      throw new AppError('Duplicate review IDs are not allowed.', {
        statusCode: 400,
        code: 'DUPLICATE_REVIEW_IDS',
      })
    }

    await db.$transaction(async (tx) => {
      if (uniqueIds.length > 0) {
        const found = await tx.review.findMany({
          where: { id: { in: uniqueIds } },
          select: { id: true },
        })
        if (found.length !== uniqueIds.length) {
          throw new AppError('One or more selected reviews could not be found.', {
            statusCode: 404,
            code: 'REVIEW_NOT_FOUND',
          })
        }
      }

      // Clear previous featured selection
      await tx.review.updateMany({
        where: { isFeatured: true },
        data: { isFeatured: false, featuredOrder: null },
      })

      // Apply exact 1..3 storefront display order
      for (let i = 0; i < uniqueIds.length; i += 1) {
        await tx.review.update({
          where: { id: uniqueIds[i] },
          data: { isFeatured: true, featuredOrder: i + 1 },
        })
      }
    })

    await auditService.record({
      eventType: 'ADMIN_REVIEWS_FEATURED_UPDATED',
      severity: 'INFO',
      deviceHash: deviceContext?.deviceHash || null,
      networkHash: deviceContext?.networkHash || null,
      requestId,
      metadata: {
        featuredCount: uniqueIds.length,
        featuredIds: uniqueIds,
      },
    })

    return listAdminReviews()
  }

  /**
   * Admin Review Deletion:
   * Deletes the review and compacts remaining featured slot numbers (1..N) if needed.
   */
  async function deleteReview(id, { deviceContext, requestId } = {}) {
    const existing = await db.review.findUnique({ where: { id } })
    if (!existing) {
      throw new AppError('Review not found.', { statusCode: 404, code: 'REVIEW_NOT_FOUND' })
    }

    await db.$transaction(async (tx) => {
      await tx.review.delete({ where: { id } })

      if (existing.isFeatured) {
        const remainingFeatured = await tx.review.findMany({
          where: { isFeatured: true },
          orderBy: [{ featuredOrder: 'asc' }, { createdAt: 'desc' }],
        })
        for (let i = 0; i < remainingFeatured.length; i += 1) {
          await tx.review.update({
            where: { id: remainingFeatured[i].id },
            data: { featuredOrder: i + 1 },
          })
        }
      }
    })

    await auditService.record({
      eventType: 'ADMIN_REVIEW_DELETED',
      severity: 'WARN',
      deviceHash: deviceContext?.deviceHash || null,
      networkHash: deviceContext?.networkHash || null,
      requestId,
      metadata: {
        reviewId: id,
        name: existing.customerName,
        wasFeatured: existing.isFeatured,
      },
    })

    return { id, deleted: true }
  }

  return Object.freeze({
    listFeaturedReviews,
    createGuestReview,
    listAdminReviews,
    setFeaturedReviews,
    deleteReview,
  })
}
