import { test, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    sessionStorage.setItem(
      "netflix-clone.demo-profile.v1",
      JSON.stringify({ email: "viewer@example.invalid" }),
    ),
  );
});
test("try real official YouTube playback", async ({ page }) => {
  await page.goto("/watch-free.html");
  await page.getByRole("searchbox").fill("Sintel");
  await page
    .getByRole("button", { name: "Play Sintel on YouTube", exact: true })
    .click();
  let playback = null;
  try {
    await expect(page.locator("#player-status")).toContainText(
      "Playing official full film",
      { timeout: 30000 },
    );
    const frame = page
      .frames()
      .find((frame) => frame.url().includes("youtube.com/embed/"));
    const before = await frame
      .locator("video")
      .evaluate((video) => video.currentTime);
    await expect
      .poll(
        () => frame.locator("video").evaluate((video) => video.currentTime),
        { timeout: 10000 },
      )
      .toBeGreaterThan(before + 1);
    playback = {
      verified: true,
      title: "Sintel",
      source: "https://www.youtube.com/watch?v=eRsGyueVLvQ",
      status: await page.locator("#player-status").textContent(),
      currentTime: await frame
        .locator("video")
        .evaluate((video) => video.currentTime),
    };
  } finally {
    await mkdir(".verification", { recursive: true });
    await writeFile(
      ".verification/live-playback.json",
      JSON.stringify(
        playback || {
          verified: false,
          status: await page.locator("#player-status").textContent(),
          frames: page.frames().map((frame) => frame.url()),
        },
        null,
        2,
      ),
    );
    await page.screenshot({ path: ".verification/live-playback.png" });
    await page.getByRole("button", { name: "Close player" }).click();
    await expect(page.locator("#playback iframe")).toHaveCount(0);
  }
});
test("try official external JioHotstar title page", async ({ page }) => {
  await page.goto("/watch-free.html");
  await page.getByRole("searchbox").fill("Sarfira");
  const promise = page.waitForEvent("popup");
  await page
    .getByRole("link", { name: "Open on JioHotstar", exact: false })
    .click();
  const popup = await promise;
  await popup.waitForLoadState("domcontentloaded");
  const titleVisible = await popup
    .getByText("Sarfira", { exact: false })
    .first()
    .isVisible()
    .catch(() => false);
  if (!titleVisible)
    await expect(popup.getByText("Sarfira", { exact: false }).first())
      .toBeVisible({ timeout: 15000 })
      .catch(() => {});
  await mkdir(".verification", { recursive: true });
  await writeFile(
    ".verification/external-link.json",
    JSON.stringify(
      {
        url: popup.url(),
        title: await popup.title(),
        movieVisible: await popup
          .getByText("Sarfira", { exact: false })
          .first()
          .isVisible()
          .catch(() => false),
        text: (await popup.locator("body").innerText()).slice(0, 1500),
      },
      null,
      2,
    ),
  );
  expect(popup.url()).toContain("hotstar.com/in/movies/sarfira/1271331643");
  await popup.screenshot({ path: ".verification/external-link.png" });
});
