import { useStore } from '../../context/StoreContext'
import { formatDate } from '../../data/catalog'

export default function AuditLogSection() {
  const { audit, adminMatch } = useStore()
  const filtered = audit.filter((entry) => adminMatch(entry.text))

  return (
    <section className="divide-y divide-line border border-line bg-paper">
      {filtered.map((entry, idx) => (
        <div key={`${entry.date}-${idx}`} className="flex flex-wrap justify-between gap-2 p-5 text-sm">
          <span>{entry.text}</span>
          <span className="text-muted">{formatDate(entry.date)}</span>
        </div>
      ))}
      {!filtered.length && <p className="p-5 text-sm text-muted">No matching activity.</p>}
    </section>
  )
}
