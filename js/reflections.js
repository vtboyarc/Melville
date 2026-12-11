// A small silhouette pass supplies broken reflections without rendering a
// second fully lit city. No lights, shadows, textures or rigging in this scene.
import * as THREE from 'three';

export function harborMirror(waterY, blocks, bridge, fleet, materials) {
  const target = new THREE.WebGLRenderTarget(256, 160);
  const mirror = new THREE.Scene();
  mirror.position.y = 2 * waterY;
  mirror.scale.y = -1;
  const dark = new THREE.MeshBasicMaterial({ color: 0x363c3d, side: THREE.DoubleSide });
  const canvas = new THREE.MeshBasicMaterial({ color: 0xd1c4a6, side: THREE.DoubleSide });
  const buildings = new THREE.InstancedMesh(new THREE.BoxGeometry(), dark, blocks.length);
  const transform = new THREE.Matrix4();
  blocks.forEach(({ x, z, w, d, h }, i) => {
    transform.makeScale(w, h - waterY, d).setPosition(x, (h + waterY) / 2, z);
    buildings.setMatrixAt(i, transform);
  });
  mirror.add(buildings, new THREE.Mesh(bridge.geometry, dark));

  // Reuse the batched cloth and hull buffers. Each reflection follows the
  // parent ship, including its roll and pitch on the swell.
  const ships = fleet.map(({ obj }) => {
    const group = new THREE.Group();
    for (const mesh of obj.children) {
      if (mesh.material !== materials.hull && mesh.material !== materials.sail) continue;
      const copy = new THREE.Mesh(mesh.geometry, mesh.material === materials.hull ? dark : canvas);
      mesh.updateMatrix();
      copy.applyMatrix4(mesh.matrix);
      group.add(copy);
    }
    mirror.add(group);
    return { obj, group };
  });

  return (renderer, camera) => {
    for (const { obj, group } of ships) {
      group.position.copy(obj.position);
      group.quaternion.copy(obj.quaternion);
      group.scale.copy(obj.scale);
    }
    const alpha = renderer.getClearAlpha();
    renderer.setClearAlpha(0);
    renderer.setRenderTarget(target);
    renderer.render(mirror, camera);
    renderer.setRenderTarget(null);
    renderer.setClearAlpha(alpha);
    return target.texture;
  };
}
