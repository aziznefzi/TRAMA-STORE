import readline from 'node:readline/promises'
import { stdin as input, stdout as output } from 'node:process'
import { hashPassword } from '../utils/crypto.util.js'

async function main() {
  if (process.argv[2]) {
    console.error(
      'Security policy: do NOT pass passwords as CLI arguments (they leak into shell history). Run `npm run hash-password` with no arguments instead.',
    )
    process.exit(1)
  }

  let password = ''
  const rl = readline.createInterface({ input, output })
  try {
    password = await rl.question('Enter strong TRAMA Admin password (min 12 chars): ')
  } finally {
    rl.close()
  }

  const hash = await hashPassword(password)
  console.log('\nPaste this into backend/.env (NEVER store the plaintext password):')
  console.log(`ADMIN_PASSWORD_HASH=${hash}\n`)
}

main().catch((err) => {
  console.error(`Error: ${err.message}`)
  process.exit(1)
})
