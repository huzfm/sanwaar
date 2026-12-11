import { vendorService } from '#src/services/vendor.service.js';
import { productService } from '#src/services/product.service.js';
import { payoutService } from '#src/services/payout.service.js';
import { orderItemModel } from '#src/models/order.model.js';
import { payoutModel } from '#src/models/payout.model.js';
import {
  serializePayout,
  serializeVendorOrderItem,
  serializeVendorProduct,
  serializeVendorProfile,
} from '#src/serializers/vendor.serializer.js';
import { pageMeta } from '#src/utils/pagination.js';
import { sendSuccess } from '#src/utils/response.js';
import { ctx, ok, page, p, q } from './helpers.js';

const product = async (res, promise, status = 200) =>
  ok(res, serializeVendorProduct(await promise), status);

/** Vendor area. Every handler resolves the vendor from the signed-in user (ownership root). */
export const vendorController = {
  profile: async (req, res) =>
    ok(res, serializeVendorProfile(await vendorService.forUser(req.user.id))),
  updateProfile: async (req, res) => {
    await vendorService.updateProfile(req.user.id, req.body);
    ok(res, serializeVendorProfile(await vendorService.forUser(req.user.id)));
  },
  kyc: async (req, res) =>
    ok(res, await vendorService.kycSummary((await vendorService.forUser(req.user.id)).id)),
  submitKyc: async (req, res) => ok(res, await vendorService.submitKyc(req.user.id, req.body)),

  products: async (req, res) => {
    const [rows, total] = await productService.listOwn(req.user.id, {
      status: q(req).status,
      ...page(req),
    });
    sendSuccess(res, rows.map(serializeVendorProduct), 200, pageMeta(q(req), total));
  },
  product: async (req, res) =>
    ok(res, serializeVendorProduct((await productService.getOwn(req.user.id, p(req).id)).product)),
  createProduct: (req, res) =>
    product(res, productService.create(req.user.id, req.body, ctx(req)), 201),
  updateProduct: (req, res) =>
    product(res, productService.update(req.user.id, p(req).id, req.body, ctx(req))),
  addImages: (req, res) =>
    product(res, productService.addImages(req.user.id, p(req).id, req.body.uploadIds, ctx(req))),
  removeImage: (req, res) =>
    product(res, productService.removeImage(req.user.id, p(req).id, p(req).imageId, ctx(req))),
  reorderImages: (req, res) =>
    product(res, productService.reorderImages(req.user.id, p(req).id, req.body.imageIds)),
  submit: (req, res) => product(res, productService.submit(req.user.id, p(req).id, ctx(req))),
  archive: (req, res) => product(res, productService.archive(req.user.id, p(req).id, ctx(req))),
  addInventory: (req, res) =>
    product(res, productService.addInventory(req.user.id, p(req).id, req.body), 201),
  updateInventory: (req, res) =>
    product(res, productService.updateInventory(req.user.id, p(req).id, p(req).itemId, req.body)),
  blockDates: async (req, res) =>
    ok(res, await productService.blockDates(req.user.id, p(req).id, p(req).itemId, req.body), 201),
  unblockDates: async (req, res) => {
    await productService.unblockDates(req.user.id, p(req).id, p(req).itemId, p(req).blockId);
    ok(res, { removed: true });
  },

  orders: async (req, res) => {
    const v = await vendorService.forUser(req.user.id);
    const [rows, total] = await orderItemModel.listForVendor({ vendorId: v.id, ...page(req) });
    sendSuccess(res, rows.map(serializeVendorOrderItem), 200, pageMeta(q(req), total));
  },
  payouts: async (req, res) => {
    const v = await vendorService.forUser(req.user.id);
    const [rows, total] = await payoutModel.list({
      where: { payeeType: 'VENDOR', payeeId: v.id },
      ...page(req),
    });
    sendSuccess(res, rows.map(serializePayout), 200, pageMeta(q(req), total));
  },
  statement: async (req, res) => {
    const v = await vendorService.forUser(req.user.id);
    const s = await payoutService.vendorStatement(v.id);
    ok(res, {
      totalPaise: s.totalPaise,
      lines: s.lines.map((l) => ({
        kind: l.kind,
        orderNumber: l.item.order?.orderNumber,
        title: l.item.titleSnapshot,
        amountPaise: l.amountPaise,
      })),
    });
  },
};
