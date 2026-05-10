import React, { useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  Linking, SafeAreaView, StatusBar,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { loadContacts } from '../utils/storage';
import { daysUntil, isToday, formatDate, initials, avatarColor, whatsappUrl } from '../utils/helpers';

export default function HomeScreen({ navigation }) {
  const [contacts, setContacts] = React.useState([]);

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

  function renderContact({ item: c }) {
    const days = daysUntil(c.month, c.day);
    const today = isToday(c.month, c.day);
    return (
      <TouchableOpacity
        style={[styles.card, today && styles.cardToday]}
        onPress={() => navigation.navigate('AddEdit', { contact: c, contacts })}
        activeOpacity={0.7}
      >
        <View style={[styles.avatar, { backgroundColor: today ? '#f5c518' : avatarColor(c.name) }]}>
          <Text style={styles.avatarText}>{today ? '🎂' : initials(c.name)}</Text>
        </View>
        <View style={styles.cardInfo}>
          <Text style={styles.cardName}>{c.name}</Text>
          <Text style={styles.cardDate}>{formatDate(c.month, c.day)}</Text>
        </View>
        <View style={styles.cardRight}>
          <Text style={[styles.daysText, today && styles.daysToday, days <= 7 && !today && styles.daysSoon]}>
            {today ? 'Today!' : days === 1 ? 'Tomorrow' : `${days}d`}
          </Text>
          {!!c.phone && (
            <TouchableOpacity onPress={() => Linking.openURL(whatsappUrl(c))}>
              <Text style={styles.waLink}>WhatsApp →</Text>
            </TouchableOpacity>
          )}
        </View>
      </TouchableOpacity>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" backgroundColor="#faf9f6" />
      <View style={styles.container}>

        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Birthdays</Text>
            <Text style={styles.subtitle}>{contacts.length} saved</Text>
          </View>
          <TouchableOpacity
            style={styles.addBtn}
            onPress={() => navigation.navigate('AddEdit', { contacts })}
          >
            <Text style={styles.addBtnText}>+ Add</Text>
          </TouchableOpacity>
        </View>

        {/* Today banners */}
        {todayList.map(c => (
          <View key={c.id} style={styles.todayBanner}>
            <Text style={styles.todayLabel}>🎂 TODAY</Text>
            <Text style={styles.todayName}>{c.name}'s birthday!</Text>
            {!!c.phone && (
              <TouchableOpacity
                style={styles.waBannerBtn}
                onPress={() => Linking.openURL(whatsappUrl(c))}
              >
                <Text style={styles.waBannerText}>Send on WhatsApp →</Text>
              </TouchableOpacity>
            )}
          </View>
        ))}

        {/* Gmail scan button */}
        <TouchableOpacity
          style={styles.gmailBtn}
          onPress={() => navigation.navigate('Scan')}
          activeOpacity={0.7}
        >
          <Text style={styles.gmailEmoji}>📧</Text>
          <View style={styles.gmailBtnInfo}>
            <Text style={styles.gmailBtnLabel}>Scan Gmail for birthdays</Text>
            <Text style={styles.gmailBtnSub}>Finds notifications, reminders & invitations</Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>

        {contacts.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyEmoji}>🎂</Text>
            <Text style={styles.emptyTitle}>No birthdays yet</Text>
            <Text style={styles.emptySub}>Scan Gmail above or tap + Add to get started</Text>
          </View>
        ) : (
          <>
            {sorted.length > 0 && (
              <Text style={styles.sectionLabel}>UPCOMING</Text>
            )}
            <FlatList
              data={sorted}
              keyExtractor={c => String(c.id)}
              renderItem={renderContact}
              showsVerticalScrollIndicator={false}
              ListFooterComponent={
                noBirthday.length > 0 ? (
                  <>
                    <Text style={styles.sectionLabel}>MISSING BIRTHDAY</Text>
                    {noBirthday.map(c => (
                      <TouchableOpacity
                        key={c.id}
                        style={[styles.card, { opacity: 0.5 }]}
                        onPress={() => navigation.navigate('AddEdit', { contact: c, contacts })}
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
                ) : null
              }
            />
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#faf9f6' },
  container: { flex: 1, paddingHorizontal: 16, paddingTop: 16 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 },
  title: { fontSize: 32, fontWeight: '700', color: '#1a1a1a', letterSpacing: -0.5 },
  subtitle: { fontSize: 13, color: '#999', marginTop: 2 },
  addBtn: { backgroundColor: '#1a1a1a', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8 },
  addBtnText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  todayBanner: { backgroundColor: '#1a1a1a', borderRadius: 12, padding: 16, marginBottom: 12 },
  todayLabel: { fontSize: 11, color: '#aaa', letterSpacing: 1, marginBottom: 4 },
  todayName: { fontSize: 20, fontWeight: '700', color: '#fff' },
  waBannerBtn: { backgroundColor: '#25D366', borderRadius: 8, paddingHorizontal: 14, paddingVertical: 7, alignSelf: 'flex-start', marginTop: 10 },
  waBannerText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  gmailBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 14, borderWidth: 1, borderColor: '#ede9e3', gap: 10 },
  gmailEmoji: { fontSize: 24 },
  gmailBtnInfo: { flex: 1 },
  gmailBtnLabel: { fontSize: 14, fontWeight: '600', color: '#1a1a1a' },
  gmailBtnSub: { fontSize: 12, color: '#999', marginTop: 2 },
  chevron: { fontSize: 22, color: '#ccc' },
  sectionLabel: { fontSize: 11, fontWeight: '600', color: '#bbb', letterSpacing: 1, marginTop: 8, marginBottom: 8 },
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 12, padding: 13, marginBottom: 9, borderWidth: 1, borderColor: '#ede9e3', gap: 12 },
  cardToday: { backgroundColor: '#fffbe6', borderColor: '#f5c518', borderWidth: 1.5 },
  avatar: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  avatarText: { fontSize: 15, fontWeight: '600', color: '#555' },
  cardInfo: { flex: 1 },
  cardName: { fontSize: 15, fontWeight: '700', color: '#1a1a1a' },
  cardDate: { fontSize: 13, color: '#888', marginTop: 2 },
  cardRight: { alignItems: 'flex-end' },
  daysText: { fontSize: 12, fontWeight: '600', color: '#888' },
  daysToday: { color: '#c8a800' },
  daysSoon: { color: '#c0392b' },
  waLink: { fontSize: 12, color: '#25D366', marginTop: 4 },
  addHint: { fontSize: 12, color: '#ccc' },
  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingBottom: 80 },
  emptyEmoji: { fontSize: 48, marginBottom: 12 },
  emptyTitle: { fontSize: 20, fontWeight: '700', color: '#bbb', marginBottom: 6 },
  emptySub: { fontSize: 14, color: '#ccc', textAlign: 'center' },
});
