# CLAUDE.md

Orientação para o Claude Code (claude.ai/code) neste repositório. Este arquivo é a **especificação completa** do projeto e a fonte da verdade. Se o código e este arquivo divergirem, corrija um dos dois na mesma mudança.

## 0. Estado atual

**As cinco etapas da seção 19 estão implementadas.** O episódio roda do menu ao final no jogo em 3D, com arte, som e trilha próprios. A etapa 5 só fecha depois da conferência do usuário: quadros por segundo na placa real, vozes no Edge, som e julgamento da obra. O andamento detalhado está no diário, [docs/PROGRESSO.md](docs/PROGRESSO.md). Atualize esta seção ao fim de cada etapa.

| Vou trabalhar em | Ler |
|---|---|
| Qualquer coisa | 1, 2, 3 |
| Mente, emoções, memória | 5, 6, 7 |
| Ciclo de simulação, agentes, prompts | 6, 8, 9 |
| História e mapa | 10 e `historia.md` |
| Rede, banco, sessões | 11, 12, 13 |
| Debug | 14 |
| Jogo 3D, arte, voz, som | 15, 16 |
| Testes, comandos, entregas | 17, 18, 19 |
| Execução sem o usuário por perto | 21 |

---

## 1. O que é o Inspire

Uma novela 3D interativa sobre **mente** (pensamentos), **corpo** (sensações) e **alma** (sentimentos e inspirações). A IA pensa, fala e age pela protagonista. O espectador assiste e só pode **inspirar emoções**; nunca dá ordens.

- **Formato:** episódios de cerca de 20 minutos, com começo, meio, fim e gancho. A v1 entrega um episódio completo.
- **Primeiro mapa:** *Maré de Dentro*, com Helena (protagonista) e dois NPCs, Iara e Tomé.
- **Uso:** local, um espectador, sem login.
- **Futuro previsto:** cliente em Godot, novos episódios, mais NPCs, sincronicidades e gatilhos do espectador.

---

## 2. Regras invioláveis

1. **Tudo em pt-BR:** interface, prompts, registros, mapa, documentação e commits. No código e no banco, termos do domínio em português sem acento (`temperamento`, `crenca`); termos técnicos consagrados ficam em inglês (`socket`, `handler`).
2. **O projeto começa do zero.** Não ler, copiar nem portar nada de `inspire-mvp`, e não tocar no contêiner ou no volume dele.
3. **O espectador nunca comanda.** Inspiração inclina, não obriga.
4. **A IA que decide é cega para as emoções.** Pensamentos, Decisão e Reflexão nunca recebem nome ou nível de emoção, inspiração, existência do espectador, estado interno de outros personagens, segredos que o personagem desconhece, eventos futuros ou finais.
5. **O servidor manda, o cliente encena.** O cliente não decide nada da história. O servidor não conhece Three.js, React nem Godot.
6. **A história mora em dados.** Nenhum `if` no motor pode citar o id de um mapa, personagem, objeto ou cena.
7. **Falha de IA nunca vira conteúdo inventado.** Tenta de novo; se não der, pausa e avisa.
8. **No máximo um tick à frente** da cena exibida.
9. **Sorteio só com a semente da sessão.** `Math.random` é proibido no motor.
10. **Zod valida toda fronteira:** mensagens, respostas da IA, mapa e variáveis de ambiente.
11. **A chave da OpenAI fica só no servidor.** Nunca em cliente, registro, banco ou commit.
12. **Só assets de licença livre** (CC0 de preferência), com origem anotada em `arte/LICENCAS.md`.

---

## 3. Escalas

| Escala | Valores | Uso |
|---|---|---|
| **Intensidade** | ausente (0), muito baixa (1), baixa (2), média (3), alta (4), muito alta (5) | emoções, instintos, sensações, confiança entre personagens |
| **Peso** | baixo (1), médio (2), alto (3) | temperamento, personalidade, crenças, conhecimentos, importância de memória |

A inspiração usa a Intensidade sem "ausente". Internamente o motor usa números; prompts, telas e registros usam as palavras.

---

## 4. Arquitetura

```text
inspire/
├── apps/
│   ├── servidor/        Fastify, WebSocket, LangGraph.js, motor, agentes, banco
│   ├── debug/           React + Vite: painel de depuração
│   └── jogo/            Three.js puro na cena, React só na interface
├── pacotes/
│   ├── contratos/       esquemas Zod → tipos TypeScript e JSON Schema (base do Godot)
│   └── cliente/         conexão, fila de batidas, voz e inspiração, comum a debug e jogo
├── mapas/<id>/          mapa.yaml, historia.md
├── arte/                scripts, plantas, exportados (GLB e sons), LICENCAS.md
└── infra/               compose.yaml
```

- `contratos` não importa nada do projeto. `cliente` importa `contratos`. Os apps importam os dois e nunca uns aos outros.
- Dentro do servidor, `motor/` é código puro: recebe estado e semente, devolve novo estado. Não acessa rede, banco nem relógio real.

| Parte | Tecnologia |
|---|---|
| Linguagem | Node.js 22, TypeScript estrito |
| Servidor | Fastify, `@fastify/websocket`, Zod, LangGraph.js, SDK oficial `openai` (Responses API) |
| Banco | PostgreSQL 17 + pgvector em Docker, Drizzle com migrações versionadas |
| Interfaces | React, Vite, CSS Modules, Zustand |
| Jogo | Three.js com WebGL2 |
| Projeto | pnpm workspaces, ESLint, Prettier, Vitest, Playwright |

---

## 5. Modelo do personagem

Todos os personagens usam a mesma estrutura. Só a protagonista é inspirável.

### 5.1 Temperamento (fixo)

Nove atributos em Peso. Não mudam nunca.

| | Sensibilidade | Impulsividade | Agressividade | Coragem | Curiosidade | Sociabilidade | Empatia | Reflexão | Persistência |
|---|---|---|---|---|---|---|---|---|---|
| **Cautelosa** | alto | baixo | baixo | baixo | médio | baixo | médio | alto | médio |
| **Impetuosa** | médio | alto | alto | alto | médio | médio | baixo | baixo | médio |
| **Acolhedora** | alto | médio | baixo | médio | médio | alto | alto | médio | baixo |
| **Contemplativa** | médio | baixo | baixo | médio | alto | baixo | médio | alto | alto |
| **Iara** | alto | médio | médio | médio | baixo | baixo | alto | médio | alto |
| **Tomé** | médio | médio | baixo | alto | baixo | alto | alto | baixo | baixo |

As quatro primeiras são versões de Helena, escolhidas no início. O modo **Customizada** permite qualquer combinação.

### 5.2 Personalidade (muda com a experiência)

Nove traços em Peso, com valor inicial vindo da história de vida.

| | Confiança nos outros | Segurança de si | Otimismo | Honestidade | Generosidade | Responsabilidade | Autocontrole | Flexibilidade | Independência |
|---|---|---|---|---|---|---|---|---|---|
| **Helena** | baixo | médio | baixo | médio | médio | alto | alto | baixo | alto |
| **Iara** | baixo | médio | baixo | médio | alto | alto | médio | baixo | alto |
| **Tomé** | médio | baixo | médio | baixo | alto | baixo | médio | médio | médio |

**Ajuste de Helena pelo temperamento** (vale também para a Customizada): Impulsividade alta, Autocontrole −2. Coragem alta, Segurança +1; baixa, −1. Sociabilidade alta, Confiança +1. Empatia alta, Generosidade +1. Reflexão alta, Flexibilidade +1. O resultado fica sempre entre baixo e alto.

**Evolução:** avaliada ao fim de cada cena. Muda no máximo um nível por traço e três traços por cena, sempre com motivo e evidências registrados.

### 5.3 Estado consciente (o que a IA que decide enxerga)

- **Pensamentos:** 1 a 3 por tick, em primeira pessoa.
- **Percepção:** descrição simples do lugar, das pessoas, dos objetos, das saídas, do próprio corpo e do que acabou de acontecer. Está sempre presente; observar aprofunda, mas nunca é pré-requisito para agir.
- **Sensações:** nome, intensidade e causa percebida, quando houver.

### 5.4 Estado subconsciente

Todo item tem UUID.

- **Memória curta:** percepções, ações, falas e pensamentos.
- **Memória longa:** fatos marcantes. Pode ser marcada como **trauma**, com gatilhos.
- **Conhecimentos e crenças:** com Peso de importância.

### 5.5 Estado inconsciente

- **Instintos:** impulsos do momento, gerados a cada tick, em Intensidade. Lista fechada: fugir, enfrentar, proteger, aproximar-se, esconder, paralisar, explorar, desabafar.
- **Emoções:** 12, em Intensidade.
- **Emoção de rebote:** acompanha a carga dos pensamentos recentes.
- **Inspiração:** emoção enviada pelo espectador.

### 5.6 As 12 emoções

São as mesmas da roda de inspiração. Pares ficam em lados opostos da roda.

| Luz | Cor | Sombra | Cor |
|---|---|---|---|
| Alegria | `#F5C542` | Tristeza | `#4A6FA5` |
| Ternura | `#F2A1B3` | Raiva | `#C6382C` |
| Esperança | `#8FD19E` | Saudade | `#8E6BBF` |
| Coragem | `#E8743B` | Medo | `#3B3F6B` |
| Curiosidade | `#4FC3C7` | Aversão | `#7A8B3C` |
| Serenidade | `#7FB2E5` | Culpa | `#6B5B53` |

### 5.7 As 21 sensações

**Do corpo emocional (12).** A mesma sensação pode vir de emoções diferentes. Essa ambiguidade é intencional: o personagem interpreta, e pode errar.

| Sensação | Vem de | Como aparece |
|---|---|---|
| Coração acelerado | medo, raiva, coragem, esperança, curiosidade | batida sonora, leve pulso na imagem |
| Aperto no peito | saudade, culpa | mão no peito, bordas escurecem |
| Nó na garganta | tristeza, saudade, culpa | engole em seco, pausas na fala |
| Frio na barriga | medo, aversão | corpo recua |
| Calor no rosto | raiva, alegria, ternura, coragem | rubor, tom mais quente |
| Mãos trêmulas | medo, raiva | tremor nas mãos |
| Músculos tensos | raiva, aversão, coragem | postura rígida |
| Respiração curta | medo | respiração audível, câmera oscila |
| Peso no corpo | tristeza, culpa | passos lentos, câmera baixa |
| Olhos marejados | tristeza, saudade, ternura | bordas borradas, brilho nos olhos |
| Arrepio | medo, aversão, curiosidade | estremecimento curto |
| Corpo leve | alegria, ternura, esperança, serenidade | postura solta, mais luz |

**Do ambiente (9).** Calculadas só pelo código, a partir de clima, exposição, ruído, luz, altura, esforço e ferimentos: frio, calor, pele molhada, vento no corpo, barulho ensurdecedor, vista ofuscada, vertigem, cansaço, dor.

---

## 6. O tick

Um tick é um ciclo completo da protagonista e a reação dos NPCs presentes. O resultado é uma **batida**: 10 a 15 segundos de cena. Depois disso, tudo para até o próximo pedido.

### 6.1 Etapas (um grafo LangGraph por tick)

| # | Etapa | Quem | O que faz |
|---|---|---|---|
| 1 | `cenario` | código | avança o relógio, aplica clima e gatilhos, move NPCs ausentes, monta a percepção |
| 2 | `subconsciente` | código + embeddings | recupera memórias, conhecimentos e crenças |
| 3 | `inconsciente` | IA + limites | instintos, emoções, rebote e sensações |
| 4 | `pensamentos` | IA | pensamentos involuntários |
| 5 | `decisao` | IA + sorteio | escolhe a reação |
| 6 | `aprofundamento` | código ou IA | só se a reação for observar ou refletir; depois volta uma única vez à decisão, agora só para agir |
| 7 | `execucao` | código | valida e aplica a ação e os gatilhos dela |
| 8 | `npcs` | IA | cada NPC presente reage; o interpelado primeiro, e o segundo já vê a resposta dele |
| 9 | `retroalimentacao` | código | cria e expira memórias, ajusta confiança, confere avanço de cena |
| 10 | `direcao` | IA | escolhe os planos de câmera |
| 11 | `batida` | código | monta, valida, grava em uma única transação e publica |

- Ao fim de cada cena, a etapa 9 chama também a Reflexão para reavaliar a personalidade.
- LangGraph não usa checkpointer. O estado oficial é o do banco.
- Só um tick por sessão roda por vez. Se falhar, nada é gravado, as inspirações voltam para a fila e a nova tentativa usa a mesma semente.

### 6.2 Emoções e sensações

1. O agente Inconsciente recebe **todo o contexto**: acontecimentos, memória curta, traumas acionados, crenças, temperamento, personalidade, pensamentos recentes e inspiração. Ele propõe mudanças com a causa de cada uma.
2. O código limita: no máximo 1 nível por emoção por tick, ou 2 em **choque**. Só há choque com trauma acionado ou evento marcado como `marcante`. Sem choque, a emoção própria sobe no máximo até alta.
3. O rebote muda no máximo uma emoção em 1 nível, conforme a carga dos pensamentos dos últimos 3 ticks.
4. Sem nova causa por 4 ticks, a emoção anda 1 nível em direção ao normal do temperamento (ausente ou muito baixa). "Muito alta" é um pico: assenta em 2. Quem acabou de assentar descansa 3 ticks: só um choque a faz subir antes disso. No máximo 3 emoções sobem no mesmo tick.
5. Emoções geram sensações do corpo, só pelas ligações da seção 5.7. O ambiente gera as outras nove.
6. Pares opostos podem coexistir. Com ambos em média ou mais, há **conflito**: sensações misturadas e, no tick em que ele começa, hesitação.

### 6.3 Inspiração

- O espectador escolhe emoção, uma das 5 intensidades e envia. Cooldown de **2 s**, controlado pelo servidor.
- Entra no primeiro tick cuja etapa 3 ainda não começou.
- É uma camada separada, fora do limite de 1 nível. A emoção efetiva é o maior valor entre a emoção própria e a inspiração.
- Enfraquece um terço da força original por tick e some no terceiro.
- Repetir a mesma emoção soma 1 nível, até muito alta. Emoções diferentes convivem.
- Se chegar a alta ou mais, deixa rastro: a emoção própria sobe 1 nível.
- Retorno ao espectador, em dois momentos: a roda confirma na hora do envio, e a luz da cena pulsa na cor da emoção quando ela entra em efeito (`pulso` da batida). O personagem não percebe nenhum dos dois.

**Estranhamento** (0 a 5). Sobe 1 quando uma emoção média ou mais vem da inspiração sem causa na cena, e desce 1 a cada 4 ticks.
- A partir de 2, a sensação chega à consciência como "sem causa aparente".
- A partir de 3, os pensamentos podem interpretar isso conforme as crenças: cansaço, loucura, o pai, a luz, "estou sendo guiada".
- A Reflexão pode transformar a interpretação em crença. Nenhum prompt confirma nem revela o espectador.

### 6.4 Decisão

**Quatro tipos de reação**

| Tipo | Efeito | Atributo ligado |
|---|---|---|
| Impulso | age já, com o que tem. Vai de responder a uma pergunta a arrombar uma porta | Impulsividade |
| Observar fora | recebe a descrição detalhada e neutra do ambiente, depois age | Curiosidade |
| Observar dentro | recebe a descrição detalhada e neutra das sensações e dos pensamentos, depois age | Sensibilidade |
| Refletir | revê memórias, conhecimentos e crenças, depois age | Reflexão |

**Escolha**

1. A IA propõe de 3 a 5 reações concretas e distintas. Cada uma traz tipo, ação, alvo, fala opcional, intenção (uma da lista de instintos, ou nenhuma), nota de coerência (1 a 5) e **ao menos dois motivos com o id do item citado**: pensamento, sensação, lugar, memória, conhecimento ou crença.
2. O código descarta opções impossíveis ou com motivos inexistentes.
3. O código calcula o peso:

```text
peso = coerencia ^ racionalidade × temperamento × instinto × repeticao

racionalidade  1,0 de base
               Reflexão alta +0,5; baixa −0,25
               Autocontrole alto +0,25; baixo −0,25
               emoção efetiva mais forte: alta −0,5; muito alta −0,75
               limite final entre 0,5 e 2,5
temperamento   baixo 0,6; médio 1,0; alto 1,5, pelo atributo do tipo
               e, se houver, pela marca da ação: agressiva (Agressividade),
               arriscada (Coragem), social (Sociabilidade),
               cuidadosa (Empatia), insistente (Persistência)
instinto       1 + 0,25 × nível, se a intenção da opção é um instinto ativo
               (a IA declara a intenção sem saber qual instinto está ativo)
repeticao      0,4 se repete tipo e alvo dos últimos 8 ticks sem resultado novo, ou a mesma
               ação no mesmo alvo (conversa respondida não conta); 0,15 na terceira vez
```

4. Sorteio com a semente do tick. A tabela inteira vai para o console de debug.

Todos os números ficam em `motor/ajustes.ts`, com nome e comentário. Conhecimentos com `chave` liberam ações: sem saber o nó, amarrar bem a corda não aparece entre as opções.

### 6.5 Ações

| Grupo | Ações |
|---|---|
| Universais | falar, mover, olhar, mudar postura, gesticular, raciocinar, memorizar, esperar |
| Da cena | as declaradas em cada objeto do mapa |

- **Raciocinar** produz um pensamento encadeado. **Memorizar** só acrescenta um item; sintetizar ou reescrever exige Refletir.
- Ação inválida: uma correção com o motivo do erro. Se falhar de novo, o personagem **hesita** (gesto mudo) e o caso é registrado.
- Tamanhos: pensamento até 18 palavras, fala até 25, batida entre 35 e 60 palavras, ou até 90 com dois NPCs em cena.

### 6.6 Ritmo

- **Step:** calcula um tick, exibe e para.
- **Run:** com uma cena em exibição, pode haver só mais um tick calculado ou em cálculo.
- O cliente pede o próximo tick **o mais tarde possível sem criar silêncio**: `tempo restante da cena ≤ média dos últimos 5 cálculos + 1 s`. Assim a inspiração ainda alcança o próximo tick.
- Se o cálculo atrasar, a cena respira: a espera prevista se reparte em pausas de até 1,8 s entre as partes, e o que sobrar vira câmera lenta no ambiente, mar, respiração. Nunca tela congelada.
- **Pause** termina a parte atual e para. O tick já calculado fica guardado.

Medição de 30/12/2026, com contexto de 1.700 tokens: cerca de 1,4 s por chamada sem raciocínio e 2,3 s com raciocínio baixo. Medição de 31/12/2026, com o tick completo e contextos de 2 a 4 mil tokens: 13 a 14 s em média nos seis episódios reais, e 29 s no pior tick, com segunda decisão, dois NPCs e a reflexão do fim de cena.

---

## 7. Memória

| Regra | Valor |
|---|---|
| Memória curta | 20 itens, 12 ticks; lembrar renova o prazo. Se o relógio pula 60 min ou mais entre cenas, o que é anterior vai para o contexto como "antes", não como "há pouco" |
| Vira longa | emoção efetiva alta ou mais, evento `marcante`, ou ação memorizar |
| Trauma | memória longa com gatilhos (som, objeto, lugar, palavra). Acionado, entra sempre no contexto, dispara instinto e permite choque |
| Recuperação | até 6 memórias, 4 conhecimentos e 4 crenças |
| Pontuação | 0,6 semelhança + 0,2 importância + 0,2 recência |
| Consulta | percepção, pensamentos recentes e sensações fortes |
| Duplicata | semelhança acima de 0,9 reforça o item existente |
| Embeddings | `text-embedding-3-small`, 1536 dimensões, distância de cosseno |

- A memória curta vai inteira para o contexto. Só memória longa, conhecimentos e crenças têm embedding.
- **Só a Reflexão** reescreve, funde ou remove memória longa, conhecimento ou crença: até 3 operações, cada uma com motivo e evidências. Conhecimentos com `chave` não podem ser removidos.
- Nada é alterado no lugar. Reescrever fecha a versão antiga (`encerrada_no_tick`) e cria outra (`substitui_id`).
- Traumas do episódio 1: Helena, o celular vibrando; Tomé, uma corda esticando; Iara, uma mala no chão.

---

## 8. Agentes de IA

Modelo único em `OPENAI_MODEL` (`gpt-6-luna`), pela Responses API, com saída estruturada estrita e `store: false`.

| Agente | Raciocínio | Vê | Devolve |
|---|---|---|---|
| **Inconsciente** | nenhum | tudo da protagonista, inclusive emoções e inspiração | instintos, mudanças de emoção com causa, rebote, sensações |
| **Pensamentos** | nenhum | atributos, estado consciente, itens recuperados | 1 a 3 pensamentos |
| **Decisão** | baixo | o anterior, mais pensamentos do tick e ações possíveis | 3 a 5 reações com motivos |
| **Reflexão** | baixo | estado consciente, itens recuperados e contradições | operações de memória, conclusão, traços a mudar no fim da cena |
| **NPC** | baixo | só o que aquele NPC sabe, quer, esconde e percebe, e o próprio estado emocional | emoção, pensamento, ação, fala, confiança, revelações |
| **Diretora** | nenhum | a batida pronta, câmeras do lugar, últimos 5 planos | lista de planos |

- Cada agente vive em `apps/servidor/src/agentes/<nome>/`, com prompt, esquema e testes. O prompt tem número de versão, gravado em cada chamada.
- O contexto sai de um único montador, `contextoDe(personagem, agente)`. É nele que a regra 4 é garantida e testada.
- Partes fixas do prompt vêm primeiro, para aproveitar o cache.
- **Falha:** 20 s de limite e duas novas tentativas (1 s e 3 s de espera). Persistindo, a sessão pausa com aviso e botão "Tentar de novo". Exceção: se só a Diretora falhar, vale a regra de câmera da seção 15.3, sem pausar.
- **Gasto:** aviso em US$ 0,50 e pausa em US$ 1,00 por sessão, ajustáveis. Continuar exige confirmação. Estimativa: US$ 0,30 por episódio.

### 8.1 Qualidade do texto

- Fala tem **subtexto**: o personagem quer algo do outro e raramente diz o que sente.
- Proibido nomear a própria emoção como rótulo ("estou com medo"), explicar a trama, repetir ideia recente e usar frase de efeito genérica sobre mar, silêncio ou tempo.
- No máximo uma metáfora por batida. Prefira detalhe concreto do lugar.
- Cada personagem segue a ficha de voz e os exemplos do mapa. Sem o nome, deve dar para saber quem falou.
- Silêncio e gesto são respostas válidas.
- O código aponta as **palavras gastas** (as fortes que já estão em duas ou mais das últimas falas ou pensamentos), e o prompt pede para não voltar a elas nem ao mesmo truque de conversa.

---

## 9. NPCs

- Têm temperamento, personalidade, emoções, memórias, crenças, objetivos, segredos e confiança nos outros. Não são inspiráveis.
- **Presentes na cena:** uma chamada de IA por tick, que reúne sentir, pensar e agir.
- **Ausentes:** seguem a rotina horária do mapa, sem IA.
- Cada um só sabe o que viveu, ouviu por perto ou recebeu do mapa.
- **Segredos:** o código calcula a disposição de revelar (`não`, `se acolhido`, `sim`) pelas condições do mapa e a informa ao agente. A revelação precisa vir no campo `revela`; assim o motor registra quem passou a saber. Revelação sem permissão, no campo ou no texto, volta para correção.
- Confiança muda no máximo 1 nível por tick, com motivo. Valores iniciais:

| De → para | Helena | Iara | Tomé |
|---|---|---|---|
| **Helena** | – | baixa | média |
| **Iara** | baixa | – | média |
| **Tomé** | baixa | alta | – |

- O espectador não ouve os pensamentos dos NPCs. Eles aparecem só no debug.

---

## 10. Mapa e história

Um arquivo por mapa: `mapas/<id>/mapa.yaml`. É a única fonte de lugares, objetos, ações, personagens, segredos, cenas, gatilhos, câmeras e finais. A história do primeiro está em [historia.md](mapas/mare-de-dentro/historia.md): são 8 cenas, de 56 a 88 ticks conforme o caminho.

### 10.1 Seções

| Seção | Conteúdo |
|---|---|
| `esquema`, `id`, `versao`, `titulo`, `episodio` | identidade e versão do formato |
| `premissa`, `tema`, `limites_de_conteudo` | direção da história |
| `ambiente` | clima, luz, mar e relógio iniciais |
| `lugares` | posição, pontos de parada, saídas, exposição, altura, ruído, câmeras, som |
| `objetos` | descrição, detalhe, estados, ações, modelo 3D |
| `personagens` | ficha, voz, exemplos de fala, atributos, crenças, memórias, traumas, objetivos, segredos, rotina, voz sintética |
| `conhecimentos` | chave, texto, onde se aprende, o que libera |
| `cenas` | lugares, hora, minutos por tick, mínimo e máximo de ticks, entrada, avanço |
| `gatilhos` | condições, efeitos, prioridade, se ocorre uma só vez |
| `finais` | condições em ordem, imagem final, gancho |
| `pecas`, `apoios`, `marcadores` | vocabulário que condições e efeitos podem citar |
| `sons` | descrição e, se for uma voz, a fala e o `audio` opcional |
| `interacoes_do_espectador` | hoje só `inspiracao`; reservado para as futuras |

Campos que ajudam a autoria: `visivel_de` (objeto visto de outro lugar), `ao_observar` (o que a observação ensina ou marca), `por_reflexao` (conhecimento que volta como lembrança), `escuta` (conversa à distância, como o rádio), `abertura` da cena (falas e imagens fixas) e `garantido` (saída no máximo de ticks; a última não tem condição). O formato inteiro está em `pacotes/contratos/src/mapa.ts`, e `pnpm mapa:validar` confere as referências.

### 10.2 Exemplo

```yaml
objetos:
  - id: lampiao
    nome: lampião do pai
    lugar: quarto_anselmo
    estado_inicial: inteiro
    descricao: um lampião de latão pendurado atrás da porta
    detalhe: o vidro foi limpo há pouco tempo; o pavio é novo
    notado_por: { curiosidade: alto }
    modelo: objetos/lampiao
    acoes:
      - id: pegar_lampiao
        rotulo: pegar o lampião
        quando: { objeto: lampiao, estado: inteiro }
        marcas: [cuidadosa]
        animacao: pegar_alto
        efeitos: [{ mudar_objeto: lampiao, para: com_helena }]

gatilhos:
  - id: celular_acende
    quando:
      todas:
        - { cena: tres_silencios }
        - { relogio_a_partir_de: "22:41" }
        - { nao: { peca_revelada: mensagem } }
    efeitos:
      - { fato_marcante: "O celular vibra na mesa: uma mensagem não ouvida." }
      - { tocar_som: celular_vibrando }
      - { ir_para_cena: ressaca }
    uma_vez: true
```

### 10.3 Condições e efeitos

- **Condições:** `todas`, `qualquer`, `nao`, `cena`, `ticks_na_cena`, `relogio_a_partir_de`, `objeto` + `estado`, `presente`, `conhece`, `cre`, `confianca`, `peca_revelada`, `marcador`, `temperamento`, `apoios`.
- **Efeitos:** `mudar_objeto`, `ensinar`, `mover`, `mudar_clima`, `tocar_som`, `fato_marcante`, `marcar`, `somar_apoio`, `ferir`, `revelar_peca`, `ir_para_cena`, `encerrar`.
- São um vocabulário fechado e declarativo, nunca código. Um tipo novo exige esquema, motor, teste e uma linha aqui.

### 10.4 Regras de autoria

- `descricao` é o que se nota de relance. `detalhe` vem da observação e diz algo novo. `notado_por` deixa certos temperamentos perceberem o detalhe de primeira.
- Descrições são neutras: dizem o que há, nunca o que sentir.
- Todo momento obrigatório tem um **avanço garantido** no máximo de ticks da cena. A história nunca trava.
- Todo conhecimento decisivo tem ao menos dois caminhos.
- Errar abre outro caminho, com outro preço.
- Nos finais, "três peças reunidas" significa que **Helena** conhece a página, o relato e a mensagem ao começar a última cena.
- **Limites:** 14 anos. Gritos, empurrões, objetos quebrados, luto e morte no mar fora de quadro. Sem armas, sangue ou suicídio. Só Tomé pode morrer, e só na cena da ressaca.

### 10.5 Espaço

Metros, Y para cima, sistema de mão direita, como em glTF, Three.js e Godot. Rotações em graus. Modelos, sons e animações são citados por **id lógico**; cada cliente resolve o arquivo.

---

## 11. Comunicação

WebSocket em `/ws` é o único canal entre clientes e servidor. HTTP serve só `/saude` e arquivos estáticos.

```json
{ "v": 1, "tipo": "tick.pedir", "id": "uuid", "sessao_id": "uuid", "em": "ISO-8601", "resposta_a": null, "dados": {} }
```

| Cliente → servidor | Função |
|---|---|
| `mapas.listar`, `sessoes.listar` | dados do menu |
| `sessao.criar`, `sessao.entrar`, `sessao.reiniciar`, `sessao.excluir` | ciclo da sessão |
| `salvamento.criar`, `salvamento.carregar`, `salvamento.excluir` | pontos salvos |
| `conducao.assumir`, `conducao.soltar` | quem controla o Run |
| `tick.pedir` | com `numero_esperado`; repetir devolve a mesma batida |
| `batida.concluida` | cena terminou, com a duração real |
| `inspiracao.enviar` | emoção e intensidade |
| `replay.pedir` | batidas gravadas |
| `contexto.exportar` | tudo da sessão, para debug |

| Servidor → cliente | Função |
|---|---|
| `mapas.lista`, `sessoes.lista`, `sessao.criada`, `sessao.excluida`, `salvamento.criado`, `salvamento.excluido` | respostas do menu |
| `sessao.estado` | retrato completo ao entrar ou reconectar, com o cenário para encenar |
| `tick.andamento` | etapa atual do cálculo |
| `batida.pronta`, `replay.fim` | cena pronta para exibir; fim das batidas gravadas |
| `inspiracao.aceita`, `inspiracao.recusada` | com o tempo restante de cooldown |
| `conducao.mudou`, `gasto.aviso`, `erro` | avisos |
| `estado.atualizado`, `registro.novo`, `contexto.exportado` | **só para o papel `debug`**: emoções, segredos e registros |

- Ao entrar, o cliente declara o papel: `jogo` ou `debug`. O jogo nunca recebe emoções, segredos nem pensamentos de NPC.
- Só um **condutor** por sessão pede ticks. Os outros acompanham. Qualquer um pode inspirar. Se o condutor cair por 10 s, a condução é liberada e o Run para.
- O JSON Schema de todas as mensagens é gerado em `pacotes/contratos/esquemas/`. Mudança incompatível aumenta `v`.

### 11.1 A batida

| Campo | Conteúdo |
|---|---|
| `numero`, `cena`, `relogio`, `transicao` | onde estamos |
| `ambiente` | clima, luz, mar, intensidade da trilha |
| `elenco[]` | onde cada personagem está, com postura e expressão, quando a batida começa |
| `partes[]` | `pensamento`, `fala`, `acao`, `evento` ou `silencio`, com personagem, texto, alvo do olhar, animação, expressão, início (`apos_anterior` ou `junto`) e duração mínima |
| `planos[]` | câmera de cada parte |
| `corpo` | sensações visíveis da protagonista e efeito de cada uma |
| `pulso` | cor e força da inspiração aplicada |
| `desfecho` | só na última: final, escolhas decisivas, o que Helena aprendeu e crenças que mudaram |

Uma parte termina quando a voz **e** a animação terminam. A batida termina quando todas as partes terminam.

---

## 12. Banco de dados

Contêiner `inspire-novela-db`, volume `inspire-novela-dados`, porta **55433**, imagem `pgvector/pgvector:pg17`.

| Tabela | Guarda |
|---|---|
| `sessoes` | mapa, versão e hash do mapa, temperamento, semente, situação, cena, tick, gasto, origem |
| `salvamentos` | uuid, sessão, tick, nome |
| `personagens` | um por personagem da sessão, com temperamento |
| `estados` | por tick e personagem: emoções, instintos, sensações, personalidade, estranhamento, confiança |
| `memorias`, `crencas`, `conhecimentos` | itens com uuid, versão, vigência e embedding |
| `ticks` | estado do mundo, batida, semente, duração |
| `eventos` | registros do console, por categoria |
| `inspiracoes` | emoção, intensidade, tick em que entrou |
| `chamadas_ia` | agente, versão do prompt, entrada, saída, tokens, custo, latência, erro. Gravada fora da transação do tick: o gasto existe mesmo se o tick falhar |
| `embeddings` | vetores já calculados, por texto, para não pagar duas vezes |

Situações da sessão: `ativa`, `pausada`, `erro`, `encerrada`. Se o mapa mudar de versão, sessões antigas podem ser revistas, mas não continuadas.

---

## 13. Menu e sessões

| Opção | Comportamento |
|---|---|
| **Novo jogo** | escolhe uma das 4 Helenas ou a Customizada e cria uma sessão com UUID |
| **Continuar** | abre a última sessão ativa |
| **Carregar** | lista sessões e pontos salvos com nome, temperamento, cena, hora da história, data e UUID; aceita colar um UUID |
| **Salvar** | cria um ponto nomeado, com UUID próprio, no tick atual |
| **Reiniciar** | nova sessão com o mesmo temperamento e nova semente; a anterior continua na lista |
| **Rever** | reexibe uma sessão encerrada, sem gastar IA |
| **Excluir** | pede confirmação |
| **Configurações** | velocidade, volumes, vozes, legendas, qualidade, movimento reduzido |

- A sessão é salva sozinha a cada tick.
- Carregar um ponto salvo cria **uma nova sessão a partir dele**. O original nunca é sobrescrito.
- **Fim do episódio:** tela com as escolhas decisivas, o que Helena aprendeu e quais crenças mudaram. Memórias, crenças, conhecimentos e personalidade ficam prontos para o episódio 2.

---

## 14. Painel de debug

Barra superior: **Step, Run, Pause**, velocidade, voz, sessão, gasto e situação da IA. Abaixo, três faixas horizontais redimensionáveis:

```text
1. [ Emoções e níveis ]     [ Sensações e níveis ]     [ Inspiração ]
2. [ Pensamentos e ações ]  [ Abas da personagem e do mundo         ]
3. [ Console ]              [ Mapa 2D visto de cima                 ]
```

- **Abas:** temperamento, personalidade, memória curta, memória longa, crenças, conhecimentos, instintos, NPCs, relações, mundo.

- **Console** registra tudo, com filtros: história, percepção, emoção, sensação, pensamento, decisão, ação, fala, memória, NPC, gatilho, direção, inspiração, IA, sistema. Cada decisão abre a tabela de pesos e o sorteio.
- **Voz** ligada por padrão. Lê o que está visível no console, respeitando os filtros. As categorias IA e sistema começam ocultas; ao exibi-las, também são lidas.
- **Run** só pede novo tick conforme a regra 6.6, sincronizado com a leitura.
- **Copiar tudo** gera um único documento: mapa, estados, memórias, batidas, decisões, inspirações, registros e chamadas de IA, sem a chave da API.
- Emoções reais são visíveis aqui e rotuladas como "a personagem não sabe".

---

## 15. Jogo 3D

### 15.1 Tela

Legendas, roda de inspiração, cooldown, Run/Pause/Step, seletor de câmera e velocidade. Nenhum número de emoção. A interface some após alguns segundos parada e volta com o mouse.

**Roda de inspiração:** 12 emoções em círculo, barra de 5 intensidades e botão de enviar. O anel externo mostra o cooldown. Também funciona pelo teclado.

### 15.2 Visual

- **Estilo:** pintura. Formas simples, texturas pintadas, contornos suaves, luz dramática, névoa, chuva e mar. O tempo piora ao longo da noite.
- **Técnica:** WebGL2, iluminação em faixas suaves, filtro de pincelada na imagem final e correção de cor por cena.
- **Metas:** 60 quadros por segundo em 1080p em placa intermediária, mínimo de 30 em qualidade baixa. Até 250 chamadas de desenho, 500 mil triângulos visíveis e 60 MB na carga inicial.
- "Movimento reduzido" desliga tremor, oscilação e pulsos.

### 15.3 Câmera

A Diretora escolhe os planos; o espectador pode travar um ângulo e voltar ao **Automático**. Na v1 esse é o único papel dela: não cria eventos nem altera a história.

| Ângulo | Alvos | Movimentos |
|---|---|---|
| Olhos (primeira pessoa), Ombro, Médio, Geral, Detalhe | rosto, olhos, mãos, braços, pés, objeto, outro personagem, o que ela olha | parada, seguir, aproximar, afastar, orbitar, acompanhar o olhar, na mão |

- Plano de no mínimo 2 s, sem repetir ângulo e alvo três vezes seguidas, e respeitando o eixo da conversa.
- O código corrige planos que atravessem parede ou porta fechada ou percam o alvo, também durante o plano: se o alvo some por meio segundo, a câmera corta para onde dá para vê-lo. No plano geral, a câmera do mapa se vira o mínimo para a personagem caber na imagem.
- **Regra reserva:** fala, Ombro; pensamento, Detalhe no rosto ou Olhos; ação, Médio; mudança de lugar, Geral.

### 15.4 Atuação

- Todos têm corpo inteiro animado, inclusive Helena.
- Animações por id lógico, misturadas em camadas: base, gesto, olhar, expressão e tremor.
- Expressão, postura e ritmo vêm das sensações, nunca de um texto na tela.
- Lábios se movem de forma aproximada só na fala, porque o navegador não entrega o áudio. No pensamento, ficam parados.

---

## 16. Voz, som e arte

### 16.1 Voz

Web Speech API, sem custo e sem chave. **Navegador oficial: Microsoft Edge no Windows**, com internet.

| Personagem | Voz no Edge | Reserva em outros navegadores |
|---|---|---|
| Helena | Francisca | melhor voz feminina pt-BR |
| Iara | Thalita | outra feminina ou a mesma, em ritmo diferente |
| Tomé | Antonio | melhor voz masculina pt-BR |
| Anselmo (mensagem) | Antonio, mais lenta, com chiado de telefone | igual |

- **Velocidade padrão 2.0**, ajustável de 0,8 a 2,5.
- **Pensamento:** 70% do volume, 90% da velocidade, ambiente abafado, legenda em itálico. As vozes do Edge não aceitam mudança de tom; não dependa disso.
- O áudio só começa após um clique; o botão "Começar" resolve isso. A lista de vozes carrega com atraso: espere `voiceschanged`.
- Texto dividido em trechos de até 12 s, por causa de cortes no Chrome, e de até 170 letras, para a legenda nunca cobrir a cena. A legenda troca de trecho junto com a voz. Se o fim da fala não chegar, um limite de tempo (dobro do estimado + 3 s) libera a cena.
- Tudo passa por um adaptador, `ServicoDeVoz`. O mapa aceita um campo `audio` para trocar uma fala fixa por gravação, como a mensagem do pai.

### 16.2 Som

Ambiente por lugar (mar, vento, madeira, chuva) e trilha em camadas que cresce com a tensão da cena, em Web Audio. O volume abaixa durante a voz. Só licença livre.

- **Trilha original** em cinco camadas do mesmo tamanho, que tocam sempre juntas; a tensão abre e fecha cada uma. O motivo é o sinal do farol: três notas curtas e uma longa.
- **O mapa manda só nos sons da história.** Passo e barulho de objeto são escolha do cliente, pelo chão e pelo modelo (`apps/jogo/src/som/receitas.ts`).
- Tudo é gerado por script em `arte/exportados/sons/`. Os laços não têm emenda; o tamanho exato de cada um está em `lacos.json`.

### 16.3 Arte

- **Blender 5.2 LTS** portátil em `~/.local/bin/blender`, sem interface gráfica, por scripts Python versionados em `arte/scripts/`.
- **Personagens:** corpos do MPFB (assets CC0) com proporções, cabelo, roupa e pintura estilizados, e expressões faciais. O modelo sai realista e sem roupa; a estilização é trabalho nosso.
- **Cenários e objetos:** modelados para o projeto, com apoio do Poly Haven (CC0, tem API pública). O site da Kenney recusa download automático.
- Um único esqueleto humanoide para todos: `game_engine`, do MPFB.
- **Animações e sons sem login:** OpenGameArt, filtrando por CC0.

| Biblioteca (CC0, Quaternius) | Arquivo | Clipes úteis à história |
|---|---|---|
| [Universal Animation Library](https://opengameart.org/content/universal-animation-library) | `universal_animation_librarystandard.zip` | andar, correr, parado, conversar em pé e sentado, sentar, levantar, interagir, pegar da mesa, empurrar, ajoelhar, nadar |
| [Universal Animation Library 2](https://opengameart.org/content/universal-animation-library-2) | `universal_animation_library_2standard.zip` | falar ao telefone, segurar lampião, apoiar-se e chamar da grade, cruzar os braços, sim, não, carregar, levantar da cama, abrir baú |

A segunda usa quase o mesmo esqueleto (51 de 53 ossos com o mesmo nome; mudam `Root`/`root` e `head`/`Head`). Na primeira, o GLB usa nomes `DEF-*`; use o FBX da pasta Unreal Engine ou remapeie. **Animados por nós no Blender:** lavar louça, remendar rede, subir escada, dar nó, puxar corda, girar a lente, abraçar, mão no peito, cobrir o rosto, estremecer, hesitar.

**Cadeia já testada nesta máquina** (gera, exporta e renderiza em 3 s, com Cycles na CPU):

```python
from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.targetservice import TargetService
medidas = TargetService.get_default_macro_info_dict()   # gender, age, muscle, weight: 0 a 1
corpo = HumanService.create_human(macro_detail_dict=medidas)
HumanService.add_builtin_rig(corpo, "game_engine")
```
- `arte/exportados/` guarda GLB sem compressão, base do Godot. A versão comprimida para a web é gerada na construção do jogo (`apps/jogo/arte-web.ts`), que **não pode fundir materiais**: o jogo os distingue pelo nome.
- **Cenários e objetos não têm textura:** a cor fica nos vértices, o tipo de pintura no alfa dela, e a pincelada é calculada na placa.
- Mudou o corpo de Helena? Gere também os objetos: a corda a tiracolo é medida nele.

| Para refazer | Comando (`B` = `~/.local/bin/blender -b --python`) |
|---|---|
| plantas | `python3 arte/scripts/planta.py` |
| personagens | `B arte/scripts/personagens.py -- helena` (uma por vez) |
| animações | `B arte/scripts/animacoes.py -- <ual1.glb> <ual2.glb>` |
| cenários e objetos | `B arte/scripts/cenarios.py -- [casa cais farol estrada mar terreno objetos]` |
| ambientes e efeitos | `B arte/scripts/sons.py -- <pasta das gravações>` |
| trilha | `B arte/scripts/trilha.py` |

As gravações e bibliotecas de origem não ficam no repositório; [arte/LICENCAS.md](arte/LICENCAS.md) diz de onde baixar.
- Todo modelo é conferido por imagem renderizada antes de entrar.

---

## 17. Desenvolvimento

```bash
pnpm install
pnpm banco:subir           # PostgreSQL em Docker
pnpm banco:migrar
pnpm banco:gerar           # cria a migração depois de mudar as tabelas
pnpm banco:semear          # valida os mapas e prepara embeddings iniciais
pnpm banco:zerar           # apaga só o banco deste projeto; pede confirmação
pnpm dev                   # servidor, debug e jogo juntos
pnpm mapa:validar
pnpm contratos:gerar       # JSON Schema a partir do Zod
pnpm lint
pnpm tipos
pnpm teste                 # Vitest, sem custo
pnpm teste <caminho>       # um arquivo
pnpm teste -t "<nome>"     # um teste
pnpm teste:e2e             # Playwright
pnpm teste:ia              # sessão com a IA real; gasta créditos
pnpm fotografar [filtro]   # imagens das cenas do jogo, sem servidor nem IA; --mira, --pesos
pnpm vitrine <tipo>        # poses, rostos, gestos e objetos na mão, em luz neutra
pnpm verificar             # lint, tipos, teste, mapa e build
```

| Serviço | Endereço |
|---|---|
| Servidor | `127.0.0.1:3100` |
| Debug | `localhost:5180` |
| Jogo | `localhost:5190` |
| Banco | `localhost:55433` |

| Variável | Padrão |
|---|---|
| `OPENAI_API_KEY` | obrigatória |
| `OPENAI_MODEL` | `gpt-6-luna` |
| `OPENAI_MODEL_EMBEDDINGS` | `text-embedding-3-small` |
| `DATABASE_URL` | banco local na porta 55433 |
| `PORTA_SERVIDOR` | `3100` |
| `INSPIRACAO_COOLDOWN_MS` | `2000` |
| `GASTO_AVISO_USD`, `GASTO_LIMITE_USD` | `0.50`, `1.00` |

`.env` é local e ignorado pelo git; `.env.example` lista os nomes sem valores.

### 17.1 Skills

| Tarefa | Skills |
|---|---|
| Planejar e executar | `writing-plans`, `executing-plans`, `verification-before-completion` |
| Código | `test-driven-development`, `systematic-debugging`, `requesting-code-review`, `receiving-code-review` |
| História, falas, mapa | `ga-narrative`, `interactive-fiction`, `scene-craft`, `plot-structure`, `voice-style`, `ga-level-design` |
| NPCs | `ga-npc-behavior` |
| Interfaces | `frontend-design`, `threejs-game-ui-designer` |
| Jogo 3D | `threejs-game-director` (entrada), demais `threejs-*`, `ga-camera-feel`, `ga-art-direction`, `ga-audio` |
| Modelagem | `blender-director` (entrada), `character-artist`, `rigging`, `animation`, `painterly-style`, `environment-artist`, `materials`, `lighting`, `asset-optimization`, `export-pipeline` |
| Testes | `web-testing`, `playwright-skill`, `threejs-qa-release` |
| Godot, no futuro | `ga-engine-godot`, `godot-export` |
| Git remoto | `github-do` |

As skills de roteiro citam um programa `story` que não está instalado; use só as orientações. As de Blender supõem um servidor MCP; aqui usamos scripts. Em conflito, este arquivo vale mais que qualquer skill.

---

## 18. Testes

- **Banco nos testes:** PostgreSQL embutido (PGlite com pgvector), com as mesmas migrações. Não depende do Docker.
- **IA simulada** em todos os testes automáticos: respostas determinísticas, válidas pelos mesmos esquemas. Nunca é usada fora de testes.
- **Motor:** limites de emoção, inspiração, estranhamento, pesos, sorteio repetível, memória e gatilhos.
- **Isolamento:** nenhum contexto de Pensamentos, Decisão, Reflexão ou NPC contém dado proibido pela regra 4 ou pela seção 9.
- **Mapa:** referências existem, toda cena e os 4 finais são alcançáveis, todo conhecimento decisivo tem dois caminhos, nenhuma cena trava.
- **Contratos:** toda mensagem enviada e recebida passa no esquema.
- **Interface (Playwright, com voz simulada):** menu, step, run, pause, inspiração com cooldown, carregar, copiar tudo.
- **IA real, antes de cada entrega:** uma sessão completa, com leitura das falas, latência por agente e gasto anotados.

---

## 19. Entregas

Cada etapa funciona sozinha e só termina com `pnpm verificar` limpo e demonstração.

| # | Etapa | Pronta quando |
|---|---|---|
| 1 | Contratos, banco e mapa | `mapa.yaml` completo e validado; os 4 finais alcançáveis no teste |
| 2 | Simulação e debug | Step e Run com IA real, console, inspiração e cópia do contexto funcionando |
| 3 | História assistível no debug | episódio do início ao fim com voz; as 4 Helenas geram caminhos visivelmente diferentes |
| 4 | Jogo com formas simples | mesma sessão em 3D, câmeras da Diretora, voz e cena sincronizadas, menu completo |
| 5 | Arte final | personagens, cenários, clima, som, trilha e metas de desempenho atingidas |

Fora da v1: Godot, sincronicidades, gatilhos do espectador, vários usuários, celular, outros idiomas e linha do tempo com ramificações.

---

## 20. Compatibilidade com Godot

- O Godot será apenas mais um cliente: conecta em `/ws` com o papel `jogo` e usa os JSON Schemas gerados.
- Nenhuma mensagem pode citar conceito de navegador ou de Three.js.
- Lugares, câmeras e alvos usam metros e ids do mapa. Os GLB de `arte/exportados/` e os ids de animação servem aos dois.
- Fila de batidas, voz e efeitos do corpo são responsabilidade de cada cliente, descritas aqui por comportamento e não por biblioteca.

---

## 21. Execução autônoma

Quando o usuário pedir para seguir sem acompanhamento:

1. **Ordem:** as etapas da seção 19, uma de cada vez. Só avance com `pnpm verificar` limpo e o critério "pronta quando" demonstrado. Se algo não pôde ser verificado, diga isso; não marque como pronto.
2. **Diário:** mantenha `docs/PROGRESSO.md` com etapa atual, o que falta, decisões tomadas, medições e pendências do usuário. Leia-o ao começar e atualize-o a cada avanço, pois o contexto pode ser resumido ou limpo.
3. **Dúvidas pequenas não param o trabalho:** escolha a opção mais simples que respeite a seção 2 e registre no diário. Os números de `ajustes.ts` podem ser calibrados com base em medição.
4. **Pare e pergunte** antes de: contrariar uma regra da seção 2, mudar a história aprovada, contratar serviço pago, apagar algo que não foi criado pelo projeto ou precisar de senha de administrador.
5. **Commits, envio ao GitHub e gasto com IA real** seguem o que o usuário autorizar no pedido. Sem autorização, não faça commit nem push, e use só a IA simulada.
6. **Confira com os próprios olhos:** gere imagens das telas, das cenas e dos modelos, olhe e corrija. Leia as falas de uma sessão real antes de dizer que a história funciona.

**O que esta máquina não consegue provar** (registre no diário como pendência do usuário):

| Item | Motivo |
|---|---|
| Vozes no Edge e sincronia real com a cena | o navegador de teste no WSL não tem vozes; nele a voz é simulada |
| Quadros por segundo | o WebGL2 do teste roda por software; serve para imagem, não para desempenho |
| Beleza, ritmo e emoção | julgamento do usuário |
