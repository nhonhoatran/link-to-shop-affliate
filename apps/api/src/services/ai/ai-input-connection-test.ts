import { randomBytes } from 'node:crypto';
import type { AiFeatureHandler } from './ai-feature-registry';

const ECHO_BYTES = 4;

// The default prompt asks the model to copy "echo" back, which proves the whole round trip rather than just a 200.
export const connectionTestHandler: AiFeatureHandler = {
  buildInput: async () => ({ echo: `ping-${randomBytes(ECHO_BYTES).toString('hex')}` }),
  postProcess: async (output) => ({ result: output }),
};
