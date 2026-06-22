/**
 * Prompt Builder
 * Formats messages array for the LM Studio chat API.
 */

const { getSystemPrompt } = require('../prompts/system.prompt');

/**
 * Build a complete messages array for chat completion.
 *
 * @param {string} userMessage - The user's message text
 * @param {Array<{role: string, content: string}>} [history] - Previous conversation messages
 * @returns {Array<{role: string, content: string}>}
 */
function buildMessages(userMessage, history = []) {
  const messages = [
    {
      role: 'system',
      content: getSystemPrompt(),
    },
  ];

  // Append conversation history (if any) for context
  if (history.length > 0) {
    messages.push(...history);
  }

  // Append current user message
  messages.push({
    role: 'user',
    content: userMessage,
  });

  return messages;
}

module.exports = { buildMessages };
