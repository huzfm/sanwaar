import { CollectionHeading } from '@/components/site/collection-heading';
import { section } from '@/lib/utils';
import { Suspense } from 'react';
import { getCategories, getCities } from '@/lib/server-api';
import { ShopBrowser } from './shop-browser';
import { ProductGridSkeleton } from './skeleton';

export const metadata = {
  title: 'Shop bridal wear',
  description:
    'Browse verified lehengas, sherwanis, sarees and more to buy or rent for your wedding.',
  alternates: { canonical: '/shop' },
};

export default async function ShopPage() {
  const [categories, cities] = await Promise.all([getCategories(), getCities()]);
  return (
    <div className={section}>
      <CollectionHeading
        title="The collection"
        description="Explore bridal wear by occasion, colour and size. Choose a piece to buy or rent."
        section="Shop"
      />
      <Suspense fallback={<ProductGridSkeleton />}>
        <ShopBrowser categories={categories} cities={cities} />
      </Suspense>
    </div>
  );
}
