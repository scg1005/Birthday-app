import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  ScrollView, Alert, KeyboardAvoidingView, Platform, StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { loadContacts, saveContacts } from '../utils/storage';
import { defaultMessage } from '../utils/helpers';
import { scheduleBirthdayNotification, cancelNotification, scheduleDailyMorningReminder } from '../utils/notifications';

export default function AddEditScreen({ route, navigation }) {
  const insets = useSafeAreaInsets();
  const existing = route.params?.contact;
  const [name, setName] = useState(existing?.name || '');
  const [phone, setPhone] = useState(existing?.phone || '');
  const [month, setMonth] = useState(existing?.month ? String(existing.month) : '');
  const [day, setDay] = useState(existing?.day ? String(existing.day) : '');
  const [message, setMessage] = useState(existing?.message || '');
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    if (!name.trim()) return Alert.alert('Name required', 'Please enter a name.');
    const m = parseInt(month) || 0;
    const d = parseInt(day) || 0;
    if ((month && (m < 1 || m > 12)) || (day && (d < 1 || d > 31))) {
      return Alert.alert('Invalid date', 'Please enter a valid month (1–12) and day (1–31).');
    }

    setSaving(true);
    const contacts = await loadContacts();

    if (existing?.notificationId) {
      await cancelNotification(existing.notificationId);
    }

    const entry = {
      id: existing?.id || Date.now(),
      name: name.trim(),
      phone: phone.trim(),
      month: m,
      day: d,
      message: message.trim() || defaultMessage(name.trim()),
      notificationId: null,
    };

    if (entry.month && entry.day) {
      entry.notificationId = await scheduleBirthdayNotification(entry);
    }

    let updated;
    if (existing) {
      updated = contacts.map(c => c.id === existing.id ? entry : c);
    } else {
      updated = [...contacts, entry];
    }
    await saveContacts(updated);
    await scheduleDailyMorningReminder(updated);
    setSaving(false);
    navigation.goBack();
  }

  async function handleDelete() {
    Alert.alert(
      'Delete contact',
      `Remove ${name} from your birthday tracker?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete', style: 'destructive',
          onPress: async () => {
            if (existing?.notificationId) {
              await cancelNotification(existing.notificationId);
            }
            const contacts = await loadContacts();
            const updated = contacts.filter(c => c.id !== existing.id);
            await saveContacts(updated);
            await scheduleDailyMorningReminder(updated);
            navigation.goBack();
          }
        }
      ]
    );
  }

  return (
    <View style={styles.root}>
      <StatusBar barStyle="dark-content" backgroundColor="#faf6ee" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingTop: insets.top + 16, paddingBottom: Math.max(insets.bottom, 16) + 20 }
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.container}>
            <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
              <Text style={styles.backText}>← Back</Text>
            </TouchableOpacity>
            <Text style={styles.title}>
              {existing ? '✏️ Edit contact' : '✨ Add someone'}
            </Text>

            <Text style={styles.label}>NAME</Text>
            <TextInput
              style={styles.input}
              placeholder="Their name"
              placeholderTextColor="#bbb"
              value={name}
              onChangeText={setName}
              autoCapitalize="words"
            />

            <Text style={styles.label}>WHATSAPP NUMBER</Text>
            <TextInput
              style={styles.input}
              placeholder="+1 234 567 8900 (with country code)"
              placeholderTextColor="#bbb"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
            />

            <Text style={styles.label}>🎂 BIRTHDAY</Text>
            <View style={styles.row}>
              <TextInput
                style={[styles.input, styles.halfInput]}
                placeholder="Month (1–12)"
                placeholderTextColor="#bbb"
                value={month}
                onChangeText={setMonth}
                keyboardType="number-pad"
                maxLength={2}
              />
              <TextInput
                style={[styles.input, styles.halfInput]}
                placeholder="Day (1–31)"
                placeholderTextColor="#bbb"
                value={day}
                onChangeText={setDay}
                keyboardType="number-pad"
                maxLength={2}
              />
            </View>

            <Text style={styles.helper}>
              💡 You'll get a notification at 9 AM on their birthday, every year.
            </Text>

            <Text style={styles.label}>💬 BIRTHDAY MESSAGE</Text>
            <TextInput
              style={[styles.input, styles.textarea]}
              placeholder={defaultMessage(name || 'them')}
              placeholderTextColor="#bbb"
              value={message}
              onChangeText={setMessage}
              multiline
              textAlignVertical="top"
            />

            <TouchableOpacity
              style={[styles.saveBtn, saving && { opacity: 0.6 }]}
              onPress={handleSave}
              disabled={saving}
            >
              <Text style={styles.saveBtnText}>
                {saving ? 'Saving…' : existing ? 'Save changes' : '✨ Add contact'}
              </Text>
            </TouchableOpacity>

            {!!existing && (
              <TouchableOpacity style={styles.deleteBtn} onPress={handleDelete}>
                <Text style={styles.deleteBtnText}>Delete contact</Text>
              </TouchableOpacity>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#faf6ee',
  },
  scrollContent: {
    flexGrow: 1,
  },
  container: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    paddingHorizontal: 20,
  },
  backBtn: { marginBottom: 18 },
  backText: { fontSize: 14, color: '#6b6580', fontWeight: '500' },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: '#2d1f4f',
    marginBottom: 28,
    letterSpacing: -0.5,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: '#6b6580',
    letterSpacing: 1,
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#fff',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    marginBottom: 20,
    color: '#2d1f4f',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  textarea: {
    minHeight: 100,
    paddingTop: 14,
  },
  row: { flexDirection: 'row', gap: 12 },
  halfInput: { flex: 1 },
  helper: {
    fontSize: 12,
    color: '#9b95b0',
    marginTop: -14,
    marginBottom: 22,
    lineHeight: 18,
  },
  saveBtn: {
    backgroundColor: '#2d1f4f',
    borderRadius: 16,
    padding: 17,
    alignItems: 'center',
    marginTop: 8,
    shadowColor: '#2d1f4f',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 3,
  },
  saveBtnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 16,
  },
  deleteBtn: {
    borderWidth: 1,
    borderColor: '#f5c6c6',
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 15,
    alignItems: 'center',
    marginTop: 12,
  },
  deleteBtnText: { color: '#c0392b', fontSize: 14, fontWeight: '600' },
});
