const { getSystemPrompt } = require('./system.prompt');

/**
 * Build the array of messages for the AI, including history.
 */
function buildMessages(userText, history = []) {
  const currentTime = new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' });
  const messages = [
    { role: 'system', content: `${getSystemPrompt()}\n\n**WAKTU SEKARANG:** ${currentTime}` }
  ];

  // Add history (context)
  history.forEach(h => {
    // Pastikan content tidak kosong
    if (h.content) {
      messages.push({ role: h.role, content: h.content });
    }
  });

  // Add current user message
  messages.push({ role: 'user', content: userText });

  return messages;
}

module.exports = { buildMessages };
