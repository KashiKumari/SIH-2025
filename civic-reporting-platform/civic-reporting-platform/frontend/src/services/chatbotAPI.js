import api from './api';

export const chatbotAPI = {
  // Send message to chatbot
  sendMessage: async (message, language = 'en') => {
    const response = await api.post('/chatbot/chat', {
      message,
      language
    });
    return response.data.data;
  },

  // Get supported languages
  getLanguages: async () => {
    const response = await api.get('/chatbot/languages');
    return response.data.data.languages;
  },

  // Clear conversation context
  clearContext: async () => {
    const response = await api.delete('/chatbot/context');
    return response.data;
  },

  // Voice to text (future implementation)
  voiceToText: async (audioData) => {
    const response = await api.post('/chatbot/voice-to-text', {
      audio: audioData
    });
    return response.data.data;
  },

  // Text to speech (future implementation)
  textToSpeech: async (text, language = 'en') => {
    const response = await api.post('/chatbot/text-to-speech', {
      text,
      language
    });
    return response.data.data;
  }
};