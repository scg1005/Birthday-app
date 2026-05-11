import 'react-native-gesture-handler';
import React, { useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import HomeScreen from './src/screens/HomeScreen';
import ScanScreen from './src/screens/ScanScreen';
import AddEditScreen from './src/screens/AddEditScreen';
import ContactsImportScreen from './src/screens/ContactsImportScreen';
import SeeMoreContactsScreen from './src/screens/SeeMoreContactsScreen';
import ContactDetailScreen from './src/screens/ContactDetailScreen';
import {
  requestNotificationPermissions,
  syncAllBirthdayNotifications,
} from './src/utils/notifications';
import { loadContacts, saveContacts } from './src/utils/storage';

const Stack = createStackNavigator();

export default function App() {
  useEffect(() => {
    (async () => {
      try {
        await requestNotificationPermissions();
        const contacts = await loadContacts();
        const updated = await syncAllBirthdayNotifications(contacts);
        await saveContacts(updated);
      } catch (e) {
        console.error('Notification init failed:', e);
      }
    })();
  }, []);

  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <Stack.Navigator
          screenOptions={{
            headerShown: false,
            cardStyle: { backgroundColor: '#faf6ee' },
          }}
        >
          <Stack.Screen name="Home" component={HomeScreen} />
          <Stack.Screen name="Scan" component={ScanScreen} />
          <Stack.Screen name="AddEdit" component={AddEditScreen} />
          <Stack.Screen name="ContactsImport" component={ContactsImportScreen} />
          <Stack.Screen name="SeeMoreContacts" component={SeeMoreContactsScreen} />
          <Stack.Screen name="ContactDetail" component={ContactDetailScreen} />
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
