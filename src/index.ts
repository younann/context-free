#!/usr/bin/env node
/**
 * Context Monitor - CLI entry point
 *
 * A wrapper for Claude Code that monitors context window usage and
 * automatically saves state and restarts sessions when usage reaches a threshold.
 */

import { SessionController, SessionControllerOptions } from './SessionController.js';
import { ContextMonitorConfig, DEFAULT_CONFIG } from './types.js';

interface CLIOptions {
  threshold?: number;
  contextSize?: number;
  workingDir?: string;
  noResume?: boolean;
  verbose?: boolean;
}

function parseArgs(args: string[]): { prompt: string; options: CLIOptions } {
  const options: CLIOptions = {};
  const promptParts: string[] = [];

  let i = 0;
  while (i < args.length) {
    const arg = args[i];

    if (arg === '--threshold' || arg === '-t') {
      options.threshold = parseInt(args[++i], 10);
    } else if (arg === '--context-size' || arg === '-c') {
      options.contextSize = parseInt(args[++i], 10);
    } else if (arg === '--cwd' || arg === '-d') {
      options.workingDir = args[++i];
    } else if (arg === '--no-resume') {
      options.noResume = true;
    } else if (arg === '--verbose' || arg === '-v') {
      options.verbose = true;
    } else if (arg === '--help' || arg === '-h') {
      printHelp();
      process.exit(0);
    } else if (arg === '--version') {
      console.log('context-monitor v1.0.0');
      process.exit(0);
    } else if (!arg.startsWith('-')) {
      promptParts.push(arg);
    }
    i++;
  }

  return {
    prompt: promptParts.join(' '),
    options,
  };
}

function printHelp(): void {
  console.log(`
Context Monitor for Claude Code

Usage:
  context-monitor [options] <prompt>

Options:
  -t, --threshold <n>    Context usage threshold percentage (default: 50)
  -c, --context-size <n> Context window size in tokens (default: 200000)
  -d, --cwd <path>       Working directory for the session
  --no-resume            Don't resume from previous saved state
  -v, --verbose          Enable verbose output
  -h, --help             Show this help message
  --version              Show version

Examples:
  context-monitor "Implement user authentication"
  context-monitor -t 60 "Build a REST API with tests"
  context-monitor --no-resume "Start fresh on the project"

Description:
  This tool wraps Claude Code sessions with context monitoring. When the
  context window usage reaches the threshold (default 50%), it automatically:

  1. Saves the current session state (goals, tasks, file changes)
  2. Terminates the current session
  3. Starts a new session with the saved context

  This allows long-running tasks to continue seamlessly across multiple
  sessions without losing context or progress.
`);
}

function printBanner(config: ContextMonitorConfig): void {
  console.log('╔═══════════════════════════════════════════════════════════╗');
  console.log('║           Context Monitor for Claude Code                 ║');
  console.log('╠═══════════════════════════════════════════════════════════╣');
  console.log(
    `║  Threshold: ${config.thresholdPercentage}% │ Context Size: ${(config.contextWindowSize / 1000).toFixed(0)}k tokens`.padEnd(
      60
    ) + '║'
  );
  console.log(
    `║  Auto-Resume: ${config.autoResume ? 'Yes' : 'No'} │ Warning at: ${config.earlyWarningPercentage}%`.padEnd(
      60
    ) + '║'
  );
  console.log('╚═══════════════════════════════════════════════════════════╝');
  console.log('');
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);

  if (args.length === 0) {
    printHelp();
    process.exit(1);
  }

  const { prompt, options } = parseArgs(args);

  if (!prompt) {
    console.error('Error: No prompt provided');
    printHelp();
    process.exit(1);
  }

  // Build configuration
  const config: Partial<ContextMonitorConfig> = {
    thresholdPercentage: options.threshold ?? DEFAULT_CONFIG.thresholdPercentage,
    contextWindowSize: options.contextSize ?? DEFAULT_CONFIG.contextWindowSize,
    workingDirectory: options.workingDir ?? process.cwd(),
    autoResume: !options.noResume,
  };

  // Print banner
  printBanner({ ...DEFAULT_CONFIG, ...config });

  // Create session controller
  const controllerOptions: SessionControllerOptions = {
    config,
    onEarlyWarning: (percentage) => {
      if (options.verbose) {
        console.log(`\n⚠️  Context usage: ${percentage.toFixed(1)}%\n`);
      }
    },
    onThresholdReached: (percentage) => {
      console.log(`\n🔄 Context threshold reached (${percentage.toFixed(1)}%). Saving state...\n`);
    },
    onSessionRestart: (sessionNumber) => {
      console.log(`\n🚀 Starting session #${sessionNumber}...\n`);
    },
    onMessage: (message) => {
      if (options.verbose && message.type === 'assistant') {
        const assistantMsg = message as { message: { usage?: { input_tokens?: number } } };
        console.log(`[Token usage: ${assistantMsg.message.usage?.input_tokens ?? 0} input]`);
      }
    },
  };

  const controller = new SessionController(controllerOptions);

  // Handle interrupts
  process.on('SIGINT', async () => {
    console.log('\n\nInterrupted. Saving state...');
    await controller.triggerRestart();
    console.log('State saved. Exiting.');
    process.exit(0);
  });

  // Run the session
  try {
    await controller.runWithMonitoring(prompt);
    console.log('\n✅ Task completed successfully');
    console.log(`   Sessions used: ${controller.getSessionCount()}`);
  } catch (error) {
    console.error('\n❌ Error:', error);
    process.exit(1);
  }
}

// Export for programmatic use
export { SessionController, SessionControllerOptions } from './SessionController.js';
export { TokenTracker } from './TokenTracker.js';
export { StateManager } from './StateManager.js';
export { StateExtractor } from './utils/stateExtractor.js';
export { PromptBuilder } from './utils/promptBuilder.js';
export * from './types.js';

// Run CLI if executed directly
main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
