import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { authenticatedFetch } from '@/services/auth';
import { API_BASE_URL } from '@/services/config';

const PUSH_TOKEN_KEY = 'trovui.mobile.expo-push-token';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function registerForPushNotifications() {
  if (!Device.isDevice || (Platform.OS !== 'android' && Platform.OS !== 'ios')) return 'unsupported';
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return 'development-build-required';
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return 'missing-project-id';
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Thông báo Trọ Vui',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#285e47',
    });
  }

  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) return 'permission-denied';

  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  const platform = Platform.OS;
  const response = await authenticatedFetch(`${API_BASE_URL}/push-tokens`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, platform }),
  });
  if (!response.ok) throw new Error(`Không đăng ký được thiết bị nhận thông báo (${response.status}).`);
  await SecureStore.setItemAsync(PUSH_TOKEN_KEY, token);
  return 'registered';
}

export async function unregisterPushNotifications() {
  const token = await SecureStore.getItemAsync(PUSH_TOKEN_KEY);
  if (!token) return;
  try {
    await authenticatedFetch(`${API_BASE_URL}/push-tokens`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, platform: Platform.OS }),
    });
  } catch {
    // Local registration is removed even when offline; the next login can register it again.
  } finally {
    await SecureStore.deleteItemAsync(PUSH_TOKEN_KEY);
  }
}
