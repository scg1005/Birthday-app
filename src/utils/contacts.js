import * as Contacts from 'expo-contacts';

export async function fetchPhoneContacts() {
  const { status } = await Contacts.requestPermissionsAsync();
  if (status !== 'granted') {
    throw new Error('Permission to access contacts was denied. Enable it in Settings.');
  }

  const { data } = await Contacts.getContactsAsync({
    fields: [
      Contacts.Fields.Name,
      Contacts.Fields.PhoneNumbers,
      Contacts.Fields.Birthday,
    ],
  });

  const filtered = data
    .filter(c => c.name && c.name.trim().length > 0)
    .map(c => {
      const phone = c.phoneNumbers?.[0]?.number || '';
      let month = null, day = null;
      if (c.birthday?.month != null && c.birthday?.day != null) {
        // expo-contacts uses 0-based months on iOS, 1-based on Android
        const m = c.birthday.month;
        month = (m >= 1 && m <= 12) ? m : (m + 1);
        day = c.birthday.day;
      }
      return {
        id: c.id,
        name: c.name.trim(),
        phone: phone.replace(/\s/g, ''),
        month,
        day,
        hasBirthday: !!month,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  return filtered;
}
