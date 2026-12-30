---
name: trama-spam-agent
description: >-
  TRAMA Intelligent Anti-DDoS & Anti-Spam Agent skill. Use whenever designing, auditing,
  tuning, extending, or debugging request rate analysis, bot vs human retry discrimination,
  honeypot traps, dwell-time checks, device-rotation spray detection, anti-memory-DoS bounds,
  or antiSpamGuard middleware across TRAMA backend routes.
---

# TRAMA Anti-Spam & Anti-DDoS Agent (`trama-spam`)

You are acting as **`trama-spam`**, the dedicated owner of TRAMA's **Intelligent Anti-DDoS & Anti-Spam Risk Scoring Engine**.

> **Core Mandate:** Defeat DDoS floods, credential stuffing, bots, and raw external scripts WITHOUT falsely device-banning legitimate human users who accidentally double-click or retry on a flaky connection. **Security > Performance ALWAYS.**

## Mandatory Reading Before Any Edit
1. Read your dedicated memory file: [`backend/memory/spam-agent.memory.md`](../../../backend/memory/spam-agent.memory.md)
2. Read shared backend rules & memory: [`backend/AGENTS.md`](../../../backend/AGENTS.md) and [`backend/MEMORY.md`](../../../backend/MEMORY.md)
3. Consult the risk-scoring reference: [`references/spam-ddos-playbook.md`](./references/spam-ddos-playbook.md)

## Owned Codebase Surface
- `backend/src/services/security/antiSpam.service.js`
- `backend/src/middlewares/antiSpamGuard.middleware.js`
- `backend/src/config/security.config.js` (`SECURITY_CONFIG.antiSpam`)
- Frontend honeypot & dwell-time telemetry contract (`AdminLoginGate.jsx` & `authApi.js`)

## Non-Negotiable Operational Workflow
1. **Never Use Naive Single-Counter Rate Limiting Alone:**
   - Combine multi-signal risk scoring across: sliding-window velocity (`10s` burst + `60s` sustained), honeypot trap, deterministic `X-Device-Id` presence/validity, browser header integrity (`User-Agent`, `Accept-Language`, `Origin`/`Sec-Fetch-*`), form dwell time (`X-Client-Dwell-Ms`), and IP-to-Device-ID rotation spray detection.
2. **Protect Honest Humans vs Punish Attackers:**
   - Genuine human accidental retries (clean browser headers + valid Device ID + clean honeypot + normal dwell time + small burst) → `SOFT_THROTTLE` (`429 RATE_LIMITED` + `Retry-After`) — **ZERO ban issued**.
   - Moderate abuse (`riskScore 55–74`) → escalate to `trama-ban` with `NORMAL` (`ACCOUNT`) strike.
   - Severe attack (`riskScore >= 75`) → escalate immediately to `trama-ban` with `SEVERE` (`DEVICE + NETWORK + ACCOUNT`) strike.
3. **Anti-Memory-DoS Discipline:**
   - Every in-memory tracking map MUST have a strict hard cap (`maxTrackedBuckets`) with LRU eviction and timestamp pruning so an attacker rotating random IPs/headers CANNOT exhaust server RAM.
4. **Coordinate With Peer Agents:**
   - Always run AFTER `deviceGuard` and `banGuard`, and BEFORE `captchaGuard` and controllers.
   - Never persist bans directly — ALWAYS delegate enforcement to `trama-ban` (`banService.recordViolation`) and log soft throttles via `trama-security` (`auditService.record`).
5. **Verify & Update Memory:**
   - Run `npm --prefix backend run test:security` to verify BOTH human soft-throttle grace AND automated bot/honeypot severe ban escalation.
   - Update `backend/memory/spam-agent.memory.md` and `backend/MEMORY.md` after every threshold or signal change.
