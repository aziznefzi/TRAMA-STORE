import { UI_CLASSES } from '../../data/catalog'

export default function FormField({
  name,
  label,
  type = 'text',
  autoComplete,
  defaultValue,
  value,
  onChange,
  placeholder,
  required = true,
  ...rest
}) {
  return (
    <label className="block min-w-0 text-sm text-ink">
      {label}
      <input
        name={name}
        type={type}
        autoComplete={autoComplete}
        defaultValue={value === undefined ? defaultValue : undefined}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        required={required}
        className={`${UI_CLASSES.input} mt-2`}
        {...rest}
      />
    </label>
  )
}
