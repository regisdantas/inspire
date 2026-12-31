import { expect, test, type Page } from '@playwright/test';

const cena = (page: Page) => page.locator('canvas');
const comandos = (page: Page) => page.getByRole('toolbar', { name: 'Condução' });
const batida = (page: Page) => cena(page).getAttribute('data-batida').then(Number);

async function novoJogo(page: Page, versao = 'Cautelosa', pressa = 40) {
  await page.goto(`/?voz=simulada&pressa=${pressa}&qualidade=baixa`);
  await page.getByRole('button', { name: 'Novo jogo' }).click();
  await page.getByRole('radio', { name: new RegExp(`^${versao}`) }).click();
  await page.getByRole('button', { name: 'Abrir a história' }).click();
  await expect(page.getByRole('button', { name: 'Começar' })).toBeVisible();
}
/** A interface dorme depois de alguns segundos parada; mexer o mouse a traz de volta. */
async function acordar(page: Page) {
  await page.mouse.move(300, 300);
  await page.mouse.move(320, 310);
}
async function pausar(page: Page) {
  await acordar(page);
  await comandos(page).getByRole('button', { name: 'Pausar' }).click();
  await expect(comandos(page).getByRole('button', { name: 'Uma cena' })).toBeEnabled();
}

test('do menu à cena: escolhe a Helena, começa e a história corre em 3D', async ({ page }) => {
  await novoJogo(page);
  await page.getByRole('button', { name: 'Começar' }).click();
  await expect(cena(page)).toHaveAttribute('data-lugar', /.+/);
  await expect.poll(() => batida(page), { timeout: 30_000 }).toBeGreaterThanOrEqual(3);
  await expect
    .poll(() => cena(page).getAttribute('data-triangulos').then(Number))
    .toBeGreaterThan(1000);
  await pausar(page);
});

/** "Uma cena" toca uma cena até o fim; depois de uma pausa no meio, termina a que parou. */
async function umaCena(page: Page) {
  await acordar(page);
  const botao = comandos(page).getByRole('button', { name: 'Uma cena' });
  await botao.click();
  await expect(botao).toBeEnabled();
}

test('pausar para a história; "Uma cena" avança exatamente uma', async ({ page }) => {
  await novoJogo(page);
  await page.getByRole('button', { name: 'Começar' }).click();
  await expect.poll(() => batida(page)).toBeGreaterThanOrEqual(1);
  await pausar(page);
  await umaCena(page);
  const parada = await batida(page);
  await umaCena(page);
  await expect.poll(() => batida(page)).toBe(parada + 1);
  await umaCena(page);
  await expect.poll(() => batida(page)).toBe(parada + 2);
});

test('a roda inspira, conta o descanso e funciona pelo teclado', async ({ page }) => {
  await novoJogo(page);
  await page.getByRole('button', { name: 'Começar' }).click();
  await pausar(page);
  const roda = page.getByRole('region', { name: 'Inspiração' });
  await roda.getByRole('radio', { name: 'Esperança' }).click();
  await roda.getByRole('radio', { name: 'muito alta' }).click();
  const enviar = roda.getByRole('button', { name: 'Inspirar esperança, muito alta' });
  await enviar.click();
  await expect(enviar).toBeDisabled();
  await expect(enviar).toBeEnabled();
  await page.keyboard.press('i');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(
    roda.getByRole('button', { name: /^Inspirar (?!esperança).*, alta$/ }),
  ).toBeDisabled();
});

test('a interface some quando ninguém mexe e volta com o mouse', async ({ page }) => {
  await novoJogo(page, 'Cautelosa', 4);
  await page.getByRole('button', { name: 'Começar' }).click();
  const tudo = page.locator('main[data-acordada]');
  await expect(tudo).toHaveAttribute('data-acordada', 'false');
  await page.mouse.move(300, 300);
  await expect(tudo).toHaveAttribute('data-acordada', 'true');
});

test('travar a câmera e voltar ao automático', async ({ page }) => {
  await novoJogo(page);
  await page.getByRole('button', { name: 'Começar' }).click();
  await pausar(page);
  const camera = page.getByRole('combobox', { name: 'Câmera' });
  await camera.selectOption('Geral');
  await umaCena(page);
  await expect(cena(page)).toHaveAttribute('data-angulo', 'geral');
  await camera.selectOption('Automático');
  await expect(camera).toHaveValue('');
});

test('salvar cria um ponto; carregar abre uma sessão nova a partir dele', async ({ page }) => {
  await novoJogo(page, 'Acolhedora');
  await page.getByRole('button', { name: 'Começar' }).click();
  await expect.poll(() => batida(page)).toBeGreaterThanOrEqual(1);
  await pausar(page);
  await umaCena(page);
  await comandos(page).getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('textbox', { name: 'Nome do ponto salvo' }).fill('Antes da chuva');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('Salvo: Antes da chuva')).toBeVisible();
  await page.getByRole('button', { name: 'Sair para o menu' }).click();
  await page.getByRole('button', { name: 'Carregar' }).click();
  await page
    .getByRole('button', { name: /^Antes da chuva/ })
    .first()
    .click();
  await expect(cena(page)).toHaveAttribute('data-lugar', /.+/);
  await expect(page.getByRole('button', { name: 'Continuar' })).toBeVisible();
});

test('excluir pede confirmação', async ({ page }) => {
  await novoJogo(page, 'Contemplativa');
  await page.getByRole('button', { name: 'Começar' }).click();
  await expect.poll(() => batida(page)).toBeGreaterThanOrEqual(1);
  await page.reload();
  await page.getByRole('button', { name: 'Carregar' }).click();
  const linha = page.getByRole('listitem').filter({ hasText: 'Contemplativa' }).first();
  const id = (await linha.locator('code').first().textContent())!;
  await linha.getByRole('button', { name: 'Excluir' }).click();
  await linha.getByRole('button', { name: 'Manter' }).click();
  await linha.getByRole('button', { name: 'Excluir' }).click();
  await linha.getByRole('button', { name: 'Excluir de vez' }).click();
  await expect(page.getByText(id)).toHaveCount(0);
});

test('o episódio inteiro chega ao fim e pode ser revisto', async ({ page }) => {
  test.setTimeout(240_000);
  await novoJogo(page, 'Impetuosa', 400);
  await page.getByRole('button', { name: 'Começar' }).click();
  await expect(page.getByText('Fim do episódio')).toBeVisible({ timeout: 220_000 });
  await expect(page.getByRole('heading', { name: 'Escolhas que decidiram' })).toBeVisible();
  await page.getByRole('button', { name: 'Rever' }).click();
  await expect(page.getByText('Revendo')).toBeVisible();
});
