import type { InstanceOptions, IOContext } from '@vtex/api'
import { ExternalClient } from '@vtex/api'

import type { GA4RefundPayload } from '../utils/ga4Refund'

export class GA4MeasurementProtocol extends ExternalClient {
  constructor(context: IOContext, options?: InstanceOptions) {
    super('https://www.google-analytics.com', context, {
      ...options,
      timeout: 5000,
      retries: 2,
    })
  }

  /** O endpoint de produção responde 204 mesmo com payload inválido; o de debug devolve as mensagens de validação. */
  public send(params: {
    measurementId: string
    apiSecret: string
    payload: GA4RefundPayload
    debug?: boolean
  }) {
    const { measurementId, apiSecret, payload, debug } = params
    const path = debug ? '/debug/mp/collect' : '/mp/collect'

    return this.http.post(path, payload, {
      params: { measurement_id: measurementId, api_secret: apiSecret },
      metric: debug ? 'ga4-mp-debug' : 'ga4-mp-collect',
    })
  }
}
