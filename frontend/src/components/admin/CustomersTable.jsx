import { useStore } from '../../context/StoreContext'
import EmptyState from '../common/EmptyState'
import TableHead from '../common/TableHead'

export default function CustomersTable() {
  const { orders, adminMatch, refreshAdminWorkspace, adminLoading } = useStore()

  const customers = Array.from(new Map(orders.map((o) => [o.email, o])).values()).filter((o) =>
    adminMatch(`${o.customer} ${o.email} ${o.phone || ''}`),
  )

  if (!customers.length) {
    return (
      <EmptyState
        message="No customers right now."
        detail="Customer profiles appear automatically as orders are placed."
        onRefresh={() => refreshAdminWorkspace()}
        refreshing={adminLoading}
      />
    )
  }

  return (
    <section className="overflow-x-auto border border-line bg-paper">
      <table className="w-full min-w-[560px] text-left text-sm">
        <TableHead cols={['Customer', 'Phone', 'Email', 'Orders']} />
        <tbody>
          {customers.map((customer) => (
            <tr key={customer.email} className="border-t border-line">
              <td className="p-5 font-medium">{customer.customer}</td>
              <td className="p-5 text-muted">{customer.phone || customer.delivery?.phone || '—'}</td>
              <td className="p-5 text-muted">{customer.email}</td>
              <td className="p-5">
                {orders.filter((order) => order.email === customer.email).length}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
