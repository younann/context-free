#!/bin/bash
#
# Context Monitor Hook for Claude Code
#
# This hook monitors context usage and saves state when threshold is reached.
# It cannot restart sessions (Claude Code limitation), but it can:
# - Warn the user when approaching threshold
# - Save session state for manual resume
# - Inject context reminders
#
# Install: Add to ~/.claude/settings.json under "hooks"
#

THRESHOLD=${CLAUDE_CONTEXT_THRESHOLD:-50}
WARNING=${CLAUDE_CONTEXT_WARNING:-45}
STATE_FILE=".claude/session-state.json"

# Read hook input
INPUT=$(cat)

# Extract hook event
HOOK_EVENT=$(echo "$INPUT" | jq -r '.hook_event_name // empty')
SESSION_ID=$(echo "$INPUT" | jq -r '.session_id // empty')
CWD=$(echo "$INPUT" | jq -r '.cwd // empty')

# Function to estimate context usage from transcript
estimate_context_usage() {
    local transcript_path="$1"
    if [ -f "$transcript_path" ]; then
        # Rough estimate: count characters and divide by 4 (approx chars per token)
        local chars=$(wc -c < "$transcript_path" 2>/dev/null || echo "0")
        local tokens=$((chars / 4))
        local percentage=$((tokens * 100 / 200000))
        echo "$percentage"
    else
        echo "0"
    fi
}

case "$HOOK_EVENT" in
    "PostToolUse")
        # After each tool use, check context estimate
        TRANSCRIPT=$(echo "$INPUT" | jq -r '.transcript_path // empty')
        if [ -n "$TRANSCRIPT" ]; then
            USAGE=$(estimate_context_usage "$TRANSCRIPT")

            if [ "$USAGE" -ge "$THRESHOLD" ]; then
                # Save state and warn
                mkdir -p "$(dirname "$STATE_FILE")"
                echo "{
                    \"savedAt\": \"$(date -u +%Y-%m-%dT%H:%M:%SZ)\",
                    \"sessionId\": \"$SESSION_ID\",
                    \"contextUsage\": $USAGE,
                    \"message\": \"Context threshold reached. Consider starting a new session.\"
                }" > "$CWD/$STATE_FILE"

                # Return message to inject into conversation
                echo '{"continue": true, "systemMessage": "⚠️ CONTEXT ALERT: Usage is at approximately '"$USAGE"'%. Consider summarizing progress and starting a new session to avoid context issues."}'
                exit 0
            elif [ "$USAGE" -ge "$WARNING" ]; then
                echo '{"continue": true, "systemMessage": "📊 Context usage is approximately '"$USAGE"'%. Approaching threshold."}'
                exit 0
            fi
        fi
        ;;

    "Stop")
        # When session ends, save final state
        TRANSCRIPT=$(echo "$INPUT" | jq -r '.transcript_path // empty')
        if [ -n "$TRANSCRIPT" ] && [ -f "$TRANSCRIPT" ]; then
            mkdir -p "$CWD/.claude"
            echo "{
                \"savedAt\": \"$(date -u +%Y-%m-%dT%H:%M:%SZ)\",
                \"sessionId\": \"$SESSION_ID\",
                \"transcriptPath\": \"$TRANSCRIPT\",
                \"message\": \"Session ended. State saved for potential resume.\"
            }" > "$CWD/$STATE_FILE"
        fi
        ;;
esac

# Default: continue normally
echo '{"continue": true}'
