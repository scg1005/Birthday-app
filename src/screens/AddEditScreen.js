import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  ScrollView, SafeAreaView, Alert, KeyboardAvoidingView, Platform,
} from 'react-native';
import { loadContacts, saveContacts } from '../utils/storage';
import { defaultMessage } from '../utils/helpers';

export default function AddEditScreen({ route, navigation }) {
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
    const entry = {
      id: existing?.id || Date.now(),
      name: name.trim(),
      phone: phone.trim(),
      month: m,
      day: d,
      message: message.trim() || defaultMessage(name.trim()),
    };
    let updated;
    if (existing) {
      updated = contacts.map(c => c.id === existing.id ? entry : c);
    } else {
      updated = [...contacts, entry];
    }
    await saveContacts(updated);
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
            const contacts = await loadContacts();
            await saveContacts(contacts.filter(c => c.id !== existing.id));
            navigation.goBack();
          }
        }
      ]
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Text style={styles.backText}>← Back</Text>
          </TouchableOpacity>
          <Text style={styles.title}>{existing ? 'Edit contact' : 'Add someone'}</Text>

          <Text style={styles.label}>NAME</Text>
          <TextInput style={styles.input} placeholder="Their name" value={name} onChangeText={setName} autoCapitalize="words" />

          <Text style={styles.label}>WHATSAPP NUMBER</Text>
          <TextInput style={styles.input} placeholder="+1 234 567 8900 (with country code)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />

          <Text style={styles.label}>BIRTHDAY</Text>
          <View style={styles.row}>
            <TextInput style={[styles.input, styles.halfInput]} placeholder="Month (1–12)" value={month} onChangeText={setMonth} keyboardType="number-pad" maxLength={2} />
            <TextInput style={[styles.input, styles.halfInput]} placeholder="Day (1–31)" value={day} onChangeText={setDay} keyboardType="number-pad" maxLength={2} />
          </View>

          <Text style={styles.label}>BIRTHDAY MESSAGE</Text>
          <TextInput
            style={[styles.input, styles.textarea]}
            placeholder={defaultMessage(name || 'them')}
            value={message}
            onChangeText={setMessage}
            multiline
            textAlignVertical="top"
          />

          <TouchableOpacity style={[styles.saveBtn, saving && { opacity: 0.6 }]} onPress={handleSave} disabled={saving}>
            <Text style={styles.saveBtnText}>{saving ? 'Saving…' : existing ? 'Save changes' : 'Add contact'}</Text>
          </TouchableOpacity>

          {!!existing && (
            <TouchableOpacity style={styles.deleteBtn} onPress={handleDelete}>
              <Text style={styles.deleteBtnText}>Delete contact</Text>
            </TouchableOpacity>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#faf9f6' },
  container: { flex: 1, paddingHorizontal: 16, paddingTop: 16 },
  backBtn: { marginBottom: 20 },
  backText: { fontSize: 13, color: '#888' },
  title: { fontSize: 26, fontWeight: '700', color: '#1a1a1a', marginBottom: 24 },
  label: { fontSize: 12, fontWeight: '600', color: '#888', letterSpacing: 0.8, marginBottom: 6 },
  input: { backgroundColor: '#fff', borderRadius: 10, borderWidth: 1, borderColor: '#e0ddd8', paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, marginBottom: 16, color: '#1a1a1a' },
  textarea: { minHeight: 90, paddingTop: 12 },
  row: { flexDirection: 'row', gap: 10 },
  halfInput: { flex: 1 },
  saveBtn: { backgroundColor: '#1a1a1a', borderRadius: 10, padding: 14, alignItems: 'center', marginTop: 4 },
  saveBtnText: { color: '#fff', fontWeight: '600', fontSize: 16 },
  deleteBtn: { borderWidth: 1, borderColor: '#f5c6c6', borderRadius: 10, padding: 12, alignItems: 'center', marginTop: 10 },
  deleteBtnText: { color: '#c0392b', fontSize: 14 },
});
