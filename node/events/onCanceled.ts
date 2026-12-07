import type { EnchancedOrderDetailResponse, IAppSettings } from '../@types/types'
import { buildRefundPayload } from '../utils/ga4Refund'

const REFUND_BUCKET = 'ga4-refunds'
const CANCELED_STATE = 'canceled'

interface RefundRecord {
  orderId: string
  transactionId: string
  value: number
  sentAt: string
}

/**
 * Pedido cancelado -> `refund` no GA4 via Measurement Protocol, com o mesmo `transaction_id`
 * do `purchase` da web, para a receita do GA4 descontar os cancelados.
 * Desligado por padrão (`sendRefundOnCancel`): o app é usado por outras lojas.
 */
export async function onCanceled(ctx: OrderStatusChangeContext, next: () => Promise<any>) {
  const {
    clients: { OMSEnhanced, apps, vbase, GA4MeasurementProtocol },
    vtex: { logger },
  } = ctx

  const { orderId, currentState } = ctx.body ?? {}

  const appSettings: IAppSettings = await apps.getAppSettings(process.env.VTEX_APP_ID as string)
  const measurementId = appSettings?.ga4PropertyId?.trim()
  const apiSecret = appSettings?.ga4MeasurementProtocolAPI?.trim()

  if (!appSettings?.sendRefundOnCancel || currentState !== CANCELED_STATE || !orderId) {
    await next()
    return
  }

  if (!measurementId || !apiSecret) {
    logger.warn({ ga4Refund: { orderId, status: 'missing_measurement_id_or_api_secret' } })
    await next()
    return
  }

  try {
    // O broadcaster pode reentregar o evento: um estorno por pedido
    const alreadySent = await vbase.getJSON<RefundRecord>(REFUND_BUCKET, orderId, true)
    if (alreadySent) {
      logger.info({ ga4Refund: { orderId, status: 'duplicate_skipped', sentAt: alreadySent?.sentAt } })
      await next()
      return
    }

    const order: EnchancedOrderDetailResponse = await OMSEnhanced.orderFull(orderId)
    const payload = buildRefundPayload(order)
    const { transaction_id: transactionId, value } = payload.events[0].params

    if (!transactionId) {
      logger.warn({ ga4Refund: { orderId, status: 'no_transaction_id' } })
      await next()
      return
    }

    await GA4MeasurementProtocol.send({ measurementId, apiSecret, payload })

    const record: RefundRecord = { orderId, transactionId, value, sentAt: new Date().toISOString() }
    await vbase.saveJSON<RefundRecord>(REFUND_BUCKET, orderId, record)

    logger.info({ ga4Refund: { ...record, status: 'sent', items: payload.events[0].params.items.length } })
  } catch (error) {
    // Sem gravar no VBase: uma reentrega do evento tenta de novo
    logger.error({ ga4RefundError: { orderId, error: error?.message, status: error?.response?.status } })
  }

  await next()
}
