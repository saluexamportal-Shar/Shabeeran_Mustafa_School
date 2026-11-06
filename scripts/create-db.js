const { Client } = require('pg')
const fs = require('fs')
const path = require('path')

// Load .env
try {
  const envPath = path.resolve(__dirname, '..', '.env')
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, 'utf8')
    content.split(/\r?\n/).forEach((line) => {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
      if (m) {
        const key = m[1]
        let val = m[2]
        if (val.startsWith('"') && val.endsWith('"')) val = val.slice(1, -1)
        process.env[key] = process.env[key] || val
      }
    })
  }
} catch (e) {}

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL not set in .env')
  process.exit(1)
}

const { URL } = require('url')
const orig = new URL(process.env.DATABASE_URL)
const targetDb = 'school_management'
// connect to default 'postgres' db to create db
orig.pathname = '/postgres'
const adminConn = orig.toString()

async function main() {
  const client = new Client({ connectionString: adminConn })
  try {
    await client.connect()
    const res = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [targetDb])
    if (res.rowCount > 0) {
      console.log(`Database '${targetDb}' already exists`)
    } else {
      console.log(`Creating database '${targetDb}'...`)
      await client.query(`CREATE DATABASE "${targetDb}"`)
      console.log('Database created')
    }
  } catch (err) {
    console.error('Failed to create database:')
    console.error(err && err.message ? err.message : err)
    process.exitCode = 1
  } finally {
    try { await client.end() } catch (e) {}
  }
}

main()
