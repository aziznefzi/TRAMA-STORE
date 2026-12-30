import { useStore } from '../../context/StoreContext'
import AppIcon from '../common/AppIcon'

export default function AnnouncementBar() {
  const { switchView } = useStore()

  return (
    <div className="relative flex min-h-11 items-center justify-center bg-[#171512] px-4 text-[#f5f3ee] sm:px-10">
      <p className="flex items-center gap-2 py-2 text-center text-sm tracking-[.03em]">
        <span aria-hidden="true" className="text-sm">
          ✦
        </span>{' '}
        Complimentary shipping on orders $200 and up
      </p>
      <button
        type="button"
        onClick={() => switchView(true)}
        className="absolute top-0 right-9 hidden min-h-11 items-center gap-1 text-sm text-[#f5f3ee] hover:underline md:flex"
      >
        Studio admin <AppIcon name="diagonal" size={14} />
      </button>
    </div>
  )
}
