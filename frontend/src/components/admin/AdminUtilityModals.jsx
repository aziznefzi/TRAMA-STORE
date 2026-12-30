import { useStore } from '../../context/StoreContext'
import { ADMIN_SECTIONS, UI_CLASSES } from '../../data/catalog'
import AppIcon from '../common/AppIcon'
import StatusBadge from '../common/StatusBadge'
import TramaDialog from '../common/TramaDialog'

export default function AdminUtilityModals() {
  const {
    scene,
    closeScene,
    selectSection,
    switchView,
    studioName,
    lowStockVariants,
  } = useStore()

  return (
    <>
      {scene === 'adminNav' && (
        <TramaDialog title="Studio navigation" close={closeScene}>
          <div className="grid gap-1 p-4">
            {ADMIN_SECTIONS.map(([name, icon]) => (
              <button
                type="button"
                key={name}
                className={`${UI_CLASSES.outline} justify-start`}
                onClick={() => {
                  selectSection(name)
                  closeScene()
                }}
              >
                <AppIcon name={icon} size={17} />
                {name}
              </button>
            ))}
            <button
              type="button"
              className={UI_CLASSES.outline}
              onClick={() => switchView(false)}
            >
              Back to storefront <AppIcon name="diagonal" size={16} />
            </button>
          </div>
        </TramaDialog>
      )}

      {scene === 'profile' && (
        <TramaDialog title="Studio profile" close={closeScene}>
          <div className="space-y-4 p-6">
            <p className="text-sm text-muted">{studioName} · Preview workspace</p>
            <button
              type="button"
              className={UI_CLASSES.outline}
              onClick={() => {
                selectSection('Settings')
                closeScene()
              }}
            >
              Open settings
            </button>
          </div>
        </TramaDialog>
      )}

      {scene === 'notifications' && (
        <TramaDialog title="Notifications" close={closeScene}>
          <div className="space-y-4 p-6">
            <p className="text-sm">
              <StatusBadge status="Low Stock" />{' '}
              <span className="ml-2">{lowStockVariants.length} variants are running low.</span>
            </p>
            <button
              type="button"
              className={UI_CLASSES.outline}
              onClick={() => {
                selectSection('Products & Variants')
                closeScene()
              }}
            >
              Review products <AppIcon name="arrow" size={16} />
            </button>
          </div>
        </TramaDialog>
      )}

      {scene === 'saved' && (
        <TramaDialog title="Preferences saved" close={closeScene}>
          <div className="p-6">
            <p className="text-sm text-muted">
              Your workspace preferences have been updated for this session.
            </p>
            <button
              type="button"
              className={`${UI_CLASSES.outline} mt-4`}
              onClick={closeScene}
            >
              Done
            </button>
          </div>
        </TramaDialog>
      )}
    </>
  )
}
