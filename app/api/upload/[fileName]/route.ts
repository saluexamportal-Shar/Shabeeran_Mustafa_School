import { requireAuth } from '@/lib/permissions'
import { photoType, readPhoto } from '@/lib/storage'

export async function GET(_request: Request, { params }: { params: Promise<{ fileName: string }> }) {
  try {
    await requireAuth()
    const { fileName } = await params
    const photo = await readPhoto(fileName)
    const type = photo && photoType(photo)
    if (!photo || !type) return new Response(null, { status: 404 })

    return new Response(new Uint8Array(photo), {
      headers: {
        'Content-Type': type,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    if (error instanceof Response) return error
    return new Response(null, { status: 500 })
  }
}
