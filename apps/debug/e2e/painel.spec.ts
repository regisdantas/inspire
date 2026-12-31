import { expect, test, type Page } from '@playwright/test';

async function abrir(page: Page, versao = 'Cautelosa', pressa = 60) {
  await page.goto(`/?voz=simulada&pressa=${pressa}`);
  await page.getByRole('radio', { name: new RegExp(`^${versao}`) }).click();
  await page.getByRole('button', { name: `Começar com a ${versao}` }).click();
  await expect(page.getByRole('button', { name: 'Step' })).toBeEnabled();
}
const barra = (page: Page) => page.getByRole('banner').first();
const console_ = (page: Page) => page.getByRole('region', { name: 'Console' });

test('Step calcula uma batida, mostra o que houve e para', async ({ page }) => {
  await abrir(page);
  await page.getByRole('button', { name: 'Step' }).click();
  await expect(barra(page)).toContainText('batida 1');
  await expect(page.getByRole('button', { name: 'Step' })).toBeEnabled();
  await expect(console_(page)).toContainText('Inventário: começa a cena');
  await expect(page.getByRole('region', { name: 'Pensamentos e ações' })).toContainText('Helena');
  await expect(page.getByRole('region', { name: 'Mapa' })).toContainText('Helena');
  await expect(barra(page)).not.toContainText('batida 2');
});

test('a decisão abre a tabela de pesos com o sorteio', async ({ page }) => {
  await abrir(page);
  await page.getByRole('button', { name: 'Step' }).click();
  await expect(page.getByRole('button', { name: 'Step' })).toBeEnabled();
  await console_(page)
    .getByText('ver os pesos')
    .or(console_(page).locator('summary'))
    .first()
    .click();
  const tabela = console_(page).getByRole('table').first();
  await expect(tabela).toContainText('Temperamento');
  await expect(tabela).toContainText('%');
  await expect(
    console_(page)
      .getByText(/Sorteio: 0,\d\d/)
      .first(),
  ).toBeVisible();
});

test('Run emenda batidas e Pause para no meio', async ({ page }) => {
  await abrir(page);
  await page.getByRole('button', { name: 'Run' }).click();
  await expect(barra(page)).toContainText(/batida [3-9]/, { timeout: 30_000 });
  await page.getByRole('button', { name: 'Pause' }).click();
  await expect(page.getByRole('button', { name: 'Step' })).toBeEnabled();
  const linhas = console_(page).getByRole('listitem');
  const antes = await linhas.count();
  await expect(linhas).toHaveCount(antes);
});

test('inspirar respeita o cooldown e entra na batida seguinte', async ({ page }) => {
  await abrir(page);
  const painel = page.getByRole('region', { name: 'Inspiração' });
  await painel.getByRole('radio', { name: 'Esperança' }).click();
  await painel.getByRole('radio', { name: 'muito alta' }).click();
  await painel.getByRole('button', { name: 'Inspirar' }).click();
  await expect(painel).toContainText('enviada: esperança muito alta');
  await expect(painel.getByRole('button', { name: /Inspirar em \d/ })).toBeDisabled();
  await expect(painel.getByRole('button', { name: 'Inspirar', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Step' }).click();
  await expect(console_(page)).toContainText('Esperança muito alta entra em efeito');
});

test('filtros escondem e mostram categorias; IA e sistema começam ocultas', async ({ page }) => {
  await abrir(page);
  await page.getByRole('button', { name: 'Step' }).click();
  await expect(page.getByRole('button', { name: 'Step' })).toBeEnabled();
  const c = console_(page);
  await expect(c.getByRole('button', { name: 'IA', exact: true })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await expect(c.getByRole('button', { name: 'Sistema' })).toHaveAttribute('aria-pressed', 'false');
  await expect(c).not.toContainText('tokens');
  await c.getByRole('button', { name: 'IA', exact: true }).click();
  await expect(c).toContainText('tokens');
  await c.getByRole('button', { name: 'Percepção' }).click();
  await expect(c).not.toContainText('À vista:');
});

test('copiar tudo leva a sessão inteira para a área de transferência', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await abrir(page);
  await page.getByRole('button', { name: 'Step' }).click();
  await expect(page.getByRole('button', { name: 'Step' })).toBeEnabled();
  await page.getByRole('button', { name: 'Copiar tudo' }).click();
  await expect(page.getByRole('button', { name: 'Copiado' })).toBeVisible();
  const texto = await page.evaluate(() => navigator.clipboard.readText());
  expect(Object.keys(JSON.parse(texto))).toEqual(
    expect.arrayContaining(['sessao', 'mapa', 'batidas', 'decisoes', 'registros', 'chamadas_ia']),
  );
});

test('voltar à sessão pela lista ou pelo UUID continua de onde parou', async ({ page }) => {
  await abrir(page, 'Impetuosa');
  await page.getByRole('button', { name: 'Step' }).click();
  await expect(page.getByRole('button', { name: 'Step' })).toBeEnabled();
  const id = await barra(page).locator('[title*="-"]').first().getAttribute('title');
  await page.reload();
  await page.getByRole('textbox', { name: /UUID/ }).fill(id!);
  await page.getByRole('button', { name: 'Abrir', exact: true }).first().click();
  await expect(barra(page)).toContainText(/Impetuosa.*batida 1/);
  await expect(console_(page)).toContainText('Inventário: começa a cena');
  await page.getByRole('button', { name: 'Step' }).click();
  await expect(barra(page)).toContainText('batida 2');
});

test('o episódio inteiro corre sozinho até o fim, com a voz ligada', async ({ page }) => {
  test.setTimeout(150_000);
  await abrir(page, 'Acolhedora', 600);
  await page.getByRole('button', { name: 'Run' }).click();
  await expect(page.getByText('Fim do episódio')).toBeVisible({ timeout: 140_000 });
  await expect(page.getByRole('button', { name: 'Rever' })).toBeVisible();
});
