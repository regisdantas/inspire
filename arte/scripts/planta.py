"""Planta do mundo: medidas em metros, Y para cima. Gera arte/plantas/mare-de-dentro.json,
lida pelo jogo (colisão, caminhos, formas simples) e pelos scripts do Blender."""
import json
def cx(id, x0,y0,z0, x1,y1,z1, cor, mat='madeira', colide=True, **k):
    return dict(id=id, min=[x0,y0,z0], max=[x1,y1,z1], cor=cor, material=mat, colide=colide, **k)
PAREDE='#b9c4bd'; PAREDE_Q='#a9a08c'; PISO='#7a5c43'; TETO='#8d8478'; MAD='#8a6646'; ESC='#4f3b2c'; FER='#3b4348'
casa=[
 cx('piso_casa',-6.15,7.86,-1.65,6.15,8,4.15,PISO,colide=False),
 cx('teto_casa',-6.15,10.8,-1.65,6.15,10.92,4.15,TETO,colide=False),
 # norte: janela do quarto sobre a escrivaninha (x -4.3..-3.1)
 cx('parede_norte_a',-6.15,8,-1.65,-4.3,10.8,-1.5,PAREDE_Q,'reboco'),
 cx('parede_norte_b',-3.1,8,-1.65,-1.5,10.8,-1.5,PAREDE_Q,'reboco'),
 cx('parede_norte_c',-4.3,8,-1.65,-3.1,9.0,-1.5,PAREDE_Q,'reboco'),
 cx('parede_norte_d',-4.3,10.1,-1.65,-3.1,10.8,-1.5,PAREDE_Q,'reboco'),
 cx('parede_norte_e',-1.5,8,-1.65,6.15,10.8,-1.5,PAREDE,'reboco'),
 # leste: janela para o farol (z 0..1.2)
 cx('parede_leste_a',6,8,-1.65,6.15,10.8,0,PAREDE,'reboco'),
 cx('parede_leste_b',6,8,1.2,6.15,10.8,4.15,PAREDE,'reboco'),
 cx('parede_leste_c',6,8,0,6.15,9.0,1.2,PAREDE,'reboco'),
 cx('parede_leste_d',6,10.15,0,6.15,10.8,1.2,PAREDE,'reboco'),
 # sul: porta da rua (x .55..1.45)
 cx('parede_sul_a',-6.15,8,4,0.55,10.8,4.15,PAREDE,'reboco'),
 cx('parede_sul_b',1.45,8,4,6.15,10.8,4.15,PAREDE,'reboco'),
 cx('parede_sul_c',0.55,10.1,4,1.45,10.8,4.15,PAREDE,'reboco'),
 cx('parede_oeste',-6.15,8,-1.65,-6,10.8,4.15,PAREDE_Q,'reboco'),
 # divisória com a porta do quarto (z 1.05..1.95)
 cx('divisoria_a',-1.56,8,-1.5,-1.44,10.8,1.05,PAREDE,'reboco'),
 cx('divisoria_b',-1.56,8,1.95,-1.44,10.8,4,PAREDE,'reboco'),
 cx('divisoria_c',-1.56,10.1,1.05,-1.44,10.8,1.95,PAREDE,'reboco'),
 # cozinha
 cx('pia',2.5,8,-1.5,4.6,8.9,-0.95,'#8fa39c','pintura'),
 cx('cuba',3.05,8.86,-1.4,3.8,8.91,-1.02,'#d5dbd6','louca',colide=False),
 cx('fogao',1.65,8,-1.5,2.4,8.9,-0.92,'#d8d4c8','louca'),
 cx('armario',4.7,8,-1.5,5.95,8.9,-1.0,'#7d8f86','pintura'),
 cx('prateleira',4.6,9.36,-1.5,5.95,9.4,-1.08,MAD,colide=False),
 cx('mesa',2.45,8.7,1.35,4.05,8.77,2.45,'#9a7350'),
 *[cx(f'mesa_pe_{i}',x,8,z,x+.07,8.7,z+.07,ESC,colide=False) for i,(x,z) in enumerate([(2.5,1.4),(3.93,1.4),(2.5,2.33),(3.93,2.33)])],
 *[p for n,x,z,costas in [('a',1.95,1.9,'oeste'),('b',4.5,1.9,'leste'),('c',3.2,3.05,'sul'),('d',3.2,.8,'norte')]
   for p in [cx(f'cadeira_{n}',x-.2,8,z-.2,x+.2,8.45,z+.2,MAD,colide=False,movel=True),
             dict(cx(f'encosto_{n}',*({'oeste':(x-.22,8.45,z-.2,x-.18,8.95,z+.2),'leste':(x+.18,8.45,z-.2,x+.22,8.95,z+.2),'sul':(x-.2,8.45,z+.18,x+.2,8.95,z+.22),'norte':(x-.2,8.45,z-.22,x+.2,8.95,z-.18)}[costas]),MAD,colide=False))]],
 cx('folhinha',-1.43,9.3,2.6,-1.42,9.75,2.95,'#e2dccb','papel',colide=False),
 # quarto
 cx('escrivaninha',-4.4,8,-1.5,-3.0,8.76,-0.85,ESC),
 cx('geladeira',0.72,8,-1.46,1.36,9.58,-0.88,'#9dbab6','ferro'),
 cx('criado_mudo',-5.99,8,1.32,-5.52,8.55,1.81,ESC),
 cx('bau',-5.93,8,-0.03,-5.32,8.46,0.88,'#6b4c30'),
 cx('estante',-5.95,8,-1.45,-5.3,9.9,-0.9,ESC),
 # varanda
 cx('piso_varanda',-6.15,7.86,4.15,6.15,8,7.1,'#8b735a',colide=False),
 *[cx(f'poste_{i}',x,8,6.86,x+.14,10.55,7,'#6d7a72') for i,x in enumerate([-6.05,-2,1.7,5.9])],
 cx('grade_a',1.84,8.85,6.88,5.9,8.95,6.98,'#6d7a72'),
 cx('grade_b',1.84,8.4,6.9,5.9,8.47,6.96,'#6d7a72',colide=False),
 cx('grade_c',-6,8.85,6.88,-1.86,8.95,6.98,'#6d7a72'),
 cx('banco',-4,8.38,4.3,-2,8.45,4.8,MAD),
 cx('banco_pe_a',-3.9,8,4.35,-3.8,8.38,4.75,ESC,colide=False),
 cx('banco_pe_b',-2.2,8,4.35,-2.1,8.38,4.75,ESC,colide=False),
 cx('botas',1.7,8,4.3,2.0,8.3,4.55,'#2f3a33','borracha',colide=False),
 dict(id='porta_da_rua',forma='porta',eixo=[.55,8,4.075],largura=.9,altura=2.08,abre=105,cor='#6b4a35',material='madeira'),
 dict(id='telhado',forma='telhado',min=[-6.45,10.9,-2],max=[6.45,12.3,4.5],cor='#7a4a38',material='telha'),
 cx('beiral',-6.4,10.55,4.0,6.4,10.68,7.3,'#5b4437',colide=False,tapa=True),
]
cais=[
 cx('piso_galpao',-30.1,1.45,39.9,-23.9,1.6,46.1,'#6f5a45',colide=False),
 cx('galpao_norte',-30.12,1.6,39.88,-23.88,4.6,40,'#7b6a57','tabua'),
 cx('galpao_oeste',-30.12,1.6,40,-30,4.6,46,'#7b6a57','tabua'),
 cx('galpao_sul',-30.12,1.6,46,-23.88,4.6,46.12,'#7b6a57','tabua'),
 cx('galpao_leste_a',-24,1.6,40,-23.88,4.6,41.8,'#7b6a57','tabua'),
 cx('galpao_leste_b',-24,1.6,44.2,-23.88,4.6,46,'#7b6a57','tabua'),
 cx('galpao_leste_c',-24,4,41.8,-23.88,4.6,44.2,'#7b6a57','tabua'),
 cx('teto_galpao',-30.3,4.6,39.7,-23.7,4.72,46.3,'#4d4a45','zinco',colide=False),
 cx('bancada',-29.7,1.6,40.05,-27.1,2.48,41,'#86663f'),
 cx('banqueta',-27.5,1.6,43.0,-27.1,2.05,43.4,ESC,colide=False),
 cx('caixote_a',-29.8,1.6,44.6,-28.9,2.4,45.7,'#7d6748'),
 cx('caixote_b',-29.7,2.4,44.8,-29.1,2.95,45.5,'#8d7550'),
 cx('tambor',-24.9,1.6,40.2,-24.2,2.5,40.9,'#3f5a5e','ferro'),
 cx('patio',-23.9,1.42,40.5,-18.6,1.6,47,'#6f665a','pedra',colide=False),
 cx('pier',-21,1.24,47,-18.6,1.4,72,'#83705a','tabua',colide=False),
 *[cx(f'estaca_{i}_{l}',x,-3,z,x+.22,1.9 if i%3==0 else 1.24,z+.22,'#51443a',colide=(i%3==0)) for i,z in enumerate(range(48,73,4)) for l,x in (('o',-21.1),('l',-18.72))],
]
def anel(id, r0,r1,y0,y1,cor,mat,**k): return dict(id=id,forma='anel',centro=[60,10],raio_interno=r0,raio_externo=r1,y=[y0,y1],cor=cor,material=mat,**k)
farol=[
 dict(id='torre',forma='torre',centro=[60,10],raio_base=3.0,raio_topo=2.72,raio_interno=2.45,y=[12,33.1],porta=dict(angulo=180,largura=1.1,altura=2.2),cor='#d9d4c5',material='reboco',faixas=['#d9d4c5','#a8453a']),
 dict(id='escada',forma='escada_caracol',centro=[60,10],raio_interno=1.1,raio_externo=2.4,y=[12,33.28],degraus=112,por_volta=28,angulo_inicial=0,cor=FER,material='ferro'),
 anel('piso_base',0,2.45,11.9,12,'#6c6a63','pedra'),
 anel('piso_lanterna',0,2.45,33.14,33.28,'#5b5a55','ferro',vao=dict(angulo=0,abertura=70,raio_interno=1.1)),
 anel('varandim_piso',2.4,3.9,33.14,33.28,FER,'ferro'),
 dict(id='varandim_grade',forma='grade_circular',centro=[60,10],raio=3.82,y=[33.28,34.3],barras=36,cor=FER,material='ferro'),
 dict(id='lanterna',forma='gaiola',centro=[60,10],raio=2.45,y=[33.28,36.4],montantes=12,base=0.55,porta=dict(angulo=115,largura=0.9),chapa=dict(angulo=315,altura=2.35),cor=FER,material='ferro'),
 dict(id='cupula',forma='cone',centro=[60,10],raio=2.85,y=[36.4,38.4],cor='#7c3028',material='ferro'),
]
estrada=[
 cx('carro_corpo',11.9,8.35,-14.9,16.1,9.0,-13.1,'#7a8791','lataria'),
 cx('carro_cabine',12.9,9.0,-14.75,15.2,9.55,-13.25,'#56636c','vidro'),
 *[dict(id=f'roda_{i}',forma='roda',centro=[x,8.33,z],raio=.33,largura=.2,cor='#22262a',material='borracha') for i,(x,z) in enumerate([(12.7,-14.9),(12.7,-13.1),(15.2,-14.9),(15.2,-13.1)])],
]
CASA=['tarde','crepusculo','noite']; SEMPRE=['tarde','crepusculo','noite','vela','tempestade']
luzes=[
 dict(id='cozinha',conjunto='casa',posicao=[3.2,9.94,1.75],cor='#ffe0b8',intensidade=4.6,alcance=9,acesa_em=CASA),
 dict(id='corredor',conjunto='casa',posicao=[-0.6,10.12,1.5],cor='#ffd9a8',intensidade=3,alcance=5,acesa_em=CASA),
 dict(id='quarto',conjunto='casa',posicao=[-3.8,9.97,1.2],cor='#f0cfa0',intensidade=5,alcance=7,acesa_em=CASA),
 dict(id='varanda',conjunto='casa',posicao=[1.9,10.16,4.5],cor='#ffd29a',intensidade=5,alcance=7,acesa_em=CASA),
 dict(id='galpao',conjunto='cais',posicao=[-27,4.1,43],cor='#ffdba8',intensidade=5,alcance=9,acesa_em=SEMPRE),
 dict(id='pier',conjunto='cais',posicao=[-19,4.6,48],cor='#ffcc90',intensidade=9,alcance=12,acesa_em=['crepusculo','noite']),
 dict(id='farol_base',conjunto='farol',posicao=[60,14.4,10],cor='#f2b36b',intensidade=6,alcance=7,acesa_em=SEMPRE),
 dict(id='escada_meio',conjunto='farol',posicao=[60,25,10],cor='#e0a566',intensidade=5,alcance=9,acesa_em=SEMPRE),
 dict(id='lanterna',conjunto='farol',posicao=[59,36,10.8],cor='#dca46a',intensidade=4,alcance=7,acesa_em=SEMPRE),
]
json.dump(dict(mapa='mare-de-dentro',conjuntos=dict(casa=casa,cais=cais,farol=farol,estrada=estrada,mar=[]),luzes=luzes),open('arte/plantas/mare-de-dentro.json','w'),ensure_ascii=False)
print(sum(map(len,[casa,cais,farol,estrada])))
