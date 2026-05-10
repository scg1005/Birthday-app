// Gmail API helpers
// accessToken comes from Google OAuth (stored securely on device)

const GMAIL_BASE = 'https://www.googleapis.com/gmail/v1/users/me';

async function gmailFetch(path, accessToken) {
  const res = await fetch(`${GMAIL_BASE}${path}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err?.error?.message || 'Gmail API error');
  }
  return res.json();
}

async function searchThreads(query, accessToken, maxResults = 20) {
  const params = new URLSearchParams({ q: query, maxResults });
  const data = await gmailFetch(`/threads?${params}`, accessToken);
  return data.threads || [];
}

async function getThread(threadId, accessToken) {
  return gmailFetch(`/threads/${threadId}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`, accessToken);
}

async function getMessage(messageId, accessToken) {
  return gmailFetch(`/messages/${messageId}?format=full`, accessToken);
}

function decodeBody(message) {
  // Try to extract plain text from message parts
  const parts = message.payload?.parts || [message.payload];
  for (const part of parts) {
    if (part?.mimeType === 'text/plain' && part?.body?.data) {
      return atob(part.body.data.replace(/-/g, '+').replace(/_/g, '/'));
    }
  }
  return message.snippet || '';
}

export async function scanGmailForBirthdays(accessToken, backendUrl) {
  const queries = [
    'subject:birthday',
    'from:notification@facebookmail.com birthday',
    'from:calendar-notification@google.com birthday',
    '"happy birthday" subject:birthday',
    'subject:"birthday reminder"',
    'subject:"It\'s" birthday',
  ];

  // Gather email snippets from all queries
  const emailSamples = [];
  const seenIds = new Set();

  for (const query of queries) {
    try {
      const threads = await searchThreads(query, accessToken, 10);
      for (const thread of threads.slice(0, 5)) {
        if (seenIds.has(thread.id)) continue;
        seenIds.add(thread.id);
        try {
          const full = await getThread(thread.id, accessToken);
          const firstMsg = full.messages?.[0];
          if (!firstMsg) continue;
          const subject = firstMsg.payload?.headers?.find(h => h.name === 'Subject')?.value || '';
          const from = firstMsg.payload?.headers?.find(h => h.name === 'From')?.value || '';
          const date = firstMsg.payload?.headers?.find(h => h.name === 'Date')?.value || '';
          emailSamples.push(`Subject: ${subject}\nFrom: ${from}\nDate: ${date}\nSnippet: ${firstMsg.snippet || ''}`);
        } catch {}
      }
    } catch {}
  }

  if (emailSamples.length === 0) return [];

  // Send to backend (which calls Claude) to extract birthdays
  const res = await fetch(`${backendUrl}/api/claude`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      type: 'extract_birthdays',
      emails: emailSamples,
    }),
  });

  if (!res.ok) throw new Error('Backend error');
  const data = await res.json();
  return data.birthdays || [];
}
