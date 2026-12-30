import { useState } from 'react'
import KeyboardArrowDownOutlinedIcon from '@mui/icons-material/KeyboardArrowDownOutlined'
import MenuItem from '@mui/material/MenuItem'
import Select from '@mui/material/Select'
import { useStore } from '../../context/StoreContext'
import { ORDER_STATUSES, UI_CLASSES, formatDate, formatMoney } from '../../data/catalog'
import AppIcon from '../common/AppIcon'
import ProductImage from '../common/ProductImage'
import StatusBadge from '../common/StatusBadge'
import TramaDialog from '../common/TramaDialog'

function ChevronIcon(props) {
  return <KeyboardArrowDownOutlinedIcon {...props} sx={{ fontSize: 18 }} />
}

export default function OrderDetailModal() {
  const { orderDetail, setOrderDetail, acceptOrder, updateOrderStatus, deleteOrder } = useStore()
  if (!orderDetail) return null

  return (
    <OrderDetailContent
      key={orderDetail.id}
      order={orderDetail}
      onClose={() => setOrderDetail(null)}
      onAccept={acceptOrder}
      onUpdate={updateOrderStatus}
      onDelete={deleteOrder}
    />
  )
}

function OrderDetailContent({ order, onClose, onAccept, onUpdate, onDelete }) {
  const [status, setStatus] = useState(order.status)
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const orderCode = order.orderNumber || order.id

  const handleSubmit = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      await onUpdate(order.id, status)
    } finally {
      setBusy(false)
    }
  }

  const handleAccept = async () => {
    setBusy(true)
    try {
      await onAccept(order.id)
      setStatus('Confirmed')
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true)
      return
    }
    setBusy(true)
    try {
      await onDelete(order)
    } finally {
      setBusy(false)
    }
  }

  return (
    <TramaDialog title={`Order #${orderCode}`} close={onClose} kind="wide">
      <form className="space-y-5 p-6" onSubmit={handleSubmit}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
          <div>
            <p className="text-base font-medium text-ink">{order.customer}</p>
            <p className="mt-0.5 text-sm text-muted">
              {order.email} · {order.phone || order.delivery?.phone}
            </p>
            <p className="mt-0.5 text-xs text-muted">Placed {formatDate(order.date)}</p>
          </div>
          <StatusBadge status={order.status} />
        </div>

        {order.delivery && (
          <div className="grid gap-3 border-b border-line pb-4 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold tracking-[.15em] text-muted uppercase">
                Delivery Address
              </p>
              <p className="mt-1 text-ink">
                {order.delivery.address}, {order.delivery.city}
              </p>
              <p className="mt-0.5 text-muted">Phone: {order.delivery.phone}</p>
            </div>
            <div>
              <p className="text-xs font-semibold tracking-[.15em] text-muted uppercase">
                Payment &amp; Notes
              </p>
              <p className="mt-1 text-ink">{order.delivery.payment}</p>
              {order.delivery.notes && (
                <p className="mt-0.5 text-muted">Notes: {order.delivery.notes}</p>
              )}
            </div>
          </div>
        )}

        <div>
          <p className="mb-3 text-xs font-semibold tracking-[.15em] text-muted uppercase">
            Ordered Pieces
          </p>
          <ul className="divide-y divide-line border border-line">
            {(order.items || []).map((item, idx) => (
              <li key={item.id || idx} className="flex items-center gap-3 p-3 text-sm">
                <ProductImage
                  src={item.productImageUrl}
                  alt={item.productName}
                  className="h-14 w-11 shrink-0 object-cover object-top"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-ink">{item.productName}</p>
                  <p className="mt-0.5 text-xs text-muted">
                    {item.color} / {item.size} · {formatMoney(item.unitPrice)} × {item.qty}
                  </p>
                </div>
                <span className="font-medium">{formatMoney(item.lineTotal)}</span>
              </li>
            ))}
          </ul>

          <div className="mt-3 space-y-1 text-sm">
            {order.discount > 0 && (
              <div className="flex justify-between text-earth">
                <span>Discount ({order.couponCode || 'Promo'})</span>
                <span>−{formatMoney(order.discount)}</span>
              </div>
            )}
            <div className="flex justify-between text-muted">
              <span>Shipping</span>
              <span>{order.shipping ? formatMoney(order.shipping) : 'Complimentary'}</span>
            </div>
            <div className="flex justify-between border-t border-line pt-2 text-base font-semibold">
              <span>Total</span>
              <span>{formatMoney(order.total)}</span>
            </div>
          </div>
        </div>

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

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <div className="flex flex-wrap gap-2">
            {order.status === 'Pending' && (
              <button
                type="button"
                disabled={busy}
                onClick={handleAccept}
                className="inline-flex min-h-11 items-center gap-2 border border-[#31513a]/40 bg-[#e1ece3] px-4 text-sm font-medium text-[#31513a] transition hover:opacity-90 disabled:opacity-40"
              >
                <AppIcon name="check" size={16} />
                Accept order
              </button>
            )}
            <button type="submit" disabled={busy} className={UI_CLASSES.primary}>
              Update status
            </button>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={handleDelete}
            className={`inline-flex min-h-11 items-center gap-2 border px-4 text-sm font-medium transition disabled:opacity-40 ${
              confirmDelete
                ? 'border-[#783d37] bg-[#783d37] text-white'
                : 'border-line bg-paper text-[#783d37] hover:border-[#783d37]'
            }`}
          >
            <AppIcon name="trash" size={16} />
            {confirmDelete ? 'Confirm delete' : 'Delete order'}
          </button>
        </div>
      </form>
    </TramaDialog>
  )
}
