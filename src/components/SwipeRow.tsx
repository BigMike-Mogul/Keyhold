import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState, type ReactNode } from 'react';
import { Animated, PanResponder, Text, View } from 'react-native';

import { success } from '@/lib/haptics';
import { colors, fonts, radius, space } from '@/lib/theme';

import type { IconName } from './ui';

const TRIGGER = 90;

/** Swipe left to run an action (e.g. mark rent paid). Uses only built-in React Native animation. */
export function SwipeRow({
  children,
  onSwipe,
  label,
  icon = 'checkmark-circle',
  color = colors.green,
  enabled = true,
}: {
  children: ReactNode;
  onSwipe: () => void;
  label: string;
  icon?: IconName;
  color?: string;
  enabled?: boolean;
}) {
  const [x] = useState(() => new Animated.Value(0));
  const pan = useMemo(
    () =>
      PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => enabled && Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderMove: (_e, g) => x.setValue(Math.min(0, g.dx)),
      onPanResponderRelease: (_e, g) => {
        if (g.dx < -TRIGGER) {
          success();
          Animated.timing(x, { toValue: -400, duration: 180, useNativeDriver: true }).start(() => {
            onSwipe();
            x.setValue(0);
          });
        } else {
          Animated.spring(x, { toValue: 0, useNativeDriver: true }).start();
        }
      },
      onPanResponderTerminate: () => Animated.spring(x, { toValue: 0, useNativeDriver: true }).start(),
      }),
    [enabled, onSwipe, x],
  );

  return (
    <View style={{ marginBottom: space.sm }}>
      {enabled && (
        <View
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: 0,
            right: 0,
            backgroundColor: color,
            borderRadius: radius.lg,
            alignItems: 'flex-end',
            justifyContent: 'center',
            paddingRight: space.xl,
          }}
        >
          <Ionicons name={icon} size={24} color={colors.bg} />
          <Text style={{ color: colors.bg, fontFamily: fonts.bodySemi, fontSize: 12 }}>{label}</Text>
        </View>
      )}
      <Animated.View style={{ transform: [{ translateX: x }] }} {...pan.panHandlers}>
        {children}
      </Animated.View>
    </View>
  );
}
