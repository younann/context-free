# Contributing to Claude Context Monitor

Thank you for your interest in contributing! This document provides guidelines and information for contributors.

## Getting Started

### Prerequisites

- Node.js 18 or higher
- npm 9 or higher
- Claude Code CLI installed
- Git

### Development Setup

1. Fork and clone the repository:
   ```bash
   git clone https://github.com/younann/context-free.git
   cd context-free
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Build the project:
   ```bash
   npm run build
   ```

4. Run type checking:
   ```bash
   npm run typecheck
   ```

## Project Structure

```
context-monitor/
├── src/
│   ├── index.ts              # CLI entry point
│   ├── wrapper.ts            # Claude command wrapper
│   ├── SessionController.ts  # Main orchestrator
│   ├── TokenTracker.ts       # Context usage monitoring
│   ├── StateManager.ts       # State persistence
│   ├── types.ts              # TypeScript definitions
│   └── utils/
│       ├── promptBuilder.ts  # Resume prompt construction
│       └── stateExtractor.ts # State extraction from messages
├── hooks/
│   └── context-monitor-hook.sh  # Claude Code hook script
├── scripts/
│   └── install.sh            # Installation helper
├── dist/                     # Compiled JavaScript (generated)
└── bin/                      # Executable wrappers (generated)
```

## Development Workflow

### Making Changes

1. Create a feature branch:
   ```bash
   git checkout -b feature/your-feature-name
   ```

2. Make your changes

3. Ensure types are correct:
   ```bash
   npm run typecheck
   ```

4. Build and test:
   ```bash
   npm run build
   node dist/index.js --help
   ```

5. Commit your changes:
   ```bash
   git commit -m "feat: add your feature description"
   ```

### Commit Message Format

We follow [Conventional Commits](https://www.conventionalcommits.org/):

- `feat:` - New features
- `fix:` - Bug fixes
- `docs:` - Documentation changes
- `refactor:` - Code refactoring
- `test:` - Adding or updating tests
- `chore:` - Maintenance tasks

Examples:
```
feat: add support for custom context window sizes
fix: correct token counting for cached responses
docs: update installation instructions
```

## Code Style

### TypeScript Guidelines

- Use explicit types where clarity is needed
- Prefer `interface` over `type` for object shapes
- Use meaningful variable and function names
- Add JSDoc comments for public APIs

### Example:

```typescript
/**
 * Tracks token usage from Claude API responses
 */
export class TokenTracker {
  private contextWindowSize: number;

  /**
   * Update usage from an SDK message
   * @param message - The SDK message containing usage data
   */
  updateFromMessage(message: SDKMessage): void {
    // Implementation
  }
}
```

## Pull Request Process

1. Update documentation if needed
2. Update CHANGELOG.md with your changes
3. Ensure all checks pass
4. Request review from maintainers

### PR Title Format

Use the same format as commit messages:
```
feat: add support for X
fix: resolve issue with Y
```

## Testing

Currently, testing is manual. When testing your changes:

1. Build the project
2. Test the CLI:
   ```bash
   node dist/index.js "Test prompt"
   node dist/index.js -t 60 -v "Another test"
   ```

3. Test the wrapper:
   ```bash
   node dist/wrapper.js "Test prompt"
   ```

4. Verify state saving works:
   ```bash
   node dist/index.js -t 0.01 "Test"  # Low threshold triggers save
   cat .claude/session-state.json
   ```

## Reporting Issues

When reporting bugs, please include:

- Node.js version (`node --version`)
- npm version (`npm --version`)
- Operating system
- Steps to reproduce
- Expected vs actual behavior
- Relevant logs or error messages

## Feature Requests

We welcome feature requests! Please:

1. Check existing issues to avoid duplicates
2. Describe the use case
3. Explain the expected behavior
4. Consider if you'd like to implement it yourself

## Questions?

Feel free to open an issue for questions or reach out to maintainers.

---

Thank you for contributing! 🎉
