import { UI_CLASSES } from '../../data/catalog'

export default function FormField({
  name,
  label,
  type = 'text',
  autoComplete,
  defaultValue,
  required = true,
}) {
  return (
    <label className="block min-w-0 text-sm text-ink">
      {label}
      <input
        name={name}
        type={type}
        autoComplete={autoComplete}
        defaultValue={defaultValue}
        required={required}
        className={`${UI_CLASSES.input} mt-2`}
      />
    </label>
  )
}
