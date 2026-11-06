const fs = require('fs')
const path = require('path')
const { PrismaClient } = require('@prisma/client')

// Load .env manually if present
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
} catch (err) {
  // ignore
}

const prisma = new PrismaClient()

async function main() {
  try {
    await prisma.$connect()
    console.log('Database connected successfully')
  } catch (err) {
    console.error('Database connection failed:')
    console.error(err && err.message ? err.message : err)
    process.exitCode = 1
  } finally {
    try { await prisma.$disconnect() } catch (e) {}
  }
}

main()
