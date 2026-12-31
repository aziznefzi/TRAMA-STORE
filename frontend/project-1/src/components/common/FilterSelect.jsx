import KeyboardArrowDownOutlinedIcon from '@mui/icons-material/KeyboardArrowDownOutlined'
import MenuItem from '@mui/material/MenuItem'
import Select from '@mui/material/Select'

function ChevronIcon(props) {
  return <KeyboardArrowDownOutlinedIcon {...props} sx={{ fontSize: 16 }} />
}

export default function FilterSelect({
  name,
  value,
  onChange,
  options,
  disablePortal = false,
  bordered = false,
}) {
  return (
    <Select
      variant="standard"
      disableUnderline
      displayEmpty
      value={value}
      onChange={(e) => onChange(e.target.value)}
      IconComponent={ChevronIcon}
      inputProps={{ 'aria-label': name }}
      renderValue={(selected) => {
        if (!selected) return name
        const match = options.find(([optValue]) => optValue === selected)
        return match ? match[1] : selected
      }}
      MenuProps={{
        disablePortal,
        PaperProps: {
          elevation: 0,
          sx: (theme) => ({
            mt: 0.5,
            borderRadius: 0,
            border: `1px solid ${theme.palette.divider}`,
            backgroundColor: theme.palette.background.paper,
            color: theme.palette.text.primary,
            minWidth: 168,
            boxShadow:
              theme.palette.mode === 'dark'
                ? '0 12px 28px rgba(0, 0, 0, 0.55)'
                : '0 10px 24px rgba(20, 20, 20, 0.08)',
          }),
        },
        MenuListProps: {
          sx: { py: 0.5 },
        },
      }}
      sx={(theme) => ({
        minHeight: 44,
        width: bordered ? '100%' : 'auto',
        border: bordered ? `1px solid ${theme.palette.divider}` : 'none',
        backgroundColor: bordered ? theme.palette.background.paper : 'transparent',
        fontSize: '0.875rem',
        color: theme.palette.text.primary,
        '&:hover': {
          color: theme.palette.secondary.main,
          '& .MuiSelect-icon': {
            color: theme.palette.secondary.main,
          },
        },
        '& .MuiSelect-select': {
          py: '10px',
          pl: bordered ? '12px' : '8px',
          pr: '28px !important',
          minHeight: 'auto',
          display: 'flex',
          alignItems: 'center',
          backgroundColor: 'transparent !important',
        },
        '& .MuiSelect-icon': {
          right: bordered ? 8 : 4,
          color: 'inherit',
          transition: 'transform 150ms ease, color 150ms ease',
        },
      })}
    >
      <MenuItem value="" sx={{ fontSize: '0.875rem', py: 1 }}>
        {name}
      </MenuItem>
      {options.map(([optValue, label]) => (
        <MenuItem key={optValue} value={optValue} sx={{ fontSize: '0.875rem', py: 1 }}>
          {label}
        </MenuItem>
      ))}
    </Select>
  )
}
