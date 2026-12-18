import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { useEffect } from 'react';
import { router } from 'expo-router';
import { useColorScheme, View } from 'react-native';
import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';
import { AuthProvider } from '@/contexts/auth-context';
import { BottomNavigation } from '@/components/bottom-navigation';
import { useAuth } from '@/contexts/auth-context';
import { registerForPushNotifications } from '@/services/push-notifications';

function PushNotificationsBridge() {
  const { user } = useAuth();

  useEffect(() => {
    if (user) void registerForPushNotifications().then((status) => {
      if (status === 'development-build-required') console.info('Remote push requires an EAS development or preview build.');
      if (status === 'missing-project-id') console.warn('Run eas init to configure the Expo project ID for push notifications.');
    }).catch((error) => {
      console.warn('Push notification setup failed:', error instanceof Error ? error.message : 'unknown error');
    });
  }, [user?.id]);

  useEffect(() => {
    const openNotificationCenter = () => {
      router.push('/account?section=notifications');
      void Notifications.clearLastNotificationResponseAsync();
    };
    const subscription = Notifications.addNotificationResponseReceivedListener(openNotificationCenter);
    void Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response) openNotificationCenter();
    });
    return () => subscription.remove();
  }, []);

  return null;
}

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const [fontsLoaded] = useFonts({
    BeVietnamPro_400Regular: require('../../assets/fonts/BeVietnamPro-Regular.ttf'),
    BeVietnamPro_600SemiBold: require('../../assets/fonts/BeVietnamPro-SemiBold.ttf'),
    BeVietnamPro_800ExtraBold: require('../../assets/fonts/BeVietnamPro-ExtraBold.ttf'),
  });
  if (!fontsLoaded) return null;

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AuthProvider>
        <View style={{ flex: 1, backgroundColor: '#f8faf8' }}>
          <PushNotificationsBridge />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#f8faf8' } }}>
            <Stack.Screen name="index" />
            <Stack.Screen name="account" />
            <Stack.Screen name="saved" />
            <Stack.Screen name="bank" />
            <Stack.Screen name="chat" />
            <Stack.Screen name="moderation" />
            <Stack.Screen name="admin-users" />
          </Stack>
          <BottomNavigation />
        </View>
      </AuthProvider>
    </ThemeProvider>
  );
}
