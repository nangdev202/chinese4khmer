declare module 'bakong-khqr' {
  export const khqrData: {
    currency: {
      usd: number
    }
  }

  export class MerchantInfo {
    constructor(
      accountId: string,
      merchantName: string,
      merchantCity: string,
      merchantId: string,
      acquiringBank: string,
      optionalData: {
        currency: number
        amount: number
        billNumber: string
        storeLabel: string
        terminalLabel: string
        expirationTimestamp: number
      },
    )
  }

  export class BakongKHQR {
    generateMerchant(merchantInfo: MerchantInfo): {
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
  }
}
