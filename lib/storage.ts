import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { photoFileName } from './photo-url'

// Neon Object Storage is S3-compatible with path-style addressing required.
// Credentials and endpoint are read from AWS-standard env vars injected by Neon:
// AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_ENDPOINT_URL_S3, AWS_REGION
const endpoint = process.env.AWS_ENDPOINT_URL_S3
const region = process.env.AWS_REGION || 'us-east-1'
const accessKeyId = process.env.AWS_ACCESS_KEY_ID
const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY

export const BUCKET_NAME = process.env.NEON_BUCKET_NAME || 'assets'
const privateUploads = path.join(process.cwd(), '.private-uploads')
const legacyUploads = path.join(process.cwd(), 'public', 'uploads')
export const MAX_PHOTO_SIZE = 2 * 1024 * 1024

export const s3Client = new S3Client({
  forcePathStyle: true,
  region,
  ...(endpoint ? { endpoint } : {}),
  ...(accessKeyId && secretAccessKey
    ? {
        credentials: {
          accessKeyId,
          secretAccessKey,
        },
      }
    : {}),
})

/**
 * Upload a file/buffer to Neon Object Storage
 */
export async function uploadObject(
  key: string,
  body: Buffer | Uint8Array | string,
  contentType = 'application/octet-stream'
) {
  const command = new PutObjectCommand({
    Bucket: BUCKET_NAME,
    Key: key,
    Body: body,
    ContentType: contentType,
  })
  return s3Client.send(command)
}

export function photoType(bytes: Buffer) {
  if (bytes.length > MAX_PHOTO_SIZE) return null
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg'
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png'
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'image/webp'
  return null
}

export async function savePhoto(fileName: string, bytes: Buffer, type: string) {
  if (!photoFileName.test(fileName)) throw new Error('Invalid photo filename')
  if (accessKeyId && secretAccessKey) {
    try {
      await uploadObject(`students/${fileName}`, bytes, type)
      return
    } catch {
      console.warn('Photo upload to object storage failed. Saving to private local storage.')
    }
  }
  await mkdir(privateUploads, { recursive: true, mode: 0o700 })
  await writeFile(path.join(privateUploads, fileName), bytes, { flag: 'wx', mode: 0o600 })
}

export async function readPhoto(fileName: string) {
  if (!photoFileName.test(fileName)) return null
  for (const directory of [privateUploads, legacyUploads]) {
    try {
      return await readFile(path.join(directory, fileName))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
  }

  if (!accessKeyId || !secretAccessKey) return null
  try {
    const object = await s3Client.send(new GetObjectCommand({
      Bucket: BUCKET_NAME,
      Key: `students/${fileName}`,
    }))
    if (!object.Body) return null
    if ((object.ContentLength ?? 0) > MAX_PHOTO_SIZE) {
      if ('destroy' in object.Body) object.Body.destroy()
      return null
    }
    return Buffer.from(await object.Body.transformToByteArray())
  } catch (error) {
    if (error instanceof Error && error.name === 'NoSuchKey') return null
    throw error
  }
}

/**
 * Generate a presigned URL to view/download an object from a private bucket
 */
export async function getPresignedDownloadUrl(key: string, expiresIn = 3600) {
  const command = new GetObjectCommand({
    Bucket: BUCKET_NAME,
    Key: key,
  })
  return getSignedUrl(s3Client, command, { expiresIn })
}

/**
 * Delete an object from Neon Object Storage
 */
export async function deleteObject(key: string) {
  const command = new DeleteObjectCommand({
    Bucket: BUCKET_NAME,
    Key: key,
  })
  return s3Client.send(command)
}

/**
 * Check if an object exists in Neon Object Storage
 */
export async function objectExists(key: string): Promise<boolean> {
  try {
    const command = new HeadObjectCommand({
      Bucket: BUCKET_NAME,
      Key: key,
    })
    await s3Client.send(command)
    return true
  } catch (error: unknown) {
    const err = error as { name?: string; '$metadata'?: { httpStatusCode?: number } }
    if (err.name === 'NotFound' || err.$metadata?.httpStatusCode === 404) {
      return false
    }
    throw error
  }
}

