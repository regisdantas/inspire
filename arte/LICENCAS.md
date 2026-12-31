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
| `objetos/*.glb` | Os 36 objetos da história, em `arte/scripts/objetos.py` | do projeto |

Nenhuma textura vem de fora: a cor mora nos vértices e a pincelada é calculada na placa (`apps/jogo/src/arte/tinta-da-arte.ts`). Para refazer tudo:

```bash
blender -b --python arte/scripts/cenarios.py -- [casa porta_da_rua cais farol estrada mar terreno objetos]
```

## Sons e trilha

| Arquivo | Origem | Licença |
|---|---|---|
| `sons/trilha/*.ogg` | Composta e sintetizada para o projeto em `arte/scripts/trilha.py` | do projeto |
| `sons/lacos/*.ogg`, `sons/mapa/*.ogg`, `sons/objetos/*.ogg`, `sons/avulsos/*.ogg`, `sons/passos/*.ogg`, `sons/corpo/*.ogg` | Montados em `arte/scripts/sons.py`: síntese própria com trechos das gravações abaixo | CC0 e do projeto |

Vento, celular, buzina, motor da lente, coração, respiração, chiado do telefone e o canto do cais são só síntese; a melodia do canto foi feita para a novela.

### Gravações usadas

Todas CC0, baixadas do OpenGameArt em 31/12/2026, com a licença conferida na página de cada uma. Os originais não ficam no repositório.

| Pacote | Autor | Arquivo baixado | SHA-256 |
|---|---|---|---|
| [100 CC0 metal and wood SFX](https://opengameart.org/content/100-cc0-metal-and-wood-sfx) | rubberduck | `100-CC0-wood-metal-SFX.zip` | `be6eba63b03409ac0c77787a956b1503a7c186403d04aef9725c52644a4b7878` |
| [100 CC0 SFX](https://opengameart.org/content/100-cc0-sfx) | rubberduck | `100-CC0-SFX_0.zip` | `a5c135878c132f1c59cca54e60061c296cd0ac27ad031ca2c41b8cd5cab3c706` |
| [100 CC0 SFX #2](https://opengameart.org/content/100-cc0-sfx-2) | rubberduck | `sfx_100_v2.zip` | `0fc61b4494e2e893c0c015ced4877b3f689c7d84a48cb61daecd7ddb52db797b` |
| [40 CC0 water / splash / slime SFX](https://opengameart.org/content/40-cc0-water-splash-slime-sfx) | rubberduck | `water-splash-slime-sfx.zip` | `7cd39abb49d4362a37ba18dc0e454c7dc1d08029d4e5b683149046bc237b2eba` |
| [Rain (loopable)](https://opengameart.org/content/rain-loopable) | Ylmir | `Rain OGG.zip` | `e68f3e1c77493cf43bec84cebff5043bff6be9ce16d59b24caa988cd460aa75b` |
| [Rain & long thunder](https://opengameart.org/content/rain-long-thunder) | WuxiaScrub | `rain-thunder_0.ogg` | `9499fd1aefa3b5d8ba3764ea46d15c00ab449be7e19c029290a1f52228f1434c` |
| [Tree creaking](https://opengameart.org/content/tree-creaking) | AntumDeluge | `tree_creak.flac` | `9bab7c7f68850136c43fb91216c7c1760ac2bda22b2a31659905c559a464d422` |
| [Beach Ocean Waves](https://opengameart.org/content/beach-ocean-waves) | jasinski | `wave_01_cc0-18363__jasinski__alkaibeach.flac` | `fcfca178eca2eac536e8c2a4ed5cf8096e44c921acd587047b3d9f1d7845435c` |
| [Beach Ocean Waves](https://opengameart.org/content/beach-ocean-waves) | jasinski | `wave_02_cc0-18363__jasinski__alkaibeach.flac` | `53b5c28c0edc36f049e77e65f2cf8a86135103328c44c1507c416e6469d18096` |
| [Beach Ocean Waves](https://opengameart.org/content/beach-ocean-waves) | jasinski | `wave_03_cc0-18363__jasinski__alkaibeach.flac` | `fc795f95f352b354867d69a587daecb8815334e28e3b56a7798c5f3005349054` |
| [Beach Ocean Waves](https://opengameart.org/content/beach-ocean-waves) | jasinski | `wave_04_cc0-18363__jasinski__alkaibeach.flac` | `3c490e736365fdd617ce8405470d8878fc6146d9a8dba448d622addb01cfff3b` |
| [Solo seagull sound effects](https://opengameart.org/content/solo-seagull-sound-effects) | Rango Mango | `Seagull Ambient 5.wav` | `3c8fed4e1f9c43f8a91a4db776fa34e3f7d7c51ea190a18243aeade4b0908cac` |
| [Solo seagull sound effects](https://opengameart.org/content/solo-seagull-sound-effects) | Rango Mango | `Seagull Ambient 6.wav` | `a3accbd61bf8d5b2aca82ef5ca5f3d0b9af66258fa9f27d37f2b5d88b05f0dba` |
| [Solo seagull sound effects](https://opengameart.org/content/solo-seagull-sound-effects) | Rango Mango | `Seagull Big Ambient 2.wav` | `db96581c0c029daf2ec63e1c5d1092a22abe7b81a4d6b4a8f7f2a787856dceac` |

Para refazer, ponha tudo em uma pasta (os pacotes abertos; as gaivotas renomeadas para `ambiente_5`, `ambiente_6` e `longe_2`; o trovão, para `rain-thunder`) e rode:

```bash
blender -b --python arte/scripts/sons.py -- <pasta das gravações>
blender -b --python arte/scripts/trilha.py
```
