/**
 * When the extract was read (`GameProfile.readAt`, an ISO string the extension stamps): dimmed text in a short local
 * format, the full time in the title. An empty or unreadable stamp says nothing (rule 15: nothing without value).
 */
import { Text } from '@mantine/core';

const SHORT = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const FULL = new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeStyle: 'long' });

export function ExtractDate({ readAt }: { readAt: string }) {
  const at = new Date(readAt);
  if (readAt === '' || Number.isNaN(at.getTime())) return null;
  return (
    <Text span size="xs" c="dimmed" data-testid="extract-date" title={`Extract read ${FULL.format(at)}`}>
      {SHORT.format(at)}
    </Text>
  );
}
