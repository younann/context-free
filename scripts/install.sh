#!/bin/bash
#
# Context Monitor Installer
# Installs the context-monitor wrapper for Claude Code
#

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"

echo "╔═══════════════════════════════════════════════════════════╗"
echo "║     Context Monitor Installer for Claude Code             ║"
echo "╚═══════════════════════════════════════════════════════════╝"
echo ""

# Build the project
echo "→ Building project..."
cd "$PROJECT_DIR"
npm run build

# Find the real claude path
CLAUDE_PATH=$(which claude 2>/dev/null || echo "")
if [ -z "$CLAUDE_PATH" ]; then
    echo "⚠️  Warning: 'claude' command not found in PATH"
    echo "   Make sure Claude Code CLI is installed"
fi

# Create wrapper script
WRAPPER_PATH="$PROJECT_DIR/bin/claude-monitored"
mkdir -p "$PROJECT_DIR/bin"

cat > "$WRAPPER_PATH" << 'WRAPPER_EOF'
#!/bin/bash
# Claude Code with Context Monitoring
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
exec node "$PROJECT_DIR/dist/wrapper.js" "$@"
WRAPPER_EOF

chmod +x "$WRAPPER_PATH"

echo "→ Wrapper created at: $WRAPPER_PATH"
echo ""

# Detect shell
SHELL_NAME=$(basename "$SHELL")
SHELL_RC=""

case "$SHELL_NAME" in
    zsh)
        SHELL_RC="$HOME/.zshrc"
        ;;
    bash)
        if [ -f "$HOME/.bash_profile" ]; then
            SHELL_RC="$HOME/.bash_profile"
        else
            SHELL_RC="$HOME/.bashrc"
        fi
        ;;
    *)
        echo "⚠️  Unknown shell: $SHELL_NAME"
        echo "   Please manually add the alias to your shell config"
        ;;
esac

# Shell configuration lines
CONFIG_LINES="
# Claude Code Context Monitor
export CLAUDE_REAL_PATH=\"$CLAUDE_PATH\"
export CLAUDE_CONTEXT_THRESHOLD=50
export CLAUDE_CONTEXT_WARNING=45
alias claude-monitored=\"$WRAPPER_PATH\"
# Uncomment the next line to replace 'claude' with monitored version:
# alias claude=\"$WRAPPER_PATH\"
"

echo ""
echo "═══════════════════════════════════════════════════════════"
echo ""
echo "Installation Options:"
echo ""
echo "1. ADD TO SHELL CONFIG (Recommended)"
echo "   Add these lines to $SHELL_RC:"
echo ""
echo "$CONFIG_LINES"
echo ""
echo "2. QUICK SETUP"
echo "   Run this command to add to your shell config:"
echo ""
echo "   echo '$CONFIG_LINES' >> $SHELL_RC && source $SHELL_RC"
echo ""
echo "═══════════════════════════════════════════════════════════"
echo ""
echo "Configuration (via environment variables):"
echo "  CLAUDE_CONTEXT_THRESHOLD  - Restart threshold % (default: 50)"
echo "  CLAUDE_CONTEXT_WARNING    - Warning threshold % (default: 45)"
echo "  CLAUDE_CONTEXT_SIZE       - Context window size (default: 200000)"
echo "  CLAUDE_CONTEXT_MONITOR    - Set to 'false' to disable"
echo ""
echo "Usage after setup:"
echo "  claude-monitored \"Your prompt here\""
echo ""
echo "To replace 'claude' entirely, uncomment the alias line in your shell config."
echo ""
