import { createTheme } from '@mui/material/styles'

export const TRAMA_TOKENS = {
  light: {
    canvas: '#f8f7f4',
    paper: '#ffffff',
    panel: '#f0ede7',
    ink: '#141414',
    muted: '#6b6863',
    line: '#e6e4df',
    earth: '#8c5a3c',
  },
  dark: {
    canvas: '#090909',
    paper: '#121212',
    panel: '#181818',
    ink: '#f5f3ee',
    muted: '#9b9790',
    line: '#242321',
    earth: '#b07a56',
  },
}

export function createTramaTheme(mode = 'light') {
  const isDark = mode === 'dark'
  const tokens = isDark ? TRAMA_TOKENS.dark : TRAMA_TOKENS.light

  return createTheme({
    palette: {
      mode,
      primary: {
        main: tokens.ink,
        contrastText: tokens.canvas,
      },
      secondary: {
        main: tokens.earth,
        contrastText: '#ffffff',
      },
      background: {
        default: tokens.canvas,
        paper: tokens.paper,
      },
      text: {
        primary: tokens.ink,
        secondary: tokens.muted,
      },
      divider: tokens.line,
      trama: tokens,
    },
    typography: {
      fontFamily: "'Inter', sans-serif",
      h1: {
        fontFamily: "'Cormorant Garamond', Georgia, serif",
        fontWeight: 500,
      },
      h2: {
        fontFamily: "'Cormorant Garamond', Georgia, serif",
        fontWeight: 500,
      },
      h3: {
        fontFamily: "'Cormorant Garamond', Georgia, serif",
        fontWeight: 500,
      },
      h4: {
        fontFamily: "'Cormorant Garamond', Georgia, serif",
        fontWeight: 500,
      },
      button: {
        textTransform: 'none',
        fontWeight: 500,
      },
    },
    shape: {
      borderRadius: 0,
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: {
            backgroundColor: tokens.canvas,
            color: tokens.ink,
            transition: 'background-color 180ms ease, color 180ms ease',
          },
        },
      },
      MuiSvgIcon: {
        styleOverrides: {
          root: {
            flexShrink: 0,
          },
        },
      },
    },
  })
}
