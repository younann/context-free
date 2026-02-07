/**
 * PromptBuilder - Constructs prompts for session management
 */

export class PromptBuilder {
  /**
   * Build an early warning prompt to inject when approaching threshold
   */
  static buildEarlyWarningPrompt(usedPercentage: number): string {
    return `
---
**Context Window Alert:** Usage is at ${usedPercentage.toFixed(1)}%.

Before the next major action, please provide a brief status update:
1. What is the current goal you're working towards?
2. What tasks have been completed?
3. What tasks are still pending?
4. What are the next steps?

This will help preserve context if a session restart is needed.
---
`.trim();
  }

  /**
   * Build a pre-save prompt to get Claude to self-report state
   */
  static buildPreSavePrompt(): string {
    return `
---
**Session Checkpoint:** The context window is approaching capacity.

Please summarize the current session state in a structured format:

## Current Goal
[What are we trying to accomplish?]

## Completed Work
[List what has been done]

## Pending Work
[List what still needs to be done]

## Next Steps
[What should be done immediately when resuming?]

## Key Context
[Any important decisions, constraints, or context that should be remembered]
---
`.trim();
  }

  /**
   * Build a context injection for resuming sessions
   */
  static buildContextInjection(params: {
    goal: string;
    completedItems: string[];
    pendingItems: string[];
    context: string;
  }): string {
    const parts = [
      '## Session Context',
      '',
      `**Goal:** ${params.goal}`,
      '',
    ];

    if (params.completedItems.length > 0) {
      parts.push('**Completed:**');
      params.completedItems.forEach((item) => parts.push(`- ${item}`));
      parts.push('');
    }

    if (params.pendingItems.length > 0) {
      parts.push('**Pending:**');
      params.pendingItems.forEach((item) => parts.push(`- ${item}`));
      parts.push('');
    }

    if (params.context) {
      parts.push('**Context:**');
      parts.push(params.context);
      parts.push('');
    }

    return parts.join('\n');
  }

  /**
   * Build the initial wrapper system context
   */
  static buildSystemContext(config: { thresholdPercentage: number }): string {
    return `
You are operating within a context-aware session wrapper. This wrapper monitors context window usage and will automatically save state and restart the session when usage reaches ${config.thresholdPercentage}%.

When you receive a "Session Checkpoint" prompt, please provide the requested information to ensure smooth session continuity.

If you see "Resuming Previous Session" context, acknowledge the resume and continue from where the previous session left off.
`.trim();
  }

  /**
   * Build a minimal resume prompt (for token efficiency)
   */
  static buildMinimalResumePrompt(params: {
    goal: string;
    lastAction: string;
    nextStep: string;
  }): string {
    return `
Resume: ${params.goal}
Last: ${params.lastAction}
Next: ${params.nextStep}
Continue.
`.trim();
  }
}
