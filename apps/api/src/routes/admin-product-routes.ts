import { Router } from 'express';
import { adminProductListQuerySchema, productInputSchema, type ProductInput, type ProductWriteResponse } from '@under30ss/shared';
import type { AppContext } from '../lib/app-context';
import { notFound } from '../lib/app-error';
import { validateBody } from '../middleware/validate-body-middleware';
import { propagateProductToOutfits } from '../services/product-propagation-service';
import {
  createProduct,
  deleteProduct,
  getProduct,
  getProductByCode,
  getProductUsage,
  listAdminProducts,
  updateProduct,
} from '../services/product-service';

const NOT_FOUND_MESSAGE = 'Không tìm thấy sản phẩm';

/** Product catalogue: list, create, read, update, delete, by-code lookup and usage. */
export const createAdminProductRoutes = ({ env, revalidate }: AppContext): Router => {
  const router = Router();

  router.get('/', async (req, res) => {
    res.json(await listAdminProducts(adminProductListQuerySchema.parse(req.query), env));
  });

  router.post('/', validateBody(productInputSchema), async (req, res) => {
    const product = await createProduct(req.body as ProductInput);
    const propagated = await propagateProductToOutfits(product, revalidate);
    const body: ProductWriteResponse = { product, propagatedOutfits: propagated.length };
    res.status(201).json(body);
  });

  router.get('/by-code/:code', async (req, res) => {
    const product = await getProductByCode(String(req.params.code));
    if (!product) throw notFound(NOT_FOUND_MESSAGE);
    res.json(product);
  });

  router.get('/:id', async (req, res) => {
    const product = await getProduct(String(req.params.id));
    if (!product) throw notFound(NOT_FOUND_MESSAGE);
    res.json(product);
  });

  router.get('/:id/usage', async (req, res) => {
    const usage = await getProductUsage(String(req.params.id));
    if (!usage) throw notFound(NOT_FOUND_MESSAGE);
    res.json(usage);
  });

  router.put('/:id', validateBody(productInputSchema), async (req, res) => {
    const product = await updateProduct(String(req.params.id), req.body as ProductInput);
    if (!product) throw notFound(NOT_FOUND_MESSAGE);
    const propagated = await propagateProductToOutfits(product, revalidate);
    const body: ProductWriteResponse = { product, propagatedOutfits: propagated.length };
    res.json(body);
  });

  router.delete('/:id', async (req, res) => {
    if (!(await deleteProduct(String(req.params.id)))) throw notFound(NOT_FOUND_MESSAGE);
    res.status(204).end();
  });

  return router;
};
