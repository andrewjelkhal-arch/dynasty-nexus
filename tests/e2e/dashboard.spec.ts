import { test, expect } from "@playwright/test";
import fs from "node:fs";
const credentials = fs.readFileSync("data/bootstrap-admin.txt", "utf8");
const password = credentials.match(/Password: (.+)/)![1];
test("public guest dashboard, all tabs, trade, draft, prompt and member sign-in", async ({
  page,
  context,
}, testInfo) => {
  const requests: string[] = [];
  const errors: string[] = [];
  page.on("request", (r) => requests.push(r.url()));
  page.on("pageerror", (e) => errors.push(e.message));
  const unauth = await page.request.get("/api/snapshot");
  expect(unauth.status()).toBe(200);
  expect((await page.request.get("/api/scenarios")).status()).toBe(401);
  expect((await page.request.get("/api/admin/members")).status()).toBe(401);
  const pub = await page.request.get("/public/league");
  expect(pub.status()).toBe(404);
  const raw = await page.request.get("/data/snapshot.json");
  expect((await raw.text()).includes("players_points")).toBe(false);
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Every edge. In one place." }),
  ).toBeVisible();
  await expect(page.locator(".match-card")).toHaveCount(6);
  await expect(page.locator(".score-team")).toHaveCount(12);
  const observed = await (await page.request.get("/api/snapshot")).json();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    ),
  ).toBe(true);
  await page.screenshot({
    path: `reports/${testInfo.project.name}-overview.png`,
    fullPage: true,
  });
  await page.locator(".match-card").first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(
    page.getByText("SUBMITTED STARTERS · SLOT ORDER").first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close dialog" }).click();
  const share = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download weekly share card" })
    .click();
  expect((await share).suggestedFilename()).toBe(
    `nexus-week-${observed.state.week}.png`,
  );
  const nav = async (name: string) => {
    await page
      .getByRole("navigation")
      .getByRole("button", { name, exact: true })
      .click();
  };
  await nav("Standings & power");
  await expect(
    page.getByRole("heading", { name: "League standings" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Recent form", exact: true }).click();
  await expect(page.locator(".power-row")).toHaveCount(12);
  await nav("Playoff race");
  await expect(
    page.getByRole("heading", { name: "The playoff race", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".odds-table tbody tr")).toHaveCount(12);
  await page.getByText("All 12 finishing-position probabilities").click();
  await expect(page.locator(".seed-table tbody tr")).toHaveCount(12);
  const select = page.locator(".scenario-choice select").first();
  await select.selectOption({ index: 1 });
  await page.getByRole("button", { name: "Run 10,000 paths" }).click();
  await expect(
    page.getByRole("button", { name: "Run 10,000 paths" }),
  ).toBeEnabled();
  await nav("Team & lineup lab");
  await expect(
    page.getByRole("heading", { name: "The starting lineup" }),
  ).toBeVisible();
  await page.getByLabel("Selected team").selectOption("2");
  await expect(
    page.getByRole("heading", { name: "Lineup lab", exact: true }),
  ).toBeVisible();
  await nav("Trade center");
  for (const [from, to] of [
    ["1", "2"],
    ["2", "3"],
    ["3", "1"],
  ]) {
    await page.getByLabel("Trade from team").selectOption(from);
    await page.getByLabel("Trade to team").selectOption(to);
    await page.getByLabel("Trade asset").selectOption({ index: 1 });
    await page.getByRole("button", { name: "Add trade leg" }).click();
  }
  await page.getByRole("button", { name: "Analyze all 3 teams" }).click();
  await expect(page.locator(".trade-result")).toHaveCount(3);
  await expect(
    page.getByText("Values by TheTradeCalc", { exact: true }),
  ).toBeVisible();
  await nav("Draft lab");
  await expect(page.locator(".draft-pick")).toHaveCount(36);
  await page.getByLabel("Draft alternative").selectOption({ index: 2 });
  await page.getByRole("button", { name: "Compare observed scoring" }).click();
  await expect(page.getByText("ALTERNATIVE", { exact: true })).toBeVisible();
  await nav("League history");
  await expect(
    page.getByRole("heading", { name: "Pick provenance" }),
  ).toBeVisible();
  await page.getByLabel("Search transactions").fill("trade");
  await expect(page.locator(".transaction").first()).toBeVisible();
  await nav("Waiver & FAAB lab");
  await expect(
    page.getByRole("heading", { name: "FAAB spending board" }),
  ).toBeVisible();
  await nav("Your ChatGPT");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page
    .getByRole("button", { name: "Copy impartial ChatGPT prompt" })
    .click();
  await expect(page.getByLabel("Generated impartial prompt")).toBeVisible();
  const prompt = await page
    .getByLabel("Generated impartial prompt")
    .inputValue();
  expect(prompt).toContain("independent, evidence-based");
  expect(prompt).toContain(
    "https://raw.githubusercontent.com/andrewjelkhal-arch/dynasty-nexus/main/START_HERE_FOR_CHATGPT.md",
  );
  expect(prompt).not.toContain(password);
  expect(prompt).not.toContain("{{");
  expect(
    (await page.evaluate(() => navigator.clipboard.readText())).replaceAll(
      "\r\n",
      "\n",
    ),
  ).toBe(prompt);
  await nav("Settings & sources");
  await expect(
    page.getByRole("button", { name: "Publish & verify reference" }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Member sign in", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("heading", { name: "Welcome to your league" }),
  ).toBeVisible();
  await page.getByLabel("Username", { exact: true }).fill("admin");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Enter workspace" }).click();
  await expect(
    page.getByRole("button", { name: "Publish & verify reference" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Sign out", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("button", { name: "Member sign in", exact: true }).first(),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
  expect(
    requests.filter((u) =>
      /api\.openai|anthropic|generativelanguage|keeptradecut\.com/.test(u),
    ),
  ).toEqual([]);
  fs.writeFileSync(
    `reports/${testInfo.project.name}-network.json`,
    JSON.stringify({ requests, errors, llmCalls: 0, ktcCalls: 0 }, null, 2),
  );
});
test("roles, private scenario isolation, CSRF, invite redemption and revocation", async ({
  request,
}, testInfo) => {
  test.skip(
    testInfo.project.name === "mobile",
    "HTTP authorization logic is viewport independent",
  );
  const auth = await request.post("/api/auth/login", {
    data: { username: "admin", password },
  });
  expect(auth.ok()).toBe(true);
  const badOrigin = await request.post("/api/admin/rules", {
    headers: { Origin: "https://evil.example" },
    data: {},
  });
  expect(badOrigin.status()).toBe(403);
  const invite = await request.post("/api/admin/invite", {
    data: { role: "viewer", rosterId: null },
  });
  const token = (await invite.json()).token;
  expect(token).toMatch(/^[a-f0-9]{48}$/);
  const username = "viewer_" + Date.now();
  const userPassword = "test-only-password-" + Date.now();
  const join = await request.post("/api/auth/join", {
    data: { username, password: userPassword, token },
  });
  expect(join.ok()).toBe(true);
  expect(
    (
      await request.post("/api/auth/join", {
        data: { username: username + "x", password: userPassword, token },
      })
    ).status(),
  ).toBe(403);
  const members = await (await request.get("/api/admin/members")).json();
  const member = members.find((x: any) => x.username === username);
  await request.post("/api/scenarios", {
    data: { name: "admin-private", body: { secret: "scenario-isolation" } },
  });
  await request.post("/api/auth/logout", { data: {} });
  await request.post("/api/auth/login", {
    data: { username, password: userPassword },
  });
  expect((await request.get("/api/snapshot")).ok()).toBe(true);
  expect((await request.get("/api/admin/members")).status()).toBe(403);
  expect(
    (
      await request.post("/api/scenarios", {
        data: { name: "not-authorized", body: {} },
      })
    ).status(),
  ).toBe(403);
  expect(await (await request.get("/api/scenarios")).json()).toEqual([]);
  await request.post("/api/auth/logout", { data: {} });
  await request.post("/api/auth/login", {
    data: { username: "admin", password },
  });
  expect(
    (await request.post("/api/admin/revoke", { data: { id: member.id } })).ok(),
  ).toBe(true);
  await request.post("/api/auth/logout", { data: {} });
  expect(
    (
      await request.post("/api/auth/login", {
        data: { username, password: userPassword },
      })
    ).status(),
  ).toBe(401);
  expect(
    (
      await request.post("/mcp", {
        data: { jsonrpc: "2.0", id: 1, method: "tools/list" },
      })
    ).status(),
  ).toBe(401);
  await request.post("/api/auth/login", {
    data: { username: "admin", password },
  });
  const mcpToken = (
    await (await request.post("/api/admin/mcp-token", { data: {} })).json()
  ).token;
  const headers = { Authorization: "Bearer " + mcpToken };
  const init = await (
    await request.post("/mcp", {
      headers,
      data: { jsonrpc: "2.0", id: 2, method: "initialize" },
    })
  ).json();
  expect(init.result.serverInfo.name).toBe("dynasty-nexus");
  const list = await (
    await request.post("/mcp", {
      headers,
      data: { jsonrpc: "2.0", id: 3, method: "tools/list" },
    })
  ).json();
  expect(list.result.tools).toHaveLength(9);
  expect(list.result.tools.every((t: any) => t.annotations.readOnlyHint)).toBe(
    true,
  );
  const facts = await (
    await request.post("/mcp", {
      headers,
      data: {
        jsonrpc: "2.0",
        id: 4,
        method: "tools/call",
        params: { name: "get_standings", arguments: { season: "2026" } },
      },
    })
  ).json();
  expect(JSON.parse(facts.result.content[0].text).result).toHaveLength(12);
  const forbidden = await (
    await request.post("/mcp", {
      headers,
      data: {
        jsonrpc: "2.0",
        id: 5,
        method: "tools/call",
        params: { name: "execute_trade", arguments: {} },
      },
    })
  ).json();
  expect(forbidden.result.isError).toBe(true);
});
