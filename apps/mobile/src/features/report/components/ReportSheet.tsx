import type { Fullness, ReportType } from '@devbus/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { FadeRise, PopIn } from '@/components/motion';
import { BottomSheet, Button, Icon, type BottomSheetHandle, type IconName } from '@/components/ui';
import { haptics } from '@/lib/haptics';
import { typeFor } from '@/theme/hindi';
import { colors, radii, space, type } from '@/theme/tokens';

import { Text } from '@/components/ui/Text';
import { runningShare } from '@/features/sharing/share';
import { endSharing } from '@/features/sharing/sharing';

import { sendReport } from '../outbox';
import { laterMessage, thanksMessage } from '../thanks';

import { FullnessOption, ReportOption } from './ReportOption';

const OPTIONS: { type: ReportType; icon: IconName }[] = [
  { type: 'crowded', icon: 'people' },
  { type: 'breakdown', icon: 'wrench' },
  { type: 'cancelled', icon: 'ban' },
  { type: 'wrong_bus', icon: 'question' },
];
const FULLNESS: Fullness[] = ['seatsFree', 'standing', 'packed'];

type ReportSheetProps = {
  ref: Ref<BottomSheetHandle>;
  tripId: string;
  /** Where the bus comes from: "Una". */
  town: string;
};

export function ReportSheet({ ref, tripId, town }: ReportSheetProps) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const sheet = useRef<BottomSheetHandle>(null);
  const [picked, setPicked] = useState<ReportType>();
  const [fullness, setFullness] = useState<Fullness>();

  const { mutate, reset, data, isPending, isError, isSuccess } = useMutation({
    mutationFn: sendReport,
    // Without a network the report waits on the phone: see sendReport.
    networkMode: 'always',
    onSuccess: (result, report) => {
      haptics.success();
      // The live bus screen says how full it is, or that it is gone.
      if (result) void client.invalidateQueries({ queryKey: ['liveBuses'] });
      // The server took the rider off this bus: the phone stops sharing it too.
      if (report.type === 'wrong_bus' && runningShare()?.tripId === report.tripId) {
        void endSharing('rider');
      }
    },
  });

  const crowded = picked === 'crowded';
  const ready = picked !== undefined && (!crowded || fullness !== undefined);
  const send = () => {
    if (picked) mutate({ tripId, type: picked, fullness: (crowded && fullness) || null });
  };

  // As the badge on the bus says it.
  const label =
    picked === 'breakdown'
      ? t('report.badge.breakdown')
      : [
          picked && t(`report.type.${picked}`),
          crowded && fullness && t(`report.fullness.${fullness}`),
        ]
          .filter(Boolean)
          .join(' · ');
  const howFull = t('report.howFull');
  const failed = t('report.failed');

  return (
    <BottomSheet
      ref={(handle) => {
        sheet.current = handle;
        if (typeof ref === 'function') ref(handle);
        else if (ref) ref.current = handle;
      }}
      title={isSuccess ? undefined : t('report.title')}
      subtitle={t('report.subtitle', { town })}
      longSubtitle
      onClose={() => {
        setPicked(undefined);
        setFullness(undefined);
        reset();
      }}
    >
      {isSuccess && picked ? (
        <Thanks
          message={data ? thanksMessage(t, picked, label, data) : laterMessage(t, picked)}
          onDone={() => sheet.current?.close()}
        />
      ) : (
        <View style={styles.form}>
          <View accessibilityRole="radiogroup" style={styles.options}>
            {OPTIONS.map((option) => (
              <ReportOption
                key={option.type}
                icon={option.icon}
                label={t(`report.type.${option.type}`)}
                selected={option.type === picked}
                onSelect={() => setPicked(option.type)}
              />
            ))}
          </View>
          {crowded ? (
            <FadeRise style={styles.fullness}>
              <Text style={[typeFor(type.subtitleStrong, howFull), styles.ink]}>{howFull}</Text>
              <View
                accessibilityRole="radiogroup"
                accessibilityLabel={howFull}
                style={styles.chips}
              >
                {FULLNESS.map((value) => (
                  <FullnessOption
                    key={value}
                    label={t(`report.fullness.${value}`)}
                    selected={value === fullness}
                    onSelect={() => setFullness(value)}
                  />
                ))}
              </View>
            </FadeRise>
          ) : null}
          {isError ? (
            <Text
              accessibilityLiveRegion="assertive"
              style={[typeFor(type.subtitle, failed), styles.failed]}
            >
              {failed}
            </Text>
          ) : null}
          <Button
            label={t('report.send')}
            disabled={!ready || isPending}
            onPress={send}
            style={styles.send}
          />
        </View>
      )}
    </BottomSheet>
  );
}

function Thanks({ message, onDone }: { message: string; onDone: () => void }) {
  const { t } = useTranslation();
  const title = t('report.thanks');
  return (
    <View style={styles.thanks}>
      <PopIn style={styles.circle}>
        <Icon name="thumbsUp" size={44} color={colors.ink} />
      </PopIn>
      <View accessible accessibilityLiveRegion="polite" style={styles.thanksText}>
        <Text style={[typeFor(type.headline, title), styles.thanksTitle]}>{title}</Text>
        <Text style={[typeFor(type.message, message), styles.thanksDetail]}>{message}</Text>
      </View>
      <Button label={t('report.done')} variant="dark" onPress={onDone} />
    </View>
  );
}

const styles = StyleSheet.create({
  ink: { color: colors.ink },
  form: { marginTop: -1 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  fullness: { gap: 7, marginTop: 15 },
  chips: { flexDirection: 'row', gap: space[2] },
  failed: { marginTop: space[3], color: colors.signalText },
  send: { minHeight: 58, marginTop: space[4] },
  thanks: { paddingTop: 17, paddingBottom: space[1] },
  circle: {
    width: 84,
    height: 84,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
    backgroundColor: colors.saffron,
  },
  thanksText: { gap: space[3], marginTop: 13, marginBottom: 23 },
  thanksTitle: { letterSpacing: 0, color: colors.ink, textAlign: 'center' },
  thanksDetail: { color: colors.soft, textAlign: 'center' },
});
