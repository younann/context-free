/**
 * TokenTracker - Monitors context window usage from message events
 */

import type { SDKMessage, SDKAssistantMessage } from '@anthropic-ai/claude-code';
import { TokenUsage } from './types.js';

export class TokenTracker {
  private contextWindowSize: number;
  private currentUsage: TokenUsage;
  private usageHistory: Array<{ timestamp: Date; usage: TokenUsage }> = [];

  constructor(contextWindowSize: number = 200000) {
    this.contextWindowSize = contextWindowSize;
    this.currentUsage = {
      inputTokens: 0,
      outputTokens: 0,
      cacheCreationInputTokens: 0,
      cacheReadInputTokens: 0,
    };
  }

  /**
   * Update token usage from an SDK message
   */
  updateFromMessage(message: SDKMessage): void {
    if (message.type === 'assistant') {
      const assistantMessage = message as SDKAssistantMessage;
      const usage = assistantMessage.message.usage;
      if (usage) {
        this.currentUsage = {
          inputTokens: usage.input_tokens ?? 0,
          outputTokens: usage.output_tokens ?? 0,
          cacheCreationInputTokens: usage.cache_creation_input_tokens ?? 0,
          cacheReadInputTokens: usage.cache_read_input_tokens ?? 0,
        };

        this.usageHistory.push({
          timestamp: new Date(),
          usage: { ...this.currentUsage },
        });
      }
    }
  }

  /**
   * Get total input tokens (includes cache tokens)
   */
  getTotalInputTokens(): number {
    return (
      this.currentUsage.inputTokens +
      this.currentUsage.cacheCreationInputTokens +
      this.currentUsage.cacheReadInputTokens
    );
  }

  /**
   * Get current usage as percentage of context window
   */
  getUsedPercentage(): number {
    const totalInput = this.getTotalInputTokens();
    return (totalInput / this.contextWindowSize) * 100;
  }

  /**
   * Check if usage has reached a threshold percentage
   */
  hasReachedThreshold(threshold: number = 50): boolean {
    return this.getUsedPercentage() >= threshold;
  }

  /**
   * Get current token usage snapshot
   */
  getCurrentUsage(): TokenUsage {
    return { ...this.currentUsage };
  }

  /**
   * Get the context window size
   */
  getContextWindowSize(): number {
    return this.contextWindowSize;
  }

  /**
   * Set context window size (for different models)
   */
  setContextWindowSize(size: number): void {
    this.contextWindowSize = size;
  }

  /**
   * Get formatted usage summary
   */
  getUsageSummary(): string {
    const percentage = this.getUsedPercentage().toFixed(1);
    const total = this.getTotalInputTokens();
    return `Context: ${percentage}% (${total.toLocaleString()}/${this.contextWindowSize.toLocaleString()} tokens)`;
  }

  /**
   * Reset tracker for new session
   */
  reset(): void {
    this.currentUsage = {
      inputTokens: 0,
      outputTokens: 0,
      cacheCreationInputTokens: 0,
      cacheReadInputTokens: 0,
    };
    this.usageHistory = [];
  }

  /**
   * Get usage history for analysis
   */
  getUsageHistory(): Array<{ timestamp: Date; usage: TokenUsage }> {
    return [...this.usageHistory];
  }
}
