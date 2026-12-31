import { UI_CLASSES } from '../../data/catalog'
import AppIcon from './AppIcon'

export default function EmptyState({
  message,
  detail = '',
  onRefresh,
  refreshing = false,
  actionLabel = '',
  onAction,
  bordered = true,
}) {
  return (
    <div
      role="status"
      className={`flex flex-col items-center justify-center px-6 py-16 text-center ${
        bordered ? 'border border-line bg-paper' : ''
      }`}
    >
      <p className="font-serif text-3xl font-medium text-ink">{message}</p>
      {detail && <p className="mt-2 max-w-md text-sm text-muted">{detail}</p>}

      {(onRefresh || (actionLabel && onAction)) && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {onRefresh && (
            <button
              type="button"
              disabled={refreshing}
              onClick={onRefresh}
              className={UI_CLASSES.outline}
            >
              <AppIcon name="refresh" size={16} />
              {refreshing ? 'Refreshing…' : 'Refresh'}
            </button>
          )}
          {actionLabel && onAction && (
            <button type="button" onClick={onAction} className={UI_CLASSES.primary}>
              {actionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
