import * as robotstxt from "@flyyer/robotstxt";
import type { Guard } from "./types";
import { sleep } from "bun";
import { test, chromium } from "playwright/test";

// Let's do a little scraper. First, we need to read in some URL's from a file to act as seed data, then
// load those into our URL Frontier - this is literally just a queue we use to manage URL's. Since we're not
// doing more than one domain at a time, this can work well.
const seedData = Bun.file("./seed.txt");
const urls = (await seedData.text()).split("\n");

const frontier = [...urls];

// Set up robots.txt guards so we can make sure we're being polite
let guard: Guard | null = null;
function isAllowed(path: string, userAgent?: string): boolean {
  const rule = guard?.isAllowedBy(path, userAgent);
  if (rule) {
    return rule.allow;
  }
  return true;
}

async function parseWebPage(url: URL) {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.goto(url.toString());

  // This makes a lot of sense - we use a locator to just grab the top most item (title and body),
  // and get the inner text. For what we're doing, this works out nicely. Would be nice to keep links
  // also.
  const title = await page.locator("title").innerText();
  const bodyContent = await page.locator("body");
  const userVisiblePageContent = await bodyContent.innerText();
  const html = await bodyContent.innerHTML();

  // This could be better done in cheerio I'm sure - but for now this is built in and we can use it.
  const parsedDom = new HTMLRewriter().on("a", {
    element(a) {
      try {
        const value = new URL(a.getAttribute("href") ?? "", url);
        frontier.push(value.toString());
      } catch (err) {
        if (err instanceof TypeError) {
          // Do nothing, this is fine
          // console.log("Invalid URL");
        }
      }
    },
  });
  parsedDom.transform(html);

  Bun.write(`./pages/${url.pathname}`, `${title}\n${userVisiblePageContent}`);
}

// we need a cache of robots.txt files - let's do this in memory first then come back to it later
const robotsCache = new Map<string, robotstxt.ParsedResult>();

const visitedLinks = new Set<string>();

// Great, now we need to start pulling down data from each. Probably need to start thinking about robots.txt also.
// First, let's pull up the robots.txt file
while (frontier.length > 0) {
  const url = frontier[0];
  console.log(`Crawling ${url}`);
  if (url == null) {
    console.log("No URL?");
    break;
  }

  if (visitedLinks.has(url.toString())) {
    console.log(`We've visited ${url.toString()}, moving to the next one`);
    frontier.shift();
    continue;
  }

  // TODO: Error checking
  const parsedUrl = new URL(url);
  const robots = await fetch(new URL("/robots.txt", parsedUrl.origin));
  const robotsTxt = await robots.text();
  const parsedRobots = robotsCache.has(parsedUrl.origin)
    ? robotsCache.get(parsedUrl.origin)
    : robotstxt.PARSE(robotsTxt);

  if (parsedRobots != null) {
    // Yep we're duplicating, it's fine. Right now we just want this to go through
    if (!robotsCache.has(parsedUrl.origin)) {
      robotsCache.set(parsedUrl.origin, parsedRobots);
    }
    guard = robotstxt.GUARD(parsedRobots.groups);
  }

  const pageUrl = new URL(frontier.shift()!);
  await parseWebPage(pageUrl);
  await sleep(15000);
  visitedLinks.add(pageUrl.toString());
  console.log(`${pageUrl.toString()} - crawled!`);
}
