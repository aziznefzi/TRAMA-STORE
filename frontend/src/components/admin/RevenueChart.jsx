import { useStore } from '../../context/StoreContext'
import { formatMoney } from '../../data/catalog'

export default function RevenueChart() {
  const { periodOrders, period, metric, setMetric, analytics } = useStore()

  const buckets = analytics?.timeline?.length
    ? analytics.timeline.map((b) => ({
        date: b.date,
        value: metric === 'Revenue' ? b.revenue : b.orders,
      }))
    : Array.from({ length: 7 }, (_, i) => {
        const since = ((period - 1) * (6 - i)) / 6
        const from = new Date()
        from.setHours(0, 0, 0, 0)
        from.setDate(from.getDate() - Math.round(since))

        const to = new Date(from)
        to.setDate(
          to.getDate() +
            (i === 6 ? 1 : Math.round(since) - Math.round(((period - 1) * (5 - i)) / 6)),
        )

        const bucketOrders = periodOrders.filter((order) => {
          const time = new Date(order.date)
          return time >= from && time < to
        })

        const value =
          metric === 'Revenue'
            ? bucketOrders.reduce((sum, o) => sum + (o.status === 'Cancelled' ? 0 : o.total), 0)
            : bucketOrders.length

        return {
          date: new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(from),
          value,
        }
      })

  const maxValue = Math.max(...buckets.map((b) => b.value))
  const step =
    metric === 'Revenue'
      ? Math.max(100, Math.ceil(maxValue / 400) * 100)
      : Math.max(1, Math.ceil(maxValue / 4))

  const points = buckets.map((bucket, idx) => [
    idx * 100,
    148 - (bucket.value / (4 * step)) * 144,
  ])

  const linePath = points
    .map(([x, y], idx) =>
      idx === 0 ? `M ${x} ${y}` : `C ${x - 52} ${points[idx - 1][1]}, ${x - 48} ${y}, ${x} ${y}`,
    )
    .join(' ')

  return (
    <section className="mt-5 border border-line bg-paper p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-serif text-3xl">Revenue &amp; Orders</h2>
          <p className="mt-1 text-sm text-muted">Store activity over the last {period} days</p>
        </div>
        <div className="flex border border-line p-0.5" aria-label="Chart metric">
          {['Revenue', 'Orders'].map((m) => (
            <button
              type="button"
              key={m}
              onClick={() => setMetric(m)}
              aria-pressed={m === metric}
              className={`min-h-11 px-3 text-sm transition ${
                m === metric ? 'bg-panel font-medium text-earth' : 'text-muted hover:text-ink'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <div
        role="img"
        aria-label={`${metric}: ${buckets
          .map((b) => `${b.date}, ${metric === 'Revenue' ? formatMoney(b.value) : b.value}`)
          .join('; ')}`}
        className="mt-6 grid grid-cols-[auto_1fr] gap-x-3"
      >
        <div
          aria-hidden="true"
          className="flex h-[152px] flex-col justify-between text-right text-xs text-muted"
        >
          {[4, 3, 2, 1, 0].map((i) => (
            <span key={i}>{metric === 'Revenue' ? formatMoney(i * step) : i * step}</span>
          ))}
        </div>

        <svg
          aria-hidden="true"
          viewBox="0 0 600 152"
          preserveAspectRatio="none"
          className="h-[152px] w-full overflow-visible text-earth"
        >
          <defs>
            <linearGradient id="trama-area" x1="0" x2="0" y1="0" y2="1">
              <stop stopColor="currentColor" stopOpacity=".23" />
              <stop offset="100%" stopColor="currentColor" stopOpacity=".02" />
            </linearGradient>
          </defs>
          {[4, 40, 76, 112, 148].map((y) => (
            <path
              key={y}
              d={`M 0 ${y} H 600`}
              className="stroke-line"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <path d={`${linePath} L 600 148 H 0 Z`} fill="url(#trama-area)" />
          <path
            d={linePath}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />
        </svg>

        <div
          aria-hidden="true"
          className="col-start-2 mt-2 flex justify-between gap-1 text-xs text-muted"
        >
          {buckets.map((bucket, idx) => (
            <span key={bucket.date} className={idx % 2 ? 'hidden sm:inline' : ''}>
              {bucket.date}
            </span>
          ))}
        </div>
      </div>
    </section>
  )
}
