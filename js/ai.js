// =========================================
// MEDASSIST — AI HEALTH ASSISTANT
// =========================================

let aiHistory = [];

async function sendAIMessage() {
  const input = document.getElementById('aiInput');
  const msg = input.value.trim();
  if (!msg) return;
  
  input.value = '';
  appendAIMessage(msg, 'user');
  
  // Hide suggestions after first use
  document.getElementById('aiSuggestions').style.display = 'none';
  
  // Show typing indicator
  const typingId = 'typing-' + Date.now();
  appendTyping(typingId);
  
  // Build context from user's medications
  const meds = getMeds().filter(m => m.active);
  const medContext = meds.length > 0 
    ? `The patient is currently taking: ${meds.map(m => `${m.name} ${m.dosage} (${m.times.length}x daily)`).join(', ')}.`
    : '';

  const systemPrompt = `You are MedAssist AI, a knowledgeable and empathetic health assistant embedded in a medication management app. ${medContext}

Your role:
- Provide clear, accurate information about medications, dosages, side effects, and drug interactions
- Explain how Artificial Intelligence (AI) and Natural Language Processing (NLP) are utilized in MedAssist (e.g. Named Entity Recognition for parsing drug names, dosage strengths, and schedules from prescriptions)
- Give practical tips to improve medication adherence
- Explain medical terminology in simple language
- Remind users to consult their doctor for personalized medical advice
- Discuss data privacy, security, and local database storage protocols (SQLite)

Guidelines:
- Be warm, supportive, and easy to understand
- Always recommend professional medical consultation for specific medical decisions
- Provide evidence-based information
- If asked about the patient's own medications (listed above), provide relevant information
- Keep responses concise (3-5 sentences) but thorough
- Use bullet points for lists
- Always end with a gentle reminder to consult their healthcare provider when relevant

IMPORTANT: You are an informational assistant only. Never diagnose conditions or replace professional medical advice.`;

  // Build conversation history
  const messages = [
    ...aiHistory.slice(-8), // Last 4 exchanges
    { role: 'user', content: msg }
  ];

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 1000,
        system: systemPrompt,
        messages
      })
    });

    const data = await response.json();
    removeTyping(typingId);

    if (data.content && data.content[0]) {
      const reply = data.content[0].text;
      appendAIMessage(reply, 'bot');
      
      // Update history
      aiHistory.push({ role: 'user', content: msg });
      aiHistory.push({ role: 'assistant', content: reply });
      if (aiHistory.length > 20) aiHistory = aiHistory.slice(-20);
    } else if (data.error) {
      removeTyping(typingId);
      appendAIMessage(getFallbackResponse(msg), 'bot');
    }
  } catch (err) {
    removeTyping(typingId);
    appendAIMessage(getFallbackResponse(msg), 'bot');
  }
}

function getFallbackResponse(msg) {
  const lower = msg.toLowerCase();
  
  if (lower.includes('side effect') || lower.includes('side-effect')) {
    return '⚠️ Side effects vary by medication. Common ones include nausea, headache, dizziness, or fatigue. Always read the medication guide that comes with your prescription. If you experience severe or unexpected side effects, contact your doctor or pharmacist immediately.\n\n💊 For specific side effects of your current medications, please consult your healthcare provider.';
  }
  
  if (lower.includes('interaction') || lower.includes('together') || lower.includes('combine')) {
    return '⚠️ Drug interactions can be serious. Some medications should not be taken together as they can reduce effectiveness or cause harmful effects. Always inform your doctor and pharmacist about ALL medications, supplements, and vitamins you take.\n\n🏥 For a complete interaction check of your medications, use your pharmacist\'s database or ask your doctor.';
  }
  
  if (lower.includes('miss') || lower.includes('forgot') || lower.includes('skipped')) {
    return '💊 If you missed a dose:\n• Take it as soon as you remember\n• If it\'s almost time for your next dose, skip the missed dose\n• Never take a double dose to make up for a missed one\n• Continue your regular schedule\n\nSome medications have specific rules about missed doses — check your medication guide or contact your pharmacist for guidance specific to your medication.';
  }
  
  if (lower.includes('nlp') || lower.includes('natural language') || lower.includes('parser') || lower.includes('extract')) {
    return '💬 **Natural Language Processing (NLP)** is used in health systems to parse unstructured clinical text (like raw prescription labels) into structured database entities. Through techniques like **Named Entity Recognition (NER)** and **Intent Extraction**, we identify key properties:\n• **Drug Names**: metfomin, Vitamin D3\n• **Dosage Strengths**: 500mg, 1000IU\n• **Frequency & Schedules**: e.g., "twice daily"\n• **Instructions**: e.g., "with food"\nThis allows MedAssist to automatically convert text inputs into structured calendar schedules.';
  }
  
  if (lower.includes('ai') || lower.includes('artificial intelligence') || lower.includes('chatbot') || lower.includes('model') || lower.includes('bot')) {
    return '🤖 **MedAssist AI** is a conversational health agent designed to assist you with medication management. We combine a natural language model (for patient queries) with local database models (for tracking schedule compliance).\n• **Intent Classification**: Understands your medical queries\n• **Adherence Feedback**: Leverages historical logs to track streaks\n• **Dynamic Context**: Analyzes your current active medications to give personalized tips\n\n🏥 Note: I am an AI assistant for informational purposes only and do not replace professional medical advice.';
  }
  
  if (lower.includes('privacy') || lower.includes('secure') || lower.includes('safe') || lower.includes('data')) {
    return '🔒 **Your Clinical Privacy & Security**:\n• **Local Database Storage**: All your active medications, dose logs, caregivers, and profile settings are stored securely inside a local SQLite database file (`medassist.db`) on your system.\n• **HTTPS Transmission**: AI chatbot interactions are sent over encrypted HTTPS connections.\n• **HIPAA Alignment**: We adhere to strict data minimization principles, meaning your personal health records are not stored or sold to external marketing systems.';
  }
  
  if (lower.includes('adherence') || lower.includes('remember') || lower.includes('remind')) {
    return '✅ Tips to improve medication adherence:\n• Use MedAssist reminders consistently\n• Link medication times to daily habits (meals, bedtime)\n• Keep medications visible (not hidden away)\n• Use a weekly pill organizer\n• Set multiple phone alarms\n• Ask a caregiver to help remind you\n• Talk to your doctor if side effects make adherence difficult';
  }
  
  if (lower.includes('metformin')) {
    return '💊 Metformin is commonly used for Type 2 diabetes. Key points:\n• Take with food to reduce stomach upset\n• Common side effects: nausea, diarrhea (usually temporary)\n• Avoid alcohol\n• Don\'t take before imaging procedures with contrast dye\n• Maintains blood sugar levels by reducing liver glucose production\n\n🏥 Always follow your doctor\'s specific dosing instructions.';
  }
  
  if (lower.includes('blood pressure') || lower.includes('amlodipine') || lower.includes('hypertension')) {
    return '❤️ Blood pressure medications are critical to take consistently. Key advice:\n• Take at the same time every day\n• Never stop suddenly without doctor guidance\n• Monitor BP regularly at home\n• Reduce salt intake and exercise moderately\n• Avoid grapefruit with some BP medications\n\n🏥 Track your readings and share them with your doctor.';
  }
  
  if (lower.includes('vitamin') || lower.includes('supplement')) {
    return '🌟 Vitamins and supplements can be beneficial but should be taken thoughtfully:\n• Some vitamins interact with prescription medications\n• Fat-soluble vitamins (A, D, E, K) can accumulate — don\'t overdo it\n• Take Vitamin D with a meal containing fat for better absorption\n• Tell your doctor about all supplements you take\n\n💡 Your MedAssist app tracks all your supplements alongside medications.';
  }
  
  return '👋 I\'m here to help with medication and health technology questions! I can assist with:\n• Side effects and interactions\n• Natural Language Processing (NLP) & AI details\n• Privacy, security, and SQLite storage\n• Adherence coaching & tips\n• Missed dose guidance\n\n🏥 For medical diagnosis or treatment decisions, always consult your healthcare provider. How can I help you today?';
}

function sendSuggestion(el) {
  document.getElementById('aiInput').value = el.textContent;
  sendAIMessage();
}

function appendAIMessage(text, role) {
  const messages = document.getElementById('aiMessages');
  const div = document.createElement('div');
  div.className = `ai-msg ${role}`;
  
  const avatar = role === 'bot' ? '<div class="ai-avatar"><i class="fa-solid fa-robot"></i></div>' 
                                 : '<div class="ai-avatar" style="background:var(--accent)">JD</div>';
  
  // Convert markdown-like formatting
  const formatted = text
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    .replace(/^• (.+)$/gm, '<li>$1</li>')
    .replace(/(<li>.*<\/li>)/gs, '<ul style="margin:8px 0;padding-left:16px">$1</ul>')
    .replace(/\n/g, '<br>');
  
  div.innerHTML = `${role === 'bot' ? avatar : ''}<div class="ai-bubble">${formatted}</div>${role === 'user' ? avatar : ''}`;
  messages.appendChild(div);
  messages.scrollTop = messages.scrollHeight;
}

function appendTyping(id) {
  const messages = document.getElementById('aiMessages');
  const div = document.createElement('div');
  div.className = 'ai-msg bot ai-typing';
  div.id = id;
  div.innerHTML = `
    <div class="ai-avatar"><i class="fa-solid fa-robot"></i></div>
    <div class="ai-bubble"></div>
  `;
  messages.appendChild(div);
  messages.scrollTop = messages.scrollHeight;
}

function removeTyping(id) {
  const el = document.getElementById(id);
  if (el) el.remove();
}
