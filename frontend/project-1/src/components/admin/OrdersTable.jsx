import { useState } from 'react'
import { useStore } from '../../context/StoreContext'
import { UI_CLASSES, formatDate, formatMoney } from '../../data/catalog'
import AppIcon from '../common/AppIcon'
import EmptyState from '../common/EmptyState'
import StatusBadge from '../common/StatusBadge'
import TableHead from '../common/TableHead'

export default function OrdersTable() {
  const {
    section,
    selectSection,
    tableOrders,
    setOrderDetail,
    acceptOrder,
    deleteOrder,
    refreshAdminWorkspace,
    adminLoading,
  } = useStore()
  const [busyId, setBusyId] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState('')

  const handleAccept = async (order) => {
    setBusyId(order.id)
    try {
      await acceptOrder(order.id)
    } finally {
      setBusyId('')
    }
  }

  const handleDelete = async (order) => {
    if (confirmDeleteId !== order.id) {
      setConfirmDeleteId(order.id)
      return
    }
    setBusyId(order.id)
    try {
      await deleteOrder(order)
      setConfirmDeleteId('')
    } finally {
      setBusyId('')
    }
  }

  return (
    <section className="mt-5 border border-line bg-paper">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <h2 className="font-serif text-3xl">
          {section === 'Overview' ? 'Recent Orders' : 'All Orders'}
        </h2>
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={adminLoading}
            className={UI_CLASSES.outline}
            onClick={() => refreshAdminWorkspace()}
          >
            <AppIcon name="refresh" size={16} />
            Refresh
          </button>
          {section === 'Overview' && (
            <button
              type="button"
              className="inline-flex min-h-11 items-center gap-2 text-sm text-earth hover:underline"
              onClick={() => selectSection('Orders')}
            >
              View all <AppIcon name="arrow" size={16} />
            </button>
          )}
        </div>
      </div>

      {tableOrders.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
          <TableHead
            cols={[
              'Order',
              'Products & Price',
              'Customer & Phone',
              'Date',
              'Total',
              'Status',
              'Actions',
            ]}
          />
          <tbody>
            {tableOrders.map((order) => {
              const isBusy = busyId === order.id
              const isPending = order.status === 'Pending'
              const isConfirmingDelete = confirmDeleteId === order.id
              const orderCode = order.orderNumber || order.id
              const phone = order.phone || order.delivery?.phone || '—'

              return (
                <tr key={order.id} className="border-t border-line align-top">
                  <td className="px-5 py-3.5 font-medium whitespace-nowrap">#{orderCode}</td>
                  <td className="px-5 py-3.5">
                    {order.items?.length ? (
                      <ul className="space-y-1">
                        {order.items.map((item, idx) => (
                          <li key={item.id || idx} className="leading-5">
                            <span className="font-medium text-ink">{item.productName}</span>{' '}
                            <span className="text-muted">
                              ({formatMoney(item.unitPrice)} · {item.color}/{item.size} × {item.qty})
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </td>
                  <td className="px-5 py-3.5">
                    <p className="font-medium text-ink">{order.customer}</p>
                    <p className="mt-0.5 text-xs text-muted">{phone}</p>
                  </td>
                  <td className="px-5 py-3.5 whitespace-nowrap text-muted">
                    {formatDate(order.date)}
                  </td>
                  <td className="px-5 py-3.5 font-medium whitespace-nowrap">
                    {formatMoney(order.total)}
                  </td>
                  <td className="px-5 py-3.5 whitespace-nowrap">
                    <StatusBadge status={order.status} />
                  </td>
                  <td className="px-5 py-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {isPending && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleAccept(order)}
                          className="inline-flex min-h-11 items-center gap-1.5 border border-[#31513a]/40 bg-[#e1ece3]/60 px-3 text-xs font-medium text-[#31513a] transition hover:bg-[#e1ece3] disabled:opacity-40"
                        >
                          <AppIcon name="check" size={15} />
                          Accept
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDelete(order)}
                        onBlur={() => {
                          if (isConfirmingDelete) setConfirmDeleteId('')
                        }}
                        className={`inline-flex min-h-11 items-center gap-1.5 border px-3 text-xs font-medium transition disabled:opacity-40 ${
                          isConfirmingDelete
                            ? 'border-[#783d37] bg-[#783d37] text-white'
                            : 'border-line bg-paper text-[#783d37] hover:border-[#783d37]'
                        }`}
                      >
                        <AppIcon name="trash" size={15} />
                        {isConfirmingDelete ? 'Confirm' : 'Delete'}
                      </button>

                      <button
                        type="button"
                        className={UI_CLASSES.iconButton}
                        aria-label={`Details for ${orderCode}`}
                        onClick={() => setOrderDetail(order)}
                      >
                        <AppIcon name="more" />
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      ) : (
        <div className="border-t border-line">
          <EmptyState
            bordered={false}
            message="No orders right now."
            detail="Incoming customer orders will appear here once placed."
            onRefresh={() => refreshAdminWorkspace()}
            refreshing={adminLoading}
          />
        </div>
      )}
    </section>
  )
}
