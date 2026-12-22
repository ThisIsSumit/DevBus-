import { RefreshControl } from 'react-native';

import { colors } from '@/theme/tokens';

/** Pull to refresh, in the app's colours. Pass what usePullToRefresh returns. */
export function refreshControl({
  refreshing,
  onRefresh,
  offset,
}: {
  refreshing: boolean;
  onRefresh: () => void;
  /** Where the spinner appears, below a header drawn over the list. */
  offset?: number;
}) {
  return (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={onRefresh}
      colors={[colors.pine]}
      tintColor={colors.pine}
      progressBackgroundColor={colors.surface}
      progressViewOffset={offset}
    />
  );
}
