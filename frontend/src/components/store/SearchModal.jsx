import { useStore } from '../../context/StoreContext'
import { UI_CLASSES } from '../../data/catalog'
import AppIcon from '../common/AppIcon'
import TramaDialog from '../common/TramaDialog'

export default function SearchModal() {
  const {
    scene,
    closeScene,
    searchDraft,
    setSearchDraft,
    setQuery,
    setGroup,
    setCategory,
    setFilterColor,
    setFilterSize,
    setPrice,
    navigateTo,
  } = useStore()

  if (scene !== 'search') return null

  const handleSubmit = (e) => {
    e.preventDefault()
    setQuery(searchDraft.trim())
    setGroup('All pieces')
    setCategory('')
    setFilterColor('')
    setFilterSize('')
    setPrice('')
    closeScene()
    navigateTo('/products')
  }

  return (
    <TramaDialog title="Search TRAMA" close={closeScene}>
      <form className="flex gap-2 p-5" onSubmit={handleSubmit}>
        <input
          autoFocus
          className={UI_CLASSES.input}
          aria-label="Search pieces"
          placeholder="Try ‘blazer’ or ‘knitwear’"
          value={searchDraft}
          onChange={(e) => setSearchDraft(e.target.value)}
        />
        <button type="submit" className={UI_CLASSES.primary} aria-label="Search">
          <AppIcon name="search" />
        </button>
      </form>
    </TramaDialog>
  )
}
