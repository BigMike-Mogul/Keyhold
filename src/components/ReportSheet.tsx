import { Alert } from 'react-native';

import { useReport } from '@/lib/community';

import { BottomSheet, ListRow } from './ui';

const REASONS = [
  { value: 'spam', label: 'Spam or advertising in the wrong place' },
  { value: 'scam', label: 'Scam or fraud' },
  { value: 'harassment', label: 'Harassment or bullying' },
  { value: 'offensive', label: 'Hateful or offensive' },
  { value: 'other', label: 'Something else' },
];

export function ReportSheet({
  target,
  onClose,
}: {
  target: { post_id?: string; comment_id?: string } | null;
  onClose: () => void;
}) {
  const report = useReport();
  return (
    <BottomSheet visible={!!target} onClose={onClose} title="Why are you reporting this?">
      {REASONS.map((r) => (
        <ListRow
          key={r.value}
          icon="flag"
          title={r.label}
          onPress={async () => {
            if (!target) return;
            onClose();
            try {
              await report.mutateAsync({ ...target, reason: r.value });
              Alert.alert('Thanks for reporting', 'Our team will review it. You can also block this member so you no longer see their posts.');
            } catch (e) {
              Alert.alert('Could not send report', e instanceof Error ? e.message : '');
            }
          }}
        />
      ))}
    </BottomSheet>
  );
}
