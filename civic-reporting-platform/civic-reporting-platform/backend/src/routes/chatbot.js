const express = require('express');
const chatbotService = require('../services/chatbotService');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');
const { cache } = require('../config/redis');

const router = express.Router();

// Chat endpoint
router.post('/chat', async (req, res, next) => {
  try {
    const { message, language } = req.body;
    const userId = req.user?.id || req.ip; // Use user ID if authenticated, otherwise IP

    if (!message || typeof message !== 'string' || message.trim().length === 0) {
      return next(new AppError('Message is required', 400));
    }

    // Rate limiting per user/IP
    const rateLimitKey = `chatbot_rate_limit:${userId}`;
    const currentCount = await cache.get(rateLimitKey) || 0;
    
    if (currentCount > 50) { // 50 messages per hour
      return next(new AppError('Too many messages. Please try again in an hour.', 429));
    }
    
    await cache.set(rateLimitKey, currentCount + 1, 3600); // 1 hour TTL

    // Process the message
    const response = await chatbotService.processMessage(userId, message.trim(), language);

    // Log the interaction
    logger.info(`Chatbot interaction: User ${userId}, Language: ${response.language}, Intent: ${response.intent}`);

    res.json({
      success: true,
      data: {
        response: response.response,
        language: response.language,
        intent: response.intent,
        suggestions: response.suggestions,
        timestamp: new Date().toISOString()
      }
    });

  } catch (error) {
    logger.error('Chatbot error:', error);
    next(error);
  }
});

// Get supported languages
router.get('/languages', (req, res) => {
  res.json({
    success: true,
    data: {
      languages: {
        'hi': 'हिंदी (Hindi)',
        'en': 'English',
        'ta': 'தமிழ் (Tamil)',
        'te': 'తెలుగు (Telugu)',
        'bn': 'বাংলা (Bengali)',
        'mr': 'मराठी (Marathi)',
        'gu': 'ગુજરાતી (Gujarati)',
        'kn': 'ಕನ್ನಡ (Kannada)',
        'ml': 'മലയാളം (Malayalam)',
        'pa': 'ਪੰਜਾਬੀ (Punjabi)',
        'or': 'ଓଡିଆ (Odia)',
        'as': 'অসমীয়া (Assamese)'
      }
    }
  });
});

// Clear conversation context
router.delete('/context', async (req, res, next) => {
  try {
    const userId = req.user?.id || req.ip;
    
    // Clear the conversation context for this user
    chatbotService.conversationContext.delete(userId);
    
    res.json({
      success: true,
      message: 'Conversation context cleared successfully'
    });
  } catch (error) {
    next(error);
  }
});

// Voice-to-text endpoint (for future voice integration)
router.post('/voice-to-text', async (req, res, next) => {
  try {
    // This would integrate with speech-to-text service like Google Speech-to-Text
    // For now, return a placeholder
    res.json({
      success: true,
      message: 'Voice-to-text feature coming soon',
      data: {
        text: 'Voice processing not implemented yet'
      }
    });
  } catch (error) {
    next(error);
  }
});

// Text-to-speech endpoint (for future voice integration)
router.post('/text-to-speech', async (req, res, next) => {
  try {
    const { text, language = 'en' } = req.body;
    
    if (!text) {
      return next(new AppError('Text is required', 400));
    }

    // This would integrate with text-to-speech service like Google Text-to-Speech
    // For now, return a placeholder
    res.json({
      success: true,
      message: 'Text-to-speech feature coming soon',
      data: {
        audioUrl: null,
        text: text,
        language: language
      }
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;