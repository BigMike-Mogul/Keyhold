import { router } from 'expo-router';
import { Fragment, type ReactNode } from 'react';
import { Linking, Text, View } from 'react-native';

import { colors, fonts, radius, space } from '@/lib/theme';

// A small renderer for the legal documents bundled in the app. It understands
// the subset of markdown they use: headings, paragraphs, **bold**, [links](url),
// bullet lists, numbered lists and simple tables.

type Block =
  | { kind: 'h'; level: number; text: string }
  | { kind: 'p'; text: string }
  | { kind: 'ul'; items: string[] }
  | { kind: 'ol'; items: string[] }
  | { kind: 'table'; head: string[]; rows: string[][] };

const splitRow = (line: string) =>
  line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());

export function parseMarkdown(src: string): Block[] {
  const lines = src.replace(/\r/g, '').split('\n');
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim() || line.trim() === '---') {
      i++;
      continue;
    }
    const h = /^(#{1,3})\s+(.*)$/.exec(line);
    if (h) {
      blocks.push({ kind: 'h', level: h[1].length, text: h[2] });
      i++;
      continue;
    }
    if (line.trim().startsWith('|')) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        const cells = splitRow(lines[i]);
        if (!cells.every((c) => /^:?-{3,}:?$/.test(c))) rows.push(cells);
        i++;
      }
      blocks.push({ kind: 'table', head: rows[0] ?? [], rows: rows.slice(1) });
      continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*[-*]\s+/, ''));
      blocks.push({ kind: 'ul', items });
      continue;
    }
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*\d+\.\s+/, ''));
      blocks.push({ kind: 'ol', items });
      continue;
    }
    // Paragraph: consecutive plain lines, kept on separate lines (addresses, dates).
    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,3})\s/.test(lines[i]) &&
      !lines[i].trim().startsWith('|') &&
      !/^\s*([-*]|\d+\.)\s+/.test(lines[i])
    ) {
      para.push(lines[i++].trim());
    }
    blocks.push({ kind: 'p', text: para.join('\n') });
  }
  return blocks;
}

function openLink(url: string) {
  if (url.startsWith('/')) router.push(url as never);
  else Linking.openURL(url);
}

/** Renders inline **bold** and [text](url). */
function Inline({ text }: { text: string }) {
  const out: ReactNode[] = [];
  const re = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)]+)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1] !== undefined) {
      out.push(
        <Text key={k++} style={{ fontFamily: fonts.bodySemi, color: colors.text }}>
          <Inline text={m[1]} />
        </Text>,
      );
    } else {
      const url = m[3];
      out.push(
        <Text key={k++} style={{ color: colors.gold, textDecorationLine: 'underline' }} onPress={() => openLink(url)} accessibilityRole="link">
          {m[2]}
        </Text>,
      );
    }
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return <>{out.map((n, idx) => (typeof n === 'string' ? <Fragment key={`t${idx}`}>{n}</Fragment> : n))}</>;
}

const body = { fontFamily: fonts.body, fontSize: 15, lineHeight: 23, color: colors.textMuted } as const;

export function Markdown({ source, onHeading }: { source: string; onHeading?: (title: string, y: number) => void }) {
  const blocks = parseMarkdown(source);
  return (
    <View>
      {blocks.map((b, idx) => {
        switch (b.kind) {
          case 'h':
            return (
              <Text
                key={idx}
                onLayout={b.level === 2 && onHeading ? (e) => onHeading(b.text, e.nativeEvent.layout.y) : undefined}
                accessibilityRole="header"
                style={{
                  fontFamily: b.level === 1 ? fonts.headingBold : fonts.heading,
                  fontSize: b.level === 1 ? 24 : b.level === 2 ? 18 : 16,
                  lineHeight: b.level === 1 ? 30 : 24,
                  color: b.level === 3 ? colors.text : b.level === 2 ? colors.gold : colors.text,
                  marginTop: idx === 0 ? 0 : b.level === 2 ? space.xl : space.lg,
                  marginBottom: space.sm,
                }}
              >
                {b.text}
              </Text>
            );
          case 'p':
            return (
              <Text key={idx} style={[body, { marginBottom: space.md }]}>
                <Inline text={b.text} />
              </Text>
            );
          case 'ul':
          case 'ol':
            return (
              <View key={idx} style={{ marginBottom: space.md, gap: space.sm }}>
                {b.items.map((it, j) => (
                  <View key={j} style={{ flexDirection: 'row', gap: space.sm }}>
                    <Text style={[body, { color: colors.gold, minWidth: 16 }]}>{b.kind === 'ul' ? '•' : `${j + 1}.`}</Text>
                    <Text style={[body, { flex: 1 }]}>
                      <Inline text={it} />
                    </Text>
                  </View>
                ))}
              </View>
            );
          case 'table':
            // Tables are shown as stacked cards so they read well on a phone.
            return (
              <View key={idx} style={{ gap: space.sm, marginBottom: space.md }}>
                {b.rows.map((row, j) => (
                  <View
                    key={j}
                    style={{ backgroundColor: colors.surface, borderRadius: radius.md, padding: space.md, borderWidth: 1, borderColor: colors.border }}
                  >
                    <Text style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: colors.text, marginBottom: 4 }}>
                      <Inline text={row[0] ?? ''} />
                    </Text>
                    {row.slice(1).map((cell, c) => (
                      <Text key={c} style={[body, { fontSize: 14, lineHeight: 21 }]}>
                        {b.head[c + 1] && b.head.length > 2 ? <Text style={{ color: colors.textFaint }}>{b.head[c + 1]}: </Text> : null}
                        <Inline text={cell} />
                      </Text>
                    ))}
                  </View>
                ))}
              </View>
            );
        }
      })}
    </View>
  );
}
