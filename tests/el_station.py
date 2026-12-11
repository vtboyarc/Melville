"""Station clearance and traversal. See chart_walk.py for Playwright setup."""

import os
import sys

from playwright.sync_api import sync_playwright


PROBE = """
var frame;
function requestAnimationFrame(callback) { frame = callback; }

window.checkStation = () => {
  renderer.render = () => {};
  clock.getDelta = () => { clock.elapsedTime += 1 / 30; return 1 / 30; };
  const pos = player.position;
  const check = (ok, message) => {
    if (!ok) throw Error(message + ' at ' + pos.toArray().map(n => n.toFixed(2)).join(', '));
  };
  const walk = (key, count, examine) => {
    keys[key] = true;
    for (let i = 0; i < count; i++) {
      frame();
      if (examine) examine(i);
    }
    clearInput();
  };
  document.getElementById('start-btn').click();
  opening = -1;
  Object.assign(cam, { yaw: 0, height: 5, dist: 11, lastDrag: Infinity });

  // Independently sample the rendered structure. A walkable collision map
  // alone wouldn't catch steps protruding into the houses or the street.
  railway.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  const up = new THREE.Vector3(0, 1, 0), down = new THREE.Vector3(0, -1, 0);
  function hit(x, y, z, axis, far) {
    ray.far = far;
    ray.set(new THREE.Vector3(x, y, z), axis);
    return ray.intersectObject(railway, true)[0];
  }

  check(platforms.length === 2, 'Both platforms need an entrance');
  for (const p of platforms) {
    const bounds = new THREE.Box3().setFromObject(p.stairs);
    check(bounds.min.x >= 26 && bounds.max.x <= 34, 'Stair leaves the railway reservation');
    for (const lot of streetLots) {
      if (lot.z0 > bounds.max.z + 2 || lot.z1 < bounds.min.z - 2) continue;
      check(lot.x1 + 2 < bounds.min.x || lot.x0 - 2 > bounds.max.x, 'Stair against a building');
    }
    for (const z of [-43, -44, -45]) {
      for (const x of [p.x - .93, p.x, p.x + .93]) {
        check(!hit(x, .09, z, up, 2.3), 'Insufficient headroom over cross street');
      }
    }
    cam.yaw = 0;
    pos.set(p.x, 0, -36);
    camera.position.set(p.x, 5, -25);
    let height = 0, landing = false;
    walk('ArrowUp', 97, i => {
      check(p.stairs.visible, 'Stairs disappeared on approach');
      check(pos.y >= height - .12 && pos.y < height + .4, 'Discontinuous climb');
      height = pos.y;
      if (pos.z < -44 && pos.z > -45.5) landing = pos.y > 3.25 && pos.y < 3.6;
      if (pos.z > -38.1) return;
      check(platform === p, 'Lost the staircase');
      const surface = hit(pos.x, pos.y + .55, pos.z, down, .8);
      check(surface && Math.abs(surface.point.y - pos.y) < .23, 'Missing tread or deck beneath boots');
      if (i % 4 === 0) {
        const chest = new THREE.Vector3(pos.x, pos.y + 1.55, pos.z);
        ray.far = chest.distanceTo(camera.position);
        ray.set(chest, camera.position.clone().sub(chest).normalize());
        const visible = [];
        railway.traverseVisible(o => { if (o.isMesh) visible.push(o); });
        check(!ray.intersectObjects(visible, false).length, 'Climb hidden by station');
      }
    });
    check(landing && pos.y > 6.7 && state.nearSite?.site.id === 'el', 'Cannot reach site 6 upstairs');
    visitBtn.click();
    check(cardEl.open && state.nearSite.visited, 'Station card unavailable');
    closeCard();
    toggleView();
    walk('ArrowUp', 45);
    check(Math.abs(pos.z + 63.75) < .01 && beacon.position.y > 6.8, 'Platform end or chart beacon');
    for (const key of ['ArrowLeft', 'ArrowRight']) {
      walk(key, 15);
      check(Math.abs(pos.x - p.x) <= .46, 'Walked off the platform');
    }
    toggleView();
    // Back down one side and turn to face downhill on the other.
    const downhill = p === platforms[1];
    if (downhill) cam.yaw = Math.PI;
    walk(downhill ? 'ArrowUp' : 'ArrowDown', 120, () => {
      if (downhill) check(p.stairs.visible, 'Stair flickered on exit');
      check(pos.y < height + .12 && pos.y > height - .4, 'Discontinuous descent');
      height = pos.y;
    });
    check(!platform && pos.z > -36 && pos.y < .15, 'Cannot return to street');
  }

  // Cross below both landings, then through the old shopfront obstruction.
  toggleView();
  for (const z of [-44, -55.2]) {
    pos.set(z === -44 ? 26 : 23, 0, z);
    walk('ArrowRight', 35, () => {
      check(!platform && pos.y < .15 && Math.abs(pos.z - z) < .01, 'Pulled onto stairs from street');
    });
    check(pos.x > (z === -44 ? 34 : 30), 'Street blocked');
  }
  pos.set(24, 0, -40);
  walk('ArrowRight', 16);
  check(!platform && pos.x < 26 && pos.y < .15, 'Walked through the low flight');
};
"""


def verify(browser, url, seed):
    page = browser.new_page(viewport={"width": 390, "height": 708}, has_touch=True)
    page.set_default_timeout(90000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.add_init_script(f"""{{ let seed = {seed};
        Math.random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
    }}""")

    def add_probe(route):
        response = route.fetch()
        route.fulfill(response=response, body=response.text() + PROBE)

    page.route("**/js/main.js", add_probe)
    page.goto(url)
    page.evaluate("window.checkStation()")
    assert not errors, "\n".join(errors)
    page.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=os.environ.get("CHROMIUM_PATH"),
            args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
        )
        for seed in [1891, 1883, 1819]:
            verify(browser, sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000", seed)
        browser.close()
        print("Passed both El stairways, platform limits, site visits and street crossings in three layouts.")
