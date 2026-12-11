import { categoryModel } from '#src/models/category.model.js';
import { ApiError } from '#src/utils/ApiError.js';
import { slugify } from '#src/utils/slug.js';

export const categoryService = {
  listActive: () => categoryModel.listActive(),
  listAll: () => categoryModel.listAll(),
  async create(input) {
    const slug = input.slug ?? slugify(input.name);
    if (await categoryModel.findBySlug(slug))
      throw ApiError.conflict('Category slug already exists');
    return categoryModel.create({ ...input, slug });
  },
  async update(id, patch) {
    if (!(await categoryModel.findById(id))) throw ApiError.notFound('Category not found');
    return categoryModel.update(id, patch);
  },
};
