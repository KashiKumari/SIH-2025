const axios = require('axios');
const db = require('../config/database');
const logger = require('../utils/logger');

class ChatbotService {
  constructor() {
    this.supportedLanguages = {
      'hi': 'Hindi',
      'en': 'English',
      'ta': 'Tamil',
      'te': 'Telugu',
      'bn': 'Bengali',
      'mr': 'Marathi',
      'gu': 'Gujarati',
      'kn': 'Kannada',
      'ml': 'Malayalam',
      'pa': 'Punjabi',
      'or': 'Odia',
      'as': 'Assamese'
    };

    // Intent patterns for different Indian languages
    this.intentPatterns = {
      greeting: {
        en: ['hello', 'hi', 'hey', 'good morning', 'good afternoon', 'good evening', 'namaste'],
        hi: ['नमस्ते', 'हैलो', 'हाय', 'सुप्रभात', 'शुभ संध्या', 'हेलो'],
        ta: ['வணக்கம்', 'ஹலோ', 'வாங்க', 'காலை வணக்கம்'],
        te: ['నమస్కారం', 'హలో', 'హాయ్', 'శుభోదయం'],
        bn: ['নমস্কার', 'হ্যালো', 'হাই', 'সুপ্রভাত'],
        mr: ['नमस्कार', 'हलो', 'सुप्रभात', 'शुभ संध्या']
      },
      reportIssue: {
        en: ['report', 'complaint', 'issue', 'problem', 'submit report', 'file complaint'],
        hi: ['शिकायत', 'समस्या', 'रिपोर्ट', 'शिकायत दर्ज', 'समस्या बताना'],
        ta: ['புகார்', 'பிரச்சனை', 'தெரிவிக்க', 'அறிக்கை'],
        te: ['ఫిర్యాదు', 'సమస్య', 'రిపోర్ట్', 'పరిస్థితి'],
        bn: ['অভিযোগ', 'সমস্যা', 'রিপোর্ট', 'নালিশ'],
        mr: ['तक्रार', 'समस्या', 'अहवाल', 'फिर्याद']
      },
      checkStatus: {
        en: ['status', 'check status', 'track', 'progress', 'update', 'follow up'],
        hi: ['स्थिति', 'स्टेटस', 'जांच', 'प्रगति', 'अपडेट'],
        ta: ['நிலவரம்', 'ஸ்டேட்டஸ்', 'செக்', 'முன்னேற்றம்'],
        te: ['స్థితి', 'స్టేటస్', 'చెక్', 'పురోగతి'],
        bn: ['অবস্থা', 'স্ট্যাটাস', 'চেক', 'অগ্রগতি'],
        mr: ['स्थिती', 'स्टेटस', 'तपासा', 'प्रगती']
      },
      help: {
        en: ['help', 'assist', 'guide', 'how to', 'what can you do', 'support'],
        hi: ['मदद', 'सहायता', 'गाइड', 'कैसे करें', 'क्या कर सकते हैं'],
        ta: ['உதவி', 'சபோர்ட்', 'கைடு', 'எப்படி', 'என்ன செய்ய முடியும்'],
        te: ['సహాయం', 'హెల్ప్', 'గైడ్', 'ఎలా', 'ఏం చేయగలం'],
        bn: ['সাহায্য', 'হেল্প', 'গাইড', 'কিভাবে', 'কি করতে পারো'],
        mr: ['मदत', 'हेल्प', 'गाईड', 'कसे', 'काय करू शकता']
      },
      emergency: {
        en: ['emergency', 'urgent', 'immediate', 'critical', 'danger', 'fire', 'accident'],
        hi: ['आपातकाल', 'तुरंत', 'जरूरी', 'खतरा', 'आग', 'दुर्घटना'],
        ta: ['அவசரம்', 'உடனே', 'முக்கியம்', 'ஆபத்து', 'தீ', 'விபத்து'],
        te: ['అత్యవసరం', 'తక్షణం', 'ముఖ్యమైన', 'ప్రమాదం', 'అగ్ని', 'ప్రమాదం'],
        bn: ['জরুরী', 'তাৎক্ষণিক', 'গুরুত্বপূর্ণ', 'বিপদ', 'আগুন', 'দুর্ঘটনা'],
        mr: ['तातडीची', 'तत्काळ', 'महत्वाची', 'धोका', 'आग', 'अपघात']
      }
    };

    // Pre-defined responses in multiple languages
    this.responses = {
      greeting: {
        en: "Hello! 👋 I'm your civic assistant. I can help you report issues, check status of your reports, and guide you through municipal services. How can I help you today?",
        hi: "नमस्ते! 👋 मैं आपका नागरिक सहायक हूँ। मैं आपको समस्याओं की रिपोर्ट करने, आपकी रिपोर्ट्स की स्थिति जांचने, और नगरपालिका सेवाओं के बारे में मार्गदर्शन देने में मदद कर सकता हूँ। आज मैं आपकी कैसे सहायता कर सकता हूँ?",
        ta: "வணக்கம்! 👋 நான் உங்கள் குடிமக்கள் உதவியாளர். புகார்கள் பதிவு செய்வது, உங்கள் புகார்களின் நிலவரம் சோதிப்பது, மற்றும் நகராட்சி சேவைகள் குறித்த வழிகாட்டுதல் அளிப்பதில் உங்களுக்கு உதவ முடியும். இன்று எப்படி உதவ முடியும்?",
        te: "నమస్కారం! 👋 నేను మీ పౌర సహాయకుడను. సమస్యలను నివేదించడంలో, మీ నివేదికల స్థితిని తనిఖీ చేయడంలో, మరియు మునిసిపల్ సేవలపై మార్గదర్శనం చేయడంలో మీకు సహాయం చేయగలను. ఈరోజు ఎలా సహాయం చేయగలను?",
        bn: "নমস্কার! 👋 আমি আপনার নাগরিক সহায়ক। আমি আপনাকে সমস্যা রিপোর্ট করতে, আপনার রিপোর্টের অবস্থা পরীক্ষা করতে, এবং পৌরসভার সেবা সম্পর্কে গাইড করতে সাহায্য করতে পারি। আজ কিভাবে সাহায্য করতে পারি?",
        mr: "नमस्कार! 👋 मी तुमचा नागरिक सहाय्यक आहे. मी तुम्हाला समस्या नोंदवण्यात, तुमच्या तक्रारींची स्थिती तपासण्यात, आणि नगरपालिका सेवांबद्दल मार्गदर्शन करण्यात मदत करू शकतो. आज मी कशी मदत करू शकतो?"
      },
      helpMenu: {
        en: "I can help you with:\n\n🔸 Report civic issues (potholes, street lights, garbage, etc.)\n🔸 Check status of your existing reports\n🔸 Get information about municipal departments\n🔸 Emergency contact numbers\n🔸 Guide you through the reporting process\n\nJust tell me what you need! You can also speak in your preferred Indian language.",
        hi: "मैं आपकी इन चीजों में मदद कर सकता हूँ:\n\n🔸 नागरिक समस्याओं की रिपोर्ट (गड्ढे, स्ट्रीट लाइट, कूड़ा, आदि)\n🔸 आपकी मौजूदा रिपोर्ट्स की स्थिति जांचना\n🔸 नगरपालिका विभागों की जानकारी\n🔸 आपातकालीन संपर्क नंबर\n🔸 रिपोर्टिंग प्रक्रिया में मार्गदर्शन\n\nबस बताएं कि आपको क्या चाहिए! आप अपनी पसंदीदा भारतीय भाषा में भी बोल सकते हैं।",
        ta: "நான் இவற்றில் உங்களுக்கு உதவ முடியும்:\n\n🔸 குடிமக்கள் பிரச்சனைகள் புகார் (குழி, தெரு விளக்கு, குப்பை, போன்றவை)\n🔸 உங்கள் தற்போதைய புகார்களின் நிலவரம் சோதித்தல்\n🔸 நகராட்சி துறைகள் பற்றிய தகவல்\n🔸 அவசர தொலைபேசி எண்கள்\n🔸 புகார் செயல்முறையில் வழிகாட்டுதல்\n\nஉங்களுக்கு என்ன தேவை என்று சொல்லுங்கள்! உங்கள் விரும்பிய இந்திய மொழியிலும் பேசலாம்।"
      },
      reportPrompt: {
        en: "I'll help you report an issue! 📝\n\nPlease tell me:\n1. What type of problem is it? (pothole, street light, garbage, water supply, etc.)\n2. Where is the location?\n3. Can you describe the issue in detail?\n\nYou can also share photos if needed. Let's start with the type of problem.",
        hi: "मैं आपको समस्या रिपोर्ट करने में मदद करूंगा! 📝\n\nकृपया मुझे बताएं:\n1. यह किस प्रकार की समस्या है? (गड्ढा, स्ट्रीट लाइट, कूड़ा, पानी की आपूर्ति, आदि)\n2. स्थान कहाँ है?\n3. क्या आप समस्या का विस्तृत विवरण दे सकते हैं?\n\nआप चाहें तो फोटो भी साझा कर सकते हैं। चलिए समस्या के प्रकार से शुरू करते हैं।",
        ta: "பிரச்சனை புகார் செய்ய உங்களுக்கு உதவுவேன்! 📝\n\nதயவு செய்து சொல்லுங்கள்:\n1. என்ன வகையான பிரச்சனை? (குழி, தெரு விளக்கு, குப்பை, நீர் வழங்கல், போன்றவை)\n2. இடம் எங்கே?\n3. பிரச்சனையை விரிவாக விளக்க முடியுமா?\n\nதேவைப்பட்டால் படங்களும் பகிரலாம். பிரச்சனையின் வகையிலிருந்து ஆரம்பிக்கலாம்।"
      },
      statusCheck: {
        en: "I'll help you check your report status! 🔍\n\nPlease provide your report number (format: YYYYMM0001) or tell me the details of the issue you reported earlier.",
        hi: "मैं आपकी रिपोर्ट की स्थिति जांचने में मदद करूंगा! 🔍\n\nकृपया अपना रिपोर्ट नंबर दें (प्रारूप: YYYYMM0001) या बताएं कि आपने पहले कौन सी समस्या की रिपोर्ट की थी।",
        ta: "உங்கள் புகார் நிலவரம் சோதிக்க உதவுவேன்! 🔍\n\nதயவு செய்து உங்கள் புகார் எண் கொடுங்கள் (வடிவம்: YYYYMM0001) அல்லது முன்பு புகார் செய்த பிரச்சனை விவரங்களை சொல்லுங்கள்।"
      },
      emergency: {
        en: "🚨 For immediate emergencies, please contact:\n\n🔥 Fire: 101\n👮 Police: 100\n🏥 Ambulance: 108\n💧 Water Emergency: 1916\n⚡ Electricity Emergency: 1912\n\nFor non-emergency civic issues, I can help you file a report right now. Is this an emergency or a regular civic issue?",
        hi: "🚨 तत्काल आपातकाल के लिए, कृपया संपर्क करें:\n\n🔥 आग: 101\n👮 पुलिस: 100\n🏥 एम्बुलेंस: 108\n💧 पानी की आपातकाल: 1916\n⚡ बिजली की आपातकाल: 1912\n\nगैर-आपातकालीन नागरिक मुद्दों के लिए, मैं आपको अभी रिपोर्ट दर्ज करने में मदद कर सकता हूँ। क्या यह आपातकाल है या नियमित नागरिक मुद्दा?"
      }
    };

    this.conversationContext = new Map();
  }

  // Detect language from text
  async detectLanguage(text) {
    try {
      // Simple language detection based on script
      const devanagariRegex = /[\u0900-\u097F]/;
      const tamilRegex = /[\u0B80-\u0BFF]/;
      const teluguRegex = /[\u0C00-\u0C7F]/;
      const bengaliRegex = /[\u0980-\u09FF]/;
      const gujaratiRegex = /[\u0A80-\u0AFF]/;
      const kannadaRegex = /[\u0C80-\u0CFF]/;
      const malayalamRegex = /[\u0D00-\u0D7F]/;

      if (devanagariRegex.test(text)) return 'hi';
      if (tamilRegex.test(text)) return 'ta';
      if (teluguRegex.test(text)) return 'te';
      if (bengaliRegex.test(text)) return 'bn';
      if (gujaratiRegex.test(text)) return 'gu';
      if (kannadaRegex.test(text)) return 'kn';
      if (malayalamRegex.test(text)) return 'ml';

      return 'en'; // Default to English
    } catch (error) {
      logger.error('Language detection error:', error);
      return 'en';
    }
  }

  // Translate text using Google Translate API
  async translateText(text, targetLang, sourceLang = 'auto') {
    try {
      if (!process.env.GOOGLE_TRANSLATE_API_KEY) {
        logger.warn('Google Translate API key not found');
        return text;
      }

      const response = await axios.post(
        `https://translation.googleapis.com/language/translate/v2?key=${process.env.GOOGLE_TRANSLATE_API_KEY}`,
        {
          q: text,
          source: sourceLang,
          target: targetLang,
          format: 'text'
        }
      );

      return response.data.data.translations[0].translatedText;
    } catch (error) {
      logger.error('Translation error:', error);
      return text; // Return original text if translation fails
    }
  }

  // Identify user intent
  identifyIntent(text, language) {
    const lowerText = text.toLowerCase();
    
    for (const [intent, patterns] of Object.entries(this.intentPatterns)) {
      const langPatterns = patterns[language] || patterns['en'];
      for (const pattern of langPatterns) {
        if (lowerText.includes(pattern.toLowerCase())) {
          return intent;
        }
      }
    }

    return 'unknown';
  }

  // Process user message
  async processMessage(userId, message, language = null) {
    try {
      // Detect language if not provided
      if (!language) {
        language = await this.detectLanguage(message);
      }

      // Get or create conversation context
      let context = this.conversationContext.get(userId) || {
        language,
        currentFlow: null,
        data: {},
        lastMessage: Date.now()
      };

      context.language = language;
      context.lastMessage = Date.now();

      // Clean up old contexts (older than 30 minutes)
      if (Date.now() - context.lastMessage > 30 * 60 * 1000) {
        context.currentFlow = null;
        context.data = {};
      }

      const intent = this.identifyIntent(message, language);
      let response;

      // Handle different conversation flows
      switch (context.currentFlow) {
        case 'reporting':
          response = await this.handleReportingFlow(userId, message, context);
          break;
        case 'statusCheck':
          response = await this.handleStatusCheckFlow(userId, message, context);
          break;
        default:
          response = await this.handleMainIntent(intent, language, context);
      }

      // Update context
      this.conversationContext.set(userId, context);

      return {
        response,
        language,
        intent,
        suggestions: this.getSuggestions(language, intent)
      };

    } catch (error) {
      logger.error('Chatbot processing error:', error);
      return {
        response: this.responses.greeting[language] || this.responses.greeting['en'],
        language: language || 'en',
        intent: 'error'
      };
    }
  }

  async handleMainIntent(intent, language, context) {
    switch (intent) {
      case 'greeting':
        return this.responses.greeting[language] || this.responses.greeting['en'];

      case 'help':
        return this.responses.helpMenu[language] || this.responses.helpMenu['en'];

      case 'reportIssue':
        context.currentFlow = 'reporting';
        context.data = { step: 'category' };
        return this.responses.reportPrompt[language] || this.responses.reportPrompt['en'];

      case 'checkStatus':
        context.currentFlow = 'statusCheck';
        return this.responses.statusCheck[language] || this.responses.statusCheck['en'];

      case 'emergency':
        return this.responses.emergency[language] || this.responses.emergency['en'];

      default:
        return this.responses.greeting[language] || this.responses.greeting['en'];
    }
  }

  async handleReportingFlow(userId, message, context) {
    const { step } = context.data;
    const { language } = context;

    switch (step) {
      case 'category':
        // Extract category from message
        const categories = await this.getReportCategories();
        const matchedCategory = this.matchCategory(message, categories, language);
        
        if (matchedCategory) {
          context.data.categoryId = matchedCategory.id;
          context.data.step = 'location';
          
          const locationPrompt = {
            en: `Great! I'll help you report a ${matchedCategory.name} issue. 📍\n\nNow, please tell me the location. You can:\n- Share your current location\n- Type the address or area name\n- Describe nearby landmarks`,
            hi: `बहुत बढ़िया! मैं आपको ${matchedCategory.name} की समस्या रिपोर्ट करने में मदद करूंगा। 📍\n\nअब कृपया स्थान बताएं। आप कर सकते हैं:\n- अपना वर्तमान स्थान साझा करें\n- पता या क्षेत्र का नाम लिखें\n- आस-पास के स्थलों का वर्णन करें`,
            ta: `நல்லது! ${matchedCategory.name} பிரச்சனை புகார் செய்ய உதவுवேன். 📍\n\nஇப்போது இடத்தை சொல்லுங்கள். நீங்கள் செய்யலாம்:\n- உங்கள் தற்போதைய இடத்தை பகிருங்கள்\n- முகவரி அல்லது பகுதி பெயரை தட்டச்சு செய்யுங்கள்\n- அருகில் உள்ள அடையாளங்களை விவரியுங்கள்`
          };
          
          return locationPrompt[language] || locationPrompt['en'];
        } else {
          const categoryList = categories.map(cat => `• ${cat.name}`).join('\n');
          const categoryError = {
            en: `I couldn't identify the category. Please choose from:\n\n${categoryList}\n\nJust type the name of the issue type.`,
            hi: `मैं श्रेणी की पहचान नहीं कर सका। कृपया इनमें से चुनें:\n\n${categoryList}\n\nसिर्फ समस्या के प्रकार का नाम लिखें।`,
            ta: `வகையை அடையாளம் காண முடியவில்லை. தயவு செய்து இவற்றில் இருந்து தேர்வு செய்யுங்கள்:\n\n${categoryList}\n\nபிரச்சனை வகையின் பெயரை மட்டும் தட்டச்சு செய்யுங்கள்.`
          };
          return categoryError[language] || categoryError['en'];
        }

      case 'location':
        context.data.location = message;
        context.data.step = 'description';
        
        const descriptionPrompt = {
          en: `Perfect! Location noted: ${message} 📝\n\nNow please describe the issue in detail. The more information you provide, the better we can help you.`,
          hi: `बहुत बढ़िया! स्थान नोट किया गया: ${message} 📝\n\nअब कृपया समस्या का विस्तृत विवरण दें। आप जितनी अधिक जानकारी देंगे, हम उतनी बेहतर सहायता कर सकेंगे।`,
          ta: `சரியாக! இடம் குறிப்பிடப்பட்டது: ${message} 📝\n\nஇப்போது பிரச்சனையை விரிவாக விவரியுங்கள். நீங்கள் எவ்வளவு தகவல் கொடுக்கிறீர்களோ, அவ்வளவு சிறப்பாக உதவ முடியும்.`
        };
        
        return descriptionPrompt[language] || descriptionPrompt['en'];

      case 'description':
        context.data.description = message;
        context.data.step = 'priority';
        
        const priorityPrompt = {
          en: `Thank you for the description! 🎯\n\nHow urgent is this issue?\n1. Low priority (can wait a few days)\n2. Medium priority (should be addressed soon)\n3. High priority (needs immediate attention)\n4. Emergency (safety hazard)\n\nJust type the number or urgency level.`,
          hi: `विवरण के लिए धन्यवाद! 🎯\n\nयह समस्या कितनी जरूरी है?\n1. कम प्राथमिकता (कुछ दिन इंतजार कर सकते हैं)\n2. मध्यम प्राथमिकता (जल्दी हल होना चाहिए)\n3. उच्च प्राथमिकता (तत्काल ध्यान देने की जरूरत)\n4. आपातकाल (सुरक्षा खतरा)\n\nसिर्फ नंबर या जरूरी स्तर लिखें।`,
          ta: `விளக்கத்திற்கு நன்றி! 🎯\n\nஇந்த பிரச்சனை எவ்வளவு அவசரம்?\n1. குறைந்த முன்னுரிமை (சில நாட்கள் காத்திருக்கலாம்)\n2. நடுத்தர முன்னுரிமை (விரைவில் தீர்க்க வேண்டும்)\n3. அதிக முன்னுரிமை (உடனடி கவனம் தேவை)\n4. அவசரநிலை (பாதுகாப்பு அபாயம்)\n\nஎண் அல்லது அவசர நிலையை மட்டும் தட்டச்சு செய்யுங்கள்.`
        };
        
        return priorityPrompt[language] || priorityPrompt['en'];

      case 'priority':
        const priority = this.parsePriority(message, language);
        context.data.priority = priority;
        
        // Create the report
        const reportData = {
          userId,
          categoryId: context.data.categoryId,
          location: context.data.location,
          description: context.data.description,
          priority
        };

        const reportNumber = await this.createReport(reportData);
        context.currentFlow = null;
        context.data = {};

        const successMessage = {
          en: `✅ Your report has been submitted successfully!\n\n📋 Report Number: ${reportNumber}\n📍 Location: ${context.data.location}\n⏱️ Expected Response: 24-48 hours\n\nYou can check the status anytime by asking me "Check status ${reportNumber}" or visiting your dashboard.\n\nIs there anything else I can help you with?`,
          hi: `✅ आपकी रिपोर्ट सफलतापूर्वक जमा हो गई!\n\n📋 रिपोर्ट नंबर: ${reportNumber}\n📍 स्थान: ${context.data.location}\n⏱️ अपेक्षित प्रतिक्रिया: 24-48 घंटे\n\nआप कभी भी स्थिति की जांच कर सकते हैं "स्थिति जांचें ${reportNumber}" कहकर या अपना डैशबोर्ड देखकर।\n\nक्या मैं आपकी कोई और सहायता कर सकता हूँ?`,
          ta: `✅ உங்கள் புகார் வெற்றிகரமாக சமர்ப்பிக்கப்பட்டது!\n\n📋 புகார் எண்: ${reportNumber}\n📍 இடம்: ${context.data.location}\n⏱️ எதிர்பார்க்கப்படும் பதில்: 24-48 மணிநேரம்\n\nஎந்த நேரத்திலும் நிலவரம் சோதிக்கலாம் "நிலவரம் சோதி ${reportNumber}" என்று கேட்டு அல்லது உங்கள் டாஷ்போர்டைப் பார்த்து।\n\nவேறு ஏதாவது உதவி தேவையா?`
        };

        return successMessage[language] || successMessage['en'];

      default:
        context.currentFlow = null;
        return this.responses.greeting[language] || this.responses.greeting['en'];
    }
  }

  async handleStatusCheckFlow(userId, message, context) {
    const { language } = context;
    
    // Extract report number or search by description
    const reportNumber = this.extractReportNumber(message);
    let report;

    if (reportNumber) {
      report = await this.getReportByNumber(reportNumber);
    } else {
      // Search by description or other criteria
      const reports = await this.searchUserReports(userId, message);
      report = reports[0]; // Get the most recent matching report
    }

    if (report) {
      const statusMessage = {
        en: `📋 Report Status: ${report.report_number}\n\n🏷️ Category: ${report.category_name}\n📍 Location: ${report.address || 'Location provided'}\n📊 Status: ${this.getStatusText(report.status, 'en')}\n📅 Submitted: ${new Date(report.submitted_at).toLocaleDateString()}\n🏢 Department: ${report.department_name}\n\n${this.getStatusDescription(report.status, 'en')}\n\nWould you like to know anything else about this report?`,
        hi: `📋 रिपोर्ट स्थिति: ${report.report_number}\n\n🏷️ श्रेणी: ${report.category_name}\n📍 स्थान: ${report.address || 'स्थान दिया गया'}\n📊 स्थिति: ${this.getStatusText(report.status, 'hi')}\n📅 जमा किया गया: ${new Date(report.submitted_at).toLocaleDateString()}\n🏢 विभाग: ${report.department_name}\n\n${this.getStatusDescription(report.status, 'hi')}\n\nक्या आप इस रिपोर्ट के बारे में कुछ और जानना चाहते हैं?`,
        ta: `📋 புகார் நிலவரம்: ${report.report_number}\n\n🏷️ வகை: ${report.category_name}\n📍 இடம்: ${report.address || 'இடம் வழங்கப்பட்டது'}\n📊 நிலை: ${this.getStatusText(report.status, 'ta')}\n📅 சமர்ப்பிக்கப்பட்டது: ${new Date(report.submitted_at).toLocaleDateString()}\n🏢 துறை: ${report.department_name}\n\n${this.getStatusDescription(report.status, 'ta')}\n\nஇந்த புகார் பற்றி வேறு ஏதாவது தெரிந்து கொள்ள விரும்புகிறீர்களா?`
      };

      context.currentFlow = null;
      return statusMessage[language] || statusMessage['en'];
    } else {
      const notFoundMessage = {
        en: "❌ I couldn't find any report matching your query. Please check:\n\n• Report number format (YYYYMM0001)\n• Make sure you submitted the report with this account\n• Try describing the issue you reported\n\nWould you like to submit a new report instead?",
        hi: "❌ मुझे आपकी क्वेरी से मेल खाती कोई रिपोर्ट नहीं मिली। कृपया जांचें:\n\n• रिपोर्ट नंबर प्रारूप (YYYYMM0001)\n• सुनिश्चित करें कि आपने इस खाते से रिपोर्ट जमा की थी\n• आपने जो समस्या रिपोर्ट की थी उसका वर्णन करने की कोशिश करें\n\nक्या आप इसके बजाय एक नई रिपोर्ट जमा करना चाहते हैं?",
        ta: "❌ உங்கள் வினவலுக்கு பொருந்தும் எந்த புகாரும் கிடைக்கவில்லை. தயவு செய்து சரிபார்க்கவும்:\n\n• புகார் எண் வடிவம் (YYYYMM0001)\n• இந்த கணக்கில் புகார் சமர்ப்பித்தீர்களா என்று உறுதிப்படுத்தவும்\n• நீங்கள் புகார் செய்த பிரச்சனையை விவரிக்க முயற்சிக்கவும்\n\nபதிலாக புதிய புகார் சமர்ப்பிக்க விரும்புகிறீர்களா?"
      };

      context.currentFlow = null;
      return notFoundMessage[language] || notFoundMessage['en'];
    }
  }

  // Helper methods
  async getReportCategories() {
    try {
      return await db('categories')
        .where('status', 'active')
        .select(['id', 'name', 'description']);
    } catch (error) {
      logger.error('Error fetching categories:', error);
      return [];
    }
  }

  matchCategory(message, categories, language) {
    const lowerMessage = message.toLowerCase();
    
    // Direct name match first
    for (const category of categories) {
      if (lowerMessage.includes(category.name.toLowerCase())) {
        return category;
      }
    }

    // Keyword matching based on language
    const categoryKeywords = {
      pothole: ['pothole', 'गड्ढा', 'குழி', 'గొయ్యి', 'গর্ত', 'खड्डा', 'hole', 'road damage'],
      streetlight: ['street light', 'स्ट्रीट लाइट', 'தெரு விளக்கு', 'వీధి దీపం', 'রাস্তার বাতি', 'light', 'lamp'],
      garbage: ['garbage', 'कूड़ा', 'குப்பை', 'చెత్త', 'আবর্জনা', 'कचरा', 'waste', 'trash'],
      water: ['water', 'पानी', 'நீர்', 'నీరు', 'পানি', 'supply', 'leak']
    };

    for (const [key, keywords] of Object.entries(categoryKeywords)) {
      for (const keyword of keywords) {
        if (lowerMessage.includes(keyword.toLowerCase())) {
          return categories.find(cat => cat.name.toLowerCase().includes(key));
        }
      }
    }

    return null;
  }

  parsePriority(message, language) {
    const lowerMessage = message.toLowerCase();
    
    if (lowerMessage.includes('1') || lowerMessage.includes('low') || 
        lowerMessage.includes('कम') || lowerMessage.includes('குறைந்த')) {
      return 'low';
    }
    if (lowerMessage.includes('2') || lowerMessage.includes('medium') || 
        lowerMessage.includes('मध्यम') || lowerMessage.includes('நடுத்தர')) {
      return 'medium';
    }
    if (lowerMessage.includes('3') || lowerMessage.includes('high') || 
        lowerMessage.includes('उच्च') || lowerMessage.includes('அதிக')) {
      return 'high';
    }
    if (lowerMessage.includes('4') || lowerMessage.includes('emergency') || 
        lowerMessage.includes('आपातकाल') || lowerMessage.includes('அவசர')) {
      return 'urgent';
    }

    return 'medium'; // Default
  }

  extractReportNumber(message) {
    const match = message.match(/\b\d{8,10}\b/);
    return match ? match[0] : null;
  }

  async getReportByNumber(reportNumber) {
    try {
      return await db('reports')
        .join('categories', 'reports.category_id', 'categories.id')
        .leftJoin('departments', 'reports.assigned_department_id', 'departments.id')
        .where('reports.report_number', reportNumber)
        .select(
          'reports.*',
          'categories.name as category_name',
          'departments.name as department_name'
        )
        .first();
    } catch (error) {
      logger.error('Error fetching report:', error);
      return null;
    }
  }

  async searchUserReports(userId, searchText) {
    try {
      return await db('reports')
        .join('categories', 'reports.category_id', 'categories.id')
        .leftJoin('departments', 'reports.assigned_department_id', 'departments.id')
        .where('reports.reporter_id', userId)
        .where(function() {
          this.where('reports.title', 'ilike', `%${searchText}%`)
              .orWhere('reports.description', 'ilike', `%${searchText}%`);
        })
        .select(
          'reports.*',
          'categories.name as category_name',
          'departments.name as department_name'
        )
        .orderBy('reports.submitted_at', 'desc')
        .limit(5);
    } catch (error) {
      logger.error('Error searching reports:', error);
      return [];
    }
  }

  async createReport(reportData) {
    // This would integrate with the existing report creation logic
    // For now, return a mock report number
    const reportNumber = `2025${String(new Date().getMonth() + 1).padStart(2, '0')}${String(Math.floor(Math.random() * 9999) + 1).padStart(4, '0')}`;
    logger.info(`Mock report created: ${reportNumber}`);
    return reportNumber;
  }

  getStatusText(status, language) {
    const statusTexts = {
      submitted: { en: 'Submitted', hi: 'जमा किया गया', ta: 'சமர்ப்பிக்கப்பட்டது' },
      acknowledged: { en: 'Acknowledged', hi: 'स्वीकृत', ta: 'ஏற்றுக்கொள்ளப்பட்டது' },
      in_progress: { en: 'In Progress', hi: 'प्रगति में', ta: 'செயல்பாட்டில்' },
      resolved: { en: 'Resolved', hi: 'हल हो गया', ta: 'தீர்க்கப்பட்டது' },
      closed: { en: 'Closed', hi: 'बंद', ta: 'மூடப்பட்டது' }
    };

    return statusTexts[status]?.[language] || status;
  }

  getStatusDescription(status, language) {
    const descriptions = {
      submitted: {
        en: 'Your report has been received and is being reviewed by the relevant department.',
        hi: 'आपकी रिपोर्ट प्राप्त हो गई है और संबंधित विभाग द्वारा इसकी समीक्षा की जा रही है।',
        ta: 'உங்கள் புகார் பெறப்பட்டு தொடர்புடைய துறையால் समீક்ஷை செய்யப்படுகிறது।'
      },
      acknowledged: {
        en: 'The department has acknowledged your report and assigned it to a team member.',
        hi: 'विभाग ने आपकी रिपोर्ट को स्वीकार कर लिया है और इसे एक टीम सदस्य को सौंप दिया है।',
        ta: 'துறை உங்கள் புகாரை ஏற்றுக்கொண்டு குழு உறுப்பினருக்கு ஒப்படைத்துள்ளது.'
      },
      in_progress: {
        en: 'Work has started on resolving your issue. You should see updates soon.',
        hi: 'आपकी समस्या को हल करने का काम शुरू हो गया है। आपको जल्द ही अपडेट दिखाई देंगे।',
        ta: 'உங்கள் பிரச்சனை தீர்க்கும் பணி தொடங்கிவிட்டது. விரைவில் புதுப்பித்தல்கள் கிடைக்கும்.'
      }
    };

    return descriptions[status]?.[language] || '';
  }

  getSuggestions(language, intent) {
    const suggestions = {
      en: ['Check status', 'Report new issue', 'Emergency contacts', 'Help'],
      hi: ['स्थिति जांचें', 'नई समस्या रिपोर्ट करें', 'आपातकालीन संपर्क', 'सहायता'],
      ta: ['நிலவரம் சோதி', 'புதிய பிரச்சனை புகार்', 'அவசர தொடர்புகள்', 'உதவி']
    };

    return suggestions[language] || suggestions['en'];
  }
}

module.exports = new ChatbotService();