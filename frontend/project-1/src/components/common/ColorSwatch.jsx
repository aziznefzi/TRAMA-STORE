import { COLOR_HEX } from '../../data/catalog'

export default function ColorSwatch({ value, hex, selected, onClick }) {
  const fill = hex || COLOR_HEX[value] || '#171717'

  return (
    <button
      type="button"
      aria-label={value}
      title={value}
      aria-pressed={selected}
      onClick={onClick}
      className="grid size-11 shrink-0 place-items-center"
    >
      <span
        className={`size-[17px] rounded-full border border-[#8b8276] ${
          selected ? 'outline outline-1 outline-offset-[3px] outline-ink' : ''
        }`}
        style={{ background: fill }}
      />
    </button>
  )
}
