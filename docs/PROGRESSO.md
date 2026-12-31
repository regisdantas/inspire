# Diário do Inspire

Leia ao começar. Atualize a cada avanço. A fonte da verdade é o [CLAUDE.md](../CLAUDE.md).

## Onde estamos

| Etapa | Estado |
|---|---|
| 1. Contratos, banco e mapa | concluída |
| 2. Simulação e debug | em andamento |
| 3. História assistível no debug | – |
| 4. Jogo com formas simples | – |
| 5. Arte final | – |

## Autorizações do usuário (30/12/2026)

- Commits locais em pt-BR a cada parte pronta; push para o origin ao fim de cada etapa.
- Até **US$ 1,00 no total** em testes com IA real.
- Baixar assets CC0 e instalar dependências do projeto.

## Gasto com IA real

| Quando | O quê | US$ |
|---|---|---|
| 30/12/2026 | vetores iniciais do mapa | 0,00002 |

## Decisões

1. **Commits direto na `main`:** o repositório estava vazio e o pedido foi enviar para o origin a cada etapa.
2. **TypeScript 6.0**, não 7: o `typescript-eslint` ainda não aceita a versão 7.
3. **Testes de banco com PGlite** (PostgreSQL embutido com pgvector): rodam sem Docker, com o mesmo SQL.
4. **Tabela `embeddings`** a mais: guarda vetores por texto e evita pagar duas vezes pelo mesmo texto.
5. **Relógio do meio livre:** 3 min por tick e 10 min por trilha, para caber três visitas antes das 21h30.
6. **Segundo caminho** para dois conhecimentos que só tinham um na história: C5 também pela nota fiscal do galpão ou por Tomé; C6 também pelo forro da lata ou por Iara.
7. **A mensagem do pai** passa do limite de palavras da batida de propósito: é gravação, não fala da IA.
8. **Estranhamento** sobe uma vez por inspiração que entra sem causa, não a cada tick em que ela dura.
9. **Várias marcas em uma ação** (chutar é agressiva e arriscada) entram no peso pela média, não pelo produto.
10. **Preço do `gpt-6-luna`:** US$ 0,10 de entrada, 0,01 em cache e 0,50 de saída por milhão de tokens, conferido em rastreadores públicos. Modelo sem preço conhecido é cobrado por um teto alto.

## Medições

(a preencher na etapa 2)

## Pendências do usuário

- Conferir vozes no Edge, quadros por segundo, beleza, ritmo e emoção (seção 21).
