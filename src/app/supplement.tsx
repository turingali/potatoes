import { useLocalSearchParams } from 'expo-router';

import { describeError } from '@/api/client';
import { useGetSupplement, useGetSupplementCatalog } from '@/api/generated/endpoints';
import { ErrorSheet, LoadingSheet } from '@/components/sheet-states';
import { SupplementEditor } from '@/components/supplement-editor/supplement-editor';
import { emptySupplementForm, supplementToForm } from '@/lib/supplements';

/**
 * Supplement sheet.
 *   (no params)  add a supplement
 *   ?id=         edit one
 */
export default function SupplementScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const title = id ? 'Edit supplement' : 'Add supplement';

  const catalog = useGetSupplementCatalog({ query: { staleTime: 60 * 60 * 1000 } });
  const supplement = useGetSupplement(id ?? '', { query: { enabled: !!id } });

  if (catalog.isPending || (id && supplement.isPending)) return <LoadingSheet title={title} />;
  if (catalog.isError) {
    return <ErrorSheet title={title} message={describeError(catalog.error)} retry={catalog.refetch} />;
  }
  if (id && supplement.isError) {
    return (
      <ErrorSheet title={title} message={describeError(supplement.error)} retry={supplement.refetch} />
    );
  }

  const categories = catalog.data.categories;
  if (id && supplement.data) {
    return (
      <SupplementEditor
        key={supplement.data.id}
        categories={categories}
        supplement={supplement.data}
        initial={supplementToForm(supplement.data)}
      />
    );
  }
  return <SupplementEditor categories={categories} initial={emptySupplementForm(categories[0])} />;
}
