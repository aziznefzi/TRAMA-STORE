import { useMemo, useState } from 'react'
import { useStore } from '../../context/StoreContext'
import { UI_CLASSES, formatDate } from '../../data/catalog'
import AppIcon from '../common/AppIcon'
import EmptyState from '../common/EmptyState'
import FilterSelect from '../common/FilterSelect'

const MAX_SLOTS = 3

function StarDisplay({ rating }) {
  return (
    <div
      className="inline-flex items-center gap-0.5 text-earth"
      aria-label={`${rating} out of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <AppIcon
          key={n}
          name={n <= rating ? 'star' : 'starOutline'}
          size={15}
          className={n <= rating ? 'text-earth' : 'text-line'}
        />
      ))}
    </div>
  )
}

export default function ReviewsSection() {
  const {
    adminReviews,
    adminReviewsStats,
    adminMatch,
    adminLoading,
    refreshAdminWorkspace,
    updateFeaturedReviews,
    deleteReview,
  } = useStore()

  const [ratingFilter, setRatingFilter] = useState('')
  const [visibilityFilter, setVisibilityFilter] = useState('')
  const [savingId, setSavingId] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState('')

  // Ordered list of currently featured reviews (Slots 1..3)
  const featuredReviews = useMemo(
    () =>
      adminReviews
        .filter((r) => r.isFeatured)
        .sort((a, b) => (a.featuredOrder ?? 99) - (b.featuredOrder ?? 99))
        .slice(0, MAX_SLOTS),
    [adminReviews],
  )

  const featuredIds = useMemo(() => featuredReviews.map((r) => r.id), [featuredReviews])

  const filteredReviews = useMemo(() => {
    return adminReviews.filter((r) => {
      if (ratingFilter && String(r.rating) !== ratingFilter) return false
      if (visibilityFilter === 'featured' && !r.isFeatured) return false
      if (visibilityFilter === 'hidden' && r.isFeatured) return false
      return adminMatch(
        `${r.customerName} ${r.customerLocation} ${r.productName} ${r.comment} ${r.rating}`,
      )
    })
  }, [adminReviews, ratingFilter, visibilityFilter, adminMatch])

  const persistFeaturedIds = async (nextIds, busyKey) => {
    setSavingId(busyKey)
    try {
      await updateFeaturedReviews(nextIds)
    } finally {
      setSavingId('')
    }
  }

  const handleAddToShowcase = (reviewId) => {
    if (featuredIds.includes(reviewId) || featuredIds.length >= MAX_SLOTS) return
    persistFeaturedIds([...featuredIds, reviewId], reviewId)
  }

  const handleRemoveFromShowcase = (reviewId) => {
    const next = featuredIds.filter((id) => id !== reviewId)
    persistFeaturedIds(next, reviewId)
  }

  const handleReplaceSlot = (slotIndex, reviewId) => {
    const next = [...featuredIds]
    const existingIndex = next.indexOf(reviewId)
    if (existingIndex !== -1) {
      next.splice(existingIndex, 1)
    }
    next[slotIndex] = reviewId
    persistFeaturedIds(next.filter(Boolean).slice(0, MAX_SLOTS), reviewId)
  }

  const handleMoveSlot = (index, delta) => {
    const target = index + delta
    if (target < 0 || target >= featuredIds.length) return
    const next = [...featuredIds]
    ;[next[index], next[target]] = [next[target], next[index]]
    persistFeaturedIds(next, featuredIds[index])
  }

  const handleClearAllFeatured = () => {
    if (!featuredIds.length) return
    persistFeaturedIds([], 'clear-all')
  }

  const handleDelete = async (review) => {
    setSavingId(review.id)
    try {
      await deleteReview(review)
      setConfirmDeleteId('')
    } finally {
      setSavingId('')
    }
  }

  return (
    <div className="space-y-6">
      {/* Storefront 3-Slot Showcase Curation Panel */}
      <section className="border border-line bg-paper p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
          <div>
            <p className="text-xs font-semibold tracking-[.18em] text-earth uppercase">
              Storefront Showcase
            </p>
            <h2 className="mt-1 font-serif text-3xl text-ink">
              Featured client impressions ({featuredReviews.length} / {MAX_SLOTS})
            </h2>
            <p className="mt-1 text-sm text-muted">
              Choose up to three reviews to display publicly on the TRAMA storefront and arrange
              their order.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {featuredReviews.length > 0 && (
              <button
                type="button"
                disabled={Boolean(savingId)}
                onClick={handleClearAllFeatured}
                className={UI_CLASSES.outline}
              >
                Clear showcase
              </button>
            )}
            <button
              type="button"
              disabled={adminLoading}
              onClick={() => refreshAdminWorkspace()}
              className={UI_CLASSES.outline}
            >
              <AppIcon name="refresh" size={16} />
              {adminLoading ? 'Refreshing…' : 'Refresh'}
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
          {[0, 1, 2].map((slotIdx) => {
            const slotReview = featuredReviews[slotIdx] || null
            if (!slotReview) {
              return (
                <div
                  key={`empty-slot-${slotIdx}`}
                  className="flex min-h-[168px] flex-col items-center justify-center border border-dashed border-line bg-canvas p-5 text-center"
                >
                  <p className="text-xs font-semibold tracking-[.18em] text-muted uppercase">
                    Slot 0{slotIdx + 1}
                  </p>
                  <p className="mt-2 text-sm text-muted">
                    Open slot — select any submitted review below.
                  </p>
                </div>
              )
            }

            const isBusy = savingId === slotReview.id || savingId === 'clear-all'

            return (
              <article
                key={slotReview.id}
                className="flex flex-col justify-between border border-line bg-canvas p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e1ece3] px-2.5 py-0.5 text-xs font-medium text-[#31513a]">
                      <span className="size-1.5 rounded-full bg-current" />
                      Slot 0{slotIdx + 1}
                    </span>
                    <StarDisplay rating={slotReview.rating} />
                  </div>

                  <p className="mt-3 line-clamp-3 font-serif text-lg leading-snug text-ink">
                    “{slotReview.comment}”
                  </p>
                  <p className="mt-2 text-xs text-muted">
                    <span className="font-medium text-ink">{slotReview.customerName}</span>
                    {slotReview.productName ? ` · ${slotReview.productName}` : ''}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={slotIdx === 0 || isBusy}
                      aria-label={`Move slot ${slotIdx + 1} left`}
                      onClick={() => handleMoveSlot(slotIdx, -1)}
                      className="inline-flex size-9 items-center justify-center border border-line bg-paper text-ink transition hover:border-muted disabled:opacity-35"
                    >
                      <AppIcon name="arrowLeft" size={16} />
                    </button>
                    <button
                      type="button"
                      disabled={slotIdx >= featuredReviews.length - 1 || isBusy}
                      aria-label={`Move slot ${slotIdx + 1} right`}
                      onClick={() => handleMoveSlot(slotIdx, 1)}
                      className="inline-flex size-9 items-center justify-center border border-line bg-paper text-ink transition hover:border-muted disabled:opacity-35"
                    >
                      <AppIcon name="arrowRight" size={16} />
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleRemoveFromShowcase(slotReview.id)}
                    className="min-h-9 px-2 text-xs font-medium text-muted underline hover:text-ink disabled:opacity-40"
                  >
                    Remove
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      </section>

      {/* Summary & Filters Strip */}
      <section className="border border-line bg-paper">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h3 className="font-serif text-3xl text-ink">All client reviews</h3>
            <span className="text-sm text-muted">
              {adminReviewsStats.totalCount}{' '}
              {adminReviewsStats.totalCount === 1 ? 'review' : 'reviews'}
              {adminReviewsStats.totalCount > 0 && (
                <> · {adminReviewsStats.averageRating.toFixed(1)} / 5 avg</>
              )}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <FilterSelect
              name="All ratings"
              value={ratingFilter}
              onChange={setRatingFilter}
              options={[
                ['5', '5 stars'],
                ['4', '4 stars'],
                ['3', '3 stars'],
                ['2', '2 stars'],
                ['1', '1 star'],
              ]}
            />
            <FilterSelect
              name="All visibility"
              value={visibilityFilter}
              onChange={setVisibilityFilter}
              options={[
                ['featured', 'Featured on storefront'],
                ['hidden', 'Not featured'],
              ]}
            />
          </div>
        </div>

        {!filteredReviews.length ? (
          <EmptyState
            bordered={false}
            message={
              adminReviews.length === 0
                ? 'No customer reviews received yet.'
                : 'No reviews match these filters.'
            }
            detail={
              adminReviews.length === 0
                ? 'Once clients submit reviews from the storefront, they will appear here for curation.'
                : 'Try clearing the rating, visibility, or search filter.'
            }
            onRefresh={() => refreshAdminWorkspace()}
            refreshing={adminLoading}
            actionLabel={ratingFilter || visibilityFilter ? 'Reset filters' : ''}
            onAction={() => {
              setRatingFilter('')
              setVisibilityFilter('')
            }}
          />
        ) : (
          <ul className="divide-y divide-line">
            {filteredReviews.map((review) => {
              const slotIdx = featuredIds.indexOf(review.id)
              const isFeatured = slotIdx !== -1
              const isBusy = savingId === review.id || savingId === 'clear-all'
              const isConfirmingDelete = confirmDeleteId === review.id
              const showcaseFull = featuredIds.length >= MAX_SLOTS

              return (
                <li
                  key={review.id}
                  className="flex flex-col gap-4 p-5 lg:flex-row lg:items-start lg:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-3">
                      <StarDisplay rating={review.rating} />
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          isFeatured
                            ? 'bg-[#e1ece3] text-[#31513a]'
                            : 'bg-panel text-muted'
                        }`}
                      >
                        <span className="size-1.5 rounded-full bg-current" />
                        {isFeatured ? `Featured · Slot 0${slotIdx + 1}` : 'Not displayed'}
                      </span>
                      <span className="text-xs text-muted">{formatDate(review.createdAt)}</span>
                    </div>

                    <p className="max-w-3xl text-sm leading-relaxed text-ink">
                      “{review.comment}”
                    </p>

                    <p className="text-xs text-muted">
                      <span className="font-medium text-ink">{review.customerName}</span>
                      {review.customerLocation ? ` · ${review.customerLocation}` : ''}
                      {review.productName ? ` · Piece: ${review.productName}` : ''}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2 lg:justify-end">
                    {isFeatured ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRemoveFromShowcase(review.id)}
                        className={UI_CLASSES.outline}
                      >
                        Remove from storefront
                      </button>
                    ) : !showcaseFull ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleAddToShowcase(review.id)}
                        className="inline-flex min-h-11 items-center justify-center gap-2 bg-ink px-4 text-sm font-medium text-canvas transition hover:opacity-85 disabled:opacity-40"
                      >
                        <AppIcon name="star" size={16} />
                        Feature on storefront
                      </button>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs text-muted">Replace:</span>
                        {[0, 1, 2].map((idx) => (
                          <button
                            key={idx}
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleReplaceSlot(idx, review.id)}
                            className="inline-flex min-h-9 items-center border border-line bg-paper px-2.5 text-xs font-medium text-ink transition hover:border-earth hover:text-earth disabled:opacity-40"
                          >
                            Slot 0{idx + 1}
                          </button>
                        ))}
                      </div>
                    )}

                    {isConfirmingDelete ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDelete(review)}
                          className="inline-flex min-h-11 items-center border border-[#9f2b2b]/40 bg-[#f2e0de] px-3 text-xs font-medium text-[#783d37] hover:opacity-90 disabled:opacity-40"
                        >
                          Confirm delete
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteId('')}
                          className="min-h-11 px-2 text-xs text-muted underline hover:text-ink"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        aria-label={`Delete review by ${review.customerName}`}
                        onClick={() => setConfirmDeleteId(review.id)}
                        className="inline-flex size-11 items-center justify-center border border-line bg-paper text-muted transition hover:border-[#9f2b2b]/40 hover:text-[#783d37] disabled:opacity-40"
                      >
                        <AppIcon name="trash" size={17} />
                      </button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
