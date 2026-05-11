import React, { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  Linking, StatusBar, ActivityIndicator, Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { loadContacts, saveContacts } from '../utils/storage';
import { formatDate, daysUntil, isToday, avatarColor, initials, whatsappUrl } from '../utils/helpers';
import { fetchEmailContextForPerson } from '../utils/gmail';
import { BACKEND_URL } from '../config';

const CATEGORIES = [
  { key: 'close-family', label: '❤️ Close Family' },
  { key: 'close-friend', label: '🎉 Close Friend' },
  { key: 'elders', label: '👴 Formal / Elders' },
  { key: 'distant', label: '👋 Distant Friend' },
  { key: 'away', label: '💌 Haven\'t chatted' },
  { key: 'work', label: '💼 Work Colleague' },
];

function ContactAvatar({ contact, size = 58 }) {
  if (contact.imageUri) {
    return (
      <Image
        source={{ uri: contact.imageUri }}
        style={{ width: size, height: size, borderRadius: size / 2 }}
      />
    );
  }
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: avatarColor(contact.name), justifyContent: 'center', alignItems: 'center' }}>
      <Text style={{ fontSize: size * 0.31, fontWeight: '700', color: '#2d1f4f' }}>{initials(contact.name)}</Text>
    </View>
  );
}

export default function ContactDetailScreen({ route, navigation }) {
  const insets = useSafeAreaInsets();
  const initialContact = route.params?.contact;
  const [contact, setContact] = useState(initialContact);
  const [activeTab, setActiveTab] = useState('message');

  // Suggestion state
  const [suggestionStatus, setSuggestionStatus] = useState('idle'); // idle | loading | ready | error
  const [suggestions, setSuggestions] = useState([]);
  const [suggestionError, setSuggestionError] = useState(null);
  const [activeCategory, setActiveCategory] = useState(null); // null = mix

  // Reload contact from storage whenever this screen comes into focus
  useFocusEffect(
    useCallback(() => {
      if (!initialContact?.id) return;
      loadContacts().then(contacts => {
        const updated = contacts.find(c => c.id === initialContact.id);
        if (updated) setContact(updated);
      });
      // Reset suggestions so fresh notes/email are picked up
      setSuggestions([]);
      setSuggestionStatus('idle');
      setActiveCategory(null);
    }, [initialContact?.id])
  );

  if (!contact) return null;

  const days = contact.month && contact.day ? daysUntil(contact.month, contact.day) : null;
  const today = contact.month && contact.day ? isToday(contact.month, contact.day) : false;

  async function fetchSuggestions(category) {
    setSuggestionStatus('loading');
    setSuggestionError(null);
    setActiveCategory(category);

    try {
      let emailContext = '';
      if (contact.email) {
        try {
          const { accessToken } = await GoogleSignin.getTokens();
          if (accessToken) emailContext = await fetchEmailContextForPerson(contact.email, accessToken, 8);
        } catch {}
      }

      const res = await fetch(`${BACKEND_URL}/api/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: contact.name,
          notes: contact.notes || '',
          emailContext,
          category: category || 'mix',
        }),
      });

      if (!res.ok) throw new Error(`Backend error (${res.status})`);
      const data = await res.json();
      if (!Array.isArray(data.messages) || !data.messages.length) throw new Error('No messages returned');
      setSuggestions(data.messages);
      setSuggestionStatus('ready');
    } catch (e) {
      setSuggestionError(e.message || 'Could not generate suggestions');
      setSuggestionStatus('error');
    }
  }

  async function handlePickSuggestion(text) {
    const contacts = await loadContacts();
    const updated = contacts.map(c =>
      c.id === contact.id ? { ...c, message: text } : c
    );
    await saveContacts(updated);
    setContact(prev => ({ ...prev, message: text }));
    setSuggestions([]);
    setSuggestionStatus('idle');
    setActiveCategory(null);
  }

  function dayLabel() {
    if (days === null) return '';
    if (today) return '🎉 Today!';
    if (days === 1) return 'Tomorrow';
    return `${days} days away`;
  }

  const categoryLabel = activeCategory
    ? CATEGORIES.find(c => c.key === activeCategory)?.label
    : 'BEST MIX';

  return (
    <View style={st.root}>
      <StatusBar barStyle="light-content" backgroundColor="#2d1f4f" />

      <View style={[st.header, { paddingTop: insets.top + 10 }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={st.backBtn}>
          <Text style={st.backText}>← Back</Text>
        </TouchableOpacity>

        <View style={st.heroRow}>
          <ContactAvatar contact={contact} size={58} />
          <View style={st.heroInfo}>
            <Text style={st.heroName}>{contact.name}</Text>
            {contact.month && contact.day ? (
              <Text style={st.heroBday}>
                🎂 {formatDate(contact.month, contact.day)}
                {days !== null && <Text style={st.heroDays}>  ·  {dayLabel()}</Text>}
              </Text>
            ) : (
              <Text style={st.heroBdayMissing}>No birthday saved</Text>
            )}
            {!!contact.phone && (
              <TouchableOpacity onPress={() => Linking.openURL(whatsappUrl(contact))} style={st.waBtnSmall}>
                <Text style={st.waBtnText}>Send WhatsApp →</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        <View style={st.tabs}>
          <TouchableOpacity style={[st.tab, activeTab === 'message' && st.tabActive]} onPress={() => setActiveTab('message')}>
            <Text style={[st.tabText, activeTab === 'message' && st.tabTextActive]}>🎂 Birthday Message</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[st.tab, activeTab === 'details' && st.tabActive]} onPress={() => setActiveTab('details')}>
            <Text style={[st.tabText, activeTab === 'details' && st.tabTextActive]}>👤 Contact Details</Text>
          </TouchableOpacity>
        </View>
      </View>

      {activeTab === 'message' && (
        <ScrollView style={st.body} contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 20) + 20 }} showsVerticalScrollIndicator={false}>

          <Text style={st.sectionLabel}>CURRENT MESSAGE</Text>
          <View style={st.messageBox}>
            <Text style={st.messageText}>{contact.message || '(No message set)'}</Text>
          </View>

          {/* Suggest button */}
          <TouchableOpacity
            style={st.suggestBtn}
            onPress={() => fetchSuggestions(null)}
            disabled={suggestionStatus === 'loading'}
          >
            {suggestionStatus === 'loading' ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <ActivityIndicator size="small" color="#2d1f4f" />
                <Text style={st.suggestBtnText}>Generating…</Text>
              </View>
            ) : (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ fontSize: 16 }}>✨</Text>
                <Text style={[st.suggestBtnText, { flex: 1 }]}>Suggest messages for me</Text>
                {suggestionStatus === 'ready' && <Text style={st.refreshText}>↻ Refresh</Text>}
              </View>
            )}
          </TouchableOpacity>

          {suggestionStatus === 'error' && (
            <View style={st.errorBox}>
              <Text style={st.errorText}>⚠️ {suggestionError}</Text>
            </View>
          )}

          {/* Category chips + suggestions — shown after first suggest tap */}
          {(suggestionStatus === 'ready' || suggestionStatus === 'loading') && (
            <>
              {/* Category chips */}
              <Text style={st.chipsLabel}>OR PICK A STYLE</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={st.chipsScroll} contentContainerStyle={{ gap: 8, paddingRight: 4 }}>
                {CATEGORIES.map(cat => (
                  <TouchableOpacity
                    key={cat.key}
                    style={[st.chip, activeCategory === cat.key && st.chipActive]}
                    onPress={() => fetchSuggestions(cat.key)}
                    disabled={suggestionStatus === 'loading'}
                  >
                    <Text style={[st.chipText, activeCategory === cat.key && st.chipTextActive]}>
                      {cat.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              {/* Suggestions */}
              {suggestionStatus === 'ready' && (
                <>
                  <Text style={st.suggLabel}>{categoryLabel?.toUpperCase() || 'BEST MIX'}</Text>
                  {suggestions.map((s, i) => (
                    <TouchableOpacity
                      key={i}
                      style={[st.suggCard, activeCategory && st.suggCardCategory]}
                      onPress={() => handlePickSuggestion(s)}
                      activeOpacity={0.75}
                    >
                      <Text style={[st.suggNum, activeCategory && st.suggNumCategory]}>OPTION {i + 1}</Text>
                      <Text style={st.suggText}>{s}</Text>
                      <Text style={st.suggPick}>Tap to use this →</Text>
                    </TouchableOpacity>
                  ))}
                </>
              )}
            </>
          )}

          {!!contact.phone && (
            <TouchableOpacity style={st.sendBtn} onPress={() => Linking.openURL(whatsappUrl(contact))}>
              <Text style={st.sendBtnText}>Send on WhatsApp →</Text>
            </TouchableOpacity>
          )}
        </ScrollView>
      )}

      {activeTab === 'details' && (
        <ScrollView style={st.body} contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 20) + 20 }} showsVerticalScrollIndicator={false}>
          <DetailRow icon="📞" label="WHATSAPP NUMBER" value={contact.phone} emptyText="Not added yet"
            onEdit={() => navigation.navigate('AddEdit', { contact })} />
          <DetailRow icon="📧" label="EMAIL" value={contact.email} emptyText="Not added yet"
            onEdit={() => navigation.navigate('AddEdit', { contact })} />
          <DetailRow icon="📝" label="NOTES" value={contact.notes} emptyText="No notes yet — add to personalise message suggestions"
            onEdit={() => navigation.navigate('AddEdit', { contact })} />
          <DetailRow icon="🎂" label="BIRTHDAY"
            value={contact.month && contact.day ? formatDate(contact.month, contact.day) : null}
            emptyText="No birthday saved"
            onEdit={() => navigation.navigate('AddEdit', { contact })} />
          {contact.month && contact.day && (
            <View style={st.notifCard}>
              <Text style={st.notifText}>
                ⏰ Next reminder: <Text style={st.notifBold}>{formatDate(contact.month, contact.day)} at 9:00 AM</Text>
              </Text>
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
}

function DetailRow({ icon, label, value, emptyText, onEdit }) {
  return (
    <View style={st.detailRow}>
      <Text style={st.detailIcon}>{icon}</Text>
      <View style={st.detailInfo}>
        <Text style={st.detailLabel}>{label}</Text>
        {value ? <Text style={st.detailValue}>{value}</Text> : <Text style={st.detailEmpty}>{emptyText}</Text>}
      </View>
      <TouchableOpacity style={st.editBadge} onPress={onEdit}>
        <Text style={st.editBadgeText}>{value ? 'Edit' : 'Add'}</Text>
      </TouchableOpacity>
    </View>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#faf6ee' },
  header: { backgroundColor: '#2d1f4f', paddingHorizontal: 20, paddingBottom: 0 },
  backBtn: { marginBottom: 16 },
  backText: { color: '#9b8fc0', fontSize: 14, fontWeight: '500' },
  heroRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, marginBottom: 20 },
  heroInfo: { flex: 1 },
  heroName: { fontSize: 22, fontWeight: '800', color: '#fff', letterSpacing: -0.3 },
  heroBday: { fontSize: 13, color: '#9b8fc0', marginTop: 4 },
  heroBdayMissing: { fontSize: 13, color: '#6b5f90', marginTop: 4, fontStyle: 'italic' },
  heroDays: { color: '#FFD93D', fontWeight: '600' },
  waBtnSmall: { backgroundColor: '#25D366', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6, alignSelf: 'flex-start', marginTop: 8 },
  waBtnText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  tabs: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#3d2d6f', marginTop: 4 },
  tab: { flex: 1, paddingVertical: 12, alignItems: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabActive: { borderBottomColor: '#FFD93D' },
  tabText: { fontSize: 13, fontWeight: '600', color: '#6b5f90' },
  tabTextActive: { color: '#FFD93D' },
  body: { flex: 1, paddingHorizontal: 20, paddingTop: 18 },
  sectionLabel: { fontSize: 11, fontWeight: '700', color: '#6b6580', letterSpacing: 1, marginBottom: 8 },
  messageBox: { backgroundColor: '#fff', borderRadius: 14, padding: 14, marginBottom: 12, elevation: 1, minHeight: 70 },
  messageText: { fontSize: 14, color: '#2d1f4f', lineHeight: 21 },
  suggestBtn: { backgroundColor: '#EFEBFF', borderWidth: 1, borderColor: '#d6cdf5', borderRadius: 13, padding: 13, marginBottom: 14 },
  suggestBtnText: { fontSize: 14, fontWeight: '700', color: '#2d1f4f' },
  refreshText: { fontSize: 12, color: '#9b95b0' },
  errorBox: { backgroundColor: '#fff3cd', borderRadius: 12, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: '#ffc107' },
  errorText: { fontSize: 13, color: '#7d5a00' },
  chipsLabel: { fontSize: 10, fontWeight: '700', color: '#6b6580', letterSpacing: 0.8, marginBottom: 8 },
  chipsScroll: { marginBottom: 14 },
  chip: { backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#e0ddd8', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 7 },
  chipActive: { backgroundColor: '#2d1f4f', borderColor: '#2d1f4f' },
  chipText: { fontSize: 12, fontWeight: '600', color: '#6b6580', whiteSpace: 'nowrap' },
  chipTextActive: { color: '#fff' },
  suggLabel: { fontSize: 10, fontWeight: '700', color: '#6b6580', letterSpacing: 1, marginBottom: 8 },
  suggCard: { backgroundColor: '#fff', borderLeftWidth: 4, borderLeftColor: '#2d1f4f', borderRadius: 12, padding: 13, marginBottom: 10, elevation: 1 },
  suggCardCategory: { borderLeftColor: '#FF6B6B' },
  suggNum: { fontSize: 10, fontWeight: '700', color: '#2d1f4f', letterSpacing: 0.5, marginBottom: 5 },
  suggNumCategory: { color: '#FF6B6B' },
  suggText: { fontSize: 14, color: '#2d1f4f', lineHeight: 21, marginBottom: 7 },
  suggPick: { fontSize: 11, color: '#9b95b0', fontStyle: 'italic' },
  sendBtn: { backgroundColor: '#25D366', borderRadius: 14, padding: 15, alignItems: 'center', marginTop: 10, elevation: 2 },
  sendBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  detailRow: { backgroundColor: '#fff', borderRadius: 14, padding: 14, marginBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 12, elevation: 1 },
  detailIcon: { fontSize: 22, flexShrink: 0 },
  detailInfo: { flex: 1 },
  detailLabel: { fontSize: 10, fontWeight: '700', color: '#9b95b0', letterSpacing: 0.8, marginBottom: 3 },
  detailValue: { fontSize: 14, fontWeight: '600', color: '#2d1f4f' },
  detailEmpty: { fontSize: 13, color: '#bbb', fontStyle: 'italic' },
  editBadge: { backgroundColor: '#EFEBFF', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5, flexShrink: 0 },
  editBadgeText: { fontSize: 11, fontWeight: '700', color: '#2d1f4f' },
  notifCard: { backgroundColor: '#fff3cd', borderWidth: 1, borderColor: '#FFD93D', borderRadius: 13, padding: 13, marginBottom: 12 },
  notifText: { fontSize: 13, color: '#8B6914' },
  notifBold: { fontWeight: '700' },
});
