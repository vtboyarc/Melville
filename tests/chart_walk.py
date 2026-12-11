"""Optional browser regression check. The game itself needs no test dependencies.

In a Python virtual environment, run:
    pip install playwright
    playwright install chromium
    python -m http.server 8000                 # from the repository root
    python tests/chart_walk.py http://localhost:8000

Set CHROMIUM_PATH to test with an existing Chromium executable.
"""

import os
import sys

from playwright.sync_api import expect, sync_playwright


def locate_chart_pin(route):
    # Observe the pin's projection after the camera has settled. This keeps the
    # mouse click on the canvas accurate across viewport sizes and rendering speeds.
    response = route.fetch()
    observer = """
        window.locateChartPin = (id) => {
            if (state.view !== 'chart' || camera.position.distanceTo(CHART_CAM_POS) > 0.25) return null;
            const marker = markers.find(m => m.site.id === id);
            const p = marker.sprite.getWorldPosition(new THREE.Vector3()).project(camera);
            return [(p.x + 1) * innerWidth / 2, (1 - p.y) * innerHeight / 2];
        };
    """
    route.fulfill(response=response, body=response.text() + observer)


def verify_chart(browser, url):
    page = browser.new_page(viewport={"width": 1000, "height": 680}, device_scale_factor=0.75)
    page.set_default_timeout(90000)
    expect.set_options(timeout=90000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
    page.route("**/js/main.js", locate_chart_pin)
    page.goto(url)
    start = page.locator("#start-btn")
    expect(start).to_be_enabled()
    expect(page.locator("#artifact-count")).to_have_text("0 of 6")

    # This fixture predates the artifact journal. Legacy saves only contain site IDs.
    page.evaluate("""localStorage.setItem('melville-charted-v1', JSON.stringify({
        charted: ['house'], muted: true, epilogueShown: false
    }))""")
    page.reload()
    start.click()
    entries = page.locator("#artifact-list dt")
    expect(entries).to_have_count(1)
    expect(entries).to_contain_text("manuscript of Billy Budd")
    expect(page.locator("#artifact-list dd")).to_contain_text("104 East 26th Street")
    expect(page.locator("#mute-btn")).to_have_attribute("aria-pressed", "true")

    target = page.locator("#key-birthplace button")
    target.click()
    expect(target).to_have_attribute("aria-pressed", "true")
    expect(page.locator("#compass-mode")).to_contain_text("Destination")
    page.keyboard.press("m")
    expect(page.locator("#chart-bearing")).to_be_visible()
    x, y = page.wait_for_function("window.locateChartPin('birthplace')").json_value()
    page.mouse.click(x, y)
    expect(page.locator("#card-title")).to_contain_text("Birthplace")
    expect(page.locator("#card-artifact")).to_contain_text("Uncharted")
    expect(entries).to_have_count(1)
    # Reading can change the bearing, but cannot collect an artifact remotely.
    compass = page.locator("#card-compass")
    expect(compass).to_have_text("Clear destination")
    compass.press("Enter")
    expect(target).to_have_attribute("aria-pressed", "false")
    expect(page.locator("#chart-bearing")).to_be_hidden()
    page.mouse.click(x, y)
    expect(compass).to_have_text("Set as destination")
    compass.press("Enter")
    expect(target).to_have_attribute("aria-pressed", "true")
    expect(page.locator("#chart-bearing")).to_be_visible()
    expect(entries).to_have_count(1)

    # Chart controls point north. Walk from the Battery until Pearl Street is in reach.
    page.keyboard.down("ArrowUp")
    try:
        expect(page.locator("#visit-btn")).to_be_visible()
        expect(page.locator("#visit-label")).to_contain_text("Birthplace")
    finally:
        page.keyboard.up("ArrowUp")
    page.keyboard.press("m")
    page.keyboard.press("e")
    expect(page.locator("#card-title")).to_contain_text("Birthplace")
    expect(compass).to_be_hidden()
    expect(entries).to_have_count(2)
    expect(page.locator("#artifact-count")).to_have_text("2 of 6")
    expect(target).to_have_attribute("aria-pressed", "false")
    page.keyboard.press("Escape")

    page.reload()
    expect(start).to_be_enabled()
    page.locator("#intro [data-guide]").click()
    page.locator("#artifact-journal summary").click()
    expect(entries.filter(has_text="brass spyglass")).to_be_visible()
    expect(entries).to_have_count(2)
    assert not errors, "\n".join(errors)
    print("Passed chart targeting, remote reading, on-foot collection, journal and v1 save restoration.")


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=os.environ.get("CHROMIUM_PATH"),
            args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
        )
        verify_chart(browser, sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000")
        browser.close()
