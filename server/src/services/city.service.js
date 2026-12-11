import { cityModel, serviceAreaModel } from '#src/models/city.model.js';
import { ApiError } from '#src/utils/ApiError.js';
import { slugify } from '#src/utils/slug.js';
import { auditService, AUDIT } from './audit.service.js';

/** Cities and serviceable pincodes. No city is hardcoded; everything is admin-managed. */
export const cityService = {
  listActive: () => cityModel.list({ active: true }),
  listAll: () => cityModel.list({}),

  async create(input, ctx) {
    const slug = input.slug ?? slugify(input.name);
    if (await cityModel.findBySlug(slug)) throw ApiError.conflict('A city with this slug exists');
    const city = await cityModel.create({ ...input, slug });
    await auditService.record({
      ...ctx,
      action: AUDIT.CITY_CHANGED,
      entityType: 'city',
      entityId: city.id,
      metadata: { created: input },
    });
    return city;
  },

  async update(id, patch, ctx) {
    if (!(await cityModel.findById(id))) throw ApiError.notFound('City not found');
    const city = await cityModel.update(id, patch);
    await auditService.record({
      ...ctx,
      action: AUDIT.CITY_CHANGED,
      entityType: 'city',
      entityId: id,
      metadata: { patch },
    });
    return city;
  },

  listAreas: (cityId) => serviceAreaModel.listByCity(cityId),

  async upsertAreas(cityId, rows, ctx) {
    if (!(await cityModel.findById(cityId))) throw ApiError.notFound('City not found');
    await serviceAreaModel.upsertMany(cityId, rows);
    await auditService.record({
      ...ctx,
      action: AUDIT.CITY_CHANGED,
      entityType: 'city',
      entityId: cityId,
      metadata: { pincodes: rows.map((r) => r.pincode) },
    });
    return serviceAreaModel.listByCity(cityId);
  },

  async updateArea(id, patch, ctx) {
    if (!(await serviceAreaModel.findById(id))) throw ApiError.notFound('Service area not found');
    const area = await serviceAreaModel.update(id, patch);
    await auditService.record({
      ...ctx,
      action: AUDIT.CITY_CHANGED,
      entityType: 'service_area',
      entityId: id,
      metadata: { patch },
    });
    return area;
  },

  async removeArea(id, ctx) {
    if (!(await serviceAreaModel.findById(id))) throw ApiError.notFound('Service area not found');
    await serviceAreaModel.remove(id);
    await auditService.record({
      ...ctx,
      action: AUDIT.CITY_CHANGED,
      entityType: 'service_area',
      entityId: id,
      metadata: { removed: true },
    });
  },

  /** Serviceability gate used by checkout, artists and the public pincode checker. */
  async checkPincode(pincode) {
    const area = await serviceAreaModel.findActiveByPincode(pincode);
    return area
      ? {
          serviceable: true,
          city: { id: area.city.id, name: area.city.name, slug: area.city.slug },
          deliveryFeePaise: area.deliveryFeePaise,
          area,
        }
      : { serviceable: false, city: null, deliveryFeePaise: null, area: null };
  },
};
