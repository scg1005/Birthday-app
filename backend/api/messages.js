export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { name, notes, emailContext } = req.body || {};
  if (!name) return res.status(400).json({ error: 'name required' });

  const contextLines = [];
  if (notes && notes.trim()) contextLines.push(`Notes about ${name}:\n${notes.trim()}`);
  if (emailContext && emailContext.trim()) contextLines.push(`Recent email exchanges with ${name}:\n${emailContext.trim()}`);

  const context = contextLines.length
    ? contextLines.join('\n\n')
    : `(No additional context provided about ${name}.)`;

  const prompt = `Generate 5 distinct birthday wishes for ${name} that the user could send via WhatsApp.

${context}

Requirements:
- Each message should be 1-3 sentences max, feel like a real person wrote it (not a greeting card)
- The 5 messages must have CLEARLY DIFFERENT tones: warm/sincere, playful/witty, short/casual, heartfelt/deep, funny/light
- When notes or email context mention something specific (a project, recent event, shared joke, mutual interest), reference it naturally in at least 2 of the messages
- Don't use cliché phrases like "many more to come" or "another trip around the sun"
- Include 1-2 emojis per message, no more
- Use first-person voice (as if the user is sending it)
- Use their name naturally once where it feels right — don't force it in every message
- Don't include placeholder text like [Name] or [something specific]

Respond ONLY with valid JSON, no preamble or markdown:
{"messages": ["message 1", "message 2", "message 3", "message 4", "message 5"]}`;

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
        max_tokens: 1200,
        messages: [{ role: 'user', content: prompt }],
      }),
    });

    const data = await response.json();
    if (data.error) throw new Error(data.error.message);

    const text = data.content?.[0]?.text?.trim() || '';
    const clean = text.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
    const parsed = JSON.parse(clean);

    if (!Array.isArray(parsed.messages) || parsed.messages.length === 0) {
      throw new Error('Invalid response shape');
    }

    return res.status(200).json({ messages: parsed.messages.slice(0, 5) });
  } catch (e) {
    console.error('Message gen error:', e);
    return res.status(500).json({ error: e.message || 'Failed to generate messages' });
  }
}
