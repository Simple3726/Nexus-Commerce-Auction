import { searchProducts } from '../api/catalog';

/**
 * Fetches up to 4 related products for a given product by categoryId or categoryName,
 * backfilling with newest catalog items when fewer than 4 matches are returned.
 */
export async function fetchRelatedProductsFor(currentProduct) {
  if (!currentProduct?.id) return [];

  const currentId = currentProduct?.id;
  const categoryId = currentProduct?.category?.id || currentProduct?.categoryId;
  const categoryName =
    typeof currentProduct?.category === 'string'
      ? currentProduct.category
      : currentProduct?.category?.name;

  const searchParams = { limit: 8 };
  if (
    categoryId &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(categoryId)
  ) {
    searchParams.categoryId = categoryId;
  } else if (categoryName) {
    searchParams.q = categoryName;
  }

  const res = await searchProducts(searchParams);
  const rawItems = res?.data?.items || res?.items || [];

  let filtered = rawItems.filter((p) => String(p.id) !== String(currentId));

  if (filtered.length < 4) {
    const generalRes = await searchProducts({ limit: 8, sort: 'newest' });
    const generalItems = generalRes?.data?.items || generalRes?.items || [];
    const additional = generalItems.filter(
      (p) =>
        String(p.id) !== String(currentId) &&
        !filtered.some((item) => String(item.id) === String(p.id))
    );
    filtered = [...filtered, ...additional];
  }

  return filtered.slice(0, 4);
}

