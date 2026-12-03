import { expect, test } from "@playwright/test";

test.describe("WorkSphere sign-in", () => {
  test("validates missing password before sending an API request", async ({
    page,
  }) => {
    let loginRequestCount = 0;
    page.on("request", (request) => {
      if (request.url().endsWith("/auth/login")) loginRequestCount += 1;
    });

    await page.goto("/login");
    await page.getByLabel("Email address").fill("user@example.test");
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page.getByText("Password is required")).toBeVisible();
    expect(loginRequestCount).toBe(0);
  });

  test("shows the API authentication error without persisting tokens", async ({
    page,
  }) => {
    await page.route("**/auth/login", (route) =>
      route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({
          success: false,
          message: "Invalid credentials",
        }),
      }),
    );

    await page.goto("/login");
    await page.getByLabel("Email address").fill("user@example.test");
    await page
      .getByRole("textbox", { name: "Password" })
      .fill("valid-looking-password");
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(
      page.getByText("Invalid credentials", { exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(() =>
        localStorage.getItem("worksphere_access_token"),
      ),
    ).toBeNull();
    expect(
      await page.evaluate(() =>
        localStorage.getItem("worksphere_refresh_token"),
      ),
    ).toBeNull();
  });

  test("toggles password visibility accessibly", async ({ page }) => {
    await page.goto("/login");

    const password = page.getByRole("textbox", { name: "Password" });
    await expect(password).toHaveAttribute("type", "password");

    await page.getByRole("button", { name: "Show password" }).click();
    await expect(password).toHaveAttribute("type", "text");

    await page.getByRole("button", { name: "Hide password" }).click();
    await expect(password).toHaveAttribute("type", "password");
  });
});
