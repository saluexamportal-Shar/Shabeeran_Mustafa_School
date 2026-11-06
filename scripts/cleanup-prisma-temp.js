const fs = require('fs')
const path = require('path')

const dir = path.resolve(__dirname, '..', 'node_modules', '.prisma', 'client')
try {
  const files = fs.readdirSync(dir)
  const tmp = files.filter(f => f.includes('query_engine-windows.dll.node.tmp'))
  tmp.forEach(f => {
    try { fs.unlinkSync(path.join(dir, f)); console.log('Removed', f) } catch (e) { console.error('Could not remove', f, e.message) }
  })
} catch (e) {
  console.error('Cleanup failed:', e && e.message ? e.message : e)
  process.exit(1)
}

console.log('Cleanup complete')
