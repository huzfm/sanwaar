import { uploadService } from '#src/services/upload.service.js';
import { storage } from '#src/integrations/storage/index.js';
import { localTokens } from '#src/integrations/storage/local.js';
import { env } from '#src/config/env.js';
import { ApiError } from '#src/utils/ApiError.js';
import { ok, p } from './helpers.js';

export const uploadController = {
  create: async (req, res) => ok(res, await uploadService.createUpload(req.user, req.body), 201),
  complete: async (req, res) => {
    const u = await uploadService.completeUpload(req.user, p(req).id);
    ok(res, {
      id: u.id,
      status: u.status,
      width: u.width,
      height: u.height,
      url: u.isPublic && u.finalKey ? uploadService.publicUrl(u.finalKey) : null,
    });
  },

  /** Dev-only target for signed PUT URLs when STORAGE_DRIVER=local. */
  localPut: async (req, res) => {
    if (env.STORAGE_DRIVER !== 'local') throw ApiError.notFound();
    const t = localTokens.verify(req.params.token);
    if (!t || t.read) throw ApiError.forbidden('Upload link expired');
    if (!Buffer.isBuffer(req.body) || req.body.length === 0)
      throw ApiError.badRequest('Empty upload');
    if (req.body.length > t.maxBytes) throw ApiError.badRequest('File too large');
    await storage.putObject('private', t.key, req.body, t.contentType);
    res.status(200).end();
  },

  /** Dev-only signed private read. */
  localRead: async (req, res) => {
    if (env.STORAGE_DRIVER !== 'local') throw ApiError.notFound();
    const t = localTokens.verify(req.params.token);
    if (!t?.read) throw ApiError.forbidden('Link expired');
    const body = await storage.getObject('private', t.key);
    if (!body) throw ApiError.notFound();
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Type', t.key.endsWith('.pdf') ? 'application/pdf' : 'image/webp');
    res.setHeader('Content-Disposition', 'inline');
    res.send(body);
  },
};
