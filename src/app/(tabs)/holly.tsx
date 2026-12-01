import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from 'react-native';

import { ErrorNote, IconButton, Muted, Row } from '@/components/ui';
import { useChat, useClearChat, useSendChat } from '@/lib/api';
import { colors, fonts, radius, space } from '@/lib/theme';
import type { ChatMessage } from '@/lib/types';

const SUGGESTIONS = [
  "What's my cash flow this month?",
  'Which leases end in the next 90 days?',
  'What maintenance is coming up?',
  'Which property earns the most?',
  'How do I handle a tenant who pays late?',
];

export default function Holly() {
  const chat = useChat();
  const send = useSendChat();
  const clear = useClearChat();
  const [text, setText] = useState('');
  const list = useRef<FlatList<ChatMessage>>(null);
  const messages = chat.data ?? [];

  useEffect(() => {
    if (messages.length) setTimeout(() => list.current?.scrollToEnd({ animated: true }), 50);
  }, [messages.length, send.isPending]);

  function submit(value = text) {
    const message = value.trim();
    if (!message || send.isPending) return;
    setText('');
    send.mutate(message);
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={100}>
      {messages.length === 0 && !chat.isLoading ? (
        <View style={{ flex: 1, padding: space.lg, justifyContent: 'center' }}>
          <View style={{ alignItems: 'center', marginBottom: space.xl }}>
            <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: colors.goldSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="sparkles" size={32} color={colors.gold} />
            </View>
            <Text style={{ color: colors.text, fontFamily: fonts.headingBold, fontSize: 24, marginTop: space.lg }}>Hi, I&apos;m Holly</Text>
            <Muted style={{ textAlign: 'center', marginTop: space.sm }}>
              Ask me about your properties, leases, money or maintenance. I can see your Keyhold data, so my answers are about your portfolio.
            </Muted>
          </View>
          {SUGGESTIONS.map((s) => (
            <Pressable
              key={s}
              accessibilityRole="button"
              onPress={() => submit(s)}
              style={({ pressed }) => ({
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: radius.md,
                padding: space.md,
                marginBottom: space.sm,
                backgroundColor: pressed ? colors.surfaceAlt : colors.surface,
              })}
            >
              <Text style={{ color: colors.text, fontFamily: fonts.body }}>{s}</Text>
            </Pressable>
          ))}
          <Pressable accessibilityRole="button" onPress={() => router.push('/diagnosis/new')} style={{ marginTop: space.md, alignItems: 'center' }}>
            <Text style={{ color: colors.gold, fontFamily: fonts.bodyMedium }}>Have a photo of a problem? Diagnose it →</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          ref={list}
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: space.lg, gap: space.md }}
          ListHeaderComponent={
            messages.length > 0 ? (
              <Row style={{ justifyContent: 'flex-end' }}>
                <IconButton
                  icon="trash-outline"
                  label="Clear conversation"
                  color={colors.textMuted}
                  onPress={() =>
                    Alert.alert('Clear conversation?', 'This deletes your chat history with Holly.', [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Clear', style: 'destructive', onPress: () => clear.mutate() },
                    ])
                  }
                />
              </Row>
            ) : undefined
          }
          renderItem={({ item }) => <Bubble message={item} />}
          ListFooterComponent={
            send.isPending ? (
              <View style={{ alignSelf: 'flex-start', backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.md }}>
                <Muted>Holly is thinking…</Muted>
              </View>
            ) : undefined
          }
        />
      )}
      <View style={{ paddingHorizontal: space.lg }}>
        <ErrorNote error={send.error} />
      </View>
      <Row
        style={{ padding: space.md, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.bg, alignItems: 'flex-end' }}
        gap={space.sm}
      >
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Ask Holly…"
          placeholderTextColor={colors.textFaint}
          selectionColor={colors.gold}
          multiline
          accessibilityLabel="Message Holly"
          style={{
            flex: 1,
            maxHeight: 120,
            minHeight: 44,
            backgroundColor: colors.surface,
            borderRadius: 22,
            borderWidth: 1,
            borderColor: colors.border,
            paddingHorizontal: space.lg,
            paddingTop: 12,
            paddingBottom: 12,
            color: colors.text,
            fontFamily: fonts.body,
            fontSize: 16,
          }}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Send"
          onPress={() => submit()}
          disabled={!text.trim() || send.isPending}
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            backgroundColor: text.trim() ? colors.gold : colors.surfaceAlt,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="arrow-up" size={22} color={text.trim() ? colors.bg : colors.textFaint} />
        </Pressable>
      </Row>
    </KeyboardAvoidingView>
  );
}

function Bubble({ message }: { message: ChatMessage }) {
  const mine = message.role === 'user';
  return (
    <View
      style={{
        alignSelf: mine ? 'flex-end' : 'flex-start',
        maxWidth: '85%',
        backgroundColor: mine ? colors.gold : colors.surface,
        borderRadius: radius.lg,
        borderBottomRightRadius: mine ? 4 : radius.lg,
        borderBottomLeftRadius: mine ? radius.lg : 4,
        paddingHorizontal: space.md,
        paddingVertical: space.sm + 2,
        borderWidth: mine ? 0 : 1,
        borderColor: colors.border,
      }}
    >
      <Text selectable style={{ color: mine ? colors.bg : colors.text, fontFamily: fonts.body, fontSize: 15, lineHeight: 22 }}>
        {message.content}
      </Text>
    </View>
  );
}
