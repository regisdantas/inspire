import { Mesh, type BufferGeometry, type Material, type Object3D } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type Malha = Mesh<BufferGeometry, Material>;

function juntar(raiz: Object3D, malhas: Malha[], preparar: (m: Malha) => BufferGeometry): void {
  const grupos = new Map<Material, Malha[]>();
  for (const m of malhas) grupos.set(m.material, [...(grupos.get(m.material) ?? []), m]);
  for (const [material, iguais] of grupos) {
    if (iguais.length < 2) continue;
    const geometria = mergeGeometries(iguais.map(preparar));
    const junta = new Mesh(geometria, material);
    junta.castShadow = iguais.some((m) => m.castShadow);
    junta.receiveShadow = true;
    for (const m of iguais) m.removeFromParent();
    raiz.add(junta);
  }
}

const solta = (m: Malha) => (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone());

/** Peças irmãs da mesma tinta viram uma malha só, junta por junta: o corpo continua articulado. */
export function fundirPorJunta(raiz: Object3D): void {
  raiz.children.filter((f) => !(f instanceof Mesh)).forEach(fundirPorJunta);
  const irmas = raiz.children.filter(
    (f): f is Malha => f instanceof Mesh && !f.name && !f.position.lengthSq(),
  );
  juntar(raiz, irmas, solta);
}

/** Objeto parado: tudo o que tem a mesma tinta vira uma malha só. */
export function fundirTudo(raiz: Object3D): Object3D {
  raiz.updateMatrixWorld(true);
  const inversa = raiz.matrixWorld.clone().invert();
  const malhas: Malha[] = [];
  raiz.traverse((o) => {
    if (o instanceof Mesh) malhas.push(o as Malha);
  });
  juntar(raiz, malhas, (m) => solta(m).applyMatrix4(inversa.clone().multiply(m.matrixWorld)));
  return raiz;
}
