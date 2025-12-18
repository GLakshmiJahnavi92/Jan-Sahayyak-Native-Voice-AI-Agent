
import { Type, FunctionDeclaration } from '@google/genai';
import { SCHEMES_DB } from '../constants';

export const searchSchemesTool: FunctionDeclaration = {
  name: 'search_schemes',
  parameters: {
    type: Type.OBJECT,
    description: 'Search for government schemes based on keywords or categories.',
    properties: {
      query: {
        type: Type.STRING,
        description: 'Keywords to search (e.g., agriculture, women, health)'
      }
    },
    required: ['query']
  }
};

export const checkEligibilityTool: FunctionDeclaration = {
  name: 'check_eligibility',
  parameters: {
    type: Type.OBJECT,
    description: 'Check if a user is eligible for a specific scheme.',
    properties: {
      scheme_id: {
        type: Type.STRING,
        description: 'The unique ID of the scheme'
      },
      age: { type: Type.NUMBER },
      income: { type: Type.NUMBER },
      state: { type: Type.STRING },
      occupation: { type: Type.STRING }
    },
    required: ['scheme_id']
  }
};

export const handleToolCall = (name: string, args: any) => {
  console.log(`Executing tool: ${name}`, args);
  
  if (name === 'search_schemes') {
    const q = args.query.toLowerCase();
    const results = SCHEMES_DB.filter(s => 
      s.name.toLowerCase().includes(q) || 
      s.category.toLowerCase().includes(q) ||
      s.description.toLowerCase().includes(q)
    );
    return { status: 'success', data: results };
  }

  if (name === 'check_eligibility') {
    const scheme = SCHEMES_DB.find(s => s.id === args.scheme_id);
    if (!scheme) return { status: 'error', message: 'Scheme not found' };

    const reasons: string[] = [];
    if (args.age < scheme.eligibility.minAge) reasons.push(`Age below ${scheme.eligibility.minAge}`);
    if (args.income > scheme.eligibility.maxIncome) reasons.push(`Income exceeds ${scheme.eligibility.maxIncome}`);
    if (!scheme.eligibility.states.includes('All') && !scheme.eligibility.states.includes(args.state)) {
      reasons.push(`Only available in ${scheme.eligibility.states.join(', ')}`);
    }

    return {
      status: 'success',
      is_eligible: reasons.length === 0,
      reasons: reasons
    };
  }

  return { status: 'error', message: 'Unknown tool' };
};
