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
test("original landing to email sign-in to catalog, refresh and sign-out", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /Unlimited movies/ }),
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
  await expect(page.locator(".movie")).toHaveCount(8);
  await page.reload();
  await expect(page.locator(".movie")).toHaveCount(8);
  await page.getByRole("button", { name: "YouTube", exact: true }).click();
  await expect(
    page.getByRole("combobox", { name: "Provider", exact: true }),
  ).toHaveValue("YouTube");
  await expect(page.locator(".movie")).toHaveCount(6);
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
test("Netflix sign-in and browse layout fit phones and desktop", async ({
  page,
}) => {
  for (const width of [390, 320, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/infopage.html");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({ path: `test-results/sign-in-${width}.png` });
    await page
      .getByLabel("Email address", { exact: true })
      .fill("viewer@example.invalid");
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(page.locator(".movie")).toHaveCount(8);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: `test-results/browse-${width}.png`,
      fullPage: true,
    });
    await page.evaluate(() => sessionStorage.clear());
  }
});
