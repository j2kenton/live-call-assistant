#!/usr/bin/env node
import { launch } from './call-session.mjs';
import { CodexClient } from './codex-client.mjs';

await launch({ name: 'Codex', script: 'codex.mjs', Client: CodexClient });
