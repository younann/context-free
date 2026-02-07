#!/usr/bin/env node
/**
 * Claude Code Wrapper - Transparent context monitoring
 *
 * This wrapper intercepts claude commands and adds context monitoring.
 * Install globally and alias 'claude' to 'claude-monitored' for seamless use.
 */

import { spawn } from 'child_process';
import { query, type Options, type SDKMessage, type SDKAssistantMessage } from '@anthropic-ai/claude-code';
import { TokenTracker } from './TokenTracker.js';
import { StateManager } from './StateManager.js';
import { StateExtractor } from './utils/stateExtractor.js';
import { DEFAULT_CONFIG } from './types.js';

interface WrapperConfig {
  thresholdPercentage: number;
  earlyWarningPercentage: number;
  contextWindowSize: number;
  enabled: boolean;
}

const config: WrapperConfig = {
  thresholdPercentage: Number(process.env.CLAUDE_CONTEXT_THRESHOLD) || 50,
  earlyWarningPercentage: Number(process.env.CLAUDE_CONTEXT_WARNING) || 45,
  contextWindowSize: Number(process.env.CLAUDE_CONTEXT_SIZE) || 200000,
  enabled: process.env.CLAUDE_CONTEXT_MONITOR !== 'false',
};

async function runInteractiveMode(): Promise<void> {
  // For interactive mode, we pass through to the real claude CLI
  // but with hooks-based monitoring (limited capability)
  const args = process.argv.slice(2);

  // Find the real claude executable
  const claudePath = process.env.CLAUDE_REAL_PATH || 'claude';

  const child = spawn(claudePath, args, {
    stdio: 'inherit',
    env: {
      ...process.env,
      // Prevent infinite recursion
      CLAUDE_CONTEXT_MONITOR_ACTIVE: 'true',
    },
  });

  child.on('exit', (code) => {
    process.exit(code ?? 0);
  });
}

async function runWithMonitoring(prompt: string, options: Options): Promise<void> {
  const tokenTracker = new TokenTracker(config.contextWindowSize);
  const stateManager = new StateManager({
    thresholdPercentage: config.thresholdPercentage,
    workingDirectory: options.cwd || process.cwd(),
  });
  const stateExtractor = new StateExtractor();

  let sessionCount = 0;
  let currentPrompt = prompt;

  // Check for existing state to resume
  const existingState = await stateManager.loadState();
  if (existingState) {
    console.error(`[context-monitor] Resuming from previous session`);
    currentPrompt = stateManager.buildResumePrompt(existingState) + '\n\n' + prompt;
    stateExtractor.importFromState(existingState);
  }

  stateExtractor.setCurrentGoal(prompt.split('\n')[0].slice(0, 200));

  while (true) {
    sessionCount++;
    let shouldRestart = false;
    let sessionId = '';

    try {
      for await (const message of query({ prompt: currentPrompt, options })) {
        // Capture session ID
        if (message.type === 'system' && message.subtype === 'init') {
          sessionId = message.session_id;
        }

        // Update token tracking
        tokenTracker.updateFromMessage(message);
        stateExtractor.processMessage(message);

        // Check threshold
        const percentage = tokenTracker.getUsedPercentage();
        if (tokenTracker.hasReachedThreshold(config.thresholdPercentage)) {
          console.error(`\n[context-monitor] Context at ${percentage.toFixed(1)}%, saving and restarting...`);

          const usage = tokenTracker.getCurrentUsage();
          const state = stateManager.createState({
            sessionId,
            contextSnapshot: {
              usedPercentage: percentage,
              inputTokens: usage.inputTokens,
              outputTokens: usage.outputTokens,
              cacheCreationTokens: usage.cacheCreationInputTokens,
              cacheReadTokens: usage.cacheReadInputTokens,
            },
            currentGoal: stateExtractor.getCurrentGoal(),
            completedTasks: stateExtractor.getCompletedTasks(),
            pendingTasks: stateExtractor.getPendingTasks(),
            conversationSummary: stateExtractor.getConversationSummary(),
            resumeInstructions: stateExtractor.generateResumeInstructions(),
          });

          await stateManager.saveState(state);
          shouldRestart = true;
          break;
        }

        // Session complete
        if (message.type === 'result') {
          await stateManager.clearState();
          return;
        }
      }
    } catch (error) {
      console.error('[context-monitor] Error:', error);
      throw error;
    }

    if (!shouldRestart) {
      break;
    }

    // Prepare for next session
    const state = await stateManager.loadState();
    if (state) {
      currentPrompt = stateManager.buildResumePrompt(state);
    }
    tokenTracker.reset();

    console.error(`[context-monitor] Starting session #${sessionCount + 1}...`);
  }
}

async function main(): Promise<void> {
  // If already running under monitor, pass through
  if (process.env.CLAUDE_CONTEXT_MONITOR_ACTIVE === 'true') {
    await runInteractiveMode();
    return;
  }

  // If monitoring disabled, pass through
  if (!config.enabled) {
    await runInteractiveMode();
    return;
  }

  const args = process.argv.slice(2);

  // Check if this is a one-shot prompt (has -p or --prompt flag, or just a prompt string)
  const promptIndex = args.findIndex(a => a === '-p' || a === '--prompt');
  let prompt: string | null = null;

  if (promptIndex !== -1 && args[promptIndex + 1]) {
    prompt = args[promptIndex + 1];
  } else if (args.length > 0 && !args[0].startsWith('-')) {
    // First arg is the prompt
    prompt = args[0];
  }

  if (prompt) {
    // One-shot mode with monitoring
    const options: Options = {
      cwd: process.cwd(),
    };

    // Parse other options from args
    for (let i = 0; i < args.length; i++) {
      if (args[i] === '--cwd' || args[i] === '-d') {
        options.cwd = args[i + 1];
      }
    }

    await runWithMonitoring(prompt, options);
  } else {
    // Interactive mode - pass through to real claude
    await runInteractiveMode();
  }
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
