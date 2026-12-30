import { useRef, useState } from 'react'
import { useStore } from '../../context/StoreContext'
import { UI_CLASSES } from '../../data/catalog'
import AppIcon from '../common/AppIcon'
import FilterSelect from '../common/FilterSelect'
import FormField from '../common/FormField'
import TramaDialog from '../common/TramaDialog'

const RATING_LABELS = {
  1: 'Needs refinement',
  2: 'Fair',
  3: 'Good',
  4: 'Very good',
  5: 'Exceptional',
}

export default function ReviewModal() {
  const { scene, closeScene, products, submitReview } = useStore()
  const openedAtRef = useRef(Date.now())

  const [rating, setRating] = useState(5)
  const [customerName, setCustomerName] = useState('')
  const [customerLocation, setCustomerLocation] = useState('')
  const [productName, setProductName] = useState('')
  const [comment, setComment] = useState('')
  const [website, setWebsite] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState(false)

  if (scene !== 'review') return null

  const productOptions = products.map((p) => [p.name, p.name])

  const handleClose = () => {
    setError('')
    setSubmitted(false)
    setRating(5)
    setCustomerName('')
    setCustomerLocation('')
    setProductName('')
    setComment('')
    setWebsite('')
    openedAtRef.current = Date.now()
    closeScene()
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      await submitReview(
        {
          customerName: customerName.trim(),
          customerLocation: customerLocation.trim(),
          productName: productName.trim(),
          rating,
          comment: comment.trim(),
          website,
        },
        Date.now() - openedAtRef.current,
      )
      setSubmitted(true)
    } catch (err) {
      setError(err.message || 'Unable to submit your review right now. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <TramaDialog key="review" title="Client impression" close={handleClose} kind="center">
      {submitted ? (
        <div className="space-y-5 p-6 sm:p-8">
          <p className="text-xs font-semibold tracking-[.18em] text-earth uppercase">
            Received by studio
          </p>
          <h3 className="font-serif text-4xl leading-tight text-ink">
            Thank you for sharing your impression.
          </h3>
          <p className="text-sm leading-relaxed text-muted">
            Your review has been recorded for the TRAMA studio team. Featured storefront impressions
            are curated directly by our studio editors.
          </p>
          <button
            type="button"
            onClick={handleClose}
            className={`${UI_CLASSES.primary} w-full`}
          >
            Return to store
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5 p-6 sm:p-8">
          {/* Hidden honeypot field — invisible to humans, traps automated review spam bots */}
          <div className="sr-only" aria-hidden="true">
            <label htmlFor="trama-review-hp">Website</label>
            <input
              id="trama-review-hp"
              name="website"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </div>

          {error && (
            <div
              role="alert"
              className="border border-[#9f2b2b]/40 bg-[#f2e0de] px-4 py-3 text-sm text-[#783d37]"
            >
              {error}
            </div>
          )}

          <div>
            <p className="text-xs font-semibold tracking-[.18em] text-earth uppercase">
              TRAMA / Review
            </p>
            <p className="mt-1 text-sm text-muted">
              Share your experience with our tailoring, fabric, or delivery.
            </p>
          </div>

          <fieldset>
            <legend className="text-sm text-ink">Your rating</legend>
            <div className="mt-2 flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setRating(value)}
                  aria-label={`${value} ${value === 1 ? 'star' : 'stars'}`}
                  aria-pressed={rating === value}
                  className="inline-flex size-11 items-center justify-center border border-line bg-paper transition hover:border-muted"
                >
                  <AppIcon
                    name={value <= rating ? 'star' : 'starOutline'}
                    size={20}
                    className={value <= rating ? 'text-earth' : 'text-muted'}
                  />
                </button>
              ))}
              <span className="ml-3 text-xs text-muted">
                {rating} / 5 — {RATING_LABELS[rating]}
              </span>
            </div>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Full Name"
              name="customerName"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="e.g. Nadia Mansour"
              autoComplete="name"
            />
            <FormField
              label="City (optional)"
              name="customerLocation"
              required={false}
              value={customerLocation}
              onChange={(e) => setCustomerLocation(e.target.value)}
              placeholder="e.g. Tunis, Paris"
            />
          </div>

          {productOptions.length > 0 && (
            <div className="space-y-2">
              <span className="block text-sm text-ink">
                Garment <span className="text-muted">(optional)</span>
              </span>
              <FilterSelect
                name="General studio experience"
                value={productName}
                onChange={setProductName}
                options={productOptions}
                disablePortal
                bordered
              />
            </div>
          )}

          <label className="block text-sm text-ink">
            Your impression
            <textarea
              name="comment"
              required
              minLength={10}
              maxLength={600}
              rows={4}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Describe the drape, fit, material weight, or studio service…"
              className={`${UI_CLASSES.input} mt-2 py-2.5 leading-relaxed`}
            />
            <span className="mt-1.5 flex justify-between text-xs text-muted">
              <span>Minimum 10 characters</span>
              <span>{comment.trim().length} / 600</span>
            </span>
          </label>

          <button
            type="submit"
            disabled={submitting}
            className={`${UI_CLASSES.primary} w-full`}
          >
            {submitting ? 'Submitting review…' : 'Submit review'}
          </button>
        </form>
      )}
    </TramaDialog>
  )
}
