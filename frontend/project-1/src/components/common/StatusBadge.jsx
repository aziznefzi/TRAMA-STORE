export default function StatusBadge({ status }) {
  const tone =
    status === 'Delivered' || status === 'Confirmed'
      ? 'bg-[#e1ece3] text-[#31513a]'
      : status === 'Shipped'
        ? 'bg-[#e1e8ef] text-[#314a62]'
        : ['Cancelled', 'Out of Stock'].includes(status)
          ? 'bg-[#f2e0de] text-[#783d37]'
          : 'bg-[#f2e8d5] text-[#694718]'

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap ${tone}`}
    >
      <span className="size-1.5 rounded-full bg-current" />
      {status}
    </span>
  )
}
