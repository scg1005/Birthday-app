import React, { useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  Linking, StatusBar, ScrollView,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { loadContacts } from '../utils/storage';
import { daysUntil, isToday, formatDate, initials, avatarColor, whatsappUrl } from '../utils/helpers';

export default function HomeScreen({ navigation }) {
  const [contacts, setContacts] = React.useState([]);
  const insets = useSafeAreaInsets();

  useFocusEffect(
    useCallback(() => {
      loadContacts().then(setContacts);
    }, [])
  );

  const sorted = [...contacts]
    .filter(c => c.month && c.day)
    .sort((a, b) => daysUntil(a.month, a.day) - daysUntil(b.month, b.day));

  const noBirthday = contacts.filter(c => !c.month || !c.day);
  const todayList = sorted.filter(c => isToday(c.month, c.day));
  const weekList = sorted.filter(c => !isToday(c.month, c.day) && daysUntil(c.month, c.day) <= 7);

  function renderContact(c, isWeek) {
    const days = daysUntil(c.month, c.day);
    const today = isToday(c.month, c.day);
    return (
      <TouchableOpacity
        key={c.id}
        style={[styles.card, today && styles.cardToday, isWeek && styles.cardWeek]}
        onPress={() => navigation.navigate('AddEdit', { contact: c })}
        activeOpacity={0.7}
      >
        <View style={[styles.avatar, { backgroundColor: today ? '#FFD93D' : avatarColor(c.name) }]}>
          <Text style={[styles.avatarText, today && { fontSize: 22 }]}>
            {today ? '🎂' : initials(c.name)}
          </Text>
        </View>
        <View style={styles.cardInfo}>
          <Text style={styles.cardName}>{c.name}</Text>
          <Text style={styles.cardDate}>{formatDate(c.month, c.day)}</Text>
        </View>
        <View style={styles.cardRight}>
          <View style={[
            styles.daysPill,
            today && styles.daysPillToday,
            days <= 7 && !today && styles.daysPillSoon,
          ]}>
            <Text style={[
              styles.daysText,
              today && styles.daysTextToday,
              days <= 7 && !today && styles.daysTextSoon,
            ]}>
              {today ? 'TODAY' : days === 1 ? '1 day' : `${days} days`}
            </Text>
          </View>
          {!!c.phone && (
            <TouchableOpacity onPress={() => Linking.openURL(whatsappUrl(c))} style={styles.waLinkBtn}>
              <Text style={styles.waLink}>💬 WhatsApp</Text>
            </TouchableOpacity>
          )}
        </View>
      </TouchableOpacity>
    );
  }

  const topPad = insets.top + 16;
  const bottomPad = Math.max(insets.bottom, 16);

  return (
    <View style={styles.root}>
      <StatusBar barStyle="dark-content" backgroundColor="#faf6ee" translucent={false} />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.scrollContent, { paddingTop: topPad, paddingBottom: bottomPad + 20 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.container}>
          {/* Decorative header band */}
          <View style={styles.headerBand}>
            <View style={styles.headerRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.greeting}>🎂 Birthdays</Text>
                <Text style={styles.subtitle}>
                  {contacts.length === 0
                    ? 'Tap + to start tracking'
                    : `${contacts.length} ${contacts.length === 1 ? 'person' : 'people'} on your radar`}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.addBtn}
                onPress={() => navigation.navigate('AddEdit')}
              >
                <Text style={styles.addBtnText}>+ Add</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Today banners — biggest, most colorful */}
          {todayList.map(c => (
            <View key={c.id} style={styles.todayCard}>
              <Text style={styles.todayConfetti}>🎉</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.todayLabel}>TODAY</Text>
                <Text style={styles.todayName}>{c.name}'s big day!</Text>
                {!!c.phone && (
                  <TouchableOpacity
                    style={styles.waBannerBtn}
                    onPress={() => Linking.openURL(whatsappUrl(c))}
                  >
                    <Text style={styles.waBannerText}>Send wishes on WhatsApp →</Text>
                  </TouchableOpacity>
                )}
                {!c.phone && (
                  <Text style={styles.todayHint}>
                    Tap their card below to add a phone number.
                  </Text>
                )}
              </View>
            </View>
          ))}

          {/* Action buttons */}
          <View style={styles.actionGrid}>
            <TouchableOpacity
              style={[styles.actionBtn, { backgroundColor: '#FFE5D9' }]}
              onPress={() => navigation.navigate('Scan')}
              activeOpacity={0.7}
            >
              <Text style={styles.actionEmoji}>📧</Text>
              <Text style={styles.actionLabel}>Scan Gmail</Text>
              <Text style={styles.actionSub}>Find birthdays in your inbox</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.actionBtn, { backgroundColor: '#D9F0FF' }]}
              onPress={() => navigation.navigate('ContactsImport')}
              activeOpacity={0.7}
            >
              <Text style={styles.actionEmoji}>📱</Text>
              <Text style={styles.actionLabel}>Phone Contacts</Text>
              <Text style={styles.actionSub}>Import from your phone</Text>
            </TouchableOpacity>
          </View>

          {contacts.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyEmoji}>🎈🎂🎉</Text>
              <Text style={styles.emptyTitle}>Your birthday list is empty</Text>
              <Text style={styles.emptySub}>
                Scan Gmail, import contacts, or tap + Add to start tracking the people you care about.
              </Text>
            </View>
          ) : (
            <>
              {weekList.length > 0 && (
                <>
                  <Text style={styles.sectionLabel}>🔥 THIS WEEK</Text>
                  {weekList.map(c => renderContact(c, true))}
                </>
              )}
              {sorted.filter(c => !isToday(c.month, c.day) && daysUntil(c.month, c.day) > 7).length > 0 && (
                <>
                  <Text style={styles.sectionLabel}>📅 UPCOMING</Text>
                  {sorted
                    .filter(c => !isToday(c.month, c.day) && daysUntil(c.month, c.day) > 7)
                    .map(c => renderContact(c, false))}
                </>
              )}
              {noBirthday.length > 0 && (
                <>
                  <Text style={styles.sectionLabel}>❓ MISSING BIRTHDAY</Text>
                  {noBirthday.map(c => (
                    <TouchableOpacity
                      key={c.id}
                      style={[styles.card, { opacity: 0.5 }]}
                      onPress={() => navigation.navigate('AddEdit', { contact: c })}
                    >
                      <View style={[styles.avatar, { backgroundColor: avatarColor(c.name) }]}>
                        <Text style={styles.avatarText}>{initials(c.name)}</Text>
                      </View>
                      <View style={styles.cardInfo}>
                        <Text style={styles.cardName}>{c.name}</Text>
                        <Text style={styles.cardDate}>No date — tap to add</Text>
                      </View>
                      <Text style={styles.addHint}>Add →</Text>
                    </TouchableOpacity>
                  ))}
                </>
              )}
            </>
          )}
        </View>
      </ScrollView>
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
  headerBand: {
    marginBottom: 18,
    paddingTop: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  greeting: {
    fontSize: 32,
    fontWeight: '800',
    color: '#2d1f4f',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 13,
    color: '#6b6580',
    marginTop: 4,
  },
  addBtn: {
    backgroundColor: '#2d1f4f',
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 22,
    shadowColor: '#2d1f4f',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  addBtnText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  todayCard: {
    backgroundColor: '#FFF3B8',
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderWidth: 2,
    borderColor: '#FFD93D',
    shadowColor: '#FFD93D',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  todayConfetti: { fontSize: 40 },
  todayLabel: {
    fontSize: 11,
    color: '#8B6914',
    letterSpacing: 1.5,
    fontWeight: '700',
    marginBottom: 4,
  },
  todayName: {
    fontSize: 22,
    fontWeight: '800',
    color: '#2d1f4f',
  },
  waBannerBtn: {
    backgroundColor: '#25D366',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
    alignSelf: 'flex-start',
    marginTop: 10,
  },
  waBannerText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
  },
  todayHint: {
    fontSize: 12,
    color: '#8B6914',
    marginTop: 6,
    fontStyle: 'italic',
  },
  actionGrid: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 18,
  },
  actionBtn: {
    flex: 1,
    borderRadius: 18,
    padding: 16,
    minHeight: 110,
    justifyContent: 'center',
  },
  actionEmoji: {
    fontSize: 26,
    marginBottom: 6,
  },
  actionLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#2d1f4f',
    marginBottom: 2,
  },
  actionSub: {
    fontSize: 11,
    color: '#6b6580',
    lineHeight: 14,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#9b95b0',
    letterSpacing: 1.2,
    marginTop: 18,
    marginBottom: 10,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },
  cardToday: {
    backgroundColor: '#FFF9DD',
    borderWidth: 2,
    borderColor: '#FFD93D',
  },
  cardWeek: {
    backgroundColor: '#FFF5F0',
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#2d1f4f',
  },
  cardInfo: { flex: 1 },
  cardName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#2d1f4f',
  },
  cardDate: {
    fontSize: 13,
    color: '#8a8398',
    marginTop: 2,
  },
  cardRight: { alignItems: 'flex-end', gap: 4 },
  daysPill: {
    backgroundColor: '#f0eef5',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  daysPillToday: {
    backgroundColor: '#FFD93D',
  },
  daysPillSoon: {
    backgroundColor: '#FFD9C2',
  },
  daysText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#6b6580',
    letterSpacing: 0.3,
  },
  daysTextToday: { color: '#8B6914' },
  daysTextSoon: { color: '#A94B1B' },
  waLinkBtn: { paddingVertical: 2 },
  waLink: { fontSize: 11, color: '#25D366', fontWeight: '600' },
  addHint: { fontSize: 12, color: '#bbb' },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 40,
    paddingHorizontal: 12,
  },
  emptyEmoji: { fontSize: 38, marginBottom: 14 },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#2d1f4f',
    marginBottom: 8,
  },
  emptySub: {
    fontSize: 14,
    color: '#6b6580',
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 280,
  },
});
