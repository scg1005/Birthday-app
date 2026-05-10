import React, { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  ActivityIndicator, TextInput, FlatList, StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { fetchPhoneContacts } from '../utils/contacts';
import { loadContacts, saveContacts } from '../utils/storage';
import { scheduleBirthdayNotification, scheduleDailyMorningReminder } from '../utils/notifications';
import { initials, avatarColor, defaultMessage, formatDate } from '../utils/helpers';

export default function ContactsImportScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [status, setStatus] = useState('loading');
  const [allContacts, setAllContacts] = useState([]);
  const [selected, setSelected] = useState(new Set());
  const [search, setSearch] = useState('');
  const [error, setError] = useState(null);
  const [savedNames, setSavedNames] = useState(new Set());

  // Re-initialize every time the screen is focused (fixes spinner bug
  // when navigating back to this screen after a previous import).
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      setStatus('loading');
      setSelected(new Set());
      setSearch('');
      setError(null);

      (async () => {
        try {
          const existing = await loadContacts();
          if (cancelled) return;
          setSavedNames(new Set(existing.map(c => c.name.toLowerCase())));
          const phoneContacts = await fetchPhoneContacts();
          if (cancelled) return;
          setAllContacts(phoneContacts);
          setStatus('ready');
        } catch (e) {
          if (cancelled) return;
          setError(e.message || 'Failed to load contacts');
          setStatus('error');
        }
      })();

      return () => { cancelled = true; };
    }, [])
  );

  const filtered = allContacts.filter(c =>
    c.name.toLowerCase().includes(search.toLowerCase())
  );

  function toggle(id) {
    setSelected(s => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleImport() {
    setStatus('importing');
    const existing = await loadContacts();
    const newContacts = [];

    for (const id of selected) {
      const c = allContacts.find(x => x.id === id);
      if (!c) continue;
      if (existing.some(e => e.name.toLowerCase() === c.name.toLowerCase())) continue;

      const newContact = {
        id: Date.now() + Math.random(),
        name: c.name,
        phone: c.phone || '',
        month: c.month || 0,
        day: c.day || 0,
        message: defaultMessage(c.name),
        notificationId: null,
      };

      if (newContact.month && newContact.day) {
        newContact.notificationId = await scheduleBirthdayNotification(newContact);
      }

      newContacts.push(newContact);
    }

    const allUpdated = [...existing, ...newContacts];
    await saveContacts(allUpdated);
    await scheduleDailyMorningReminder(allUpdated);
    navigation.goBack();
  }

  function renderContact({ item: c }) {
    const isSelected = selected.has(c.id);
    const alreadySaved = savedNames.has(c.name.toLowerCase());
    return (
      <TouchableOpacity
        style={[
          styles.contactRow,
          isSelected && styles.contactRowSelected,
          alreadySaved && { opacity: 0.4 }
        ]}
        onPress={() => !alreadySaved && toggle(c.id)}
        activeOpacity={0.7}
        disabled={alreadySaved}
      >
        <View style={[styles.avatar, { backgroundColor: avatarColor(c.name) }]}>
          <Text style={styles.avatarText}>{initials(c.name)}</Text>
        </View>
        <View style={styles.contactInfo}>
          <Text style={styles.contactName}>{c.name}</Text>
          {!!c.phone && <Text style={styles.contactPhone}>{c.phone}</Text>}
          {c.hasBirthday && (
            <Text style={styles.contactBday}>🎂 {formatDate(c.month, c.day)}</Text>
          )}
          {alreadySaved && <Text style={styles.alreadyTag}>Already saved</Text>}
        </View>
        <View style={[styles.checkbox, isSelected && styles.checkboxOn]}>
          {isSelected && <Text style={styles.checkmark}>✓</Text>}
        </View>
      </TouchableOpacity>
    );
  }

  return (
    <View style={styles.root}>
      <StatusBar barStyle="dark-content" backgroundColor="#faf6ee" />
      <View style={[styles.container, { paddingTop: insets.top + 16 }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>📱 Import contacts</Text>

        {status === 'loading' && (
          <View style={styles.loadBox}>
            <ActivityIndicator size="large" color="#2d1f4f" />
            <Text style={styles.loadTitle}>Loading your contacts…</Text>
          </View>
        )}

        {status === 'error' && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>⚠️ {error}</Text>
            <TouchableOpacity style={styles.primaryBtn} onPress={() => navigation.goBack()}>
              <Text style={styles.primaryBtnText}>Back</Text>
            </TouchableOpacity>
          </View>
        )}

        {status === 'importing' && (
          <View style={styles.loadBox}>
            <ActivityIndicator size="large" color="#2d1f4f" />
            <Text style={styles.loadTitle}>Importing contacts…</Text>
          </View>
        )}

        {status === 'ready' && (
          <>
            <Text style={styles.subtitle}>
              {selected.size > 0
                ? `${selected.size} selected`
                : `${allContacts.length} contacts on your phone`}
            </Text>
            <TextInput
              style={styles.searchInput}
              placeholder="🔍 Search contacts..."
              placeholderTextColor="#bbb"
              value={search}
              onChangeText={setSearch}
            />
            <FlatList
              data={filtered}
              keyExtractor={c => c.id}
              renderItem={renderContact}
              style={styles.list}
              showsVerticalScrollIndicator={false}
              ListEmptyComponent={
                <Text style={styles.emptyText}>No contacts match your search</Text>
              }
            />
            <TouchableOpacity
              style={[
                styles.primaryBtn,
                selected.size === 0 && { opacity: 0.4 },
                { marginBottom: Math.max(insets.bottom, 16) }
              ]}
              onPress={handleImport}
              disabled={selected.size === 0}
            >
              <Text style={styles.primaryBtnText}>
                Import {selected.size || ''} contact{selected.size !== 1 ? 's' : ''}
              </Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#faf6ee' },
  container: {
    flex: 1,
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
    marginBottom: 6,
    letterSpacing: -0.5,
  },
  subtitle: { fontSize: 13, color: '#6b6580', marginBottom: 16 },
  searchInput: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 14,
    fontSize: 15,
    marginBottom: 14,
    color: '#2d1f4f',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  list: { flex: 1, marginBottom: 12 },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  contactRowSelected: {
    backgroundColor: '#EFEBFF',
    borderWidth: 2,
    borderColor: '#2d1f4f',
  },
  avatar: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  avatarText: { fontSize: 14, fontWeight: '700', color: '#2d1f4f' },
  contactInfo: { flex: 1 },
  contactName: { fontSize: 14, fontWeight: '700', color: '#2d1f4f' },
  contactPhone: { fontSize: 12, color: '#9b95b0', marginTop: 2 },
  contactBday: { fontSize: 12, color: '#25D366', marginTop: 2, fontWeight: '600' },
  alreadyTag: { fontSize: 11, color: '#9b95b0', marginTop: 2, fontStyle: 'italic' },
  checkbox: {
    width: 26, height: 26, borderRadius: 13,
    borderWidth: 2, borderColor: '#d6d2e1',
    justifyContent: 'center', alignItems: 'center',
  },
  checkboxOn: { backgroundColor: '#2d1f4f', borderColor: '#2d1f4f' },
  checkmark: { color: '#fff', fontSize: 13, fontWeight: '800' },
  primaryBtn: {
    backgroundColor: '#2d1f4f',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    shadowColor: '#2d1f4f',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 3,
  },
  primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  loadBox: { alignItems: 'center', paddingTop: 60 },
  loadTitle: { fontSize: 16, fontWeight: '600', marginTop: 16, color: '#2d1f4f' },
  errorBox: {
    backgroundColor: '#fff3cd',
    borderRadius: 14,
    padding: 18,
    borderWidth: 1,
    borderColor: '#ffc107',
  },
  errorText: { fontSize: 14, color: '#7d5a00', marginBottom: 14 },
  emptyText: { textAlign: 'center', color: '#9b95b0', padding: 24 },
});
