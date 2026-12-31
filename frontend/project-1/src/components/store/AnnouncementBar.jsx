export default function AnnouncementBar() {
  return (
    <div className="relative flex min-h-11 items-center justify-center bg-[#171512] px-4 text-[#f5f3ee] sm:px-10">
      <p className="flex items-center gap-2 py-2 text-center text-sm tracking-[.03em]">
        <span aria-hidden="true" className="text-sm">
          ✦
        </span>{' '}
        Complimentary shipping on orders $200 and up
      </p>
    </div>
  )
}
