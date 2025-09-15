import React, { useState, useRef, useEffect } from 'react';
import {
  Fab,
  Dialog,
  DialogTitle,
  DialogContent,
  Box,
  TextField,
  IconButton,
  Typography,
  Paper,
  Avatar,
  Chip,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  CircularProgress,
  Divider
} from '@mui/material';
import {
  Chat as ChatIcon,
  Send as SendIcon,
  Close as CloseIcon,
  Mic as MicIcon,
  MicOff as MicOffIcon,
  VolumeUp as VolumeUpIcon,
  Refresh as RefreshIcon
} from '@mui/icons-material';
import { chatbotAPI } from '../../services/chatbotAPI';
import { handleApiError } from '../../services/api';

const ChatbotWidget = () => {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [currentMessage, setCurrentMessage] = useState('');
  const [language, setLanguage] = useState('en');
  const [loading, setLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [availableLanguages, setAvailableLanguages] = useState({});
  
  const messagesEndRef = useRef(null);
  const recognition = useRef(null);

  // Initialize speech recognition
  useEffect(() => {
    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      recognition.current = new SpeechRecognition();
      recognition.current.continuous = false;
      recognition.current.interimResults = false;
      
      recognition.current.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        setCurrentMessage(transcript);
        setIsListening(false);
      };

      recognition.current.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
        setIsListening(false);
      };

      recognition.current.onend = () => {
        setIsListening(false);
      };
    }
  }, []);

  // Load available languages
  useEffect(() => {
    const loadLanguages = async () => {
      try {
        const languages = await chatbotAPI.getLanguages();
        setAvailableLanguages(languages);
      } catch (error) {
        console.error('Error loading languages:', error);
      }
    };

    loadLanguages();
  }, []);

  // Auto-scroll to bottom
  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Initialize conversation when opened
  useEffect(() => {
    if (open && messages.length === 0) {
      setMessages([{
        id: Date.now(),
        type: 'bot',
        text: getWelcomeMessage(language),
        timestamp: new Date(),
        language
      }]);
    }
  }, [open, language]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const getWelcomeMessage = (lang) => {
    const welcomeMessages = {
      en: "Hello! 👋 I'm your civic assistant. I can help you report issues, check report status, and guide you through municipal services. How can I help you today?",
      hi: "नमस्ते! 👋 मैं आपका नागरिक सहायक हूँ। मैं आपको समस्याओं की रिपोर्ट करने, रिपोर्ट की स्थिति जांचने, और नगरपालिका सेवाओं में मार्गदर्शन देने में मदद कर सकता हूँ। आज मैं आपकी कैसे सहायता कर सकता हूँ?",
      ta: "வணக்கம்! 👋 நான் உங்கள் குடிமக்கள் உதவியாளர். புகார்கள் பதிவு செய்வது, புகார் நிலவரம் சோதிப்பது, மற்றும் நகராட்சி சேவைகளில் வழிகாட்டுதல் அளிப்பதில் உதவ முடியும். இன்று எப்படி உதவ முடியும்?",
      te: "నమస్కారం! 👋 నేను మీ పౌర సహాయకుడను. సమస్యలను నివేదించడం, నివేదిక స్థితిని తనిఖీ చేయడం, మరియు మునిసిపల్ సేవలలో మార్గదర్శనం చేయడంలో సహాయం చేయగలను. ఈరోజు ఎలా సహాయం చేయగలను?"
    };
    return welcomeMessages[lang] || welcomeMessages['en'];
  };

  const sendMessage = async (messageText = currentMessage) => {
    if (!messageText.trim() || loading) return;

    const userMessage = {
      id: Date.now(),
      type: 'user',
      text: messageText,
      timestamp: new Date(),
      language
    };

    setMessages(prev => [...prev, userMessage]);
    setCurrentMessage('');
    setLoading(true);

    try {
      const response = await chatbotAPI.sendMessage(messageText, language);
      
      const botMessage = {
        id: Date.now() + 1,
        type: 'bot',
        text: response.response,
        timestamp: new Date(),
        language: response.language,
        intent: response.intent,
        suggestions: response.suggestions
      };

      setMessages(prev => [...prev, botMessage]);
      
      // Update language if detected differently
      if (response.language !== language) {
        setLanguage(response.language);
      }

    } catch (error) {
      const errorInfo = handleApiError(error);
      const errorMessage = {
        id: Date.now() + 1,
        type: 'bot',
        text: `Sorry, I encountered an error: ${errorInfo.message}`,
        timestamp: new Date(),
        isError: true
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const toggleVoiceRecognition = () => {
    if (!recognition.current) {
      alert('Speech recognition is not supported in your browser');
      return;
    }

    if (isListening) {
      recognition.current.stop();
      setIsListening(false);
    } else {
      recognition.current.lang = getLanguageCode(language);
      recognition.current.start();
      setIsListening(true);
    }
  };

  const getLanguageCode = (lang) => {
    const langCodes = {
      'en': 'en-US',
      'hi': 'hi-IN',
      'ta': 'ta-IN',
      'te': 'te-IN',
      'bn': 'bn-IN',
      'mr': 'mr-IN',
      'gu': 'gu-IN',
      'kn': 'kn-IN',
      'ml': 'ml-IN',
      'pa': 'pa-IN'
    };
    return langCodes[lang] || 'en-US';
  };

  const handleSuggestionClick = (suggestion) => {
    setCurrentMessage(suggestion);
    sendMessage(suggestion);
  };

  const clearConversation = async () => {
    try {
      await chatbotAPI.clearContext();
      setMessages([{
        id: Date.now(),
        type: 'bot',
        text: getWelcomeMessage(language),
        timestamp: new Date(),
        language
      }]);
    } catch (error) {
      console.error('Error clearing conversation:', error);
    }
  };

  const speakText = (text) => {
    if ('speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = getLanguageCode(language);
      speechSynthesis.speak(utterance);
    }
  };

  return (
    <>
      {/* Floating Action Button */}
      <Fab
        color="primary"
        aria-label="chat"
        sx={{
          position: 'fixed',
          bottom: 16,
          right: 16,
          zIndex: 1000,
          '&:hover': {
            transform: 'scale(1.1)',
          },
        }}
        onClick={() => setOpen(true)}
      >
        <ChatIcon />
      </Fab>

      {/* Chat Dialog */}
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        maxWidth="sm"
        fullWidth
        PaperProps={{
          sx: {
            height: '80vh',
            maxHeight: '600px',
            position: 'fixed',
            bottom: 20,
            right: 20,
            margin: 0,
            borderRadius: 2,
          }
        }}
      >
        {/* Header */}
        <DialogTitle sx={{ p: 2, bgcolor: 'primary.main', color: 'white' }}>
          <Box display="flex" justifyContent="space-between" alignItems="center">
            <Box>
              <Typography variant="h6" component="div">
                नागरिक सहायक | Civic Assistant
              </Typography>
              <Typography variant="caption" sx={{ opacity: 0.8 }}>
                Multilingual Civic Bot
              </Typography>
            </Box>
            <Box display="flex" alignItems="center" gap={1}>
              <FormControl size="small" sx={{ minWidth: 100 }}>
                <Select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  sx={{ color: 'white', '& .MuiOutlinedInput-notchedOutline': { borderColor: 'rgba(255,255,255,0.3)' } }}
                >
                  {Object.entries(availableLanguages).map(([code, name]) => (
                    <MenuItem key={code} value={code}>
                      {name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <IconButton onClick={clearConversation} sx={{ color: 'white' }}>
                <RefreshIcon />
              </IconButton>
              <IconButton onClick={() => setOpen(false)} sx={{ color: 'white' }}>
                <CloseIcon />
              </IconButton>
            </Box>
          </Box>
        </DialogTitle>

        {/* Messages Area */}
        <DialogContent sx={{ p: 0, flex: 1, display: 'flex', flexDirection: 'column' }}>
          <Box sx={{ flex: 1, p: 2, overflowY: 'auto', maxHeight: '400px' }}>
            {messages.map((message) => (
              <Box key={message.id} sx={{ mb: 2 }}>
                <Box
                  display="flex"
                  justifyContent={message.type === 'user' ? 'flex-end' : 'flex-start'}
                  alignItems="flex-start"
                  gap={1}
                >
                  {message.type === 'bot' && (
                    <Avatar sx={{ bgcolor: 'primary.main', width: 32, height: 32 }}>
                      🤖
                    </Avatar>
                  )}
                  
                  <Paper
                    sx={{
                      p: 2,
                      maxWidth: '80%',
                      bgcolor: message.type === 'user' ? 'primary.main' : 'grey.100',
                      color: message.type === 'user' ? 'white' : 'text.primary',
                      borderRadius: message.type === 'user' ? '20px 20px 4px 20px' : '20px 20px 20px 4px',
                      ...(message.isError && { bgcolor: 'error.light', color: 'white' })
                    }}
                  >
                    <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', lineHeight: 1.4 }}>
                      {message.text}
                    </Typography>
                    
                    {message.type === 'bot' && !message.isError && (
                      <IconButton
                        size="small"
                        onClick={() => speakText(message.text)}
                        sx={{ mt: 0.5, p: 0.5 }}
                      >
                        <VolumeUpIcon fontSize="small" />
                      </IconButton>
                    )}
                  </Paper>

                  {message.type === 'user' && (
                    <Avatar sx={{ bgcolor: 'secondary.main', width: 32, height: 32 }}>
                      👤
                    </Avatar>
                  )}
                </Box>

                {/* Suggestions */}
                {message.suggestions && message.suggestions.length > 0 && (
                  <Box sx={{ mt: 1, display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                    {message.suggestions.map((suggestion, index) => (
                      <Chip
                        key={index}
                        label={suggestion}
                        size="small"
                        onClick={() => handleSuggestionClick(suggestion)}
                        sx={{
                          cursor: 'pointer',
                          '&:hover': { bgcolor: 'primary.light', color: 'white' }
                        }}
                      />
                    ))}
                  </Box>
                )}
              </Box>
            ))}
            
            {loading && (
              <Box display="flex" alignItems="center" gap={1} sx={{ opacity: 0.7 }}>
                <Avatar sx={{ bgcolor: 'primary.main', width: 32, height: 32 }}>
                  🤖
                </Avatar>
                <Paper sx={{ p: 2, bgcolor: 'grey.100' }}>
                  <CircularProgress size={20} />
                  <Typography variant="body2" sx={{ ml: 1, display: 'inline' }}>
                    Typing...
                  </Typography>
                </Paper>
              </Box>
            )}
            
            <div ref={messagesEndRef} />
          </Box>

          <Divider />

          {/* Input Area */}
          <Box sx={{ p: 2 }}>
            <Box display="flex" gap={1} alignItems="flex-end">
              <TextField
                fullWidth
                multiline
                maxRows={3}
                value={currentMessage}
                onChange={(e) => setCurrentMessage(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder={language === 'hi' ? 'यहाँ टाइप करें...' : 
                           language === 'ta' ? 'இங்கே தட்டச்சு செய்யுங்கள்...' :
                           language === 'te' ? 'ఇక్కడ టైప్ చేయండి...' :
                           'Type your message...'}
                variant="outlined"
                size="small"
                disabled={loading}
                sx={{
                  '& .MuiOutlinedInput-root': {
                    borderRadius: 3
                  }
                }}
              />
              
              {recognition.current && (
                <IconButton
                  onClick={toggleVoiceRecognition}
                  color={isListening ? 'secondary' : 'default'}
                  sx={{ mb: 0.5 }}
                >
                  {isListening ? <MicIcon /> : <MicOffIcon />}
                </IconButton>
              )}

              <IconButton
                onClick={() => sendMessage()}
                disabled={!currentMessage.trim() || loading}
                color="primary"
                sx={{ mb: 0.5 }}
              >
                <SendIcon />
              </IconButton>
            </Box>

            <Typography variant="caption" sx={{ display: 'block', mt: 1, color: 'text.secondary', textAlign: 'center' }}>
              Press Enter to send • Voice supported in {availableLanguages[language]} • AI-powered responses
            </Typography>
          </Box>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default ChatbotWidget;