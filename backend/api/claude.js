// Vercel serverless function — proxies Claude API calls securely
// Deploy this to Vercel so your Anthropic API key stays off the device

export default async function handler(req, res) {
  // CORS headers for mobile app
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { type, emails } = req.body;

  if (type !== 'extract_birthdays') {
    return res.status(400).json({ error: 'Unknown request type' });
  }

  const emailText = emails.slice(0, 30).join('\n\n---\n\n');

  const prompt = `Extract birthday information from these emails. For each person whose birthday you can identify, output their name, birth month, birth day, the email source, and a confidence level.

Emails:
${emailText}

Respond ONLY with a JSON array, no preamble or markdown:
[{"name":"Full Name","month":3,"day":15,"source":"Facebook notification","confidence":"high"}]

Confidence levels: "high" = explicit birthday notification, "medium" = invitation or calendar reminder, "low" = mentioned in passing.
If no birthdays found, return: []`;

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 1000,
        messages: [{ role: 'user', content: prompt }],
      }),
    });

    const data = await response.json();
    if (data.error) throw new Error(data.error.message);

    const text = data.content?.[0]?.text?.trim() || '[]';
    const clean = text.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
    const birthdays = JSON.parse(clean);

    return res.status(200).json({ birthdays });
  } catch (e) {
    console.error('Claude API error:', e);
    return res.status(500).json({ error: e.message || 'Failed to extract birthdays' });
  }
}
