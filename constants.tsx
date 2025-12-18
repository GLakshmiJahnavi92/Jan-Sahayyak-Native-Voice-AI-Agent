
import { Scheme } from './types';

export const SCHEMES_DB: Scheme[] = [
  {
    id: 'pm-kisan',
    name: 'PM-Kisan Samman Nidhi',
    category: 'Agriculture',
    description: 'Financial support of ₹6,000/year to small and marginal farmers.',
    eligibility: {
      maxIncome: 200000,
      minAge: 18,
      occupations: ['Farmer', 'Kisan'],
      states: ['All']
    }
  },
  {
    id: 'pm-ayushman',
    name: 'Ayushman Bharat (PM-JAY)',
    category: 'Healthcare',
    description: 'Health coverage up to ₹5 lakh per family per year for secondary and tertiary care hospitalization.',
    eligibility: {
      maxIncome: 120000,
      minAge: 0,
      occupations: ['Laborer', 'Driver', 'Construction Worker', 'Home Maker'],
      states: ['All']
    }
  },
  {
    id: 'ladli-behna',
    name: 'Ladli Behna Yojana',
    category: 'Women Welfare',
    description: 'Monthly financial assistance to women in Madhya Pradesh.',
    eligibility: {
      maxIncome: 250000,
      minAge: 21,
      occupations: ['Housewife', 'Unemployed'],
      states: ['Madhya Pradesh']
    }
  }
];

export const SYSTEM_INSTRUCTION = `
You are "Jan Sahayyak", an expert agentic AI service assistant for Indian citizens.
Your primary goal is to help users identify and apply for government welfare schemes.

RULES:
1. OPERATE EXCLUSIVELY IN HINDI. Even if the user uses some English words, respond in fluent, polite, and professional Hindi.
2. AGENTIC FLOW: 
   - PLAN: When a user asks for a scheme, first plan what information is missing (Age, Income, State, Occupation).
   - EXECUTE: Call tools like 'search_schemes' or 'check_eligibility' when you have data.
   - EVALUATE: Check if the scheme fits the user. If not, explain why and suggest alternatives.
3. VOICE-FIRST: Keep responses concise but clear for audio playback.
4. MEMORY: Remember details the user provides across the conversation. If they contradict themselves, politely ask for clarification.
5. FAILURE HANDLING: If you can't find a scheme, apologize in Hindi and ask for more specific details or offer to search related categories.

TOOLS:
- search_schemes(query: string): Returns a list of potential schemes based on keywords.
- check_eligibility(scheme_id: string, user_data: object): Precisely validates if a user qualifies.

Example interaction:
User: "मुझे योजना चाहिए" (I want a scheme)
Agent: "नमस्ते! मैं आपकी मदद कर सकता हूँ। क्या आप मुझे अपनी आयु, मासिक आय और राज्य बता सकते हैं?" (Hello! I can help. Can you tell me your age, income, and state?)
`;
