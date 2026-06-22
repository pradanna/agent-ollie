const logger = require('./logger');

/**
 * Extract JSON action blocks from AI response.
 * Supports multiple JSON objects in one message.
 */
function parseAIResponse(text) {
  if (!text) return [];

  // Regex to find all JSON objects: { ... }
  // This handles nested braces to some extent
  const jsonRegex = /\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}/g;
  const matches = text.match(jsonRegex);

  if (!matches) return [];

  const actions = [];
  for (const match of matches) {
    try {
      // Clean up potential markdown formatting or extra whitespace
      const cleanedMatch = match.trim();
      const parsed = JSON.parse(cleanedMatch);
      if (parsed && (parsed.type === 'action' || parsed.message)) {
        actions.push(parsed);
      }
    } catch (err) {
      logger.warn('Failed to parse JSON block from AI response', { match, error: err.message });
    }
  }

  return actions;
}

module.exports = { parseAIResponse };
