"""Fast browser checks for walking, both crossings, all six cards and the finale.

Run against a local static server as described in chart_walk.py.
"""

import os
import sys

from playwright.sync_api import sync_playwright


# Run the actual update loop on a controlled clock after the initial WebGL
# frame. A synchronous sequence also keeps the test independent of GPU speed.
PROBE = """
var frame;
function requestAnimationFrame(callback) { frame = callback; }
window.voyage = () => {
  let draws = 0;
  renderer.render = (world) => { if (world === scene) draws++; };
  const check = (condition, message) => { if (!condition) throw Error(message); };
  clock.getDelta = () => { clock.elapsedTime += 1 / 30; return 1 / 30; };
  const advance = count => { for (let i = 0; i < count; i++) frame(); };
  document.getElementById('start-btn').click();
  toggleView();
  keys.ArrowDown = true;
  advance(44);
  clearInput();
  advance(1);
  check(state.nearBoat && onPlanks(player.position.x, player.position.z), 'Cannot reach Battery landing.');
  for (const destination of ['bedloes', 'battery']) {
    visitBtn.click();
    check(state.riding, 'Cannot board for ' + destination);
    advance(500);
    check(!state.riding && state.nearBoat && launch.at === destination, 'Failed crossing to ' + destination);
    check(isWalkable(player.position.x, player.position.z), 'Disembarked in the water.');
  }

  player.position.set(-49, 0, -9.25);
  keys.ArrowDown = true;
  advance(30);
  check(player.position.z < -9 && Math.abs(legL.rotation.x) < 0.001, 'Walker strides beyond the deck.');
  clearInput();

  for (const m of markers) {
    const { x, z } = m.site.pos;
    player.position.set(x, 0, z);
    advance(2);
    check(state.nearSite === m, 'Cannot visit ' + m.site.id);
    visitBtn.click();
    check(cardEl.open && m.visited, 'No artifact at ' + m.site.id);
    const before = draws;
    advance(30);
    check(draws - before <= 11, 'Reading still renders the full scene every frame.');
    closeCard();
    advance(45);
    check(m.ring.scale.x === 1, 'Pin has not settled at ' + m.site.id);
  }
  advance(450);
  check(epilogueEl.open && save.epilogueShown && duskW === 1, 'Epilogue did not reach dusk.');
  check(save.charted.length === 6 && state.visitedCount === 6, 'Incomplete chart.');
  check(document.querySelectorAll('#artifact-list dt').length === 6, 'Incomplete journal.');
  closeEpilogue();
  check(!state.modal && state.view === 'street', 'Cannot resume after epilogue.');
};
window.restored = () => duskW === 1 && state.visitedCount === 6 && save.epilogueShown;
"""


def verify(browser, url, reduced):
    page = browser.new_page(viewport={"width": 390, "height": 702}, has_touch=True,
                            reduced_motion="reduce" if reduced else "no-preference")
    page.set_default_timeout(90000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)

    def add_probe(route):
        response = route.fetch()
        route.fulfill(response=response, body=response.text() + PROBE)

    page.route("**/js/main.js", add_probe)
    page.goto(url)
    page.evaluate("window.voyage()")
    page.reload()
    assert page.evaluate("window.restored()"), "Saved chart and dusk did not survive a reload."
    assert not errors, "\n".join(errors)
    page.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=os.environ.get("CHROMIUM_PATH"),
            args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
        )
        for reduced in (False, True):
            verify(browser, sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000", reduced)
        browser.close()
        print("Passed both crossings, deck limits, six sites, reading, finale, reduced motion and reload.")
