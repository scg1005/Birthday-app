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

// Module-level cache. Once contacts are loaded, they are ALWAYS shown
// immediately on every subsequent visit — no spinner, ever.
// Cache refreshes silently in the background after 5 minutes.
let cachedPhoneContacts = null;
let cacheTimestamp = null;
const CACHE_TTL = 5 * 60 * 1000;
const NO_BIRTHDAY_PREVIEW_LIMIT = 20;

function isCacheValid() {
  return cachedPhoneContacts !== null &&
    cacheTimestamp !== null &&
    Date.now() - cacheTimestamp < CACHE_TTL;
}

function classifyContact(phoneContact, appContacts) {
  const match = appContacts.find(
    a => a.name.toLowerCase() === phoneContact.name.toLowerCase()
  );
  if (!match) return { state: 'new', appContact: null };
  if (!match.phone && phoneContact.phone) return { state: 'needs-link', appContact: match };
  return { state: 'saved', appContact: match };
}

export default function ContactsImportScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();

  // CORE FIX: if we have ANY cached data, start as 'ready' — no spinner.
  // Spinner only shows on the very first ever load when cache is empty.
  const hasCache = cachedPhoneContacts !== null;
  const [status, setStatus] = useState(hasCache ? 'ready' : 'loading');
  const [allContacts, setAllContacts] = useState(cachedPhoneContacts || []);
  const [appContacts, setAppContacts] = useState([]);
  const [selected, setSelected] = useState(new Set());
  const [linkedIds, setLinkedIds] = useState(new Set());
  const [search, setSearch] = useState('');
  const [error, setError] = useState(null);
  const [backgroundRefreshing, setBackgroundRefreshing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;

      // Merge selections from SeeMoreContactsScreen
      const extra = route.params?.extraSelections;
      if (extra?.length) {
        setSelected(s => new Set([...s, ...extra]));
        navigation.setParams({ extraSelections: undefined });
      }

      setLinkedIds(new Set());
      setSearch('');
      setError(null);

      // Always load app contacts (fast, AsyncStorage only)
      loadContacts().then(existing => {
        if (!cancelled) setAppContacts(existing);
      });

      if (cachedPhoneContacts) {
        // We have data — show it immediately, no spinner
        setAllContacts(cachedPhoneContacts);
        setStatus('ready');

        if (!isCacheValid()) {
          // Cache is stale — refresh silently in background
          setBackgroundRefreshing(true);
          fetchPhoneContacts()
            .then(fresh => {
              if (cancelled) return;
              cachedPhoneContacts = fresh;
              cacheTimestamp = Date.now();
              setAllContacts(fresh);
            })
            .catch(() => {/* silently ignore — we still show stale data */})
            .finally(() => { if (!cancelled) setBackgroundRefreshing(false); });
        }

        return () => { cancelled = true; };
      }

      // Absolutely no data at all — first ever load, show spinner once
      setStatus('loading');
      fetchPhoneContacts()
        .then(contacts => {
          if (cancelled) return;
          cachedPhoneContacts = contacts;
          cacheTimestamp = Date.now();
          setAllContacts(contacts);
          setStatus('ready');
        })
        .catch(e => {
          if (cancelled) return;
          setError(e.message || 'Failed to load contacts. Check Contacts permission in Settings.');
          setStatus('error');
        });

      return () => { cancelled = true; };
    }, [route.params?.extraSelections])
  );

  function handleRefresh() {
    // Manual refresh — clears cache, shows spinner briefly
    cachedPhoneContacts = null;
    cacheTimestamp = null;
    setStatus('loading');
    setAllContacts([]);
    Promise.all([loadContacts(), fetchPhoneContacts()])
      .then(([existing, fresh]) => {
        cachedPhoneContacts = fresh;
        cacheTimestamp = Date.now();
        setAppContacts(existing);
        setAllContacts(fresh);
        setStatus('ready');
      })
      .catch(e => {
        setError(e.message || 'Failed to reload.');
        setStatus('error');
      });
  }

  const filtered = allContacts.filter(c =>
    c.name.toLowerCase().includes(search.toLowerCase())
  );
  const classified = filtered.map(c => ({ ...c, ...classifyContact(c, appContacts) }));
  const needsLink = classified.filter(c => c.state === 'needs-link');
  const birthdaySaved = classified.filter(c => c.state === 'new' && c.hasBirthday);
  const noBirthday = classified.filter(c => c.state === 'new' && !c.hasBirthday);
  const alreadySaved = classified.filter(c => c.state === 'saved');
  const noBirthdayPreview = noBirthday.slice(0, NO_BIRTHDAY_PREVIEW_LIMIT);
  const noBirthdayRemainder = noBirthday.length - NO_BIRTHDAY_PREVIEW_LIMIT;

  function toggleSelect(id) {
    setSelected(s => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleLinkPhone(phoneContact) {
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
        name: c.name, phone: c.phone || '', email: '', notes: '',
        month: c.month || 0, day: c.day || 0,
        message: defaultMessage(c.name), notificationId: null,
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

  function SectionHeader({ label, count }) {
    return (
      <View style={s.sectionHeader}>
        <Text style={s.sectionTitle}>{label}</Text>
        <Text style={s.sectionCount}>{count}</Text>
      </View>
    );
  }

  function renderNeedsLink(c) {
    const linked = linkedIds.has(c.id);
    return (
      <View key={c.id} style={[s.card, s.cardLink]}>
        <View style={[s.avi, { backgroundColor: avatarColor(c.name) }]}>
          <Text style={s.aviTxt}>{initials(c.name)}</Text>
        </View>
        <View style={s.info}>
          <Text style={s.name}>{c.name}</Text>
          {!!c.phone && <Text style={s.phone}>{c.phone}</Text>}
          {c.appContact?.month ? <Text style={s.bday}>🎂 {formatDate(c.appContact.month, c.appContact.day)} — from Gmail</Text> : null}
          <Text style={s.needsLinkTag}>Missing phone number in tracker</Text>
        </View>
        {linked
          ? <Text style={s.linkedTag}>Linked ✓</Text>
          : <TouchableOpacity style={s.linkBtn} onPress={() => handleLinkPhone(c)}>
              <Text style={s.linkBtnTxt}>Link #</Text>
            </TouchableOpacity>
        }
      </View>
    );
  }

  function renderNew(c) {
    const sel = selected.has(c.id);
    return (
      <TouchableOpacity key={c.id} style={[s.card, sel && s.cardSel]} onPress={() => toggleSelect(c.id)} activeOpacity={0.7}>
        <View style={[s.avi, { backgroundColor: avatarColor(c.name) }]}>
          <Text style={s.aviTxt}>{initials(c.name)}</Text>
        </View>
        <View style={s.info}>
          <Text style={s.name}>{c.name}</Text>
          {!!c.phone && <Text style={s.phone}>{c.phone}</Text>}
          {c.hasBirthday && <Text style={s.bday}>🎂 {formatDate(c.month, c.day)}</Text>}
          {c.starred && <Text style={s.favTag}>⭐ Favorite</Text>}
        </View>
        <View style={[s.check, sel && s.checkOn]}>
          {sel && <Text style={s.checkmark}>✓</Text>}
        </View>
      </TouchableOpacity>
    );
  }

  function renderSaved(c) {
    return (
      <View key={c.id} style={[s.card, { opacity: 0.4 }]}>
        <View style={[s.avi, { backgroundColor: avatarColor(c.name) }]}>
          <Text style={s.aviTxt}>{initials(c.name)}</Text>
        </View>
        <View style={s.info}>
          <Text style={s.name}>{c.name}</Text>
          {!!c.phone && <Text style={s.phone}>{c.phone}</Text>}
          {c.hasBirthday && <Text style={s.bday}>🎂 {formatDate(c.month, c.day)}</Text>}
        </View>
        <Text style={s.savedTag}>Saved ✓</Text>
      </View>
    );
  }

  return (
    <View style={s.root}>
      <StatusBar barStyle="dark-content" backgroundColor="#faf6ee" />
      <View style={[s.container, { paddingTop: insets.top + 16 }]}>

        <TouchableOpacity onPress={() => navigation.goBack()} style={s.back}>
          <Text style={s.backTxt}>← Back</Text>
        </TouchableOpacity>

        <View style={s.titleRow}>
          <Text style={s.title}>📱 Import contacts</Text>
          <TouchableOpacity onPress={handleRefresh}>
            <Text style={s.refreshTxt}>
              {backgroundRefreshing ? 'Refreshing…' : '↻ Refresh'}
            </Text>
          </TouchableOpacity>
        </View>

        {status === 'loading' && (
          <View style={s.loadBox}>
            <ActivityIndicator size="large" color="#2d1f4f" />
            <Text style={s.loadTitle}>Loading your contacts…</Text>
            <Text style={s.loadSub}>Only happens the first time</Text>
          </View>
        )}

        {status === 'error' && (
          <View style={s.errorBox}>
            <Text style={s.errorTxt}>⚠️ {error}</Text>
            <TouchableOpacity style={s.primaryBtn} onPress={handleRefresh}>
              <Text style={s.primaryBtnTxt}>Try again</Text>
            </TouchableOpacity>
          </View>
        )}

        {status === 'importing' && (
          <View style={s.loadBox}>
            <ActivityIndicator size="large" color="#2d1f4f" />
            <Text style={s.loadTitle}>Importing contacts…</Text>
          </View>
        )}

        {status === 'ready' && (
          <>
            <Text style={s.subtitle}>
              {selected.size > 0 ? `${selected.size} selected` : `${allContacts.length} contacts on your phone`}
            </Text>
            <TextInput
              style={s.search}
              placeholder="🔍 Search contacts..."
              placeholderTextColor="#bbb"
              value={search}
              onChangeText={setSearch}
            />
            <FlatList
              data={[0]}
              keyExtractor={() => 'main'}
              renderItem={() => (
                <View>
                  {needsLink.length > 0 && (
                    <>
                      <SectionHeader label="🔗 In tracker — add phone number" count={needsLink.length} />
                      <Text style={s.hint}>Found via Gmail. Tap "Link #" to add phone for WhatsApp.</Text>
                      {needsLink.map(renderNeedsLink)}
                    </>
                  )}
                  {birthdaySaved.length > 0 && (
                    <>
                      <SectionHeader label="🎂 Birthday saved" count={birthdaySaved.length} />
                      {birthdaySaved.map(renderNew)}
                    </>
                  )}
                  {noBirthday.length > 0 && (
                    <>
                      <SectionHeader label="❓ No birthday" count={noBirthday.length} />
                      <Text style={s.hint}>⭐ Favorites first, then alphabetical.</Text>
                      {noBirthdayPreview.map(renderNew)}
                      {noBirthdayRemainder > 0 && (
                        <TouchableOpacity
                          style={s.seeMoreBtn}
                          onPress={() => navigation.navigate('SeeMoreContacts', {
                            contacts: noBirthday,
                            selectedIds: [...selected],
                          })}
                        >
                          <Text style={s.seeMoreTxt}>See More Contacts →</Text>
                          <Text style={s.seeMoreSub}>{noBirthdayRemainder} more contacts not shown</Text>
                        </TouchableOpacity>
                      )}
                    </>
                  )}
                  {alreadySaved.length > 0 && (
                    <>
                      <SectionHeader label="✅ Already in tracker" count={alreadySaved.length} />
                      {alreadySaved.map(renderSaved)}
                    </>
                  )}
                </View>
              )}
              style={s.list}
              showsVerticalScrollIndicator={false}
            />
            <TouchableOpacity
              style={[s.primaryBtn, selected.size === 0 && { opacity: 0.4 }, { marginBottom: Math.max(insets.bottom, 16) }]}
              onPress={handleImport}
              disabled={selected.size === 0}
            >
              <Text style={s.primaryBtnTxt}>
                {selected.size > 0 ? `Import ${selected.size} contact${selected.size !== 1 ? 's' : ''}` : 'Select contacts to import'}
              </Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#faf6ee' },
  container: { flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 20 },
  back: { marginBottom: 14 },
  backTxt: { fontSize: 14, color: '#6b6580', fontWeight: '500' },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  title: { fontSize: 26, fontWeight: '800', color: '#2d1f4f', letterSpacing: -0.5 },
  refreshTxt: { fontSize: 13, color: '#9b95b0', fontWeight: '600' },
  subtitle: { fontSize: 13, color: '#6b6580', marginBottom: 12 },
  search: { backgroundColor: '#fff', borderRadius: 14, padding: 13, fontSize: 15, marginBottom: 4, color: '#2d1f4f', elevation: 1 },
  list: { flex: 1, marginBottom: 12 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 4, marginTop: 8 },
  sectionTitle: { fontSize: 11, fontWeight: '700', color: '#6b6580', letterSpacing: 0.5 },
  sectionCount: { fontSize: 11, color: '#9b95b0', fontWeight: '600' },
  hint: { fontSize: 11, color: '#9b95b0', fontStyle: 'italic', paddingHorizontal: 4, marginBottom: 8, lineHeight: 16 },
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 14, padding: 12, marginBottom: 8, gap: 12, elevation: 1 },
  cardSel: { backgroundColor: '#EFEBFF', borderWidth: 2, borderColor: '#2d1f4f' },
  cardLink: { borderWidth: 1.5, borderColor: '#FFD93D', backgroundColor: '#FFFDF0' },
  avi: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  aviTxt: { fontSize: 14, fontWeight: '700', color: '#2d1f4f' },
  info: { flex: 1 },
  name: { fontSize: 14, fontWeight: '700', color: '#2d1f4f' },
  phone: { fontSize: 12, color: '#9b95b0', marginTop: 2 },
  bday: { fontSize: 12, color: '#25D366', marginTop: 2, fontWeight: '600' },
  favTag: { fontSize: 11, color: '#c8a800', marginTop: 2, fontWeight: '600' },
  needsLinkTag: { fontSize: 11, color: '#8B6914', fontWeight: '600', marginTop: 2 },
  linkedTag: { fontSize: 11, color: '#25D366', fontWeight: '700', flexShrink: 0 },
  savedTag: { fontSize: 11, color: '#9b95b0', fontStyle: 'italic', flexShrink: 0 },
  linkBtn: { backgroundColor: '#FFD93D', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 7, flexShrink: 0 },
  linkBtnTxt: { fontSize: 12, fontWeight: '700', color: '#2d1f4f' },
  check: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: '#d6d2e1', justifyContent: 'center', alignItems: 'center' },
  checkOn: { backgroundColor: '#2d1f4f', borderColor: '#2d1f4f' },
  checkmark: { color: '#fff', fontSize: 13, fontWeight: '800' },
  seeMoreBtn: { backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#d6d2e1', borderStyle: 'dashed', borderRadius: 14, padding: 14, alignItems: 'center', marginBottom: 8 },
  seeMoreTxt: { fontSize: 14, fontWeight: '700', color: '#2d1f4f' },
  seeMoreSub: { fontSize: 12, color: '#9b95b0', marginTop: 3 },
  primaryBtn: { backgroundColor: '#2d1f4f', borderRadius: 16, padding: 16, alignItems: 'center', elevation: 3 },
  primaryBtnTxt: { color: '#fff', fontWeight: '700', fontSize: 15 },
  loadBox: { alignItems: 'center', paddingTop: 60 },
  loadTitle: { fontSize: 16, fontWeight: '600', marginTop: 16, color: '#2d1f4f' },
  loadSub: { fontSize: 13, color: '#9b95b0', marginTop: 6 },
  errorBox: { backgroundColor: '#fff3cd', borderRadius: 14, padding: 18, borderWidth: 1, borderColor: '#ffc107' },
  errorTxt: { fontSize: 14, color: '#7d5a00', marginBottom: 14 },
});
