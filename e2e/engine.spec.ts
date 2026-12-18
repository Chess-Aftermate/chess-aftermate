import { expect, test } from './fixtures.ts';

for (const { mode, capture } of [
  { mode: 'production', capture: false },
  { mode: 'capture', capture: true },
] as const) {
  test.describe(mode, () => {
    test.use({ mode });

    test('loads cleanly, with only the expected buttons', async ({ extension: { panel, errors, blocked } }) => {
      const report = JSON.parse((await panel.locator('#report').textContent())!);
      expect(report).toMatchObject({ mode });
      await expect(panel.getByRole('button', { name: 'Capture this game' })).toBeVisible({ visible: capture });
      expect(errors).toEqual([]);
      expect(blocked).toEqual([]);
    });
  });
}

test('completes the engine test', async ({ extension: { panel, errors, blocked } }) => {
  await panel.getByRole('button', { name: 'Run engine test' }).click();
  await expect(panel.getByRole('status')).toHaveText('Engine test done.', { timeout: 90_000 });
  const text = (await panel.locator('#report').textContent())!;
  expect(JSON.parse(text).engine.pass1.positions).toBe(81);
  expect(errors).toEqual([]);
  expect(blocked).toEqual([]);
  console.log(text);
});
