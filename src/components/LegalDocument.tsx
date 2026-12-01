import { Stack } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, Share, Text, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Markdown } from '@/components/Markdown';
import { BottomSheet, IconButton } from '@/components/ui';
import { colors, fonts, space } from '@/lib/theme';

/** A full-screen, scrollable legal document with a jump-to-section menu. */
export function LegalDocument({ title, source }: { title: string; source: string }) {
  const insets = useSafeAreaInsets();
  const scroller = useRef<ScrollViewInstance>(null);
  const [sections, setSections] = useState<Record<string, number>>({});
  const [open, setOpen] = useState(false);
  const names = Object.keys(sections);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Stack.Screen
        options={{
          title,
          headerRight: () => (
            <View style={{ flexDirection: 'row' }}>
              <IconButton icon="list" label="Contents" color={colors.gold} onPress={() => setOpen(true)} />
              <IconButton
                icon="share-outline"
                label="Share"
                color={colors.gold}
                onPress={() => Share.share({ title, message: source.replace(/\*\*/g, '') }).catch(() => {})}
              />
            </View>
          ),
        }}
      />
      <ScrollView ref={scroller} contentContainerStyle={{ padding: space.lg, paddingBottom: insets.bottom + space.xxl }}>
        <Markdown
          source={source}
          onHeading={(name, y) => setSections((s) => (s[name] === y ? s : { ...s, [name]: y }))}
        />
      </ScrollView>
      <BottomSheet visible={open} onClose={() => setOpen(false)} title="Contents">
        <ScrollView style={{ maxHeight: 420 }}>
          {names.map((name) => (
            <Pressable
              key={name}
              onPress={() => {
                setOpen(false);
                scroller.current?.scrollTo({ y: Math.max(0, sections[name] - space.md), animated: true });
              }}
              style={({ pressed }) => ({ paddingVertical: space.md, opacity: pressed ? 0.6 : 1 })}
              accessibilityRole="button"
            >
              <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.text }}>{name}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </BottomSheet>
    </View>
  );
}
