'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { SimpleForm } from '@/components/admin/simple-form';

const OCCASIONS = 'Wedding, Nikah, Reception, Engagement, Mehndi, Haldi';

/** Converts a "size, bust, waist" style table to the size chart JSON and back. */
export const chartToText = (c) =>
  c?.rows?.length
    ? [Object.keys(c.rows[0]).join(', '), ...c.rows.map((r) => Object.values(r).join(', '))].join(
        '\n',
      )
    : 'size, bust, waist, length\nS, 34, 28, 42\nM, 36, 30, 42';
function textToChart(t) {
  const lines = t
    .split('\n')
    .map((l) => l.split(',').map((x) => x.trim()))
    .filter((l) => l[0]);
  if (lines.length < 2) return undefined;
  const [head, ...rows] = lines;
  return {
    unit: 'in',
    rows: rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? '']))),
  };
}

export function ProductForm({ initial, onSubmit, submitting, errors }) {
  const { data: categories = [] } = useQuery({
    queryKey: ['categories-public'],
    queryFn: () => api('/categories'),
    staleTime: 3600_000,
  });
  return (
    <SimpleForm
      initial={{
        ...initial,
        sizeChartText: chartToText(initial?.sizeChart),
        rentalDurations: initial?.rentalDurations?.map(String),
      }}
      errors={errors}
      submitting={submitting}
      submitLabel={initial?.id ? 'Save changes' : 'Create draft'}
      fields={[
        {
          section: 'Garment details',
          name: 'title',
          label: 'Title',
          required: true,
          wide: true,
          hint: 'Describe the piece. No shop names or phone numbers.',
        },
        {
          name: 'categoryId',
          label: 'Category',
          type: 'select',
          required: true,
          options: categories.map((c) => [c.id, c.name]),
        },
        {
          name: 'mode',
          label: 'Listing type',
          type: 'select',
          required: true,
          options: [
            ['RENT', 'Rent only'],
            ['BUY', 'Sell only'],
            ['BOTH', 'Rent or sell'],
          ],
        },
        {
          name: 'condition',
          label: 'Condition',
          type: 'select',
          required: true,
          options: [
            ['NEW', 'New'],
            ['LIKE_NEW', 'Like new'],
            ['USED', 'Used'],
          ],
        },
        {
          name: 'gender',
          label: 'For',
          type: 'select',
          options: [
            ['WOMEN', 'Women'],
            ['MEN', 'Men'],
            ['UNISEX', 'Unisex'],
          ],
        },
        { name: 'color', label: 'Main colour', required: true },
        { name: 'fabric', label: 'Fabric' },
        { name: 'work', label: 'Work / embroidery' },
        { name: 'occasions', label: 'Occasions', type: 'csv', placeholder: OCCASIONS },
        {
          section: 'Pricing and rental terms',
          name: 'salePricePaise',
          label: 'Sale price (₹)',
          type: 'rupees',
        },
        { name: 'rentPricePaise', label: 'Rent price (₹)', type: 'rupees' },
        { name: 'rentPeriodDays', label: 'Rent price covers (days)', type: 'number' },
        {
          name: 'rentalDurations',
          label: 'Rental lengths offered (days)',
          type: 'csv',
          placeholder: '3, 5, 7',
        },
        { name: 'securityDepositPaise', label: 'Refundable deposit (₹)', type: 'rupees' },
        { name: 'cleaningBufferDays', label: 'Cleaning days between rentals', type: 'number' },
        {
          section: 'Description and fit',
          name: 'description',
          label: 'Description',
          type: 'textarea',
          required: true,
        },
        { name: 'alterationRules', label: 'Alteration rules', type: 'textarea' },
        {
          name: 'sizeChartText',
          label: 'Size chart (inches)',
          type: 'textarea',
          hint: 'First line is the header. One size per line.',
        },
      ]}
      onSubmit={({ sizeChartText, rentalDurations, ...v }) =>
        onSubmit({
          ...v,
          sizeChart: sizeChartText ? textToChart(sizeChartText) : undefined,
          rentalDurations: rentalDurations?.map(Number).filter(Boolean),
        })
      }
    />
  );
}
