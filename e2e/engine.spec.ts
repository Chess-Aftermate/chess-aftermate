import { expect, test, type BuildMode } from './fixtures.ts';

const BUILDS: { mode: BuildMode; isolated: boolean; capture: boolean }[] = [
  { mode: 'production', isolated: true, capture: false },
  { mode: 'capture', isolated: true, capture: true },
  { mode: 'capture-no-coep', isolated: false, capture: true },
];

for (const { mode, isolated, capture } of BUILDS) {
  test.describe(mode, () => {
    test.use({ mode });

    test('loads cleanly, with the expected isolation and buttons', async ({ extension: { panel, errors, blocked } }) => {
      const report = JSON.parse((await panel.locator('#report').textContent())!);
      expect(report).toMatchObject({ mode, crossOriginIsolated: isolated });
      await expect(panel.getByRole('button', { name: 'Capture this game' })).toBeVisible({ visible: capture });
      expect(errors).toEqual([]);
      expect(blocked).toEqual([]);
    });
  });
}

for (const { mode, isolated } of BUILDS.filter((b) => b.capture)) {
  test.describe(`engine, ${mode}`, () => {
    test.use({ mode });

    test('completes the engine test', async ({ extension: { panel, errors, blocked } }, info) => {
      await panel.getByRole('button', { name: 'Run engine test' }).click();
      await expect(panel.getByRole('status')).toHaveText('Engine test done.', { timeout: 90_000 });
      const text = (await panel.locator('#report').textContent())!;
      const report = JSON.parse(text);
      expect(report.single.pass1.positions).toBe(81);
      expect('threaded' in report).toBe(isolated);
      expect(errors).toEqual([]);
      expect(blocked).toEqual([]);
      await info.attach('report', { body: text, contentType: 'application/json' });
      console.log(text);
    });
  });
}
