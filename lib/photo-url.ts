export const photoFileName = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}\.(?:jpe?g|png|webp)$/i

// Older records contain local /uploads paths or absolute bucket URLs.
// Only pass the storage filename to the portal, never a remote fetch target.
export function privatePhotoUrl(value: string) {
  const fileName = value.split(/[?#]/, 1)[0].split('/').pop()
  if (!fileName || !photoFileName.test(fileName)) return '/api/upload/missing'
  return `/api/upload/${fileName}`
}
