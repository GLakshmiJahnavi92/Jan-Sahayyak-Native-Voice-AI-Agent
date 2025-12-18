
export interface Scheme {
  id: string;
  name: string;
  category: string;
  description: string;
  eligibility: {
    maxIncome: number;
    minAge: number;
    occupations: string[];
    states: string[];
  };
}

export interface UserContext {
  age?: number;
  income?: number;
  state?: string;
  occupation?: string;
}

export interface AgentLog {
  timestamp: string;
  type: 'planner' | 'executor' | 'evaluator' | 'system';
  message: string;
}

export enum AgentStatus {
  IDLE = 'IDLE',
  LISTENING = 'LISTENING',
  THINKING = 'THINKING',
  SPEAKING = 'SPEAKING',
  ERROR = 'ERROR'
}
