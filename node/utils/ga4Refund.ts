import type { EnchancedOrderDetailResponse } from '../@types/types'

export interface GA4RefundItem {
  item_id: string
  item_variant: string
  item_name: string
  price: number
  quantity: number
}

export interface GA4RefundPayload {
  client_id: string
  events: Array<{
    name: 'refund'
    params: {
      currency: string
      transaction_id: string
      value: number
      shipping: number
      items: GA4RefundItem[]
      engagement_time_msec: number
      session_id?: string
    }
  }>
}

const TRASTY_APP_ID = 'trasty-data'

const toCurrency = (cents?: number | null) => Math.round(cents ?? 0) / 100

/**
 * Mesmo `transaction_id` do `purchase` da web: o GTM lê `ecommerce.purchase.actionField.id`,
 * que é o `orderGroup`. Pedidos com mais de um seller viram `<orderGroup>-01`, `-02`... no OMS.
 */
export const getTransactionId = (order: EnchancedOrderDetailResponse) =>
  order?.orderGroup ?? order?.orderId?.replace(/-\d+$/, '') ?? ''

const getTrastyField = (order: EnchancedOrderDetailResponse, field: string) => {
  const trastyApp = order?.customData?.customApps?.find((app) => app?.id === TRASTY_APP_ID)
  const value = trastyApp?.fields?.[field]?.trim()

  return value || undefined
}

/**
 * O Measurement Protocol exige `client_id`. Usa o do navegador quando a Trasty o guardou no pedido;
 * senão um id fixo por grupo de pedidos (o GA4 associa o estorno à compra pelo `transaction_id`).
 */
export const getClientId = (order: EnchancedOrderDetailResponse) =>
  getTrastyField(order, 'ga4clientid') ?? `refund.${getTransactionId(order)}`

const getShipping = (order: EnchancedOrderDetailResponse) =>
  toCurrency(order?.totals?.find((total) => total?.id === 'Shipping')?.value)

/** Estorno do pedido inteiro (um `orderId`); num grupo com vários sellers, cada pedido estorna só os seus itens. */
export const buildRefundPayload = (order: EnchancedOrderDetailResponse): GA4RefundPayload => {
  const items = (order?.items ?? []).map((item) => ({
    item_id: item?.productId,
    item_variant: item?.id,
    item_name: item?.name,
    price: toCurrency(item?.sellingPrice ?? item?.price),
    quantity: item?.quantity ?? 0,
  }))

  const sessionId = getTrastyField(order, 'ga4sessionid')

  return {
    client_id: getClientId(order),
    events: [
      {
        name: 'refund',
        params: {
          currency: order?.storePreferencesData?.currencyCode ?? 'BRL',
          transaction_id: getTransactionId(order),
          value: toCurrency(order?.value),
          shipping: getShipping(order),
          items,
          engagement_time_msec: 1,
          ...(sessionId ? { session_id: sessionId } : {}),
        },
      },
    ],
  }
}
