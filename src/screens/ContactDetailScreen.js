import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  Linking, StatusBar, ActivityIndicator, Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { loadContacts, saveContacts, getGoogleAccessToken } from '../utils/storage';
import { formatDate, daysUntil, isToday, avatarColor, initials, whatsappUrl } from '../utils/helpers';
import { fetchEmailContextForPerson } from '../utils/gmail';
import { BACKEND_URL } from '../config';

export default function ContactDetailScreen({ route, navigation }) {
  const insets = useSafeAreaInsets();
  const { contact: initialContact } = route.params;
  const [contact, setContact] = useState(initialContact);
  const [activeTab, setActiveTab] = useState('message');
  const [suggestionStatus, setSuggestionStatus] = useState('idle');
  const [suggestions, setSuggestions] = useState([]);
  const [suggestionError, setSuggestionError] = useState(null);

  const days = contact.month && contact.day ? daysUntil(contact.month, contact.day) : null;
  const today = contact.month && contact.day ? isToday(contact.month, contact.day) : false;

  async function handleSuggestMessages() {
    setSuggestionStatus('loading');
    setSuggestionError(null);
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
        body: JSON.stringify({ name: contact.name, notes: contact.notes || '', emailContext }),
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
  }

  function dayLabel() {
    if (!days && days !== 0) return '';
    if (today) return '🎉 Today!';
    if (days === 1) return 'Tomorrow';
    return `${days} days away`;
  }

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor="#2d1f4f" />

      {/* Purple header */}
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>

        <View style={styles.heroRow}>
          <View style={[styles.avatar, { backgroundColor: avatarColor(contact.name) }]}>
            <Text style={styles.avatarText}>{initials(contact.name)}</Text>
          </View>
          <View style={styles.heroInfo}>
            <Text style={styles.heroName}>{contact.name}</Text>
            {contact.month && contact.day ? (
              <Text style={styles.heroBday}>
                🎂 {formatDate(contact.month, contact.day)}
                {days !== null && <Text style={styles.heroDays}>  ·  {dayLabel()}</Text>}
              </Text>
            ) : (
              <Text style={styles.heroBdayMissing}>No birthday saved</Text>
            )}
            {!!contact.phone && (
              <TouchableOpacity onPress={() => Linking.openURL(whatsappUrl(contact))} style={styles.waBtnSmall}>
                <Text style={styles.waBtnText}>Send WhatsApp →</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Tabs */}
        <View style={styles.tabs}>
          <TouchableOpacity style={[styles.tab, activeTab === 'message' && styles.tabActive]} onPress={() => setActiveTab('message')}>
            <Text style={[styles.tabText, activeTab === 'message' && styles.tabTextActive]}>🎂 Birthday Message</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.tab, activeTab === 'details' && styles.tabActive]} onPress={() => setActiveTab('details')}>
            <Text style={[styles.tabText, activeTab === 'details' && styles.tabTextActive]}>👤 Contact Details</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Birthday Message Tab */}
      {activeTab === 'message' && (
        <ScrollView style={styles.body} contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 20) + 20 }} showsVerticalScrollIndicator={false}>
          <Text style={styles.sectionLabel}>CURRENT MESSAGE</Text>
          <View style={styles.messageBox}>
            <Text style={styles.messageText}>{contact.message || '(No message set)'}</Text>
          </View>

          <TouchableOpacity
            style={styles.suggestBtn}
            onPress={handleSuggestMessages}
            disabled={suggestionStatus === 'loading'}
          >
            {suggestionStatus === 'loading' ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <ActivityIndicator size="small" color="#2d1f4f" />
                <Text style={styles.suggestBtnText}>Generating ideas…</Text>
              </View>
            ) : (
              <Text style={styles.suggestBtnText}>
                {suggestionStatus === 'ready' ? '✨ Regenerate 5 suggestions' : '✨ Suggest 5 messages for me'}
              </Text>
            )}
          </TouchableOpacity>
          <Text style={styles.suggestHint}>
            Add notes on their contact page for personalised suggestions
          </Text>

          {suggestionStatus === 'error' && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>⚠️ {suggestionError}</Text>
            </View>
          )}

          {suggestionStatus === 'ready' && suggestions.map((s, i) => (
            <TouchableOpacity key={i} style={styles.suggestionCard} onPress={() => handlePickSuggestion(s)} activeOpacity={0.75}>
              <Text style={styles.suggNum}>OPTION {i + 1}</Text>
              <Text style={styles.suggText}>{s}</Text>
              <Text style={styles.suggPick}>Tap to use this →</Text>
            </TouchableOpacity>
          ))}

          {!!contact.phone && (
            <TouchableOpacity style={styles.sendBtn} onPress={() => Linking.openURL(whatsappUrl(contact))}>
              <Text style={styles.sendBtnText}>Send on WhatsApp →</Text>
            </TouchableOpacity>
          )}
        </ScrollView>
      )}

      {/* Contact Details Tab */}
      {activeTab === 'details' && (
        <ScrollView style={styles.body} contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 20) + 20 }} showsVerticalScrollIndicator={false}>

          <DetailRow icon="📞" label="WHATSAPP NUMBER" value={contact.phone} emptyText="Not added yet"
            onEdit={() => navigation.navigate('AddEdit', { contact })} />
          <DetailRow icon="📧" label="EMAIL" value={contact.email} emptyText="Not added yet"
            onEdit={() => navigation.navigate('AddEdit', { contact })} />
          <DetailRow icon="📝" label="NOTES" value={contact.notes} emptyText="No notes yet"
            onEdit={() => navigation.navigate('AddEdit', { contact })} />
          <DetailRow icon="🎂" label="BIRTHDAY"
            value={contact.month && contact.day ? formatDate(contact.month, contact.day) : null}
            emptyText="No birthday saved"
            onEdit={() => navigation.navigate('AddEdit', { contact })} />

          {contact.month && contact.day && (
            <View style={styles.notifCard}>
              <Text style={styles.notifText}>
                ⏰ Next reminder: <Text style={styles.notifBold}>
                  {formatDate(contact.month, contact.day)} at 9:00 AM
                </Text>
              </Text>
            </View>
          )}

          <TouchableOpacity style={styles.editFullBtn} onPress={() => navigation.navigate('AddEdit', { contact })}>
            <Text style={styles.editFullBtnText}>✏️ Edit full contact</Text>
          </TouchableOpacity>
        </ScrollView>
      )}
    </View>
  );
}

function DetailRow({ icon, label, value, emptyText, onEdit }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailIcon}>{icon}</Text>
      <View style={styles.detailInfo}>
        <Text style={styles.detailLabel}>{label}</Text>
        {value
          ? <Text style={styles.detailValue}>{value}</Text>
          : <Text style={styles.detailEmpty}>{emptyText}</Text>
        }
      </View>
      <TouchableOpacity style={styles.editBadge} onPress={onEdit}>
        <Text style={styles.editBadgeText}>{value ? 'Edit' : 'Add'}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#faf6ee' },
  header: { backgroundColor: '#2d1f4f', paddingHorizontal: 20, paddingBottom: 0 },
  backBtn: { marginBottom: 16 },
  backText: { color: '#9b8fc0', fontSize: 14, fontWeight: '500' },
  heroRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, marginBottom: 20 },
  avatar: { width: 58, height: 58, borderRadius: 29, justifyContent: 'center', alignItems: 'center', flexShrink: 0 },
  avatarText: { fontSize: 18, fontWeight: '700', color: '#2d1f4f' },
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
  messageBox: { backgroundColor: '#fff', borderRadius: 14, padding: 14, marginBottom: 14, elevation: 1, minHeight: 70 },
  messageText: { fontSize: 14, color: '#2d1f4f', lineHeight: 21 },
  suggestBtn: { backgroundColor: '#EFEBFF', borderWidth: 1, borderColor: '#d6cdf5', borderRadius: 13, padding: 13, alignItems: 'center', marginBottom: 6 },
  suggestBtnText: { fontSize: 14, fontWeight: '700', color: '#2d1f4f' },
  suggestHint: { fontSize: 11, color: '#9b95b0', fontStyle: 'italic', textAlign: 'center', marginBottom: 14 },
  errorBox: { backgroundColor: '#fff3cd', borderRadius: 12, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: '#ffc107' },
  errorText: { fontSize: 13, color: '#7d5a00' },
  suggestionCard: { backgroundColor: '#fff', borderLeftWidth: 4, borderLeftColor: '#2d1f4f', borderRadius: 12, padding: 13, marginBottom: 10, elevation: 1 },
  suggNum: { fontSize: 10, fontWeight: '700', color: '#2d1f4f', letterSpacing: 0.5, marginBottom: 5 },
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
  editFullBtn: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#d6d2e1', borderRadius: 14, padding: 14, alignItems: 'center', marginTop: 4 },
  editFullBtnText: { fontSize: 14, fontWeight: '700', color: '#2d1f4f' },
});
