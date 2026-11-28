import 'dotenv/config' // reads server/.env into process.env
import express from 'express'
import fs from 'node:fs'

const PORT = process.env.PORT || 3001
const APE_KEY = process.env.APE_KEY
const MONKEYTYPE_URL = 'https://api.monkeytype.com'

// Monkeytype only allows 30 /results calls per day with an ApeKey, so we
// keep the last response and reuse it for an hour. It's also saved to a
// file so restarting the server doesn't burn another call.
const CACHE_FILE = new URL('./cache.json', import.meta.url)
const CACHE_MS = 60 * 60 * 1000
let cache = null // { savedAt, stats }

try {
  cache = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'))
} catch {
  // no cache file yet, that's fine
}

// Ask Monkeytype for my 10 most recent results.
async function fetchRecentResults() {
  const res = await fetch(`${MONKEYTYPE_URL}/results?limit=10`, {
    headers: { Authorization: `ApeKey ${APE_KEY}` },
  })
  const body = await res.json()
  if (!res.ok) {
    throw new Error(`Monkeytype said ${res.status}: ${body.message}`)
  }
  return body.data // array of result objects
}

function average(numbers) {
  if (numbers.length === 0) return 0
  return numbers.reduce((sum, n) => sum + n, 0) / numbers.length
}

// Turn the raw results into the small summary the frontend needs.
// Only fields that are actually present are used (the docs list them,
// but I check with typeof rather than assuming).
function summarise(results) {
  const pick = (field) =>
    results.map((r) => r[field]).filter((v) => typeof v === 'number')

  return {
    testCount: results.length,
    avgWpm: Math.round(average(pick('wpm'))),
    avgRawWpm: Math.round(average(pick('rawWpm'))),
    avgAccuracy: Math.round(average(pick('acc')) * 10) / 10,
    avgConsistency: Math.round(average(pick('consistency')) * 10) / 10,
    bestWpm: Math.round(Math.max(0, ...pick('wpm'))),
    // one row per test, newest first, so the frontend can list them
    tests: results.map((r) => ({
      id: r._id,
      wpm: r.wpm,
      acc: r.acc,
      consistency: r.consistency,
      mode: r.mode,
      mode2: r.mode2,
      timestamp: r.timestamp,
    })),
  }
}

const app = express()

app.get('/api/stats', async (req, res) => {
  if (!APE_KEY) {
    return res.status(500).json({ error: 'APE_KEY is missing. Add it to server/.env and restart.' })
  }

  const fresh = cache && Date.now() - cache.savedAt < CACHE_MS
  if (!fresh) {
    try {
      const results = await fetchRecentResults()
      cache = { savedAt: Date.now(), stats: summarise(results) }
      fs.writeFileSync(CACHE_FILE, JSON.stringify(cache))
    } catch (err) {
      console.error(err.message)
      // If we have older data, serve that instead of failing.
      if (!cache) return res.status(502).json({ error: err.message })
    }
  }

  res.json({ ...cache.stats, cachedAt: cache.savedAt })
})

app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`)
  if (!APE_KEY) console.warn('Warning: APE_KEY is not set (expected in server/.env)')
})
