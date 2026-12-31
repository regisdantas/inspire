# Diário do Inspire

Leia ao começar. Atualize a cada avanço. A fonte da verdade é o [CLAUDE.md](../CLAUDE.md).

## Onde estamos

| Etapa | Estado |
|---|---|
| 1. Contratos, banco e mapa | concluída |
| 2. Simulação e debug | concluída |
| 3. História assistível no debug | concluída |
| 4. Jogo com formas simples | concluída, falta ouvir com voz real no Edge |
| 5. Arte final | em andamento |

## Autorizações do usuário (30/12/2026)

- Commits locais em pt-BR a cada parte pronta; push para o origin ao fim de cada etapa.
- Até **US$ 1,00 no total** em testes com IA real.
- Baixar assets CC0 e instalar dependências do projeto.

## Gasto com IA real

| Quando | O quê | US$ |
|---|---|---|
| 30/12/2026 | vetores iniciais do mapa | 0,00002 |
| 31/12/2026 | 6 batidas, Cautelosa (primeira medição) | 0,01076 |
| 31/12/2026 | episódio inteiro, Cautelosa, 66 batidas | 0,12796 |
| 31/12/2026 | episódio inteiro, Impetuosa, 68 batidas | 0,11156 |
| 31/12/2026 | episódio inteiro, Acolhedora, 66 batidas | 0,12519 |
| 31/12/2026 | episódio inteiro, Contemplativa, 78 batidas | 0,14268 |
| | **Total** | **0,518** |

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
16. **Emoções calibradas pela leitura dos episódios:** no máximo 3 sobem por tick, "muito alta" assenta em 2 ticks, e quem acabou de assentar descansa 3 antes de subir de novo. Sem isso, quatro ou cinco emoções ficavam em alta do começo ao fim.
17. **Hesitação só no tick em que o conflito começa.** Antes ela aparecia em uma a cada quatro batidas.
18. **Refletir aparece como pensamento**, não como gesto: dizia a mesma coisa duas vezes.
19. **Repetição:** abrir e guardar o mesmo objeto deixou de contar como novidade, e a janela passou de 5 para 8 ticks. A Impetuosa abriu o celular quatro vezes em 15 batidas.
20. **NPC não copia gesto** de quem acabou de agir, nem volta ao assunto das últimas falas dele.
21. **Grafia:** cedilha antes de E ou I ("Torçe") é corrigida pelo código, porque o modelo erra sempre no mesmo lugar.
22. **Câmera `farol_ao_fundo`** da varanda mudou de posição: o beiral escondia o farol. Sessões criadas antes disso só podem ser revistas.
23. **Planta do cenário em dados** (`arte/plantas/`, gerada por `arte/scripts/planta.py`): o jogo e o Blender constroem a partir das mesmas medidas.
24. **A câmera vigia o alvo:** se quem está em quadro anda para trás de uma parede ou sai do quadro por meio segundo, ela corta para um ângulo que enxerga. Os olhos dela nunca mostram um objeto colado ao rosto: vira detalhe do rosto. Testado em todos os pares de pontos do mapa.
25. **Interface do jogo some em 4 s**, mas fica acordada com o mouse ou o foco do teclado sobre os comandos.
26. **"Uma cena" depois de uma pausa** termina a cena interrompida antes de avançar.
27. **Nos testes o jogo desenha duas imagens por segundo** (`pressa` acima de 1): a placa simulada não acompanha a história acelerada.
28. **Cenários sem textura:** a cor fica nos vértices e a pincelada é calculada na placa. Uma malha só leva tudo que é opaco, e o tipo de pintura (madeira, reboco, ferro...) viaja no alfa da cor. Por isso a casa inteira custa poucas chamadas de desenho.
29. **Só o interior onde a cena está é desenhado** (nós `miolo` e `telhado` dos GLB); por fora ele some.
30. **Imagem fixa anda no máximo 1,8 m** ao aproximar ou afastar. Com 20% da distância, a câmera da estrada passava por cima do carro.
31. **Sombra do sol** cresce com a distância do plano e some aos poucos na borda. Antes terminava em um corte reto no chão.
32. **Compressão da arte para a web não funde materiais:** eles só diferem no nome, e o `dedup` os juntava, apagando lâmpadas e o piso da escada do farol. Há teste para isso.
33. **Qualidade baixa** tira o capim e a sombra das lâmpadas e usa metade da resolução na sombra do sol.
34. **Som gerado por script**, como a arte: `arte/scripts/sons.py` e `trilha.py` gravam OGG em `arte/exportados/sons/`. Os laços são circulares, sem emenda, e o tamanho exato de cada um fica em `lacos.json`.
35. **Trilha original em cinco camadas** que tocam sempre juntas; a tensão da cena abre e fecha cada uma. O motivo é o sinal do farol: três notas curtas e uma longa. Em cena calma, uma a cada quatro voltas é silêncio.
36. **Som de objeto e de passo** é escolha do cliente, pelo modelo e pelo chão. O mapa só manda nos sons da história. Se a parte já traz um som do mapa, o do objeto não toca.
37. **Pausa** deixa o lugar baixo e cala a trilha; sair da sessão cala tudo.
38. **Corda a tiracolo:** o modelo `corda_no_ombro` é medido no próprio corpo de Helena (corte do tronco no `helena.glb`) e o mapa o pede no estado `com_helena`. Se o corpo dela mudar, gere os objetos de novo depois das personagens.
39. **O lampião pende a prumo** da mão e balança com o passo.
40. **Rede do galpão conta como obstáculo da câmera**, mas não de quem anda (`TAPAM`, em `objetos.ts`).
41. **Base do farol rearrumada:** as latas ficavam debaixo dos primeiros degraus e a câmera, dentro da parede. Mudaram as latas, dois pontos de parada e a câmera `geral`; a história não mudou. Um teste confere que a câmera fixa de cada lugar enxerga todos os pontos dele.
42. **Luz de retrato:** nas noites sem lâmpada, uma luz fria ao lado da câmera ilumina quem está a menos de 9 m. Sem ela, os rostos sumiam na ressaca.
43. **Luz suave:** lâmpada, vela e lampião perdem força com a distância mais devagar que na física. Antes, quem ficava debaixo da lâmpada ou perto da chama estourava em amarelo.
44. **Programas de vídeo aquecidos ao abrir a sessão**, enquanto a tela está escura, para a placa não travar na primeira imagem de cada lugar.
45. **Duas pessoas no mesmo ponto do mapa:** o jogo põe quem chega depois um passo ao lado, longe de móvel e parede (`vagas.ts`). Antes, os corpos se atravessavam. O servidor não muda.
46. **A câmera trabalha no cômodo em que Helena está**, mesmo quando ela já vai a caminho de outro, e desce junto com quem senta ou se curva.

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

### As quatro Helenas, com IA real (31/12/2026)

Mesmo mapa. A Cautelosa recebeu cinco inspirações (batidas 8, 20, 34, 48 e 60); as outras três correram sem nenhuma, então a diferença entre elas vem só do temperamento e do sorteio. Os quatro roteiros foram lidos do início ao fim.

| | Cautelosa | Impetuosa | Acolhedora | Contemplativa |
|---|---|---|---|---|
| Primeiro gesto dela | confere a página das assinaturas | "Assinar. Onde está a caneta?" e bebe o café | pergunta pela data da assinatura | abre a lata e acha a página na 3ª batida |
| Página do diário | Iara mostra | não encontra | não encontra | acha sozinha |
| Quarto do pai | não entra | não entra | não entra | entra com a chave |
| História de Tomé | ouve | não ouve | ouve, enxugando a louça | ouve, junto da corda |
| Mensagem do pai | na cozinha, à luz de vela | sozinha, no alto do farol | na cozinha, com os dois | sozinha, na varanda |
| Ressaca | reacende o farol e dá o sinal | amarra sem saber o nó e se fere | chama Tomé pelo rádio, dá o nó certo | dá o nó certo e fere a mão no casco |
| Casa | não vende | não vende | não vende | **vende** |
| Final | A luz inteira | Meia-luz | Meia-luz | A luz inteira |
| Tick médio / pior | 13,6 s / 28,0 s | 12,5 s / 23,8 s | 14,0 s / 24,5 s | 13,5 s / 29,0 s |

O que ficou bom: subtexto de Iara (tarefas no lugar de afeto) e de Tomé (piada para fugir), pistas que voltam, final merecido. Defeitos vistos e tratados: decisões 16 a 21. A Cautelosa rodou antes desses ajustes; as outras três, antes dos ajustes 19 a 21 e do descanso da emoção. **O efeito dos últimos ajustes só foi conferido em teste automático**, não em episódio real; isso fica para a sessão real da entrega final.

Com 13 s de cálculo e batidas de 10 a 15 s, a cena às vezes respira à espera da próxima. É o comportamento previsto na seção 6.6.

### Jogo com formas simples (31/12/2026)

Imagem 1280×720, qualidade média, placa simulada: serve para contar, não para medir velocidade.

| Cena | Chamadas de desenho | Triângulos |
|---|---|---|
| base do farol, 1 pessoa | 100 | 167 mil |
| cozinha, 2 pessoas | 203 | 164 mil |
| varandim, 3 pessoas | 237 | 212 mil |
| cozinha à vela, 3 pessoas | 308 (**acima da meta de 250**) | 130 a 211 mil |

Cada pessoa de formas simples custa cerca de 25 malhas; os modelos finais devem resolver.

### Jogo com a arte final (31/12/2026)

Mesmas condições. "À vista" é o que a câmera desenha; "com sombras" soma os passes de sombra do sol e da lâmpada (dentro de casa, a do sol só é refeita ao entrar).

| Cena | Chamadas | Triângulos à vista | Com sombras |
|---|---|---|---|
| varanda com o farol ao fundo, 2 pessoas | 133 | 339 mil | 792 mil |
| vila vista do varandim | 138 | 334 mil | 597 mil |
| cozinha, 2 pessoas | 113 | 308 mil | 692 mil |
| varanda, 1 pessoa | 117 | 303 mil | 661 mil |
| galpão, 2 pessoas | 78 | 203 mil | 501 mil |
| varanda em qualidade baixa | 77 | 264 mil | 444 mil |

Dentro das metas de 250 chamadas e 500 mil triângulos visíveis. A arte para a web pesa 6,1 MB, de 60 permitidos.

## Pendências do usuário

- Conferir vozes no Edge e a sincronia real da voz com a cena, quadros por segundo, beleza, ritmo e emoção (seção 21).
- Conferir a identidade dos commits: eles saem com o nome e o e-mail da configuração global do git desta máquina.
