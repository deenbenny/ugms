import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const here = path.dirname(fileURLToPath(import.meta.url))
// All data (donors, donations, uploaded scans) is in PostgreSQL (DATABASE_URL). DATA_DIR only holds the generated JWT secret when JWT_SECRET is not set.
export const DATA_DIR = process.env.DATA_DIR || path.join(here, 'data')
// JWT secret: from env (set JWT_SECRET when hosting), else generated once into server/.secret (or DATA_DIR/.secret when DATA_DIR is set).
const file = process.env.DATA_DIR ? path.join(DATA_DIR, '.secret') : path.join(here, '.secret')
export const JWT_SECRET = process.env.JWT_SECRET || (() => {
  mkdirSync(path.dirname(file), { recursive: true })
  if (!existsSync(file)) writeFileSync(file, randomBytes(48).toString('hex'), { mode: 0o600 })
  return readFileSync(file, 'utf8').trim()
})()
export const PORT = Number(process.env.PORT || 3001)
export const HOST = process.env.HOST || '127.0.0.1' // set HOST=0.0.0.0 in a container
