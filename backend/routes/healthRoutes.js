const express = require('express')
const mongoose = require('mongoose')

const Movie = require('../models/Movie')
const Episode = require('../models/Episode')
const b2 = require('../config/b2Storage')
const { checkMedia, classifyError } = require('../controllers/mediaStreamController')

const router = express.Router()

// GET /api/health  -> quick "is the server awake" check (also used to wake Render)
router.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'MovieFlix API is running',
    database:
      mongoose.connection.readyState === 1
        ? 'connected'
        : 'disconnected',
    timestamp: new Date().toISOString(),
  })
})

// GET /api/health/storage
// GET /api/health/storage?episode=<id>
// GET /api/health/storage?movie=<id>
//
// Tells you exactly why video streaming fails (missing env vars, wrong region,
// bad key, file not found...). It never returns secrets, bucket names or keys.
let bucketCache = { at: 0, value: null }

router.get('/storage', async (req, res) => {
  const report = {
    success: true,
    b2Configured: b2.b2Enabled,
    missingEnv: b2.b2Missing,
    configProblems: b2.b2ConfigError || null,
    region: b2.b2Region || null,
    streamMode: process.env.STREAM_MODE === 'proxy' ? 'proxy' : 'redirect',
  }

  if (b2.b2Enabled) {
    if (Date.now() - bucketCache.at > 15000) {
      try {
        await b2.checkBucketAccess()
        bucketCache = { at: Date.now(), value: { ok: true } }
      } catch (err) {
        const c = classifyError(err)
        bucketCache = { at: Date.now(), value: { ok: false, code: c.code, message: c.message } }
      }
    }
    report.bucketAccess = bucketCache.value
  }

  try {
    if (req.query.episode) {
      const item = await Episode.findById(req.query.episode).select('videoUrl').lean()
      report.episode = item ? await checkMedia(item.videoUrl) : { ok: false, code: 'NOT_FOUND' }
    }
    if (req.query.movie) {
      const item = await Movie.findById(req.query.movie).select('watchUrl').lean()
      report.movie = item ? await checkMedia(item.watchUrl) : { ok: false, code: 'NOT_FOUND' }
    }
  } catch {
    report.itemCheck = { ok: false, code: 'BAD_ID' }
  }

  res.set('Cache-Control', 'no-store')
  res.status(200).json(report)
})

module.exports = router
