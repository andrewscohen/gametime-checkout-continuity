import { expect, test, type APIRequestContext } from "@playwright/test";

type CheckoutSession = {
  id: string;
  status: string;
  version: number;
};

const listingId = "gt-sabrina-msg";

async function createSession(request: APIRequestContext) {
  const response = await request.post("/api/checkout", {
    data: {
      listingId,
      quantity: 1,
      surface: "web",
    },
  });

  expect(response.ok()).toBeTruthy();
  return (await response.json()) as CheckoutSession;
}

test("resumes a session on a second surface and shows a price change made from the other device", async ({
  browser,
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start checkout" }).first().click();
  await page.waitForURL(/\/checkout\/[^/]+$/);

  const mobilePath = await page.getByTestId("resume-link").getAttribute("href");
  expect(mobilePath).toMatch(/^\/m\/checkout\/[^/]+$/);

  const mobileContext = await browser.newContext();
  const mobilePage = await mobileContext.newPage();

  try {
    await mobilePage.goto(new URL(mobilePath!, page.url()).toString());
    await expect(mobilePage.getByTestId("session-status")).toHaveText(/held/i);

    await mobilePage.getByTestId("sim-price-change-btn").click();
    await expect(mobilePage.getByTestId("price-change-banner")).toBeVisible();

    await page.reload();
    await expect(page.getByTestId("price-change-banner")).toBeVisible();

    await page.getByTestId("accept-price-btn").click();
    await expect(page.getByTestId("complete-button")).toBeVisible();

    // Complete from the MOBILE page while the web tab is still open and
    // polling. Surface switches don't bump the version, so the web tab's
    // background polls must not invalidate the phone's completion attempt.
    await expect(mobilePage.getByTestId("session-status")).toHaveText(/held/i, { timeout: 10_000 });
    await mobilePage.getByTestId("complete-button").click();
    await expect(mobilePage.getByTestId("complete-result")).toHaveText(/completed/i, { timeout: 10_000 });

    // ...and the completion made on the phone becomes visible on web via
    // polling alone, no reload.
    await expect(page.getByTestId("session-status")).toHaveText(/completed/i, { timeout: 10_000 });
  } finally {
    await mobileContext.close();
  }
});

test("blocks a duplicate completion attempt with a clear reason, not a generic error", async ({ request }) => {
  const session = await createSession(request);

  const firstCompletion = await request.post(`/api/checkout/${session.id}/complete`, {
    data: { version: session.version },
  });
  expect(firstCompletion.status()).toBe(200);

  const completedSession = (await firstCompletion.json()) as CheckoutSession;
  expect(completedSession.status).toBe("completed");

  const duplicateCompletion = await request.post(`/api/checkout/${session.id}/complete`, {
    data: { version: session.version },
  });
  expect(duplicateCompletion.status()).toBe(409);
  expect(await duplicateCompletion.json()).toEqual({ error: "already_completed" });
});

test("shows session expiration and payment failure as distinct, visible states", async ({ page, request }) => {
  const expiredSession = await createSession(request);

  await page.goto(`/checkout/${expiredSession.id}`);
  await page.getByTestId("sim-expire-btn").click();
  await expect(page.getByTestId("expired-banner")).toBeVisible();
  await expect(page.getByTestId("complete-button")).toHaveCount(0);

  // An expired hold is inert: every demo control except reset locks until
  // the session is explicitly reset, and reset revives it.
  await expect(page.getByTestId("sim-price-change-btn")).toBeDisabled();
  await expect(page.getByTestId("sim-payment-pending-btn")).toBeDisabled();
  await expect(page.getByTestId("sim-payment-failed-btn")).toBeDisabled();
  await expect(page.getByTestId("reset-btn")).toBeEnabled();

  await page.getByTestId("reset-btn").click();
  await expect(page.getByTestId("expired-banner")).toHaveCount(0);
  await expect(page.getByTestId("complete-button")).toBeVisible();

  const failedSession = await createSession(request);

  await page.goto(`/checkout/${failedSession.id}`);
  await page.getByTestId("sim-payment-failed-btn").click();
  await expect(page.getByTestId("payment-failed-banner")).toBeVisible();
  await expect(page.getByTestId("complete-button")).toHaveCount(0);
});
