import { useStore } from '../../context/StoreContext'
import { formatDate } from '../../data/catalog'
import EmptyState from '../common/EmptyState'

export default function AuditLogSection() {
  const { audit, adminMatch, refreshAdminWorkspace, adminLoading } = useStore()
  const filtered = audit.filter((entry) => adminMatch(entry.text))

  if (!filtered.length) {
    return (
      <EmptyState
        message="No audit activity right now."
        detail="Security and studio actions are logged here in real time."
        onRefresh={() => refreshAdminWorkspace()}
        refreshing={adminLoading}
      />
    )
  }

  return (
    <section className="divide-y divide-line border border-line bg-paper">
      {filtered.map((entry, idx) => (
        <div
          key={entry.id || `${entry.date}-${idx}`}
          className="flex flex-wrap justify-between gap-2 p-5 text-sm"
        >
          <span>{entry.text}</span>
          <span className="text-muted">{formatDate(entry.date)}</span>
        </div>
      ))}
    </section>
  )
}
