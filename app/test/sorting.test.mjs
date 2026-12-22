import test from 'node:test';
import assert from 'node:assert/strict';
import { looksLikeResume } from '../core/ai.mjs';

test('a resume with a cover letter attached is still a resume', () => {
  assert.equal(looksLikeResume('Resume (Jun 2026).pdf', 'Your June 2026 resume with 7 roles, plus a cover letter for the CoreWeave Website Manager role'), true);
  assert.equal(looksLikeResume('scan.pdf', 'Your 2024 CV, 3 roles'), true);
  assert.equal(looksLikeResume('Senior Web Producer - Patagonia.pdf', 'A Senior Web Producer posting at Patagonia'), false);
});
