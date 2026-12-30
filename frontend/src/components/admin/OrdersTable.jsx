import { useStore } from '../../context/StoreContext'
import { UI_CLASSES, formatDate, formatMoney } from '../../data/catalog'
import AppIcon from '../common/AppIcon'
import StatusBadge from '../common/StatusBadge'
import TableHead from '../common/TableHead'

export default function OrdersTable() {
  const { section, selectSection, tableOrders, setOrderDetail } = useStore()

  return (
    <section className="mt-5 border border-line bg-paper">
      <div className="flex items-center justify-between gap-3 px-5 py-4">
        <h2 className="font-serif text-3xl">
          {section === 'Overview' ? 'Recent Orders' : 'All Orders'}
        </h2>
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

      <div className="overflow-x-auto">
        <table className="w-full min-w-[620px] text-left text-sm">
          <TableHead cols={['Order', 'Customer', 'Date', 'Total', 'Status', 'Actions']} />
          <tbody>
            {tableOrders.map((order) => (
              <tr key={order.id} className="border-t border-line">
                <td className="px-5 py-3 font-medium">#{order.id}</td>
                <td className="px-5 py-3">{order.customer}</td>
                <td className="px-5 py-3 text-muted">{formatDate(order.date)}</td>
                <td className="px-5 py-3">{formatMoney(order.total)}</td>
                <td className="px-5 py-3">
                  <StatusBadge status={order.status} />
                </td>
                <td className="px-5 py-1">
                  <button
                    type="button"
                    className={UI_CLASSES.iconButton}
                    aria-label={`Actions for ${order.id}`}
                    onClick={() => setOrderDetail(order)}
                  >
                    <AppIcon name="more" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!tableOrders.length && <p className="p-5 text-sm text-muted">No matching orders.</p>}
      </div>
    </section>
  )
}
