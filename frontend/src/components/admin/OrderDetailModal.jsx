import { useState } from 'react'
import KeyboardArrowDownOutlinedIcon from '@mui/icons-material/KeyboardArrowDownOutlined'
import MenuItem from '@mui/material/MenuItem'
import Select from '@mui/material/Select'
import { useStore } from '../../context/StoreContext'
import { ORDER_STATUSES, UI_CLASSES, findProduct, formatMoney, variantKey } from '../../data/catalog'
import TramaDialog from '../common/TramaDialog'

function ChevronIcon(props) {
  return <KeyboardArrowDownOutlinedIcon {...props} sx={{ fontSize: 18 }} />
}

export default function OrderDetailModal() {
  const { orderDetail, setOrderDetail, updateOrderStatus } = useStore()
  if (!orderDetail) return null

  return (
    <OrderDetailContent
      key={orderDetail.id}
      order={orderDetail}
      onClose={() => setOrderDetail(null)}
      onUpdate={updateOrderStatus}
    />
  )
}

function OrderDetailContent({ order, onClose, onUpdate }) {
  const [status, setStatus] = useState(order.status)

  return (
    <TramaDialog title={`Order #${order.id}`} close={onClose}>
      <form
        className="space-y-4 p-6"
        onSubmit={(e) => {
          e.preventDefault()
          onUpdate(order.id, status)
        }}
      >
        <p className="text-sm">
          {order.customer} · {formatMoney(order.total)}
        </p>
        <p className="text-sm text-muted">{order.email}</p>

        {order.delivery && (
          <div className="space-y-1 border-y border-line py-3 text-sm text-muted">
            <p>{order.delivery.phone}</p>
            <p>
              {order.delivery.address}, {order.delivery.city}
            </p>
            <p>Payment: {order.delivery.payment} (demo)</p>
            {order.delivery.notes && <p>Delivery notes: {order.delivery.notes}</p>}
          </div>
        )}

        {order.items && (
          <ul className="space-y-2 text-sm">
            {order.items.map((item) => {
              const product = findProduct(item.id)
              return (
                <li key={variantKey(product, item.color, item.size)}>
                  {product.name} · {item.color} / {item.size} × {item.qty}
                </li>
              )
            })}
          </ul>
        )}

        <div className="block text-sm text-ink">
          <span className="block">Order status</span>
          <Select
            fullWidth
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            IconComponent={ChevronIcon}
            inputProps={{ 'aria-label': 'Order status' }}
            MenuProps={{
              disablePortal: true,
              PaperProps: {
                elevation: 0,
                sx: (theme) => ({
                  mt: 0.5,
                  borderRadius: 0,
                  border: `1px solid ${theme.palette.divider}`,
                  backgroundColor: theme.palette.background.paper,
                  color: theme.palette.text.primary,
                  boxShadow:
                    theme.palette.mode === 'dark'
                      ? '0 12px 28px rgba(0, 0, 0, 0.6)'
                      : '0 10px 24px rgba(20, 20, 20, 0.12)',
                }),
              },
            }}
            sx={(theme) => ({
              mt: 1,
              minHeight: 44,
              borderRadius: 0,
              fontSize: '0.875rem',
              backgroundColor: theme.palette.background.paper,
              color: theme.palette.text.primary,
              '& .MuiOutlinedInput-notchedOutline': {
                borderColor: theme.palette.divider,
              },
              '&:hover .MuiOutlinedInput-notchedOutline': {
                borderColor: theme.palette.text.secondary,
              },
              '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
                borderColor: theme.palette.text.primary,
                borderWidth: '1px',
              },
              '& .MuiSelect-select': {
                py: '10px',
                px: '12px',
              },
            })}
          >
            {ORDER_STATUSES.map((opt) => (
              <MenuItem key={opt} value={opt} sx={{ fontSize: '0.875rem', py: 1 }}>
                {opt}
              </MenuItem>
            ))}
          </Select>
        </div>

        <button type="submit" className={UI_CLASSES.primary}>
          Update order
        </button>
      </form>
    </TramaDialog>
  )
}
