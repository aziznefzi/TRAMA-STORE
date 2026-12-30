import { useThemeMode } from '../../context/ThemeContext'
import AppIcon from './AppIcon'

export default function ThemeToggle() {
  const { dark, toggleTheme } = useThemeMode()

  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label="Dark mode"
      onClick={toggleTheme}
      className="inline-flex min-h-11 shrink-0 items-center justify-center px-1.5"
    >
      <span className="relative flex h-6 w-11 items-center rounded-full border border-line bg-panel">
        <span
          className={`grid size-[19px] place-items-center rounded-full bg-paper text-ink ring-1 ring-line transition-transform ${
            dark ? 'translate-x-[21px]' : 'translate-x-[2px]'
          }`}
        >
          <AppIcon name={dark ? 'moon' : 'sun'} size={13} />
        </span>
      </span>
    </button>
  )
}
