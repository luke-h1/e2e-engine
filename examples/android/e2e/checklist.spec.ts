import { by, expect, test, type App } from '@luke-h1/e2e-engine';

async function signIn(app: App, password = 'correct horse'): Promise<void> {
  await app.type(by.id('email'), 'ada@example.com');
  await app.type(by.id('password'), password);
  await app.tap(by.id('sign-in'));
}

test.describe('sign in', () => {
  test('rejects a wrong password', async ({ app }) => {
    await signIn(app, 'wrong');
    await expect(app.find(by.id('error'))).toHaveText(
      'Wrong email or password',
    );
  });

  test('shows the checklist after signing in', async ({ app }) => {
    await signIn(app);
    await expect(app.find(by.id('summary'))).toHaveText('0 of 0 done');
  });
});

test.describe('checklist', () => {
  test.beforeEach(async ({ app }) => {
    await signIn(app);
  });

  test('adds items and ticks them off', async ({ app }) => {
    for (const title of ['Milk', 'Bread']) {
      await app.type(by.id('new-item'), title);
      await app.tap(by.id('add'));
    }

    await app.tap(by.id('item-Milk'));
    await expect(app.find(by.id('summary'))).toHaveText('1 of 2 done');

    await expect(app.find(by.text('✓ Milk'))).toBeVisible();
  });

  test('signs out', async ({ app }) => {
    await app.tap(by.id('sign-out'));
    await expect(app.find(by.id('email'))).toBeVisible();
  });
});
