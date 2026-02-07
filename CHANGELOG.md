# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2024-02-07

### Added

- **TokenTracker**: Real-time monitoring of context window usage
  - Tracks input tokens, output tokens, and cache tokens
  - Calculates usage percentage against configurable context window size
  - Supports early warning threshold alerts

- **StateManager**: Session state persistence
  - Saves state to `.claude/session-state.json`
  - Preserves current goal, completed tasks, pending tasks
  - Tracks file changes during session
  - Generates resume instructions for new sessions

- **SessionController**: Main orchestration logic
  - Monitors context usage during Claude Code sessions
  - Automatically saves state when threshold is reached
  - Restarts session with preserved context
  - Supports configurable thresholds and context window sizes

- **CLI Interface**: Command-line tool for context-monitored sessions
  - `context-monitor` command for standalone usage
  - `claude-monitored` wrapper for seamless integration
  - Support for threshold, context size, and verbosity options

- **Shell Integration**: Easy setup for replacing `claude` command
  - Install script for shell configuration
  - Environment variable configuration
  - Alias setup for transparent monitoring

- **Hooks Support**: Alternative hooks-based monitoring
  - PostToolUse hook for context tracking
  - Warning injection when approaching threshold
  - State saving on session end

### Technical Details

- Built with TypeScript and Claude Agent SDK
- ESM module format
- Full type definitions included
- Source maps for debugging

## [Unreleased]

### Planned

- Support for extended context windows (1M tokens)
- Web UI for monitoring session history
- Integration with Claude Code extensions
- Automatic context window size detection from model
- Multi-session state management
