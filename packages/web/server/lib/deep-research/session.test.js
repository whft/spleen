import { describe, expect, it } from 'vitest';
import { canonicalizeSourceUrl, createDeepResearchSession } from './session.js';

describe('Deep Research grounded citations', () => {
  it('canonicalizes and deduplicates URLs, enforces caps, rejects fabricated citations, and synthesizes Markdown', () => {
    expect(canonicalizeSourceUrl('https://example.com/docs/?utm_source=x&a=1#top')).toBe(
      'https://example.com/docs/?a=1',
    );

    const session = createDeepResearchSession({ query: 'OpenCode Zen pricing', maxSources: 2 });
    const s1 = session.recordSource({
      url: 'https://opencode.ai/docs/zen/?utm_medium=social',
      title: 'OpenCode Zen Docs',
      excerpt: 'Free models have price 0.',
    });
    const s1Dup = session.recordSource({
      url: 'https://opencode.ai/docs/zen/',
      title: 'OpenCode Zen Docs',
    });
    expect(s1Dup.deduplicated).toBe(true);
    expect(s1Dup.id).toBe(s1.id);

    const s2 = session.recordSource({
      url: 'https://opencode.ai/inference/v1/models',
      title: 'Zen Models Catalog',
    });
    expect(s2.citationNumber).toBe(2);

    // 3rd distinct source exceeds maxSources=2
    expect(() =>
      session.recordSource({ url: 'https://example.org/third', title: 'Third' }),
    ).toThrow(/Source cap/);

    // Fabricated citation id is rejected
    expect(() =>
      session.recordFinding({ claim: 'Unsupported claim', citationIds: ['src_999'] }),
    ).toThrow(/Unverified citation id/);

    session.recordFinding({
      claim: 'Free Zen models expose zero input and output prices in /v1/models.',
      citationIds: [s1.id, s2.id],
    });

    const report = session.synthesizeReport();
    expect(report.sourceCount).toBe(2);
    expect(report.findingCount).toBe(1);
    expect(report.markdown).toContain('[1][2]');
    expect(report.markdown).toContain('https://opencode.ai/inference/v1/models');
  });
});
