import readline from 'node:readline/promises'
import { stdin as input, stdout as output } from 'node:process'
import { hashPassword } from '../utils/crypto.util.js'

async function main() {
  const argPassword = process.argv[2]
  let password = argPassword

  if (!password) {
    const rl = readline.createInterface({ input, output })
    try {
      password = await rl.question('Enter strong TRAMA Admin password (min 12 chars): ')
    } finally {
      rl.close()
    }
  }

  const hash = await hashPassword(password)
  console.log('\nPaste this into backend/.env (NEVER store the plaintext password):')
  console.log(`ADMIN_PASSWORD_HASH=${hash}\n`)
}

main().catch((err) => {
  console.error(`Error: ${err.message}`)
  process.exit(1)
})
