import { Path, Svg } from 'react-native-svg';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/app-text';

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <View style={styles.lockup} accessibilityRole="image" accessibilityLabel={'Tr\u1ecd Vui'}>
      <View style={styles.mark}>
        <Svg width={32} height={32} viewBox="0 0 48 48">
          <Path d="M7 22.5 24 8l17 14.5v17H7z" fill="#fff8e9" opacity={0.12} />
          <Path d="M7 22.5 24 8l17 14.5M13 20v19h22V20" fill="none" stroke="#fff8e9" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />
          <Path d="M20 39V27h8v12M34 11h5v7" fill="none" stroke="#fff8e9" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />
          <Path d="m38 4 1.6 3.4L43 9l-3.4 1.6L38 14l-1.6-3.4L33 9l3.4-1.6z" fill="#d4a957" />
        </Svg>
      </View>
      {!compact ? (
        <View style={styles.wordmarkWrap}>
          <Text style={styles.wordmark}>{'Tr\u1ecd'}<Text style={styles.accent}>Vui</Text></Text>
          <Text style={styles.registered}>{'\u00ae'}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  lockup: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  mark: {
    width: 42,
    height: 42,
    borderRadius: 15,
    borderBottomLeftRadius: 6,
    backgroundColor: '#285e47',
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '-3deg' }],
    elevation: 3,
    shadowColor: '#203e30',
    shadowOpacity: 0.2,
    shadowRadius: 7,
    shadowOffset: { width: 0, height: 3 },
  },
  wordmarkWrap: { position: 'relative', height: 42, justifyContent: 'center', paddingRight: 8, overflow: 'visible' },
  wordmark: { color: '#285e47', fontSize: 31, lineHeight: 40, fontWeight: '800', fontFamily: 'BeVietnamPro_800ExtraBold', letterSpacing: -1.2, includeFontPadding: true },
  accent: { color: '#b77b38', fontWeight: '600', fontFamily: 'BeVietnamPro_600SemiBold' },
  registered: { color: '#b77b38', fontSize: 9, lineHeight: 12, fontWeight: '600', fontFamily: 'BeVietnamPro_600SemiBold', position: 'absolute', top: 2, right: 0 },
});
