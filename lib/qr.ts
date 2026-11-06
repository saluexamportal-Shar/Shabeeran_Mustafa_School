import QRCode from 'qrcode'

/**
 * Generate a Base64 Data URL (PNG) from a string (e.g. unique qrToken)
 */
export async function generateQrDataUrl(
  text: string,
  options: {
    width?: number
    margin?: number
    color?: { dark?: string; light?: string }
  } = {}
): Promise<string> {
  return QRCode.toDataURL(text, {
    errorCorrectionLevel: 'M',
    width: options.width || 250,
    margin: options.margin !== undefined ? options.margin : 1,
    color: {
      dark: options.color?.dark || '#0f172a', // Slate 900
      light: options.color?.light || '#ffffff',
    },
  })
}

/**
 * Generate a PNG Buffer from a string (for streaming or direct file embedding)
 */
export async function generateQrBuffer(
  text: string,
  options: {
    width?: number
    margin?: number
  } = {}
): Promise<Buffer> {
  return QRCode.toBuffer(text, {
    errorCorrectionLevel: 'M',
    width: options.width || 300,
    margin: options.margin !== undefined ? options.margin : 1,
  })
}

