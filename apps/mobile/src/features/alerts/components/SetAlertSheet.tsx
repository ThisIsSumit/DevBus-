import { useRef, useState, type Ref } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg from 'react-native-svg';

import { DrawPath, PopIn } from '@/components/motion';
import { BottomSheet, Button, Switch, type BottomSheetHandle } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { useNowUntil } from '@/hooks/useNowUntil';
import { haptics } from '@/lib/haptics';
import { formatClock } from '@/lib/time';
import { typeFor } from '@/theme/hindi';
import { durations } from '@/theme/motion';
import { colors, fonts, minTouchTarget, radii, space, type } from '@/theme/tokens';

import { askToNotify } from '../access';
import { ALERT_MINUTES, suggestedMinutes } from '../savedAlert';
import { setTripAlert, useTripAlert } from '../tripAlerts';

import { MinutesOption } from './MinutesOption';

const MINUTE = 60_000;
/** The check of the icon set, drawn large. */
const CHECK = 'm5.5 12.6 4.2 4.2 8.8-9';

type SetAlertSheetProps = {
  ref: Ref<BottomSheetHandle>;
  tripId: string;
  routeId: string;
  stopId: string;
  stopName: string;
  /** "From Una" */
  busTitle: string;
  /** When the bus reaches that stop, in milliseconds since 1970. */
  time: number;
};

export function SetAlertSheet({ ref, stopName, busTitle, time, ...place }: SetAlertSheetProps) {
  const { t } = useTranslation();
  const sheet = useRef<BottomSheetHandle>(null);
  const alert = useTripAlert(place.tripId, place.stopId);
  const now = useNowUntil(time, MINUTE);
  // Undefined until touched, so the sheet opens with what is already set.
  const [picked, setPicked] = useState<number>();
  const [late, setLate] = useState<boolean>();
  const [confirmed, setConfirmed] = useState(false);

  const minutes = picked ?? alert?.minutesBefore ?? suggestedMinutes(time, now);
  const tellIfLate = late ?? alert?.tellIfLate ?? true;
  const buzzAt = time - minutes * MINUTE;
  const clock = formatClock(buzzAt);
  const tooLate = now >= buzzAt;

  const confirm = () => {
    haptics.success();
    setTripAlert({ ...place, minutesBefore: minutes, tellIfLate });
    setConfirmed(true);
    askToNotify();
  };
  const reset = () => {
    setPicked(undefined);
    setLate(undefined);
    setConfirmed(false);
  };

  const lateTitle = t('setAlert.late');
  const lateDetail = t('setAlert.lateDetail');

  return (
    <BottomSheet
      ref={(handle) => {
        sheet.current = handle;
        if (typeof ref === 'function') ref(handle);
        else if (ref) ref.current = handle;
      }}
      title={confirmed ? undefined : t('setAlert.title')}
      subtitle={t('setAlert.subtitle', {
        bus: busTitle,
        stop: stopName,
        clock: formatClock(time),
      })}
      onClose={reset}
    >
      {confirmed ? (
        <AlertSet
          clock={clock}
          minutes={minutes}
          stopName={stopName}
          onDone={() => sheet.current?.close()}
          onChange={() => setConfirmed(false)}
        />
      ) : (
        <View style={styles.form}>
          <View accessibilityRole="radiogroup" style={styles.options}>
            {ALERT_MINUTES.map((option) => (
              <MinutesOption
                key={option}
                minutes={option}
                selected={option === minutes}
                onSelect={() => setPicked(option)}
              />
            ))}
          </View>
          <View style={styles.late}>
            <View style={styles.lateText}>
              <Text style={[typeFor(type.item, lateTitle), styles.ink]}>{lateTitle}</Text>
              <Text style={[typeFor(type.meta, lateDetail), styles.muted]}>{lateDetail}</Text>
            </View>
            <Switch value={tellIfLate} onValueChange={setLate} accessibilityLabel={lateTitle} />
          </View>
          <Button
            label={
              tooLate ? t('bus.alertTooLate', { n: minutes }) : t('setAlert.confirm', { clock })
            }
            // Says why, so it stays readable instead of fading.
            variant={tooLate ? 'secondary' : 'primary'}
            disabled={tooLate}
            onPress={confirm}
            style={[styles.confirm, tooLate && styles.tooLate]}
          />
        </View>
      )}
    </BottomSheet>
  );
}

type AlertSetProps = {
  clock: string;
  minutes: number;
  stopName: string;
  onDone: () => void;
  onChange: () => void;
};

function AlertSet({ clock, minutes, stopName, onDone, onChange }: AlertSetProps) {
  const { t } = useTranslation();
  const title = t('setAlert.set');
  const change = t('setAlert.change');
  return (
    <View style={styles.set}>
      <PopIn style={styles.circle}>
        <Svg width={45} height={45} viewBox="0 0 24 24">
          <DrawPath
            d={CHECK}
            delay={durations.popOut}
            duration={durations.enter}
            stroke={colors.surface}
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </PopIn>
      <View accessible accessibilityLiveRegion="polite" style={styles.setText}>
        <Text style={[typeFor(type.headline, title), styles.setTitle]}>{title}</Text>
        <Text style={[typeFor(type.message, title), styles.setDetail]}>
          <Trans
            i18nKey="setAlert.setDetail"
            values={{ clock, n: minutes, stop: stopName }}
            components={{ b: <Text style={styles.bold} /> }}
          />
        </Text>
      </View>
      <Button label={t('setAlert.done')} variant="dark" onPress={onDone} />
      <Pressable
        accessibilityRole="button"
        onPress={onChange}
        style={({ pressed }) => [styles.change, pressed && styles.pressed]}
      >
        <Text style={[typeFor(type.buttonSmall, change), styles.changeText]}>{change}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  ink: { color: colors.ink },
  muted: { color: colors.muted },
  form: { gap: 18 },
  options: { flexDirection: 'row', gap: space[2] },
  late: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingVertical: space[3],
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  lateText: { flex: 1 },
  confirm: { minHeight: 58 },
  tooLate: { opacity: 1 },
  set: { paddingTop: 19, paddingBottom: 1 },
  circle: {
    width: 84,
    height: 84,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
    backgroundColor: colors.pine,
  },
  setText: { gap: space[3], marginTop: 13, marginBottom: 23 },
  setTitle: { letterSpacing: 0, color: colors.ink, textAlign: 'center' },
  setDetail: { color: colors.soft, textAlign: 'center' },
  bold: { fontFamily: fonts.bold },
  change: {
    minHeight: minTouchTarget,
    alignSelf: 'center',
    justifyContent: 'center',
    marginTop: 11,
    paddingHorizontal: space[4],
  },
  changeText: { color: colors.pine },
  pressed: { opacity: 0.6 },
});
