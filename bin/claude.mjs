#!/usr/bin/env node
import { launch } from './call-session.mjs';
import { ClaudeClient } from './claude-client.mjs';

await launch({ name: 'Claude Code', script: 'claude.mjs', Client: ClaudeClient });
