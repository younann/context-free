/**
 * StateManager - Saves and loads session state for context continuation
 */

import { promises as fs } from 'fs';
import path from 'path';
import {
  SessionState,
  Task,
  FileChange,
  ContextSnapshot,
  ContextMonitorConfig,
  DEFAULT_CONFIG,
} from './types.js';

export class StateManager {
  private config: ContextMonitorConfig;
  private stateFilePath: string;
  private fileChanges: FileChange[] = [];

  constructor(config: Partial<ContextMonitorConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.stateFilePath = path.resolve(
      this.config.workingDirectory,
      this.config.stateFilePath
    );
  }

  /**
   * Save session state to disk
   */
  async saveState(state: SessionState): Promise<void> {
    const dir = path.dirname(this.stateFilePath);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(this.stateFilePath, JSON.stringify(state, null, 2), 'utf-8');
  }

  /**
   * Load session state from disk
   */
  async loadState(): Promise<SessionState | null> {
    try {
      const content = await fs.readFile(this.stateFilePath, 'utf-8');
      return JSON.parse(content) as SessionState;
    } catch {
      return null;
    }
  }

  /**
   * Check if a saved state exists
   */
  async hasState(): Promise<boolean> {
    try {
      await fs.access(this.stateFilePath);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Clear saved state (after successful completion)
   */
  async clearState(): Promise<void> {
    try {
      await fs.unlink(this.stateFilePath);
    } catch {
      // Ignore if file doesn't exist
    }
  }

  /**
   * Track a file change during the session
   */
  trackFileChange(filePath: string, action: FileChange['action']): void {
    this.fileChanges.push({
      path: filePath,
      action,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Get tracked file changes
   */
  getFileChanges(): FileChange[] {
    return [...this.fileChanges];
  }

  /**
   * Clear file change tracking (for new session)
   */
  clearFileChanges(): void {
    this.fileChanges = [];
  }

  /**
   * Create a session state object
   */
  createState(params: {
    sessionId: string;
    contextSnapshot: ContextSnapshot;
    currentGoal: string;
    completedTasks: Task[];
    pendingTasks: Task[];
    conversationSummary: string;
    resumeInstructions: string;
  }): SessionState {
    return {
      version: '1.0',
      savedAt: new Date().toISOString(),
      previousSessionId: params.sessionId,
      contextAtSave: params.contextSnapshot,
      currentGoal: params.currentGoal,
      completedTasks: params.completedTasks,
      pendingTasks: params.pendingTasks,
      fileChanges: this.getFileChanges(),
      conversationSummary: params.conversationSummary,
      resumeInstructions: params.resumeInstructions,
    };
  }

  /**
   * Build a resume prompt from saved state
   */
  buildResumePrompt(state: SessionState): string {
    const parts: string[] = [
      '## Resuming Previous Session',
      '',
      `**Previous Session:** ${state.previousSessionId}`,
      `**Saved At:** ${state.savedAt}`,
      `**Context at Save:** ${state.contextAtSave.usedPercentage.toFixed(1)}%`,
      '',
      '### Current Goal',
      state.currentGoal,
      '',
    ];

    if (state.completedTasks.length > 0) {
      parts.push('### Completed Tasks');
      state.completedTasks.forEach((task) => {
        parts.push(`- [x] ${task.subject}`);
      });
      parts.push('');
    }

    if (state.pendingTasks.length > 0) {
      parts.push('### Pending Tasks');
      state.pendingTasks.forEach((task) => {
        const status = task.status === 'in_progress' ? '🔄' : '⏳';
        parts.push(`- ${status} ${task.subject}`);
      });
      parts.push('');
    }

    if (state.fileChanges.length > 0) {
      parts.push('### File Changes Made');
      state.fileChanges.forEach((change) => {
        const icon =
          change.action === 'created' ? '✨' : change.action === 'modified' ? '📝' : '🗑️';
        parts.push(`- ${icon} ${change.path} (${change.action})`);
      });
      parts.push('');
    }

    if (state.conversationSummary) {
      parts.push('### Context Summary');
      parts.push(state.conversationSummary);
      parts.push('');
    }

    parts.push('### Resume Instructions');
    parts.push(state.resumeInstructions);
    parts.push('');
    parts.push('---');
    parts.push('Please continue from where we left off.');

    return parts.join('\n');
  }

  /**
   * Get the state file path
   */
  getStateFilePath(): string {
    return this.stateFilePath;
  }
}
