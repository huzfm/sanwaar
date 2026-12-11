import { Badge } from '@/components/ui/badge';
import { humanize, statusVariant } from '@/lib/format';

export function StatusBadge({ status }) {
  if (!status) return null;
  return <Badge variant={statusVariant(status)}>{humanize(status)}</Badge>;
}
