import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/permissions'
import { MAX_PHOTO_SIZE, photoType, savePhoto } from '@/lib/storage'
import { privatePhotoUrl } from '@/lib/photo-url'
import { v4 as uuidv4 } from 'uuid'

export async function POST(req: NextRequest) {
  try {
    await requireRole('admin', 'headmaster')

    const formData = await req.formData()
    const file = formData.get('file')

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 })
    }

    if (file.size > MAX_PHOTO_SIZE) {
      return NextResponse.json(
        { error: 'File size must be under 2MB' },
        { status: 400 }
      )
    }

    const buffer = Buffer.from(await file.arrayBuffer())
    const type = photoType(buffer)
    if (!type || type !== (file.type === 'image/jpg' ? 'image/jpeg' : file.type)) {
      return NextResponse.json(
        { error: 'Only JPG, PNG, and WebP images are allowed' },
        { status: 400 }
      )
    }

    const fileName = `${uuidv4()}.${type === 'image/jpeg' ? 'jpg' : type.split('/')[1]}`
    await savePhoto(fileName, buffer, type)
    return NextResponse.json({ url: privatePhotoUrl(fileName), key: `students/${fileName}` })
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Upload error:', e)
    return NextResponse.json({ error: 'Upload failed' }, { status: 500 })
  }
}

