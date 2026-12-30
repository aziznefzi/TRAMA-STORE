import { useStore } from '../../context/StoreContext'
import TableHead from '../common/TableHead'

export default function CustomersTable() {
  const { orders, adminMatch } = useStore()

  const customers = Array.from(new Map(orders.map((o) => [o.email, o])).values()).filter((o) =>
    adminMatch(`${o.customer} ${o.email}`),
  )

  return (
    <section className="overflow-x-auto border border-line bg-paper">
      <table className="w-full min-w-[510px] text-left text-sm">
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
      {!customers.length && <p className="p-5 text-sm text-muted">No matching customers.</p>}
    </section>
  )
}
