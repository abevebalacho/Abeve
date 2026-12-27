import { formatDate, type ItemRepository } from '@repo/shared';
import {
  Button,
  EmptyState,
  ErrorState,
  ItemCard,
  List,
  Loading,
  Message,
  spacing,
} from '@repo/ui/native';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { PageTitle } from './page';
import { usePreferences } from './preferences';
import { useLoad } from './use-load';

interface ItemListScreenProps {
  repository: ItemRepository;
  isSampleData: boolean;
  onNew: () => void;
  /** Grows every time the person comes back to this screen. */
  visit?: number;
}

export function ItemListScreen({ repository, isSampleData, onNew, visit }: ItemListScreenProps) {
  const { t, locale } = usePreferences();
  const load = useCallback(() => repository.list(), [repository]);
  const { data: items, status, retry } = useLoad(load, visit);

  return (
    <List
      empty={items !== null && <EmptyState text={t('items.empty')} />}
      entries={items ?? []}
      header={
        <>
          <PageTitle>{t('items.title')}</PageTitle>
          <View style={styles.above}>
            {isSampleData && <Message>{t('status.sampleData')}</Message>}
            <Button kind="main" label={t('items.new')} onPress={onNew} />
            {status === 'loading' && <Loading label={t('status.loading')} />}
            {status === 'failed' && (
              <ErrorState
                onRetry={retry}
                retryLabel={t('action.retry')}
                text={t('status.loadFailed')}
              />
            )}
          </View>
        </>
      }
      keyOf={(item) => item.id}
      renderEntry={(item) => (
        <ItemCard subtitle={formatDate(locale, item.createdAt)} title={item.title} />
      )}
    />
  );
}

const styles = StyleSheet.create({
  above: {
    gap: spacing.medium,
    paddingBottom: spacing.small,
    paddingHorizontal: spacing.page,
    paddingTop: spacing.medium,
  },
});
