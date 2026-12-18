import { Text as NativeText, StyleSheet, type TextProps, type TextStyle } from 'react-native';

export function AppText({ style, ...props }: TextProps) {
  const flattened = StyleSheet.flatten(style) as TextStyle | undefined;
  const weight = Number(flattened?.fontWeight || 400);
  const fontFamily = flattened?.fontFamily || (weight >= 750
    ? 'BeVietnamPro_800ExtraBold'
    : weight >= 550
      ? 'BeVietnamPro_600SemiBold'
      : 'BeVietnamPro_400Regular');
  return <NativeText {...props} style={[{ fontFamily }, style]} />;
}
