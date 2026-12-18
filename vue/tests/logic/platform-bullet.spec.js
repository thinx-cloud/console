// PlatformBullet renders the fixed display label of the base platform, never the raw string
// (phase 44 DEV-04/REPO-01; ported in 05-02, shared by Repositories and Devices). Server-rendered
// through the real SFC so the template, the platformInfo() mapping and the class binding are all
// exercised. Fixtures are synthetic.
import { describe, expect, it } from 'vitest';
import { createSSRApp } from 'vue';
import { renderToString } from 'vue/server-renderer';
import PlatformBullet from '../../src/components/PlatformBullet/PlatformBullet.vue';

const render = (platform) => renderToString(createSSRApp(PlatformBullet, { platform }));

describe('PlatformBullet', () => {
  it('renders one span with the platform class and the display label', async () => {
    const html = await render('arduino:esp8266');
    expect(html).toBe('<span class="platform-bullet platform-arduino">Arduino</span>');
  });

  it('maps a backend alias to the known platform label', async () => {
    const html = await render('python');
    expect(html).toContain('platform-micropython');
    expect(html).toContain('>Micropython<');
  });

  it.each([[''], [undefined], ['unknown_platform'], ['<img src=x onerror=alert(1)>']])(
    'shows the lower-case unknown label and never the raw string for %j',
    async (raw) => {
      const html = await render(raw);
      expect(html).toBe('<span class="platform-bullet platform-unknown">unknown</span>');
    },
  );

  it('carries no "Platform:" text', async () => {
    expect(await render('nodemcu')).not.toMatch(/Platform:/);
  });
});
