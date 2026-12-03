import * as THREE from "three";

/**
 * Turns the rack into a patent drawing: every surface becomes flat black (so it
 * hides what is behind it) and its edges are drawn in white, like the site's
 * plotted figures. Cables keep their speed colours; they are passed as `skip`.
 */
export function inkify(root: THREE.Object3D, skip: THREE.Object3D[]) {
  const fill = new THREE.MeshBasicMaterial({ color: 0x000000, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const edge = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.62 });
  const faint = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false });
  const meshes: THREE.Mesh[] = [];
  const walk = (o: THREE.Object3D) => {
    if (skip.includes(o)) return;
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && !mesh.userData.inked) meshes.push(mesh);
    for (const c of o.children) walk(c);
  };
  walk(root);
  for (const mesh of meshes) {
    mesh.userData.inked = true;
    const materials = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as THREE.Material[];
    const glass = materials.some((m) => m.transparent && (m as THREE.MeshStandardMaterial).opacity < 0.5);
    const shadowOnly = materials.some((m) => (m as THREE.ShadowMaterial).isShadowMaterial);
    if (shadowOnly) { mesh.visible = false; continue; }
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    if (!glass) mesh.material = fill;
    else mesh.material = new THREE.MeshBasicMaterial({ visible: false });
    const lines = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 28), glass ? faint : edge);
    lines.raycast = () => {};
    mesh.add(lines);
  }
  return () => { fill.dispose(); edge.dispose(); faint.dispose(); };
}
