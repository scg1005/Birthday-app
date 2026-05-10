import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  ActivityIndicator, SafeAreaView, Alert,
} from 'react-native';
import {
  GoogleSignin,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import { saveGoogleTokens, getGoogleAccessToken, clearGoogleTokens, loadContacts, saveContacts } from '../utils/storage';
import { scanGmailForBirthdays } from '../utils/gmail';
import { formatDate, initials, avatarColor, defaultMessage } from '../utils/helpers';
import { BACKEND_URL, GOOGLE_CLIENT_ID, GOOGLE_WEB_CLIENT_ID } from '../config';

const GMAIL_SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';

GoogleSignin.configure({
  webClientId: GOOGLE_WEB_CLIENT_ID,
  scopes: [GMAIL_SCOPE],
  offlineAccess: false,
});

export default function ScanScreen({ navigation }) {
  const [status, setStatus] = useState('idle');
  const [suggestions, setSuggestions] = useState([]);
  const [added, setAdded] = useState(new Set());
  const [dismissed, setDismissed] = useState(new Set());
  const [error, setError] = useState(null);
  const [progressMessage, setProgressMessage] = useState('');
  const [isSignedIn, setIsSignedIn] = useState(false);

  useEffect(() => {
    getGoogleAccessToken().then(token => setIsSignedIn(!!token));
  }, []);

  // Get an access token that has Gmail scope. If user hasn't granted Gmail
  // permission yet, the system will show a consent dialog.
  async function getGmailAccessToken() {
    // Check current scopes
    try {
      const currentUser = await GoogleSignin.getCurrentUser();
      if (currentUser?.scopes && !currentUser.scopes.includes(GMAIL_SCOPE)) {
        // Need to add Gmail scope - request additional permissions
        await GoogleSignin.addScopes({ scopes: [GMAIL_SCOPE] });
      }
    } catch (e) {
      // If addScopes isn't available or fails, fall through to try getTokens
    }

    const { accessToken } = await GoogleSignin.getTokens();
    if (!accessToken) throw new Error('Failed to retrieve access token');
    return accessToken;
  }

  async function handleSignIn() {
    setStatus('signing-in');
    setError(null);
    try {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      await GoogleSignin.signIn();
      const accessToken = await getGmailAccessToken();
      await saveGoogleTokens(accessToken, null);
      setIsSignedIn(true);
      startScan(accessToken);
    } catch (e) {
      if (e.code === statusCodes.SIGN_IN_CANCELLED) {
        setStatus('idle');
        return;
      }
      if (e.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        setError('Google Play Services not available on this device.');
      } else {
        setError(e.message || 'Sign-in failed: ' + (e.code || 'unknown'));
      }
      setStatus('error');
    }
  }

  async function handleScanWithExistingToken() {
    setStatus('scanning');
    setError(null);
    try {
      const accessToken = await getGmailAccessToken();
      await saveGoogleTokens(accessToken, null);
      startScan(accessToken);
    } catch (e) {
      await clearGoogleTokens();
      setIsSignedIn(false);
      setError('Could not get Gmail access token. Please sign in again. Details: ' + (e.message || e.code));
      setStatus('error');
    }
  }

  async function startScan(accessToken) {
    setStatus('scanning');
    setSuggestions([]);
    setAdded(new Set());
    setDismissed(new Set());
    setError(null);
    setProgressMessage('Searching your inbox...');
    try {
      const results = await scanGmailForBirthdays(accessToken, BACKEND_URL, msg => {
        setProgressMessage(msg);
      });
      const valid = results.filter(r => r.name && r.month >= 1 && r.month <= 12 && r.day >= 1 && r.day <= 31);
      const seen = new Set();
      const deduped = valid.filter(r => {
        const k = r.name.toLowerCase();
        if (seen.has(k)) return false;
        seen.add(k); return true;
      });
      setSuggestions(deduped);
      setStatus('done');
    } catch (e) {
      setError(e.message || 'Something went wrong scanning Gmail.');
      setStatus('error');
    }
  }

  async function confirmSuggestion(s) {
    const contacts = await loadContacts();
    const newContact = {
      id: Date.now() + Math.random(),
      name: s.name,
      phone: '',
      month: s.month,
      day: s.day,
      message: defaultMessage(s.name),
    };
    await saveContacts([...contacts, newContact]);
    setAdded(a => new Set([...a, s.name]));
  }

  async function handleSignOut() {
    Alert.alert('Sign out of Google', 'This will disconnect Gmail scanning.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out', style: 'destructive',
        onPress: async () => {
          try { await GoogleSignin.signOut(); } catch {}
          await clearGoogleTokens();
          setIsSignedIn(false);
          setStatus('idle');
          setSuggestions([]);
        }
      }
    ]);
  }

  const pending = suggestions.filter(s => !dismissed.has(s.name) && !added.has(s.name));

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 40 }}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Gmail Scan</Text>

        {status === 'idle' && !isSignedIn && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Connect your Gmail</Text>
            <Text style={styles.cardBody}>
              Sign in with Google to scan your inbox for birthday notifications, calendar reminders, and party invitations.
            </Text>
            <TouchableOpacity style={styles.googleBtn} onPress={handleSignIn}>
              <Text style={styles.googleBtnText}>Sign in with Google</Text>
            </TouchableOpacity>
          </View>
        )}

        {status === 'idle' && isSignedIn && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Gmail connected ✓</Text>
            <Text style={styles.cardBody}>Tap below to scan your inbox for birthdays.</Text>
            <TouchableOpacity style={styles.scanBtn} onPress={handleScanWithExistingToken}>
              <Text style={styles.scanBtnText}>Scan inbox now</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={handleSignOut} style={{ marginTop: 12 }}>
              <Text style={styles.signOutText}>Sign out of Google</Text>
            </TouchableOpacity>
          </View>
        )}

        {status === 'signing-in' && (
          <View style={styles.loadBox}>
            <ActivityIndicator size="large" color="#1a1a1a" />
            <Text style={styles.loadTitle}>Opening Google sign-in…</Text>
          </View>
        )}

        {status === 'scanning' && (
          <View style={styles.loadBox}>
            <ActivityIndicator size="large" color="#1a1a1a" />
            <Text style={styles.loadTitle}>Scanning your inbox…</Text>
            <Text style={styles.loadSub}>{progressMessage || 'This takes 15–30 seconds'}</Text>
          </View>
        )}

        {status === 'error' && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>⚠️ {error}</Text>
            <TouchableOpacity style={styles.scanBtn} onPress={() => { setStatus('idle'); setError(null); }}>
              <Text style={styles.scanBtnText}>Try again</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={handleSignOut} style={{ marginTop: 12 }}>
              <Text style={styles.signOutText}>Sign out and reset</Text>
            </TouchableOpacity>
          </View>
        )}

        {status === 'done' && (
          <>
            {added.size > 0 && (
              <View style={styles.successBanner}>
                <Text style={styles.successText}>🎂 {added.size} birthday{added.size !== 1 ? 's' : ''} added to your tracker</Text>
              </View>
            )}
            {suggestions.length === 0 && (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyEmoji}>📭</Text>
                <Text style={styles.emptyTitle}>No birthdays found</Text>
                <Text style={styles.emptySub}>No birthday signals found in your inbox.</Text>
              </View>
            )}
            {pending.length > 0 && (
              <>
                <Text style={styles.resultMeta}>{suggestions.length} found — confirm the ones you want to track</Text>
                {pending.map((s, i) => (
                  <View key={i} style={styles.suggestionCard}>
                    <View style={[styles.avatar, { backgroundColor: avatarColor(s.name) }]}>
                      <Text style={styles.avatarText}>{initials(s.name)}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.suggName}>{s.name}</Text>
                      <Text style={styles.suggDate}>{formatDate(s.month, s.day)}
                        <Text style={[styles.badge, s.confidence === 'high' ? styles.badgeHigh : styles.badgeMed]}>  {s.confidence}</Text>
                      </Text>
                      <Text style={styles.suggSource}>{s.source}</Text>
                    </View>
                    <View style={styles.actions}>
                      <TouchableOpacity style={styles.addBtn} onPress={() => confirmSuggestion(s)}>
                        <Text style={styles.addBtnText}>Add</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.skipBtn} onPress={() => setDismissed(d => new Set([...d, s.name]))}>
                        <Text style={styles.skipBtnText}>✕</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </>
            )}
            {pending.length === 0 && suggestions.length > 0 && (
              <Text style={styles.allDone}>All suggestions reviewed.</Text>
            )}
            <TouchableOpacity style={styles.doneBtn} onPress={() => navigation.goBack()}>
              <Text style={styles.doneBtnText}>Done → Back to birthdays</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.rescanBtn} onPress={handleScanWithExistingToken}>
              <Text style={styles.rescanBtnText}>Scan again</Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#faf9f6' },
  container: { flex: 1, paddingHorizontal: 16, paddingTop: 16 },
  backBtn: { marginBottom: 20 },
  backText: { fontSize: 13, color: '#888' },
  title: { fontSize: 26, fontWeight: '700', color: '#1a1a1a', marginBottom: 20 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 14, borderWidth: 1, borderColor: '#ede9e3' },
  cardTitle: { fontSize: 16, fontWeight: '700', marginBottom: 6 },
  cardBody: { fontSize: 14, color: '#888', lineHeight: 20, marginBottom: 16 },
  googleBtn: { backgroundColor: '#4285F4', borderRadius: 8, padding: 12, alignItems: 'center' },
  googleBtnText: { color: '#fff', fontWeight: '600', fontSize: 15 },
  scanBtn: { backgroundColor: '#1a1a1a', borderRadius: 8, padding: 12, alignItems: 'center' },
  scanBtnText: { color: '#fff', fontWeight: '600', fontSize: 15 },
  signOutText: { color: '#c0392b', fontSize: 13, textAlign: 'center' },
  loadBox: { alignItems: 'center', paddingTop: 60, paddingBottom: 40 },
  loadTitle: { fontSize: 16, fontWeight: '600', marginTop: 16, color: '#1a1a1a' },
  loadSub: { fontSize: 13, color: '#999', textAlign: 'center', marginTop: 8, lineHeight: 20, paddingHorizontal: 16 },
  errorBox: { backgroundColor: '#fff3cd', borderRadius: 12, padding: 16, borderWidth: 1, borderColor: '#ffc107', marginBottom: 14 },
  errorText: { fontSize: 14, color: '#7d5a00', marginBottom: 14, lineHeight: 20 },
  successBanner: { backgroundColor: '#e8f5e9', borderRadius: 12, padding: 14, marginBottom: 14, borderWidth: 1, borderColor: '#a5d6a7' },
  successText: { fontSize: 14, color: '#2e7d32' },
  emptyBox: { alignItems: 'center', paddingTop: 40 },
  emptyEmoji: { fontSize: 40, marginBottom: 12 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: '#bbb' },
  emptySub: { fontSize: 13, color: '#ccc', marginTop: 4 },
  resultMeta: { fontSize: 13, color: '#999', marginBottom: 14 },
  suggestionCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: '#ede9e3', gap: 12 },
  avatar: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center', flexShrink: 0 },
  avatarText: { fontSize: 15, fontWeight: '600', color: '#555' },
  suggName: { fontSize: 15, fontWeight: '700', color: '#1a1a1a' },
  suggDate: { fontSize: 12, color: '#aaa', marginTop: 3 },
  badge: { fontSize: 11, fontWeight: '600', borderRadius: 10, paddingHorizontal: 6 },
  badgeHigh: { color: '#2e7d32' },
  badgeMed: { color: '#7d5a00' },
  suggSource: { fontSize: 11, color: '#bbb', marginTop: 2 },
  actions: { flexDirection: 'row', gap: 6 },
  addBtn: { backgroundColor: '#1a1a1a', borderRadius: 8, paddingHorizontal: 14, paddingVertical: 7 },
  addBtnText: { color: '#fff', fontWeight: '600', fontSize: 13 },
  skipBtn: { borderWidth: 1, borderColor: '#e0ddd8', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7 },
  skipBtnText: { color: '#bbb', fontSize: 13 },
  allDone: { textAlign: 'center', fontSize: 13, color: '#aaa', paddingVertical: 16 },
  doneBtn: { backgroundColor: '#1a1a1a', borderRadius: 10, padding: 14, alignItems: 'center', marginTop: 16 },
  doneBtnText: { color: '#fff', fontWeight: '600', fontSize: 15 },
  rescanBtn: { borderWidth: 1, borderColor: '#e0ddd8', borderRadius: 10, padding: 12, alignItems: 'center', marginTop: 10 },
  rescanBtnText: { color: '#aaa', fontSize: 14 },
});
