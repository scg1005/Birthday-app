import * as Contacts from 'expo-contacts';

export async function fetchPhoneContacts() {
  const { status } = await Contacts.requestPermissionsAsync();
  if (status !== 'granted') {
    throw new Error('Permission to access contacts was denied. Enable it in Settings.');
  }

  const fields = [
    Contacts.Fields.Name,
    Contacts.Fields.PhoneNumbers,
    Contacts.Fields.Birthday,
    Contacts.Fields.Image,
  ];

  // Add starred (favorites) if supported
  if (Contacts.Fields.starred !== undefined) {
    fields.push(Contacts.Fields.starred);
  }

  const { data } = await Contacts.getContactsAsync({ fields });

  const filtered = data
    .filter(c => c.name && c.name.trim().length > 0)
    .map(c => {
      const phone = c.phoneNumbers?.[0]?.number || '';
      let month = null, day = null;
      if (c.birthday?.month != null && c.birthday?.day != null) {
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
        starred: !!c.starred,
        imageUri: c.imageAvailable && c.image?.uri ? c.image.uri : null,
      };
    })
    .sort((a, b) => {
      if (a.starred && !b.starred) return -1;
      if (!a.starred && b.starred) return 1;
      return a.name.localeCompare(b.name);
    });

  return filtered;
}
