#!/usr/bin/env node
import { AntigravityClient } from './antigravity-client.mjs';
import { launch } from './call-session.mjs';

await launch({ name: 'Antigravity', script: 'antigravity.mjs', Client: AntigravityClient });
