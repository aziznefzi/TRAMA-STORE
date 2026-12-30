import { useStore } from '../../context/StoreContext'
import { UI_CLASSES } from '../../data/catalog'
import AppIcon from '../common/AppIcon'
import TramaDialog from '../common/TramaDialog'

export default function AccountModal() {
  const { scene, closeScene, switchView } = useStore()

  if (scene !== 'account') return null

  return (
    <TramaDialog title="Your account" close={closeScene}>
      <div className="space-y-4 p-6">
        <p className="text-sm leading-6 text-muted">
          You’re shopping as a guest. You can place a demo order without an account.
        </p>
        <button
          type="button"
          className={UI_CLASSES.outline}
          onClick={() => switchView(true)}
        >
          Open studio admin <AppIcon name="diagonal" size={16} />
        </button>
      </div>
    </TramaDialog>
  )
}
