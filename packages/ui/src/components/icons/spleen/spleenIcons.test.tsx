import { describe, expect, test } from 'bun:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { HiveIcon, ProviderIcon, SpleenMark, SwarmBeeIcon } from './index';

describe('Spleen native SVG icon kit', () => {
  test('SpleenMark generates unique gradient and mask IDs per mounted instance', () => {
    const html = renderToStaticMarkup(
      <div>
        <SpleenMark size={24} />
        <SpleenMark size={32} />
      </div>,
    );
    const ids = [...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
    expect(ids.length).toBeGreaterThanOrEqual(4);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('ProviderIcon renders distinct provider glyphs and safe neutral fallback', () => {
    const known = renderToStaticMarkup(<ProviderIcon developerId="anthropic" size={16} />);
    const unknown = renderToStaticMarkup(<ProviderIcon developerId="stealth-unknown-lab-9" size={16} />);
    expect(known).toContain('<svg');
    expect(unknown).toContain('<svg');
    expect(known).not.toEqual(unknown);
  });

  test('SwarmBeeIcon and HiveIcon render cleanly across operational states', () => {
    const active = renderToStaticMarkup(<SwarmBeeIcon state="active" size={20} />);
    const paused = renderToStaticMarkup(<SwarmBeeIcon state="paused" size={20} />);
    const hive = renderToStaticMarkup(<HiveIcon size={20} />);
    expect(active).toContain('<svg');
    expect(paused).toContain('<svg');
    expect(hive).toContain('<polygon');
  });
});
