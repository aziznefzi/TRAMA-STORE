import { useState } from 'react'
import { useThemeMode } from '../../context/ThemeContext'
import logoLight from '../../image/logo-light-trimmed.png'
import logoDark from '../../image/logo-dark-trimmed.png'

const SIZE_CLASSES = {
  header: 'h-[26px] sm:h-[30px] w-auto',
  sidebar: 'h-[21px] w-auto',
  footer: 'h-[25px] w-auto',
}

export default function BrandLogo({ variant = 'header', collapsed = false }) {
  const { dark } = useThemeMode()
  const [failed, setFailed] = useState(false)

  if (collapsed) {
    return (
      <span className="font-serif text-3xl leading-none font-bold tracking-[.12em]">
        T
      </span>
    )
  }

  if (failed) {
    return (
      <span className="font-serif text-[36px] leading-none font-bold tracking-[.15em]">
        TRAMA
      </span>
    )
  }

  return (
    <img
      src={dark ? logoDark : logoLight}
      alt="TRAMA"
      onError={() => setFailed(true)}
      className={`block select-none object-contain ${SIZE_CLASSES[variant] ?? SIZE_CLASSES.header}`}
    />
  )
}
