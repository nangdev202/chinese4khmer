declare module 'bakong-khqr' {
  export const khqrData: {
    currency: {
      usd: number
      khr: number
    }
  }

  export type KHQROptionalData = {
    currency?: number
    amount?: number
    billNumber?: string
    mobileNumber?: string
    storeLabel?: string
    terminalLabel?: string
    purposeOfTransaction?: string
    expirationTimestamp?: number
  }

  export class IndividualInfo {
    constructor(
      bakongAccountId: string,
      merchantName: string,
      merchantCity: string,
      optionalData?: KHQROptionalData,
    )
  }

  export class MerchantInfo extends IndividualInfo {
    constructor(
      bakongAccountId: string,
      merchantName: string,
      merchantCity: string,
      merchantId: string,
      acquiringBank: string,
      optionalData?: KHQROptionalData,
    )
  }

  export type KHQRResult = {
    status: {
      code: number
      errorCode: number | null
      message: string | null
    }
    data: {
      qr: string
      md5: string
    } | null
  }

  export class BakongKHQR {
    generateIndividual(individualInfo: IndividualInfo): KHQRResult
    generateMerchant(merchantInfo: MerchantInfo): KHQRResult
    static verify(qr: string): { isValid: boolean }
  }
}
