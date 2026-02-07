/**
 * Type definitions for the Context Monitor
 */

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  cacheCreationInputTokens: number;
  cacheReadInputTokens: number;
}

export interface Task {
  id: string;
  subject: string;
  description?: string;
  status: 'pending' | 'in_progress' | 'completed';
}

export interface FileChange {
  path: string;
  action: 'created' | 'modified' | 'deleted';
  timestamp: string;
}

export interface ContextSnapshot {
  usedPercentage: number;
  inputTokens: number;
  outputTokens: number;
  cacheCreationTokens: number;
  cacheReadTokens: number;
}

export interface SessionState {
  version: string;
  savedAt: string;
  previousSessionId: string;
  contextAtSave: ContextSnapshot;
  currentGoal: string;
  completedTasks: Task[];
  pendingTasks: Task[];
  fileChanges: FileChange[];
  conversationSummary: string;
  resumeInstructions: string;
}

export interface ContextMonitorConfig {
  thresholdPercentage: number;
  stateFilePath: string;
  autoResume: boolean;
  earlyWarningPercentage: number;
  contextWindowSize: number;
  workingDirectory: string;
}

export const DEFAULT_CONFIG: ContextMonitorConfig = {
  thresholdPercentage: 50,
  stateFilePath: '.claude/session-state.json',
  autoResume: true,
  earlyWarningPercentage: 45,
  contextWindowSize: 200000,
  workingDirectory: process.cwd(),
};

// Re-export SDK types for convenience
export type { SDKMessage, SDKAssistantMessage, SDKUserMessage, SDKResultMessage, SDKSystemMessage } from '@anthropic-ai/claude-code';
