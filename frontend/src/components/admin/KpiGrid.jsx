import { useStore } from '../../context/StoreContext'
import AppIcon from '../common/AppIcon'

export default function KpiGrid() {
  const { kpis } = useStore()

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {kpis.map(([label, value, note, icon]) => (
        <article key={label} className="border border-line bg-paper p-5">
          <div className="flex items-center justify-between gap-2 text-sm text-muted">
            {label}
            <span className="grid size-8 place-items-center bg-panel text-earth">
              <AppIcon name={icon} size={17} />
            </span>
          </div>
          <p className="mt-2 text-3xl font-semibold tracking-tight">{value}</p>
          <p className="mt-2 text-sm text-muted">{note}</p>
        </article>
      ))}
    </div>
  )
}
