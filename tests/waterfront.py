"""Regression checks for bridge collision and generated waterfront buildings.

Start a static server from the repository root and run:
    python tests/waterfront.py http://localhost:8000

Use the optional Playwright setup and CHROMIUM_PATH described in chart_walk.py.
"""

import os
import sys

from playwright.sync_api import sync_playwright


# Run small probes inside the real game module. Reading the generated meshes
# catches a shop texture assigned to the wrong wall after parcel generation.
PROBE = """
window.inspectWaterfront = () => {
  const failures = [];
  const check = (condition, message) => { if (!condition) failures.push(message); };
  const axis = new THREE.Vector3(43, 0, 10).normalize();
  const point = (u, v, y = 0) => new THREE.Vector3(
    19 + axis.x * u - axis.z * v, y, 46 + axis.z * u + axis.x * v
  );

  // Walk straight into the Manhattan anchorage in ordinary movement-sized steps.
  const start = point(-2.2, 0);
  let x = start.x, z = start.z;
  for (let i = 0; i < 60; i++) {
    const step = shoreStep(x, z, axis.x * 0.1, axis.z * 0.1);
    const next = collide(...step);
    if (isWalkable(...next)) [x, z] = next;
  }
  const progress = (x - start.x) * axis.x + (z - start.z) * axis.z;
  check(progress > 0.5 && progress < 2.1, 'Walking enters the Manhattan anchorage or stops before reaching it.');

  for (const u of [2.1, 11.6, 38.1, 52.9]) {
    const p = point(u, 0);
    const [cx, cz] = collide(p.x, p.z);
    check(Math.hypot(cx - p.x, cz - p.z) > 1.5, 'Missing solid masonry at bridge coordinate ' + u);
  }
  const gap = point(7.7, 0);
  const [gx, gz] = collide(gap.x, gap.z);
  check(Math.hypot(gx - gap.x, gz - gap.z) < 0.001, 'The open span blocks movement at ground level.');

  function cameraHits(u, v, height, distance) {
    return new THREE.Raycaster(point(u, v, height), axis, 0, distance).intersectObjects(occluders).length > 0;
  }
  check(cameraHits(-1.1, 0, 1.8, 1.4), 'Camera passes through the Manhattan anchorage.');
  check(cameraHits(9.5, 0, 12, 4), 'Camera passes through the central pillar of the western tower.');
  check(!cameraHits(9.5, 1.72, 12, 4), 'Camera is blocked by the open Gothic arch.');

  for (const [x, z] of [[-49, -12], [49, -95]]) {
    for (const side of [-1, 1]) {
      check(onPlanks(x, z + side * 2.5), 'Lost a walkable edge of the customs pier.');
      check(!isWalkable(x, z + side * 3.25), 'Walker can stand past the planks over open water.');
      const [, nz] = shoreStep(x, z + side * 2.75, 0, side * 0.35);
      check(Math.abs(nz - z) < 3, 'A step went over the edge of a pier.');
    }
  }
  for (const { gangway, ashore } of Object.values(LANDINGS)) {
    check(onPlanks(...gangway) && onPlanks(...ashore), 'Boat leaves a passenger off the landing.');
  }
  const officeRay = new THREE.Ray(new THREE.Vector3(-56.7, 1.9, -12), new THREE.Vector3(1, 0, 0));
  check(firstBuildingDistance(officeRay, 8) < 1.5, 'Camera passes through the customs office.');

  scene.traverse(mesh => {
    if (!mesh.isMesh || mesh.material === grassMat || !groundSurfaces.includes(mesh.material)) return;
    const pos = mesh.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      if (!pointInPoly(pos.getX(i), pos.getZ(i))) {
        failures.push('Paving extends past the seawall at ' + pos.getX(i) + ', ' + pos.getZ(i));
        break;
      }
    }
  });

  function bounds(geo) {
    geo.computeBoundingBox();
    return geo.boundingBox;
  }
  const upperWalls = facadeGeos.flat().map(bounds);
  const narrow = [], tall = [], wrapped = [];
  let nearbyShops = 0;
  check(groundGeos.shop.length > 0, 'No generated shops to verify.');
  for (const [kind, floors] of Object.entries(groundGeos)) {
    for (const ground of floors) {
      const {min, max} = bounds(ground);
      const x = (min.x + max.x) / 2, z = (min.z + max.z) / 2;
      if (Math.abs(x - 8) < 0.01 && Math.abs(z - 34) < 0.01) continue; // World Building
      const label = [x.toFixed(1), z.toFixed(1)].join(', ');
      check(!(min.x <= 27 && max.x >= 27 && min.z <= 6.6 && max.z >= 6.6),
        'The narrow quay at (27, 6.6) has been built over.');
      const shorter = Math.min(max.x - min.x, max.z - min.z);
      if (shorter < 3.09) narrow.push(label);

      const upper = upperWalls.find(wall =>
        Math.abs(wall.min.x - min.x) < 0.01 && Math.abs(wall.min.z - min.z) < 0.01 &&
        Math.abs(wall.max.x - max.x) < 0.01 && Math.abs(wall.max.z - max.z) < 0.01);
      const height = upper ? upper.max.y : max.y;
      const shore = Math.min(...[min.x, max.x].flatMap(cx =>
        [min.z, max.z].map(cz => shoreDistance(cx, cz))));
      if (height > shorter * 3.16 || (shore < 4 && height > 2 * FLOOR_H + 0.01)) tall.push(label);

      if (kind === 'shop') {
        const {normal, uv} = ground.attributes;
        const signedFaces = new Set();
        for (let i = 0; i < normal.count; i++) {
          // The first four atlas bays contain illustrated shopfronts.
          if (Math.abs(normal.getY(i)) < 0.1 && uv.getX(i) < 0.8 - 0.0001) {
            signedFaces.add([Math.round(normal.getX(i)), Math.round(normal.getZ(i))].join(','));
          }
        }
        if (signedFaces.size !== 1) wrapped.push(label);
        if (x > 12 && z > 4 && z < 12) {
          nearbyShops++;
          const lot = typeof streetLots === 'undefined' ? null :
            streetLots.find(l => Math.abs(l.x - x) < 0.01 && Math.abs(l.z - z) < 0.01);
          const front = lot?.face === 'north' ? -1 : 1;
          const doorZ = front < 0 ? min.z : max.z;
          check(signedFaces.has('0,' + front) && streetSegs.some(s =>
            s.x0 <= x && x <= s.x1 && (s.z - doorZ) * front > 0 && Math.abs(s.z - doorZ) < 3),
            'The illustrated storefront at ' + label + ' does not face its street.');
        }
      }
    }
  }
  if (narrow.length) failures.push('Substandard frontage or depth at ' + narrow.slice(0, 3).join(' / '));
  if (tall.length) failures.push('Disproportionate height or shoreline tower at ' + tall.slice(0, 3).join(' / '));
  if (wrapped.length) failures.push('Shopfront appears on multiple walls or is missing at ' + wrapped.slice(0, 3).join(' / '));
  check(nearbyShops > 0, 'No nearby shopfront in the seeded waterfront fixture.');
  return failures;
};

window.inspectStreetCamera = async () => {
  // QA's portrait-camera angle just grazes the neighboring shop. Cast to
  // both shoulders against rendered facades, independently of camera proxies.
  player.position.set(24.55, 0, 9.92);
  opening = -1;
  Object.assign(cam, {yaw: -0.56, height: 4.7, dist: 11, smoothDist: 11, lastDrag: clock.elapsedTime});
  camera.position.set(player.position.x + Math.sin(cam.yaw) * cam.dist, cam.height,
    player.position.z + Math.cos(cam.yaw) * cam.dist);
  lookTarget.set(player.position.x, 1.7, player.position.z);
  // The follow camera updates normally. This numerical probe needs no GPU frames.
  renderer.render = () => {};
  for (let i = 0; i < 90; i++) await new Promise(requestAnimationFrame);
  const materials = new Set([...facadeMats, ...Object.values(groundMats)]);
  const walls = [];
  scene.traverse(mesh => { if (mesh.isMesh && materials.has(mesh.material)) walls.push(mesh); });
  return walls.length > 0 && [-0.36, 0.36].every(offset => {
    const shoulder = new THREE.Vector3(player.position.x + offset * Math.cos(cam.yaw), 1.35,
      player.position.z - offset * Math.sin(cam.yaw));
    const dir = shoulder.sub(camera.position), distance = dir.length();
    return !new THREE.Raycaster(camera.position, dir.normalize(), 0, distance).intersectObjects(walls, false).length;
  });
};
"""


def verify(browser, url):
    page = browser.new_page(viewport={"width": 390, "height": 702}, is_mobile=True, has_touch=True)
    page.set_default_timeout(120000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def add_probe(route):
        response = route.fetch()
        route.fulfill(response=response, body=response.text() + PROBE)

    page.route("**/js/main.js", add_probe)
    # Pin all procedural variation, including which downtown parcels get shops.
    page.add_init_script("""let seed = 1891;
        Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    """)
    page.goto(url, wait_until="commit")
    page.wait_for_function("typeof window.inspectWaterfront === 'function'")
    errors.extend(page.evaluate("window.inspectWaterfront()"))
    page.locator("#start-btn").click()
    if not page.evaluate("window.inspectStreetCamera()"):
        errors.append("The neighboring storefront obscures the walker at (24.55, 9.92).")
    page.close()
    assert not errors, "\n" + "\n".join(errors)
    print("Passed bridge, pier edges, landings, camera clearance, lot proportions and shopfront placement.")


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=os.environ.get("CHROMIUM_PATH"),
            args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
        )
        verify(browser, sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000")
        browser.close()
