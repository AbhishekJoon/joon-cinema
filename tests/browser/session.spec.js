import { test, expect } from "@playwright/test";
test.beforeEach(async ({ page }) => {
  await page.route("https://cdn.jsdelivr.net/**", (route) =>
    route.fulfill({ contentType: "text/css", body: "" }),
  );
  await page.route("https://i.ytimg.com/**", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="270"><rect width="480" height="270" fill="#414047"/></svg>',
    }),
  );
  await page.route("https://www.themoviedb.org/**", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg"/>',
    }),
  );
});
test("custom homepage to email sign-in to catalog, refresh and sign-out", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /Tonight calls/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Watch Free", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("link", { name: "Sign In", exact: true }).click();
  await expect(page).toHaveURL(/infopage.html/);
  await page.getByLabel("Email address", { exact: true }).fill("not-an-email");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page).toHaveURL(/infopage.html/);
  await page
    .getByLabel("Email address", { exact: true })
    .fill("viewer@example.invalid");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page).toHaveURL(/watch-free.html/);
  await expect(
    page.getByRole("heading", { name: "Featured film: Sintel" }),
  ).toBeVisible();
  await expect(page.locator(".movie")).toHaveCount(9);
  await page.reload();
  await expect(page.locator(".movie")).toHaveCount(9);
  await page.getByRole("button", { name: "YouTube", exact: true }).click();
  await expect(
    page.getByRole("combobox", { name: "Provider", exact: true }),
  ).toHaveValue("YouTube");
  await expect(page.locator(".movie")).toHaveCount(7);
  await page.getByLabel("Your profile", { exact: true }).click();
  await expect(page.locator("#profile-email")).toHaveText(
    "viewer@example.invalid",
  );
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/index.html/);
  await page.goto("/watch-free.html");
  await expect(page).toHaveURL(/infopage.html/);
  expect(errors).toEqual([]);
});
test("homepage email is carried to sign-in without putting it in a URL", async ({
  page,
}) => {
  await page.goto("/");
  const form = page.locator("[data-email-entry]").first();
  await form.getByRole("textbox").fill("newviewer@example.invalid");
  await form.getByRole("button").click();
  await expect(page).toHaveURL(/infopage.html$/);
  await expect(page.getByLabel("Email address", { exact: true })).toHaveValue(
    "newviewer@example.invalid",
  );
  await expect(
    page.getByText("Portfolio demo:", { exact: false }),
  ).toBeVisible();
});
test("blocked session storage leaves an honest sign-in message", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, "sessionStorage", {
      get() {
        throw new DOMException("blocked", "SecurityError");
      },
    }),
  );
  await page.goto("/infopage.html");
  await page
    .getByLabel("Email address", { exact: true })
    .fill("viewer@example.invalid");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText(
    "blocking session storage",
  );
  await expect(page).toHaveURL(/infopage.html/);
});
test("Custom homepage, sign-in and browse layout fit phones and desktop", async ({
  page,
}) => {
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const landingNav = await page
      .locator(".home-header .page-shell")
      .boundingBox();
    const landingContent = await page.locator(".home-collection").boundingBox();
    expect(Math.abs(landingNav.x - landingContent.x)).toBeLessThan(2);
    const homeEmail = await page
      .locator("[data-email-entry]")
      .first()
      .locator("input")
      .boundingBox();
    const homeButton = await page
      .locator("[data-email-entry]")
      .first()
      .locator("button")
      .boundingBox();
    if (width > 600) {
      expect(Math.abs(homeEmail.y - homeButton.y)).toBeLessThan(2);
      expect(Math.abs(homeEmail.height - homeButton.height)).toBeLessThan(2);
    } else {
      expect(Math.abs(homeEmail.x - homeButton.x)).toBeLessThan(2);
      expect(Math.abs(homeEmail.width - homeButton.width)).toBeLessThan(2);
    }
    await page.screenshot({
      path: "test-results/home-" + width + ".png",
      fullPage: true,
    });
    await page.goto("/infopage.html");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const emailField = await page
      .getByLabel("Email address", { exact: true })
      .boundingBox();
    const continueButton = await page
      .getByRole("button", { name: "Continue", exact: true })
      .boundingBox();
    expect(Math.abs(emailField.x - continueButton.x)).toBeLessThan(2);
    expect(Math.abs(emailField.width - continueButton.width)).toBeLessThan(2);
    await page.screenshot({ path: "test-results/sign-in-" + width + ".png" });
    await page
      .getByLabel("Email address", { exact: true })
      .fill("viewer@example.invalid");
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(page.locator(".movie")).toHaveCount(9);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const searchField = await page.getByRole("searchbox").boundingBox();
    const providerField = await page
      .getByRole("combobox", { name: "Provider", exact: true })
      .boundingBox();
    if (width > 600) {
      expect(Math.abs(searchField.y - providerField.y)).toBeLessThan(2);
      expect(Math.abs(searchField.height - providerField.height)).toBeLessThan(
        2,
      );
    } else {
      expect(Math.abs(searchField.x - providerField.x)).toBeLessThan(2);
      expect(Math.abs(searchField.width - providerField.width)).toBeLessThan(2);
    }
    const firstCard = page.locator(".movie").first();
    const action = await firstCard.locator(".action").boundingBox();
    const fallback = await firstCard.locator(".secondary").boundingBox();
    expect(Math.abs(action.y - fallback.y)).toBeLessThan(2);
    expect(Math.abs(action.height - fallback.height)).toBeLessThan(2);
    expect(action.height).toBeGreaterThanOrEqual(44);
    await page.screenshot({
      path: "test-results/browse-" + width + ".png",
      fullPage: true,
    });
    await page.evaluate(() => sessionStorage.clear());
  }
});

test("custom branding and film picks retain the chosen title through sign-in", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/Joon Cinema/);
  await expect(
    page.getByRole("heading", { name: /Tonight calls/ }),
  ).toBeVisible();
  await expect(page.locator("body")).not.toContainText(
    /Netflix|membership|Cancel at any time|Download your shows/,
  );
  await expect(page.locator(".pick-card")).toHaveCount(4);
  await page
    .getByRole("link", {
      name: "Explore Sintel, our spotlight film",
      exact: true,
    })
    .click();
  await expect(page).toHaveURL(/infopage.html\?movie=Sintel$/);
  await page
    .getByLabel("Email address", { exact: true })
    .fill("viewer@example.invalid");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page).toHaveURL(/watch-free.html\?movie=Sintel$/);
  await expect(page.getByRole("searchbox")).toHaveValue("Sintel");
  await expect(page.locator(".movie")).toHaveCount(1);
  await expect(
    page.getByRole("heading", { name: "Sintel", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Joon Cinema home", exact: true }),
  ).toBeVisible();
});
