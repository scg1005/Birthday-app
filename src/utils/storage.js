import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

const CONTACTS_KEY = 'birthday_contacts_v1';

export async function loadContacts() {
  try {
    const raw = await AsyncStorage.getItem(CONTACTS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export async function saveContacts(contacts) {
  try {
    await AsyncStorage.setItem(CONTACTS_KEY, JSON.stringify(contacts));
  } catch (e) {
    console.error('Failed to save contacts', e);
  }
}

export async function saveGoogleTokens(accessToken, refreshToken) {
  await SecureStore.setItemAsync('google_access_token', accessToken);
  if (refreshToken) {
    await SecureStore.setItemAsync('google_refresh_token', refreshToken);
  }
}

export async function getGoogleAccessToken() {
  return await SecureStore.getItemAsync('google_access_token');
}

export async function clearGoogleTokens() {
  await SecureStore.deleteItemAsync('google_access_token');
  await SecureStore.deleteItemAsync('google_refresh_token');
}
