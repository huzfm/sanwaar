import { invoiceModel } from '#src/models/invoice.model.js';
import { sequenceModel } from '#src/models/sequence.model.js';
import { db, transaction } from '#src/models/db.js';
import { ApiError } from '#src/utils/ApiError.js';
import { settingsService } from './settings.service.js';

/** Indian financial year label, e.g. 2026-27. */
function financialYear(d = new Date()) {
  const ist = new Date(d.getTime() + 330 * 60_000);
  const y = ist.getUTCFullYear();
  const start = ist.getUTCMonth() >= 3 ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

/**
 * Invoices are issued by Sanwaar (seller of record shown to customers). They store GSTIN, HSN,
 * taxable value and the CGST/SGST vs IGST split so a CA can finalise the rules; rates come from
 * settings, never hardcoded. The vendor's identity and address never appear.
 */
export const invoiceService = {
  async generateForOrder(orderId) {
    const existing = await invoiceModel.findForOrder(orderId);
    if (existing) return existing;
    const order = await db.order.findUnique({ where: { id: orderId }, include: { items: true } });
    if (!order) throw ApiError.notFound('Order not found');
    const tax = await settingsService.get('tax');
    const city = await db.city.findUnique({ where: { id: order.cityId } });
    const intraState = Boolean(tax.sellerStateCode) && tax.sellerStateCode === city?.stateCode;

    const lines = order.items
      .filter((i) => !['CANCELLED'].includes(i.status))
      .map((i) => {
        const split = intraState
          ? {
              cgstPaise: Math.floor(i.taxPaise / 2),
              sgstPaise: i.taxPaise - Math.floor(i.taxPaise / 2),
              igstPaise: 0,
            }
          : { cgstPaise: 0, sgstPaise: 0, igstPaise: i.taxPaise };
        return {
          description: `${i.titleSnapshot} (${i.size})${i.mode === 'RENT' ? ` — rental, ${i.rentDays} day(s)` : ''}`,
          hsnCode: i.hsnCode,
          quantity: 1,
          taxableValuePaise: i.taxableValuePaise,
          taxRateBps: i.taxRateBps,
          ...split,
          totalPaise: i.unitPricePaise,
        };
      });
    const deposits = order.items
      .filter((i) => i.depositPaise && i.status !== 'CANCELLED')
      .reduce((s, i) => s + i.depositPaise, 0);
    const totals = {
      taxableValuePaise: lines.reduce((s, l) => s + l.taxableValuePaise, 0),
      cgstPaise: lines.reduce((s, l) => s + l.cgstPaise, 0),
      sgstPaise: lines.reduce((s, l) => s + l.sgstPaise, 0),
      igstPaise: lines.reduce((s, l) => s + l.igstPaise, 0),
      deliveryFeePaise: order.deliveryFeePaise,
      refundableDepositPaise: deposits,
      grandTotalPaise:
        lines.reduce((s, l) => s + l.totalPaise, 0) + order.deliveryFeePaise + deposits,
      placeOfSupply: city?.state ?? null,
      intraState,
    };
    return transaction(async (tx) => {
      const n = await sequenceModel.next(`invoice:${financialYear()}`, tx);
      return invoiceModel.create(
        {
          invoiceNumber: `SW/${financialYear()}/${String(n).padStart(6, '0')}`,
          orderId,
          seller: {
            name: tax.sellerLegalName,
            gstin: tax.sellerGstin || null,
            address: tax.sellerAddress || null,
            stateCode: tax.sellerStateCode || null,
          },
          buyer: { name: order.shippingAddress.name, address: order.shippingAddress, gstin: null },
          lines,
          totals,
        },
        tx,
      );
    });
  },

  async forCustomer(customerId, orderId) {
    const order = await db.order.findFirst({
      where: { id: orderId, customerId },
      select: { id: true },
    });
    if (!order) throw ApiError.notFound('Order not found');
    const inv = await invoiceModel.findForOrder(orderId);
    if (!inv) throw ApiError.notFound('The invoice is issued once your order is delivered');
    return inv;
  },
};
