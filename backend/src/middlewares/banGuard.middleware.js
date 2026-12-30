/**
 * Owned by: trama-ban
 *
 * Fail-closed Ban Gate: executes BEFORE Anti-Spam / Captcha / Auth logic
 * so already-banned Devices, Networks, or Accounts are rejected immediately.
 */
export function createBanGuard({ banService }) {
  return function banGuard({ includeAccountScope = false } = {}) {
    return async function checkBanMiddleware(req, _res, next) {
      try {
        const ctx = req.deviceContext
        const activeBan = await banService.checkActiveBan({
          deviceHash: ctx?.deviceHash || null,
          networkHash: ctx?.networkHash || null,
          accountHash: includeAccountScope ? ctx?.adminAccountHash || null : null,
        })

        if (activeBan) {
          return next(banService.buildBanError(activeBan))
        }

        return next()
      } catch (err) {
        // Fail closed! (Security > Performance)
        return next(err)
      }
    }
  }
}
