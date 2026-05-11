// Generates 3 birthday messages in a specific style category.
// Category-specific tone instructions ensure clearly distinct results per category.

const CATEGORY_PROMPTS = {
  mix: `Generate 3 birthday messages with distinctly different tones:
1. Warm and sincere — heartfelt, genuine
2. Playful and witty — light humour, fun energy
3. Short and casual — brief, friendly, no fuss`,

  elders: `Generate 3 birthday messages appropriate for an elder relative or respected older person.
Tone: warm, respectful, formal but not stiff. Use proper grammar. Avoid slang, exclamation overload, and emojis except one tasteful one. Think "many happy returns" energy but not clichéd.`,

  'close-family': `Generate 3 birthday messages for a close family member (sibling, parent, cousin, etc.).
Tone: loving, warm, personal. Can be playful or tender. Express how much they mean. Feel free to be a little sentimental. One can be funny/teasing in a loving way.`,

  'close-friend': `Generate 3 birthday messages for a very close friend.
Tone: high energy, excited, personal, fun. Exclamation marks are fine. Can be a little silly. Should feel like a best friend sent it — not formal at all. One can be lightly teasing/roasting.`,

  distant: `Generate 3 birthday messages for someone you're not very close to — an acquaintance or someone you see occasionally.
Tone: friendly and warm but not over-familiar. Brief. No inside jokes or deep sentiment. Think genuine but low-key.`,

  away: `Generate 3 birthday messages for someone you haven't been in touch with for a while.
Tone: warm, acknowledges the gap naturally without being awkward about it. Something like "been too long" or "thinking of you today". An opportunity to reconnect briefly. Not too long.`,

  work: `Generate 3 birthday messages for a work colleague.
Tone: professional but genuinely warm. Not stiff or corporate. Avoid anything too personal or intense. Think: friendly coworker, not close friend, not stranger.`,
};

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { name, notes, emailContext, category = 'mix' } = req.body || {};
  if (!name) return res.status(400).json({ error: 'name required' });

  const categoryPrompt = CATEGORY_PROMPTS[category] || CATEGORY_PROMPTS.mix;

  const contextLines = [];
  if (notes && notes.trim()) contextLines.push(`Notes about ${name}:\n${notes.trim()}`);
  if (emailContext && emailContext.trim()) contextLines.push(`Recent email exchanges with ${name}:\n${emailContext.trim()}`);
  const context = contextLines.length
    ? `\n\nPersonalisation context (weave in naturally where appropriate):\n${contextLines.join('\n\n')}`
    : '';

  const prompt = `Generate 3 birthday WhatsApp messages for ${name}.

${categoryPrompt}${context}

Rules for all messages:
- 1-3 sentences max
- Feel like a real person wrote it, not a greeting card
- Don't use clichés like "many more to come" or "another trip around the sun"
- Use their name once naturally where it fits — don't force it in every message
- 1-2 emojis per message max (0 is fine for formal category)
- Don't include placeholder text like [Name] or [something]
- First person voice (the user is sending this)

Respond ONLY with valid JSON, no preamble or markdown:
{"messages": ["message 1", "message 2", "message 3"]}`;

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
        max_tokens: 800,
        messages: [{ role: 'user', content: prompt }],
      }),
    });

    const data = await response.json();
    if (data.error) throw new Error(data.error.message);

    const text = data.content?.[0]?.text?.trim() || '';
    const clean = text.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
    const parsed = JSON.parse(clean);

    if (!Array.isArray(parsed.messages) || !parsed.messages.length) {
      throw new Error('Invalid response shape');
    }

    return res.status(200).json({ messages: parsed.messages.slice(0, 3) });
  } catch (e) {
    console.error('Message gen error:', e);
    return res.status(500).json({ error: e.message || 'Failed to generate messages' });
  }
}
