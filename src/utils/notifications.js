import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const DAILY_REMINDER_ID_KEY = 'daily_birthday_reminder';

export async function requestNotificationPermissions() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('birthdays', {
      name: 'Birthday reminders',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#FFD700',
    });
    await Notifications.setNotificationChannelAsync('daily-reminders', {
      name: 'Daily morning check-in',
      importance: Notifications.AndroidImportance.DEFAULT,
      vibrationPattern: [0, 200],
      lightColor: '#FFD700',
    });
  }
  const { status: existing } = await Notifications.getPermissionsAsync();
  if (existing === 'granted') return true;
  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

function nextBirthdayDate(month, day) {
  const now = new Date();
  let next = new Date(now.getFullYear(), month - 1, day, 9, 0, 0);
  if (next.getTime() <= now.getTime()) {
    next = new Date(now.getFullYear() + 1, month - 1, day, 9, 0, 0);
  }
  return next;
}

export async function scheduleBirthdayNotification(contact) {
  if (!contact.month || !contact.day) return null;
  try {
    const trigger = nextBirthdayDate(contact.month, contact.day);
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: `🎂 It's ${contact.name}'s birthday!`,
        body: contact.phone
          ? `Tap to send them a birthday wish on WhatsApp.`
          : `Don't forget to wish them a happy birthday.`,
        data: { contactId: contact.id, contactName: contact.name, phone: contact.phone || '' },
      },
      trigger,
    });
    return id;
  } catch (e) {
    console.error('Failed to schedule notification', e);
    return null;
  }
}

export async function cancelNotification(notificationId) {
  if (!notificationId) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  } catch {}
}

// Counts upcoming birthdays within the next 7 days
function countUpcoming(contacts) {
  const today = new Date();
  let count = 0;
  let names = [];
  for (const c of contacts) {
    if (!c.month || !c.day) continue;
    let next = new Date(today.getFullYear(), c.month - 1, c.day);
    if (next < today) next = new Date(today.getFullYear() + 1, c.month - 1, c.day);
    const days = Math.round((next - today) / 86400000);
    if (days <= 7) {
      count++;
      if (names.length < 3) names.push(c.name);
    }
  }
  return { count, names };
}

// Schedules a daily 9 AM reminder that runs forever
export async function scheduleDailyMorningReminder(contacts) {
  try {
    // Cancel existing daily reminder if any
    const all = await Notifications.getAllScheduledNotificationsAsync();
    for (const n of all) {
      if (n.content?.data?.type === 'daily_reminder') {
        await Notifications.cancelScheduledNotificationAsync(n.identifier);
      }
    }

    const { count, names } = countUpcoming(contacts);
    let title, body;
    if (count === 0) {
      title = '🎂 Good morning';
      body = 'No birthdays this week. Tap to check anyway!';
    } else if (count === 1) {
      title = `🎂 ${names[0]}'s birthday coming up!`;
      body = `Tap to see when and prepare a wish.`;
    } else {
      title = `🎂 ${count} birthdays this week!`;
      body = `${names.slice(0, 3).join(', ')}${count > 3 ? ' and more' : ''} — tap to see.`;
    }

    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        data: { type: 'daily_reminder' },
      },
      trigger: {
        hour: 9,
        minute: 0,
        repeats: true,
        channelId: 'daily-reminders',
      },
    });
  } catch (e) {
    console.error('Failed to schedule daily reminder', e);
  }
}

// Re-schedule all notifications when contacts change.
export async function syncAllBirthdayNotifications(contacts) {
  try {
    // Cancel only individual birthday notifications (preserve daily reminder)
    const all = await Notifications.getAllScheduledNotificationsAsync();
    for (const n of all) {
      if (n.content?.data?.type !== 'daily_reminder') {
        await Notifications.cancelScheduledNotificationAsync(n.identifier);
      }
    }

    const updated = [];
    for (const c of contacts) {
      const notifId = await scheduleBirthdayNotification(c);
      updated.push({ ...c, notificationId: notifId });
    }

    // Re-schedule the daily reminder with updated counts
    await scheduleDailyMorningReminder(contacts);

    return updated;
  } catch (e) {
    console.error('Sync failed', e);
    return contacts;
  }
}
