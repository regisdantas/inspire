# Origem e licença da arte

Só entra aqui arte de licença livre, de preferência CC0 (regra 12 do [CLAUDE.md](../CLAUDE.md)). Todo arquivo em `arte/exportados/` precisa aparecer nesta lista.

## Personagens

| Arquivo | Origem | Licença |
|---|---|---|
| `personagens/helena.glb`, `iara.glb`, `tome.glb` | Corpo-base, alvos de forma e pesos do **MPFB 2 / MakeHuman** ([static.makehumancommunity.org/mpfb](https://static.makehumancommunity.org/mpfb.html)). Proporções, rosto, roupa, cabelo, calçado, pintura e expressões feitos para o projeto em `arte/scripts/personagens.py` | base: CC0; o resto: do projeto |
| `personagens/animacoes.glb` | Parte vem das bibliotecas abaixo, transferida para o nosso esqueleto; o resto foi animado em `arte/scripts/gestos.py` | CC0 e do projeto |

O programa MPFB é GPL, mas não é distribuído aqui: só o que ele gera, a partir de dados CC0.

### Bibliotecas de animação

| Biblioteca | Autor | Arquivo baixado | SHA-256 |
|---|---|---|---|
| [Universal Animation Library](https://opengameart.org/content/universal-animation-library) | Quaternius | `universal_animation_librarystandard.zip` | `18ff1a7215f4852b320203e8aaf02a1578b5c8eef9027fbaedfcedc7b85a3ac2` |
| [Universal Animation Library 2](https://opengameart.org/content/universal-animation-library-2) | Quaternius | `universal_animation_library_2standard.zip` | `ec0e40d6d78fe9aaad59e322f40865a8675c22f0745e291622e54520391a9217` |

Ambas CC0, conforme o `License.txt` de cada pacote. Os originais não ficam no repositório. Para refazer as animações, baixe os dois e rode, com os GLB da pasta `Godot` de cada um:

```bash
blender -b --python arte/scripts/animacoes.py -- <biblioteca-1.glb> <biblioteca-2.glb>
```

## Cenários e objetos

| Arquivo | Origem | Licença |
|---|---|---|
| `conjuntos/*.glb` | Modelados para o projeto: `arte/scripts/cenario_casa.py`, `cenario_cais.py`, `cenario_farol.py`, `cenario_vila.py` | do projeto |
| `terreno/*.glb` | Casas da vila, capela, poste, cerca, capins, arbusto, pedras e coqueiro, em `arte/scripts/cenario_vila.py` | do projeto |
| `objetos/*.glb` | Os 35 objetos da história, em `arte/scripts/objetos.py` | do projeto |

Nenhuma textura vem de fora: a cor mora nos vértices e a pincelada é calculada na placa (`apps/jogo/src/arte/tinta-da-arte.ts`). Para refazer tudo:

```bash
blender -b --python arte/scripts/cenarios.py -- [casa porta_da_rua cais farol estrada mar terreno objetos]
```
