import React, { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  ActivityIndicator, TextInput, FlatList, StatusBar, Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { fetchPhoneContacts } from '../utils/contacts';
import { loadContacts, saveContacts } from '../utils/storage';
import { scheduleBirthdayNotification, scheduleDailyMorningReminder } from '../utils/notifications';
import { initials, avatarColor, defaultMessage, formatDate } from '../utils/helpers';

// Module-level cache with 5-minute TTL.
let cachedPhoneContacts = null;
let cacheTimestamp = null;
const CACHE_TTL = 5 * 60 * 1000;

function isCacheValid() {
  return cachedPhoneContacts !== null &&
    cacheTimestamp !== null &&
    (Date.now() - cacheTimestamp) < CACHE_TTL;
}

// Classify a phone contact against existing app contacts:
// 'new'        — not in app at all
// 'needs-link' — in app (e.g. from Gmail) but missing phone number
// 'saved'      — fully in app with phone number
function classifyContact(phoneContact, appContacts) {
  const match = appContacts.find(
    a => a.name.toLowerCase() === phoneContact.name.toLowerCase()
  );
  if (!match) return { state: 'new', appContact: null };
  if (!match.phone && phoneContact.phone) return { state: 'needs-link', appContact: match };
  return { state: 'saved', appContact: match };
}

export default function ContactsImportScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [status, setStatus] = useState('loading');
  const [allContacts, setAllContacts] = useState([]);
  const [appContacts, setAppContacts] = useState([]);
  const [selected, setSelected] = useState(new Set());
  const [linkedIds, setLinkedIds] = useState(new Set());
  const [search, setSearch] = useState('');
  const [error, setError] = useState(null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      setSelected(new Set());
      setLinkedIds(new Set());
      setSearch('');
      setError(null);

      const load = async () => {
        try {
          const existing = await loadContacts();
          if (cancelled) return;
          setAppContacts(existing);

          if (isCacheValid()) {
            setAllContacts(cachedPhoneContacts);
            setStatus('ready');
            return;
          }

          setStatus('loading');
          const phoneContacts = await fetchPhoneContacts();
          if (cancelled) return;
          cachedPhoneContacts = phoneContacts;
          cacheTimestamp = Date.now();
          setAllContacts(phoneContacts);
          setStatus('ready');
        } catch (e) {
          if (cancelled) return;
          setError(e.message || 'Failed to load contacts. Check Contacts permission in Settings.');
          setStatus('error');
        }
      };

      load();
      return () => { cancelled = true; };
    }, [])
  );

  // Classify all phone contacts
  const classified = allContacts
    .filter(c => c.name.toLowerCase().includes(search.toLowerCase()))
    .map(c => ({ ...c, ...classifyContact(c, appContacts) }));

  const newContacts = classified.filter(c => c.state === 'new');
  const needsLinkContacts = classified.filter(c => c.state === 'needs-link');
  const savedContacts = classified.filter(c => c.state === 'saved');

  function toggleSelect(id) {
    setSelected(s => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleLinkPhone(phoneContact) {
    // Add phone number to an existing app contact
    const contacts = await loadContacts();
    const updated = contacts.map(c =>
      c.name.toLowerCase() === phoneContact.name.toLowerCase()
        ? { ...c, phone: phoneContact.phone }
        : c
    );
    await saveContacts(updated);
    setAppContacts(updated);
    setLinkedIds(l => new Set([...l, phoneContact.id]));
  }

  async function handleImport() {
    setStatus('importing');
    const existing = await loadContacts();
    const newEntries = [];

    for (const id of selected) {
      const c = allContacts.find(x => x.id === id);
      if (!c) continue;
      if (existing.some(e => e.name.toLowerCase() === c.name.toLowerCase())) continue;

      const newContact = {
        id: Date.now() + Math.random(),
        name: c.name,
        phone: c.phone || '',
        email: '',
        notes: '',
        month: c.month || 0,
        day: c.day || 0,
        message: defaultMessage(c.name),
        notificationId: null,
      };

      if (newContact.month && newContact.day) {
        newContact.notificationId = await scheduleBirthdayNotification(newContact);
      }
      newEntries.push(newContact);
    }

    const allUpdated = [...existing, ...newEntries];
    await saveContacts(allUpdated);
    await scheduleDailyMorningReminder(allUpdated);
    navigation.goBack();
  }

  function handleRefresh() {
    cachedPhoneContacts = null;
    cacheTimestamp = null;
    setStatus('loading');
    setAllContacts([]);
    fetchPhoneContacts().then(contacts => {
      cachedPhoneContacts = contacts;
      cacheTimestamp = Date.now();
      setAllContacts(contacts);
      setStatus('ready');
    }).catch(e => {
      setError(e.message || 'Failed to reload contacts.');
      setStatus('error');
    });
  }

  function renderNew(c) {
    const isSelected = selected.has(c.id);
    return (
      <TouchableOpacity
        key={c.id}
        style={[styles.contactRow, isSelected && styles.contactRowSelected]}
        onPress={() => toggleSelect(c.id)}
        activeOpacity={0.7}
      >
        <View style={[styles.avatar, { backgroundColor: avatarColor(c.name) }]}>
          <Text style={styles.avatarText}>{initials(c.name)}</Text>
        </View>
        <View style={styles.contactInfo}>
          <Text style={styles.contactName}>{c.name}</Text>
          {!!c.phone && <Text style={styles.contactPhone}>{c.phone}</Text>}
          {c.hasBirthday && <Text style={styles.contactBday}>🎂 {formatDate(c.month, c.day)}</Text>}
        </View>
        <View style={[styles.checkbox, isSelected && styles.checkboxOn]}>
          {isSelected && <Text style={styles.checkmark}>✓</Text>}
        </View>
      </TouchableOpacity>
    );
  }

  function renderNeedsLink(c) {
    const alreadyLinked = linkedIds.has(c.id);
    return (
      <View key={c.id} style={[styles.contactRow, styles.contactRowLink]}>
        <View style={[styles.avatar, { backgroundColor: avatarColor(c.name) }]}>
          <Text style={styles.avatarText}>{initials(c.name)}</Text>
        </View>
        <View style={styles.contactInfo}>
          <Text style={styles.contactName}>{c.name}</Text>
          {!!c.phone && <Text style={styles.contactPhone}>{c.phone}</Text>}
          {c.appContact?.month ? (
            <Text style={styles.contactBday}>🎂 {formatDate(c.appContact.month, c.appContact.day)} — from Gmail</Text>
          ) : null}
          <Text style={styles.needsLinkTag}>In tracker — missing phone number</Text>
        </View>
        {alreadyLinked ? (
          <Text style={styles.linkedTag}>Linked ✓</Text>
        ) : (
          <TouchableOpacity
            style={styles.linkBtn}
            onPress={() => handleLinkPhone(c)}
            activeOpacity={0.7}
          >
            <Text style={styles.linkBtnText}>Link #</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  function renderSaved(c) {
    return (
      <View key={c.id} style={[styles.contactRow, { opacity: 0.4 }]}>
        <View style={[styles.avatar, { backgroundColor: avatarColor(c.name) }]}>
          <Text style={styles.avatarText}>{initials(c.name)}</Text>
        </View>
        <View style={styles.contactInfo}>
          <Text style={styles.contactName}>{c.name}</Text>
          {!!c.phone && <Text style={styles.contactPhone}>{c.phone}</Text>}
          {c.hasBirthday && <Text style={styles.contactBday}>🎂 {formatDate(c.month, c.day)}</Text>}
        </View>
        <Text style={styles.alreadyTag}>Saved ✓</Text>
      </View>
    );
  }

  function SectionHeader({ label, count }) {
    if (count === 0) return null;
    return (
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionHeaderText}>{label}</Text>
        <Text style={styles.sectionHeaderCount}>{count}</Text>
      </View>
    );
  }

  const totalActionable = selected.size;

  return (
    <View style={styles.root}>
      <StatusBar barStyle="dark-content" backgroundColor="#faf6ee" />
      <View style={[styles.container, { paddingTop: insets.top + 16 }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>

        <View style={styles.titleRow}>
          <Text style={styles.title}>📱 Import contacts</Text>
          {status === 'ready' && (
            <TouchableOpacity onPress={handleRefresh} style={styles.refreshBtn}>
              <Text style={styles.refreshText}>↻ Refresh</Text>
            </TouchableOpacity>
          )}
        </View>

        {status === 'loading' && (
          <View style={styles.loadBox}>
            <ActivityIndicator size="large" color="#2d1f4f" />
            <Text style={styles.loadTitle}>Loading your contacts…</Text>
            <Text style={styles.loadSub}>Refreshes every 5 minutes automatically</Text>
          </View>
        )}

        {status === 'error' && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>⚠️ {error}</Text>
            <TouchableOpacity style={styles.primaryBtn} onPress={handleRefresh}>
              <Text style={styles.primaryBtnText}>Try again</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.primaryBtn, { backgroundColor: '#9b95b0', marginTop: 8 }]} onPress={() => navigation.goBack()}>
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
                ? `${selected.size} selected to import`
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
              data={[0]} // single item to render custom sections
              keyExtractor={() => 'sections'}
              renderItem={() => (
                <View>
                  {/* Needs link section — highest priority, shown first */}
                  {needsLinkContacts.length > 0 && (
                    <>
                      <SectionHeader label="🔗 In tracker — add phone number" count={needsLinkContacts.length} />
                      <Text style={styles.sectionHint}>These were found via Gmail. Tap "Link #" to add their phone number for WhatsApp.</Text>
                      {needsLinkContacts.map(c => renderNeedsLink(c))}
                    </>
                  )}

                  {/* Birthday saved section */}
                  {newContacts.filter(c => c.hasBirthday).length > 0 && (
                    <>
                      <SectionHeader label="🎂 Birthday saved" count={newContacts.filter(c => c.hasBirthday).length} />
                      {newContacts.filter(c => c.hasBirthday).map(c => renderNew(c))}
                    </>
                  )}

                  {/* No birthday section */}
                  {newContacts.filter(c => !c.hasBirthday).length > 0 && (
                    <>
                      <SectionHeader label="❓ No birthday" count={newContacts.filter(c => !c.hasBirthday).length} />
                      {newContacts.filter(c => !c.hasBirthday).map(c => renderNew(c))}
                    </>
                  )}

                  {/* Already fully saved */}
                  {savedContacts.length > 0 && (
                    <>
                      <SectionHeader label="✅ Already in tracker" count={savedContacts.length} />
                      {savedContacts.map(c => renderSaved(c))}
                    </>
                  )}
                </View>
              )}
              style={styles.list}
              showsVerticalScrollIndicator={false}
              ListEmptyComponent={<Text style={styles.emptyText}>No contacts found</Text>}
            />

            <TouchableOpacity
              style={[styles.primaryBtn, totalActionable === 0 && { opacity: 0.4 }, { marginBottom: Math.max(insets.bottom, 16) }]}
              onPress={handleImport}
              disabled={totalActionable === 0}
            >
              <Text style={styles.primaryBtnText}>
                {totalActionable > 0
                  ? `Import ${totalActionable} contact${totalActionable !== 1 ? 's' : ''}`
                  : 'Select contacts to import'}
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
  container: { flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 20 },
  backBtn: { marginBottom: 14 },
  backText: { fontSize: 14, color: '#6b6580', fontWeight: '500' },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  title: { fontSize: 26, fontWeight: '800', color: '#2d1f4f', letterSpacing: -0.5 },
  refreshBtn: { padding: 6 },
  refreshText: { fontSize: 13, color: '#9b95b0', fontWeight: '600' },
  subtitle: { fontSize: 13, color: '#6b6580', marginBottom: 14 },
  searchInput: { backgroundColor: '#fff', borderRadius: 14, padding: 14, fontSize: 15, marginBottom: 12, color: '#2d1f4f', elevation: 1 },
  list: { flex: 1, marginBottom: 12 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 4, marginTop: 8 },
  sectionHeaderText: { fontSize: 12, fontWeight: '700', color: '#6b6580', letterSpacing: 0.5 },
  sectionHeaderCount: { fontSize: 12, color: '#9b95b0', fontWeight: '600' },
  sectionHint: { fontSize: 11, color: '#9b95b0', fontStyle: 'italic', paddingHorizontal: 4, marginTop: -6, marginBottom: 8, lineHeight: 16 },
  contactRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 14, padding: 12, marginBottom: 8, gap: 12, elevation: 1 },
  contactRowSelected: { backgroundColor: '#EFEBFF', borderWidth: 2, borderColor: '#2d1f4f' },
  contactRowLink: { borderWidth: 1.5, borderColor: '#FFD93D', backgroundColor: '#FFFDF0' },
  avatar: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  avatarText: { fontSize: 14, fontWeight: '700', color: '#2d1f4f' },
  contactInfo: { flex: 1 },
  contactName: { fontSize: 14, fontWeight: '700', color: '#2d1f4f' },
  contactPhone: { fontSize: 12, color: '#9b95b0', marginTop: 2 },
  contactBday: { fontSize: 12, color: '#25D366', marginTop: 2, fontWeight: '600' },
  needsLinkTag: { fontSize: 11, color: '#8B6914', marginTop: 2, fontWeight: '600' },
  alreadyTag: { fontSize: 11, color: '#9b95b0', fontStyle: 'italic', flexShrink: 0 },
  linkedTag: { fontSize: 11, color: '#25D366', fontWeight: '700', flexShrink: 0 },
  linkBtn: { backgroundColor: '#FFD93D', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 7, flexShrink: 0 },
  linkBtnText: { fontSize: 12, fontWeight: '700', color: '#2d1f4f' },
  checkbox: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: '#d6d2e1', justifyContent: 'center', alignItems: 'center' },
  checkboxOn: { backgroundColor: '#2d1f4f', borderColor: '#2d1f4f' },
  checkmark: { color: '#fff', fontSize: 13, fontWeight: '800' },
  primaryBtn: { backgroundColor: '#2d1f4f', borderRadius: 16, padding: 16, alignItems: 'center', elevation: 3 },
  primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  loadBox: { alignItems: 'center', paddingTop: 60 },
  loadTitle: { fontSize: 16, fontWeight: '600', marginTop: 16, color: '#2d1f4f' },
  loadSub: { fontSize: 13, color: '#9b95b0', marginTop: 6 },
  errorBox: { backgroundColor: '#fff3cd', borderRadius: 14, padding: 18, borderWidth: 1, borderColor: '#ffc107' },
  errorText: { fontSize: 14, color: '#7d5a00', marginBottom: 14 },
  emptyText: { textAlign: 'center', color: '#9b95b0', padding: 24 },
});
