import { useStore } from '../../context/StoreContext'
import { UI_CLASSES, formatDate } from '../../data/catalog'
import AppIcon from '../common/AppIcon'
import EmptyState from '../common/EmptyState'

function StarRow({ rating }) {
  return (
    <div
      className="flex items-center gap-0.5 text-earth"
      aria-label={`${rating} out of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <AppIcon
          key={n}
          name={n <= rating ? 'star' : 'starOutline'}
          size={16}
          className={n <= rating ? 'text-earth' : 'text-line'}
        />
      ))}
    </div>
  )
}

export default function ReviewsSection() {
  const {
    featuredReviews,
    featuredReviewsLoading,
    featuredReviewsError,
    reviewsStats,
    refreshFeaturedReviews,
    setScene,
  } = useStore()

  return (
    <section
      id="reviews"
      className="border-t border-line bg-canvas scroll-mt-[74px]"
    >
      <div className="mx-auto max-w-[1800px] px-5 py-16 sm:px-10 lg:px-12 lg:py-20">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-[.2em] text-earth uppercase">
              <span aria-hidden="true">✦</span> Client Impressions
            </p>
            <h2 className="font-serif text-[clamp(2.8rem,3.8vw,4.6rem)] leading-[.92] font-medium tracking-[-.045em] text-ink">
              Worn &amp; Considered
            </h2>
            <p className="mt-3 max-w-xl text-sm text-muted">
              Selected perspectives from clients who wear TRAMA pieces.
              {reviewsStats.totalCount > 0 && (
                <>
                  {' '}
                  <span className="text-ink font-medium">
                    {reviewsStats.averageRating.toFixed(1)} / 5
                  </span>{' '}
                  average across {reviewsStats.totalCount}{' '}
                  {reviewsStats.totalCount === 1 ? 'review' : 'reviews'}.
                </>
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setScene('review')}
            className={UI_CLASSES.outline}
          >
            <AppIcon name="edit" size={16} />
            Write a review
          </button>
        </div>

        {featuredReviewsLoading && !featuredReviews.length ? (
          <p className="py-16 text-center text-sm tracking-[.12em] text-muted uppercase">
            Loading client impressions…
          </p>
        ) : featuredReviews.length > 0 ? (
          <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
            {featuredReviews.slice(0, 3).map((review, index) => (
              <article
                key={review.id}
                className="flex flex-col justify-between border border-line bg-paper p-6 sm:p-8"
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <StarRow rating={review.rating} />
                    <span className="text-xs tracking-[.16em] text-muted uppercase">
                      0{index + 1}
                    </span>
                  </div>

                  <blockquote className="mt-6 font-serif text-[1.45rem] leading-[1.35] text-ink">
                    “{review.comment}”
                  </blockquote>
                </div>

                <footer className="mt-8 border-t border-line pt-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-sm font-medium text-ink">{review.customerName}</p>
                    <time
                      dateTime={review.createdAt}
                      className="text-xs text-muted"
                    >
                      {formatDate(review.createdAt)}
                    </time>
                  </div>
                  {(review.productName || review.customerLocation) && (
                    <p className="mt-1 text-xs text-muted">
                      {[review.productName, review.customerLocation].filter(Boolean).join(' · ')}
                    </p>
                  )}
                </footer>
              </article>
            ))}
          </div>
        ) : (
          <div className="mt-8">
            <EmptyState
              message="No client impressions featured yet."
              detail={
                featuredReviewsError ||
                'Be the first to share your perspective on TRAMA garments and studio craft.'
              }
              onRefresh={refreshFeaturedReviews}
              refreshing={featuredReviewsLoading}
              actionLabel="Write a review"
              onAction={() => setScene('review')}
            />
          </div>
        )}
      </div>
    </section>
  )
}
