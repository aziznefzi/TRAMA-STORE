import { useEffect, useRef } from 'react'
import { UI_CLASSES } from '../../data/catalog'
import AppIcon from './AppIcon'

export default function TramaDialog({ title, close, children, kind = 'center' }) {
  const dialogRef = useRef(null)

  useEffect(() => {
    const element = dialogRef.current
    if (!element) return undefined

    const previous = document.activeElement
    if (!element.open) {
      element.showModal()
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      if (element.open) {
        element.close()
      }
      document.body.style.overflow = previousOverflow
      if (previous instanceof HTMLElement && previous.isConnected) {
        previous.focus()
      }
    }
  }, [])

  const handleBackdropClick = (e) => {
    if (e.target === e.currentTarget) {
      const rect = e.currentTarget.getBoundingClientRect()
      const clickedOutside =
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      if (clickedOutside) close()
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={handleBackdropClick}
      className={`fixed max-w-none overflow-y-auto border border-line bg-paper text-ink ${
        kind === 'drawer'
          ? 'inset-y-0 right-0 left-auto m-0 h-dvh max-h-dvh w-full sm:w-[470px]'
          : `inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] ${
              kind === 'wide' ? 'max-w-[1060px]' : 'max-w-[510px]'
            }`
      }`}
    >
      <header className="flex items-center justify-between gap-4 border-b border-line py-2 pr-3 pl-6">
        <h2 className="font-serif text-3xl font-medium">{title}</h2>
        <button
          type="button"
          className={UI_CLASSES.iconButton}
          onClick={close}
          aria-label="Close dialog"
        >
          <AppIcon name="close" />
        </button>
      </header>
      {children}
    </dialog>
  )
}
