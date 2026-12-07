import { setupAppConfiguration } from "./onSettingsChanged";
import { onPaymentApproved } from "./onPaymentApproved";
import { onInvoiced } from "./onInvoiced";
import { onCanceled } from "./onCanceled";

export const events = {
  onSettingsChanged: [setupAppConfiguration],
  onPaymentApproved: [onPaymentApproved],
  onInvoiced: [onInvoiced],
  onCanceled: [onCanceled]
}
