import express from 'express'
import cors from 'cors'
import { env } from './configs/env.js'
import { connectDB } from './configs/db.js'
import { connectRedis } from './configs/redis.js'
import { createSessionMiddleware } from './configs/session.js'
import router from './routers/index.js'
import { notFoundHandler, errorHandler } from './middlewares/errorMiddleware.js'

const app = express()

app.set('trust proxy', 1);

app.use(cors({
  origin: env.clientOrigin,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  credentials: true,
}))

app.use(express.json())

async function start() {
  await connectDB()
  await connectRedis()          
  app.use(createSessionMiddleware())
  app.use('/api', router)       
  app.use(notFoundHandler)
  app.use(errorHandler)

  app.listen(env.port, () =>
    console.log(`[SERVER] Server running on http://localhost:${env.port}`))
}

start().catch((err) => {
  console.error('[STARTUP ERROR]', err)
  process.exit(1)
})