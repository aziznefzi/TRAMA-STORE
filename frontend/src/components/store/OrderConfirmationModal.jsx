import { useStore } from '../../context/StoreContext'
import { UI_CLASSES } from '../../data/catalog'
import AppIcon from '../common/AppIcon'
import TramaDialog from '../common/TramaDialog'

export default function OrderConfirmationModal() {
  const { scene, closeScene, confirmedOrderId } = useStore()

  if (scene !== 'confirmation') return null

  return (
    <TramaDialog title="Order confirmed" close={closeScene}>
      <div className="grid justify-items-center gap-4 p-8 text-center">
        <span className="grid size-12 place-items-center rounded-full bg-panel text-earth">
          <AppIcon name="check" />
        </span>
        <p className="font-serif text-4xl">Thank you for your order.</p>
        <p className="text-sm text-muted">
          Order #{confirmedOrderId} has been received and is now being prepared by our atelier.
        </p>
        <button type="button" className={UI_CLASSES.primary} onClick={closeScene}>
          Continue shopping
        </button>
      </div>
    </TramaDialog>
  )
}
