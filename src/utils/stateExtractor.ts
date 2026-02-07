/**
 * StateExtractor - Extracts session state from conversation messages
 */

import type { SDKMessage, SDKAssistantMessage, SDKUserMessage } from '@anthropic-ai/claude-code';
import { Task, FileChange } from '../types.js';

export class StateExtractor {
  private tasks: Map<string, Task> = new Map();
  private fileChanges: FileChange[] = [];
  private conversationContext: string[] = [];
  private currentGoal: string = '';

  /**
   * Process an SDK message and extract relevant state
   */
  processMessage(message: SDKMessage): void {
    // Track assistant responses for context and tool usage
    if (message.type === 'assistant') {
      this.processAssistantMessage(message as SDKAssistantMessage);
    }
  }

  /**
   * Process assistant messages to track tool use and content
   */
  private processAssistantMessage(message: SDKAssistantMessage): void {
    const content = message.message.content;

    if (Array.isArray(content)) {
      for (const block of content) {
        if (block.type === 'tool_use') {
          this.processToolUse(block.name, block.input as Record<string, unknown>);
        } else if (block.type === 'text') {
          this.processTextContent(block.text);
        }
      }
    }
  }

  /**
   * Process tool use blocks to track file changes and task updates
   */
  private processToolUse(toolName: string, input: Record<string, unknown>): void {
    // Track file operations
    if (toolName === 'Write' || toolName === 'Edit') {
      const filePath = input.file_path as string;
      if (filePath) {
        this.trackFileChange(filePath, toolName === 'Write' ? 'created' : 'modified');
      }
    }

    // Track task operations
    if (toolName === 'TaskCreate') {
      const task: Task = {
        id: `task-${Date.now()}`,
        subject: (input.subject as string) || 'Unknown task',
        description: input.description as string,
        status: 'pending',
      };
      this.tasks.set(task.id, task);
    }

    if (toolName === 'TaskUpdate') {
      const taskId = input.taskId as string;
      const status = input.status as Task['status'];
      const existing = this.tasks.get(taskId);
      if (existing && status) {
        existing.status = status;
      }
    }
  }

  /**
   * Process text content for context extraction
   */
  private processTextContent(text: string): void {
    // Keep last 5 significant messages for context
    if (text.length > 100) {
      this.conversationContext.push(text.slice(0, 500));
      if (this.conversationContext.length > 5) {
        this.conversationContext.shift();
      }
    }
  }

  /**
   * Track a file change
   */
  private trackFileChange(
    filePath: string,
    action: 'created' | 'modified' | 'deleted'
  ): void {
    // Avoid duplicates
    const existing = this.fileChanges.find((fc) => fc.path === filePath);
    if (existing) {
      existing.action = action;
      existing.timestamp = new Date().toISOString();
    } else {
      this.fileChanges.push({
        path: filePath,
        action,
        timestamp: new Date().toISOString(),
      });
    }
  }

  /**
   * Set the current goal being worked on
   */
  setCurrentGoal(goal: string): void {
    this.currentGoal = goal;
  }

  /**
   * Get the current goal
   */
  getCurrentGoal(): string {
    return this.currentGoal;
  }

  /**
   * Get all tracked tasks
   */
  getTasks(): Task[] {
    return Array.from(this.tasks.values());
  }

  /**
   * Get completed tasks
   */
  getCompletedTasks(): Task[] {
    return this.getTasks().filter((t) => t.status === 'completed');
  }

  /**
   * Get pending tasks (pending + in_progress)
   */
  getPendingTasks(): Task[] {
    return this.getTasks().filter((t) => t.status !== 'completed');
  }

  /**
   * Get tracked file changes
   */
  getFileChanges(): FileChange[] {
    return [...this.fileChanges];
  }

  /**
   * Get conversation summary from recent context
   */
  getConversationSummary(): string {
    if (this.conversationContext.length === 0) {
      return 'No significant context captured.';
    }
    return this.conversationContext.join('\n\n---\n\n');
  }

  /**
   * Generate resume instructions based on current state
   */
  generateResumeInstructions(): string {
    const pending = this.getPendingTasks();
    const changes = this.getFileChanges();

    const parts: string[] = [];

    if (pending.length > 0) {
      const inProgress = pending.find((t) => t.status === 'in_progress');
      if (inProgress) {
        parts.push(`Continue working on: "${inProgress.subject}"`);
      } else {
        parts.push(`Start with: "${pending[0].subject}"`);
      }
    }

    if (changes.length > 0) {
      const recentFile = changes[changes.length - 1];
      parts.push(`Last modified file: ${recentFile.path}`);
    }

    if (this.currentGoal) {
      parts.push(`Overall goal: ${this.currentGoal}`);
    }

    return parts.join('\n') || 'Continue with the current task.';
  }

  /**
   * Reset extractor for new session
   */
  reset(): void {
    this.tasks.clear();
    this.fileChanges = [];
    this.conversationContext = [];
    this.currentGoal = '';
  }

  /**
   * Import state from a previous session
   */
  importFromState(state: {
    completedTasks?: Task[];
    pendingTasks?: Task[];
    fileChanges?: FileChange[];
    currentGoal?: string;
  }): void {
    if (state.completedTasks) {
      state.completedTasks.forEach((t) => this.tasks.set(t.id, t));
    }
    if (state.pendingTasks) {
      state.pendingTasks.forEach((t) => this.tasks.set(t.id, t));
    }
    if (state.fileChanges) {
      this.fileChanges = [...state.fileChanges];
    }
    if (state.currentGoal) {
      this.currentGoal = state.currentGoal;
    }
  }
}
