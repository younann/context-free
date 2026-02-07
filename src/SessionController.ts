/**
 * SessionController - Orchestrates context monitoring and session lifecycle
 */

import { query, type Options as ClaudeCodeOptions, type SDKMessage } from '@anthropic-ai/claude-code';
import { TokenTracker } from './TokenTracker.js';
import { StateManager } from './StateManager.js';
import { StateExtractor } from './utils/stateExtractor.js';
import {
  ContextMonitorConfig,
  DEFAULT_CONFIG,
  ContextSnapshot,
} from './types.js';

export interface SessionControllerOptions {
  config?: Partial<ContextMonitorConfig>;
  claudeOptions?: Partial<ClaudeCodeOptions>;
  onThresholdReached?: (percentage: number) => void;
  onEarlyWarning?: (percentage: number) => void;
  onSessionRestart?: (sessionNumber: number) => void;
  onMessage?: (message: SDKMessage) => void;
}

export class SessionController {
  private config: ContextMonitorConfig;
  private tokenTracker: TokenTracker;
  private stateManager: StateManager;
  private stateExtractor: StateExtractor;
  private claudeOptions: Partial<ClaudeCodeOptions>;

  private currentSessionId: string | null = null;
  private sessionCount: number = 0;
  private earlyWarningIssued: boolean = false;

  // Callbacks
  private onThresholdReached?: (percentage: number) => void;
  private onEarlyWarning?: (percentage: number) => void;
  private onSessionRestart?: (sessionNumber: number) => void;
  private onMessage?: (message: SDKMessage) => void;

  constructor(options: SessionControllerOptions = {}) {
    this.config = { ...DEFAULT_CONFIG, ...options.config };
    this.tokenTracker = new TokenTracker(this.config.contextWindowSize);
    this.stateManager = new StateManager(this.config);
    this.stateExtractor = new StateExtractor();
    this.claudeOptions = options.claudeOptions ?? {};

    this.onThresholdReached = options.onThresholdReached;
    this.onEarlyWarning = options.onEarlyWarning;
    this.onSessionRestart = options.onSessionRestart;
    this.onMessage = options.onMessage;
  }

  /**
   * Run a prompt with context monitoring and automatic restart
   */
  async runWithMonitoring(initialPrompt: string): Promise<void> {
    let prompt = initialPrompt;

    // Check for existing state to resume
    if (this.config.autoResume) {
      const existingState = await this.stateManager.loadState();
      if (existingState) {
        console.log(
          `[ContextMonitor] Resuming from previous session: ${existingState.previousSessionId}`
        );
        prompt = this.stateManager.buildResumePrompt(existingState) + '\n\n' + initialPrompt;
        this.stateExtractor.importFromState(existingState);
      }
    }

    // Extract goal from initial prompt
    this.stateExtractor.setCurrentGoal(this.extractGoalFromPrompt(initialPrompt));

    // Run session loop
    while (true) {
      this.sessionCount++;
      console.log(`[ContextMonitor] Starting session #${this.sessionCount}`);

      const shouldRestart = await this.runSession(prompt);

      if (!shouldRestart) {
        // Session completed normally
        await this.stateManager.clearState();
        console.log('[ContextMonitor] Session completed successfully');
        break;
      }

      // Prepare for restart
      this.onSessionRestart?.(this.sessionCount + 1);
      const state = await this.stateManager.loadState();
      if (state) {
        prompt = this.stateManager.buildResumePrompt(state);
      }

      // Reset trackers for new session
      this.tokenTracker.reset();
      this.earlyWarningIssued = false;
    }
  }

  /**
   * Run a single session until completion or threshold
   */
  private async runSession(prompt: string): Promise<boolean> {
    const options: ClaudeCodeOptions = {
      ...this.claudeOptions,
      cwd: this.config.workingDirectory,
    };

    try {
      for await (const message of query({ prompt, options })) {
        // Emit message to callback
        this.onMessage?.(message);

        // Capture session ID from init message
        if (message.type === 'system' && message.subtype === 'init') {
          this.currentSessionId = message.session_id;
        }

        // Update token tracking from assistant messages
        this.tokenTracker.updateFromMessage(message);

        // Track state from messages
        this.stateExtractor.processMessage(message);

        // Check early warning threshold
        const currentPercentage = this.tokenTracker.getUsedPercentage();
        if (
          !this.earlyWarningIssued &&
          currentPercentage >= this.config.earlyWarningPercentage
        ) {
          this.earlyWarningIssued = true;
          this.onEarlyWarning?.(currentPercentage);
          console.log(
            `[ContextMonitor] Early warning: ${currentPercentage.toFixed(1)}% context used`
          );
        }

        // Check main threshold
        if (this.tokenTracker.hasReachedThreshold(this.config.thresholdPercentage)) {
          console.log(
            `[ContextMonitor] Threshold reached: ${currentPercentage.toFixed(1)}%`
          );
          this.onThresholdReached?.(currentPercentage);

          // Save state
          await this.saveCurrentState();
          return true; // Signal restart needed
        }

        // Check for result message (session complete)
        if (message.type === 'result') {
          return false; // Session completed
        }
      }
    } catch (error) {
      console.error('[ContextMonitor] Session error:', error);
      // Save state on error for recovery
      await this.saveCurrentState();
      throw error;
    }

    return false;
  }

  /**
   * Save the current session state
   */
  private async saveCurrentState(): Promise<void> {
    const usage = this.tokenTracker.getCurrentUsage();
    const contextSnapshot: ContextSnapshot = {
      usedPercentage: this.tokenTracker.getUsedPercentage(),
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      cacheCreationTokens: usage.cacheCreationInputTokens,
      cacheReadTokens: usage.cacheReadInputTokens,
    };

    const state = this.stateManager.createState({
      sessionId: this.currentSessionId ?? 'unknown',
      contextSnapshot,
      currentGoal: this.stateExtractor.getCurrentGoal(),
      completedTasks: this.stateExtractor.getCompletedTasks(),
      pendingTasks: this.stateExtractor.getPendingTasks(),
      conversationSummary: this.stateExtractor.getConversationSummary(),
      resumeInstructions: this.stateExtractor.generateResumeInstructions(),
    });

    await this.stateManager.saveState(state);
    console.log(`[ContextMonitor] State saved to ${this.stateManager.getStateFilePath()}`);
  }

  /**
   * Extract a goal description from the initial prompt
   */
  private extractGoalFromPrompt(prompt: string): string {
    // Simple extraction: take first line or first 200 chars
    const firstLine = prompt.split('\n')[0];
    if (firstLine.length <= 200) {
      return firstLine;
    }
    return prompt.slice(0, 200) + '...';
  }

  /**
   * Get current token usage summary
   */
  getUsageSummary(): string {
    return this.tokenTracker.getUsageSummary();
  }

  /**
   * Get session count
   */
  getSessionCount(): number {
    return this.sessionCount;
  }

  /**
   * Get current session ID
   */
  getCurrentSessionId(): string | null {
    return this.currentSessionId;
  }

  /**
   * Manually trigger a save and restart
   */
  async triggerRestart(): Promise<void> {
    await this.saveCurrentState();
  }
}
