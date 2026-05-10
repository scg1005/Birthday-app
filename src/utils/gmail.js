// Gmail API helpers
const GMAIL_BASE = 'https://www.googleapis.com/gmail/v1/users/me';

async function gmailFetch(path, accessToken) {
  const res = await fetch(`${GMAIL_BASE}${path}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    let err;
    try { err = await res.json(); } catch { err = { error: { message: `HTTP ${res.status}` } }; }
    const msg = err?.error?.message || `Gmail API error (${res.status})`;
    throw new Error(msg);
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

// Used by Gmail scan flow
export async function scanGmailForBirthdays(accessToken, backendUrl, onProgress) {
  const queries = [
    'birthday',
    'subject:birthday',
    'happy birthday',
    'from:facebookmail.com birthday',
    'from:facebook.com birthday',
    'from:calendar-notification@google.com birthday',
    'from:linkedin.com birthday',
    'birthday reminder',
    'birthday invitation',
  ];

  const emailSamples = [];
  const seenIds = new Set();
  let firstError = null;
  let totalThreadsFound = 0;

  for (const query of queries) {
    try {
      const threads = await searchThreads(query, accessToken, 10);
      totalThreadsFound += threads.length;
      onProgress?.(`Searching... found ${totalThreadsFound} threads so far`);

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
        } catch (e) {
          if (!firstError) firstError = e;
        }
      }
    } catch (e) {
      if (!firstError) firstError = e;
      if (queries.indexOf(query) === 0 && totalThreadsFound === 0) {
        throw new Error(`Gmail access failed: ${e.message}. Try signing out and back in.`);
      }
    }
  }

  onProgress?.(`Analyzing ${emailSamples.length} emails...`);

  if (emailSamples.length === 0) {
    if (firstError) throw new Error(`No birthdays found. Last error: ${firstError.message}`);
    return [];
  }

  const res = await fetch(`${backendUrl}/api/claude`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'extract_birthdays', emails: emailSamples }),
  });

  if (!res.ok) {
    let errMsg = 'Backend error';
    try { const err = await res.json(); errMsg = err.error || errMsg; } catch {}
    throw new Error(`Backend error (${res.status}): ${errMsg}`);
  }
  const data = await res.json();
  return data.birthdays || [];
}

// Fetch recent email subjects/snippets exchanged with a specific person (by email address).
// Used to personalize birthday wishes.
export async function fetchEmailContextForPerson(email, accessToken, maxThreads = 10) {
  if (!email) return '';
  const query = `from:${email} OR to:${email}`;
  try {
    const threads = await searchThreads(query, accessToken, maxThreads);
    if (!threads.length) return '';

    const lines = [];
    for (const thread of threads.slice(0, maxThreads)) {
      try {
        const full = await getThread(thread.id, accessToken);
        const firstMsg = full.messages?.[0];
        if (!firstMsg) continue;
        const subject = firstMsg.payload?.headers?.find(h => h.name === 'Subject')?.value || '';
        const date = firstMsg.payload?.headers?.find(h => h.name === 'Date')?.value || '';
        const snippet = (firstMsg.snippet || '').slice(0, 220);
        if (subject || snippet) {
          lines.push(`[${date}] ${subject} — ${snippet}`);
        }
      } catch {}
    }
    return lines.join('\n');
  } catch (e) {
    return '';
  }
}
