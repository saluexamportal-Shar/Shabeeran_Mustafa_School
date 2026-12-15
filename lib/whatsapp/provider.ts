/**
 * WhatsApp Provider Abstraction
 * Supports Dry-Run (default) and Meta Cloud API integration.
 */

export interface WhatsAppSendOptions {
  to: string | null
  templateKey: string
  payload: Record<string, unknown>
  renderedText: string
}

export interface WhatsAppSendResult {
  success: boolean
  externalId?: string
  error?: string
  provider: string
}

export interface IWhatsAppProvider {
  name: string
  isDryRun: boolean
  send(options: WhatsAppSendOptions): Promise<WhatsAppSendResult>
}

/**
 * Default Dry-Run Provider:
 * Safely simulates delivery, audits payloads and creates unique IDs without hitting external APIs or incurring billing.
 */
export class DryRunProvider implements IWhatsAppProvider {
  name = 'dry-run'
  isDryRun = true

  async send(options: WhatsAppSendOptions): Promise<WhatsAppSendResult> {
    const externalId = `dry_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
    
    // Simulate brief network latency (30-80ms)
    await new Promise((resolve) => setTimeout(resolve, 30))

    if (!options.to || options.to.trim().length < 8) {
      return {
        success: false,
        error: `Invalid phone number format: "${options.to}"`,
        provider: this.name,
      }
    }

    // In dry-run mode, delivery is simulated successfully
    return {
      success: true,
      externalId,
      provider: this.name,
    }
  }
}

/**
 * Meta WhatsApp Cloud API Provider:
 * Production integration with Meta Graph API for official WhatsApp Business accounts.
 */
export class MetaCloudApiProvider implements IWhatsAppProvider {
  name = 'meta-cloud-api'
  isDryRun = false

  async send(options: WhatsAppSendOptions): Promise<WhatsAppSendResult> {
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID
    const accessToken = process.env.WHATSAPP_ACCESS_TOKEN || process.env.WHATSAPP_TOKEN

    if (!phoneNumberId || !accessToken) {
      return {
        success: false,
        error: 'Meta WhatsApp Cloud API credentials missing (WHATSAPP_PHONE_NUMBER_ID or WHATSAPP_ACCESS_TOKEN)',
        provider: this.name,
      }
    }

    if (options.to === null) {
      return { success: false, error: 'Missing WhatsApp recipient number', provider: this.name }
    }

    try {
      // Clean recipient phone number (remove + or dashes, prepend country code if missing)
      let cleanedNumber = options.to.replace(/[^\d]/g, '')
      if (cleanedNumber.startsWith('0')) {
        cleanedNumber = '92' + cleanedNumber.slice(1) // Pakistan default
      }

      const url = `https://graph.facebook.com/v19.0/${phoneNumberId}/messages`
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: cleanedNumber,
          type: 'text',
          text: {
            preview_url: false,
            body: options.renderedText,
          },
        }),
      })

      const data = await res.json()

      if (!res.ok || data.error) {
        return {
          success: false,
          error: data.error?.message || `Meta API HTTP error ${res.status}`,
          provider: this.name,
        }
      }

      const messageId = data.messages?.[0]?.id || `meta_${Date.now()}`
      return {
        success: true,
        externalId: messageId,
        provider: this.name,
      }
    } catch (err) {
      return {
        success: false,
        error: (err instanceof Error && err.message) || 'Network error sending WhatsApp via Meta API',
        provider: this.name,
      }
    }
  }
}

/**
 * Factory to retrieve active provider based on environment variables.
 * Default is always DryRunProvider to guarantee safety.
 */
export function getWhatsAppProvider(): IWhatsAppProvider {
  const providerType = process.env.WHATSAPP_PROVIDER?.toLowerCase()
  if (providerType === 'meta' || providerType === 'meta-cloud-api') {
    return new MetaCloudApiProvider()
  }
  return new DryRunProvider()
}

