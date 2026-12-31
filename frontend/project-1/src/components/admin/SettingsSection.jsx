import { useStore } from '../../context/StoreContext'
import { UI_CLASSES } from '../../data/catalog'
import FormField from '../common/FormField'
import ThemeToggle from '../common/ThemeToggle'

export default function SettingsSection() {
  const { studioName, updateStudioName } = useStore()

  return (
    <section className="max-w-xl border border-line bg-paper p-5">
      <h2 className="font-serif text-3xl">Workspace preferences</h2>

      <div className="my-3 flex items-center justify-between border-b border-line pb-3 text-sm">
        Dark mode
        <ThemeToggle />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          const nextName = String(new FormData(e.currentTarget).get('studioName') ?? '')
          updateStudioName(nextName)
        }}
      >
        <FormField name="studioName" label="Display name" defaultValue={studioName} />
        <button type="submit" className={`${UI_CLASSES.primary} mt-4`}>
          Save preferences
        </button>
      </form>

      <p className="mt-4 text-sm text-muted">Changes are kept for this preview session only.</p>
    </section>
  )
}
