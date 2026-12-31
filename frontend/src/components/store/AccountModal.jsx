import { useStore } from '../../context/StoreContext'
import { UI_CLASSES } from '../../data/catalog'
import AppIcon from '../common/AppIcon'
import TramaDialog from '../common/TramaDialog'

export default function AccountModal() {
  const { scene, closeScene, openSupport } = useStore()

  if (scene !== 'account') return null

  return (
    <TramaDialog title="Your account" close={closeScene}>
      <div className="space-y-4 p-6">
        <p className="text-sm leading-6 text-muted">
          You’re shopping as a guest — no account is required to browse or place an order at TRAMA.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={UI_CLASSES.primary} onClick={closeScene}>
            Continue shopping
          </button>
          <a
            href="/support"
            onClick={(event) => {
              event.preventDefault()
              openSupport()
            }}
            className={UI_CLASSES.outline}
          >
            <AppIcon name="support" size={16} />
            Client support
          </a>
        </div>
      </div>
    </TramaDialog>
  )
}
