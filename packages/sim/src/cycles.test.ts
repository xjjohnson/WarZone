import { describe, expect, it } from 'vitest';

// The modules import each other in cycles; whichever the bundler reaches first must still initialise.
describe('import order', () => {
  it('economy and the AI knowledge load first without touching uninitialised constants', async () => {
    expect((await import('./ai/knowledge.js')).WORTH[0]).toBe(30);
    expect((await import('./economy.js')).SITE_TAX[4]).toBe(1.5);
  });
});
