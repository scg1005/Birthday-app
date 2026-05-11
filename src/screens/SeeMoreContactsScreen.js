import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  FlatList, StatusBar, TextInput,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { initials, avatarColor } from '../utils/helpers';

export default function SeeMoreContactsScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const { contacts = [], selectedIds = [] } = route.params || {};
  const [selected, setSelected] = useState(new Set(selectedIds));
  const [search, setSearch] = useState('');

  const filtered = contacts.filter(c =>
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

  function handleDone() {
    // Pass all selected IDs back to ContactsImportScreen
    navigation.navigate('ContactsImport', { extraSelections: [...selected] });
  }

  function renderContact({ item: c }) {
    const sel = selected.has(c.id);
    return (
      <TouchableOpacity
        style={[styles.card, sel && styles.cardSelected]}
        onPress={() => toggle(c.id)}
        activeOpacity={0.7}
      >
        <View style={[styles.avi, { backgroundColor: avatarColor(c.name) }]}>
          <Text style={styles.aviText}>{initials(c.name)}</Text>
        </View>
        <View style={styles.info}>
          <Text style={styles.name}>{c.name}</Text>
          {!!c.phone && <Text style={styles.phone}>{c.phone}</Text>}
          {c.starred && <Text style={styles.favTag}>⭐ Favorite</Text>}
        </View>
        <View style={[styles.checkbox, sel && styles.checkboxOn]}>
          {sel && <Text style={styles.checkmark}>✓</Text>}
        </View>
      </TouchableOpacity>
    );
  }

  return (
    <View style={styles.root}>
      <StatusBar barStyle="dark-content" backgroundColor="#faf6ee" />
      <View style={[styles.container, { paddingTop: insets.top + 16 }]}>

        <View style={styles.topRow}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
          <Text style={styles.title}>All Contacts</Text>
          <TouchableOpacity onPress={handleDone}>
            <Text style={styles.doneText}>
              {selected.size > 0 ? `Done (${selected.size})` : 'Done'}
            </Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.subtitle}>
          {contacts.length} contacts without a birthday · ⭐ favorites first
        </Text>

        <TextInput
          style={styles.searchInput}
          placeholder="🔍 Search..."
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
          style={[styles.doneBtn, selected.size === 0 && { opacity: 0.4 }, { marginBottom: Math.max(insets.bottom, 16) }]}
          onPress={handleDone}
          disabled={selected.size === 0}
        >
          <Text style={styles.doneBtnText}>
            {selected.size > 0 ? `Add ${selected.size} contact${selected.size !== 1 ? 's' : ''} to import` : 'Select contacts'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#faf6ee' },
  container: { flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 20 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  title: { fontSize: 16, fontWeight: '700', color: '#2d1f4f' },
  cancelText: { fontSize: 14, color: '#6b6580', fontWeight: '500' },
  doneText: { fontSize: 14, color: '#2d1f4f', fontWeight: '700' },
  subtitle: { fontSize: 12, color: '#6b6580', marginBottom: 12 },
  searchInput: { backgroundColor: '#fff', borderRadius: 14, padding: 13, fontSize: 15, marginBottom: 12, color: '#2d1f4f', elevation: 1 },
  list: { flex: 1, marginBottom: 12 },
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 14, padding: 12, marginBottom: 8, gap: 12, elevation: 1 },
  cardSelected: { backgroundColor: '#EFEBFF', borderWidth: 2, borderColor: '#2d1f4f' },
  avi: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  aviText: { fontSize: 14, fontWeight: '700', color: '#2d1f4f' },
  info: { flex: 1 },
  name: { fontSize: 14, fontWeight: '700', color: '#2d1f4f' },
  phone: { fontSize: 12, color: '#9b95b0', marginTop: 2 },
  favTag: { fontSize: 11, color: '#c8a800', marginTop: 2, fontWeight: '600' },
  checkbox: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: '#d6d2e1', justifyContent: 'center', alignItems: 'center' },
  checkboxOn: { backgroundColor: '#2d1f4f', borderColor: '#2d1f4f' },
  checkmark: { color: '#fff', fontSize: 13, fontWeight: '800' },
  doneBtn: { backgroundColor: '#2d1f4f', borderRadius: 16, padding: 16, alignItems: 'center', elevation: 3 },
  doneBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  emptyText: { textAlign: 'center', color: '#9b95b0', padding: 24 },
});
