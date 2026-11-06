import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/permissions'
import { uploadObject } from '@/lib/storage'
import fs from 'fs'
import path from 'path'
import { v4 as uuidv4 } from 'uuid'

export async function POST(req: NextRequest) {
  try {
    await requireAuth()

    const formData = await req.formData()
    const file = formData.get('file') as File | null

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 })
    }

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg']
    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json(
        { error: 'Only JPG, PNG, and WebP images are allowed' },
        { status: 400 }
      )
    }

    // 2MB size limit
    if (file.size > 2 * 1024 * 1024) {
      return NextResponse.json(
        { error: 'File size must be under 2MB' },
        { status: 400 }
      )
    }

    const bytes = await file.arrayBuffer()
    const buffer = Buffer.from(bytes)
    const ext = file.name.split('.').pop() || 'jpg'
    const fileName = `${uuidv4()}.${ext}`
    const key = `students/${fileName}`

    // If AWS credentials exist, upload to Neon Object Storage
    if (process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY) {
      try {
        await uploadObject(key, buffer, file.type)
        const s3Url = `${process.env.AWS_ENDPOINT_URL_S3 || 'https://s3.us-east-1.amazonaws.com'}/${process.env.NEON_BUCKET_NAME || 'assets'}/${key}`
        return NextResponse.json({ url: s3Url, key })
      } catch (s3Err) {
        console.warn('Neon S3 upload failed, falling back to local storage:', s3Err)
      }
    }

    // Local fallback: write to public/uploads
    const uploadDir = path.join(process.cwd(), 'public', 'uploads')
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true })
    }

    const filePath = path.join(uploadDir, fileName)
    fs.writeFileSync(filePath, buffer)

    const localUrl = `/uploads/${fileName}`
    return NextResponse.json({ url: localUrl, key })
  } catch (e) {
    if (e instanceof Response) return e
    console.error('Upload error:', e)
    return NextResponse.json({ error: 'Upload failed' }, { status: 500 })
  }
}

