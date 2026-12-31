# Diário do Inspire

Leia ao começar. Atualize a cada avanço. A fonte da verdade é o [CLAUDE.md](../CLAUDE.md).

## Onde estamos

| Etapa | Estado |
|---|---|
| 1. Contratos, banco e mapa | concluída |
| 2. Simulação e debug | concluída |
| 3. História assistível no debug | em andamento |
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
| 31/12/2026 | 6 batidas, Cautelosa (primeira medição) | 0,01076 |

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

11. **Muito alta só em choque:** na primeira sessão real, culpa e saudade chegaram ao máximo em três batidas. Sem choque, a emoção própria agora para em alta, e insistir no teto não impede que ela assente.
12. **Estado sempre lido do banco** antes de cada tick. Os itens da mente têm uma coluna `ordem`, para a memória curta não embaralhar ao recarregar.
13. **Assumir a condução é sempre permitido:** a tela que assume tira a condução da outra, que para o Run. Só há um espectador.
14. **O canal recusa páginas de fora** (cabeçalho `Origin` que não seja local), porque a chave da OpenAI está atrás dele.
15. **Testes de tela** usam um servidor simulado e uma construção própria, em portas separadas (3190, 5181, 5191).

## Medições

Primeira medição com `gpt-6-luna`, 31/12/2026, 6 batidas com um NPC em cena:

| Agente | Latência média | Entrada (tokens) | Saída (tokens) |
|---|---|---|---|
| Inconsciente | 2,0 s | 2.382 | 248 |
| Pensamentos | 0,8 s | 2.123 | 29 |
| Decisão | 3,2 s | 3.209 | 446 |
| NPC | 2,7 s | 2.887 | 272 |
| Diretora | 1,5 s | 702 | 186 |
| Reflexão | 2,2 s | 2.446 | 248 |

Tick: 12,2 s em média, 16,4 s no pior caso (com reflexão). Gasto: US$ 0,0018 por batida, cerca de US$ 0,13 por episódio.

## Pendências do usuário

- Conferir vozes no Edge, quadros por segundo, beleza, ritmo e emoção (seção 21).
