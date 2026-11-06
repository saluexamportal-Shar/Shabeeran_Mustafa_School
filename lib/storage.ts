import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'

// Neon Object Storage is S3-compatible with path-style addressing required.
// Credentials and endpoint are read from AWS-standard env vars injected by Neon:
// AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_ENDPOINT_URL_S3, AWS_REGION
const endpoint = process.env.AWS_ENDPOINT_URL_S3
const region = process.env.AWS_REGION || 'us-east-1'
const accessKeyId = process.env.AWS_ACCESS_KEY_ID
const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY

export const BUCKET_NAME = process.env.NEON_BUCKET_NAME || 'assets'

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

